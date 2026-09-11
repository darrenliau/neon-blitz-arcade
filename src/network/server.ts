import http from 'http';
import fs from 'fs';
import path from 'path';
import express from 'express';
import { Server } from 'socket.io';
import {
  ARENA_WIDTH, ARENA_HEIGHT, PLAYER_SPEED, BULLET_SPEED,
  PLAYER_RADIUS, BULLET_RADIUS, BULLET_LIFETIME, FIRE_COOLDOWN,
  SERVER_PORT, SPAWN_POSITIONS, GAME_TICK_RATE, NETWORK_TICK_RATE, MAX_PLAYERS,
} from '../game/constants';
import { GameState, InputState, PlayerDelta, BulletState } from './types';

const app = express();
const httpServer = http.createServer(app);
const io = new Server(httpServer, { cors: { origin: '*' } });

app.use((req, res, next) => {
  res.header('Access-Control-Allow-Origin', '*');
  res.header('Access-Control-Allow-Methods', 'GET,POST,OPTIONS');
  res.header('Access-Control-Allow-Headers', 'Content-Type');
  if (req.method === 'OPTIONS') { res.sendStatus(204); return; }
  next();
});

const DEFAULT_ROOM_ID = 'default';
const ROOM_CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // excludes ambiguous 0/O/1/I
const EMPTY_ROOM_TIMEOUT_MS = 5 * 60 * 1000;
// Phase 5: how long a disconnected player is kept (frozen, not removed) in
// an in-progress match before their slot is actually freed.
const RECONNECT_GRACE_MS = 30 * 1000;
// Phase 6: cap on how long graceful shutdown waits for in-progress matches
// to finish before forcing an exit, so a stuck/abandoned match can't block
// a deploy indefinitely.
const DRAIN_TIMEOUT_MS = 2 * 60 * 1000;
// Abuse reports are appended here as JSON lines. Relative to cwd rather
// than __dirname so it lands in the same place whether run from source via
// ts-node or from the compiled dist-server/ output, and overridable so the
// container can point it at a writable mounted volume (see Dockerfile).
const REPORTS_LOG_PATH = process.env.REPORTS_LOG_PATH || path.join(process.cwd(), 'reports.log');

let draining = false;

function getSpawnPosition(index: number) {
  return SPAWN_POSITIONS[index % SPAWN_POSITIONS.length];
}

function dist(ax: number, ay: number, bx: number, by: number) {
  return Math.sqrt((ax - bx) ** 2 + (ay - by) ** 2);
}

class GameRoom {
  id: string;
  gameState: GameState = { players: {}, bullets: [], status: 'lobby', round: 1 };
  inputs: Record<string, InputState> = {};
  fireCooldowns: Record<string, number> = {};
  bulletIdCounter = 0;
  lastTick = Date.now();

  // Broadcast (network-tick) bookkeeping — separate from the 60Hz sim clock.
  lastBroadcastAt = 0;
  lastBroadcastPlayers: Record<string, { x: number; y: number; angle: number; lives: number; alive: boolean; kills: number; wins: number }> = {};
  lastBroadcastBulletIds = new Set<string>();

  // Last input sequence number processed per player, for client-side
  // prediction reconciliation (Phase 4). Echoed to each player individually
  // rather than bloating the broadcast player state that everyone receives.
  lastProcessedSeq: Record<string, number> = {};

  // Phase 5: pending removal timers for disconnected players, keyed by
  // playerId, during their reconnection grace period in an in-progress match.
  pendingRemovals: Record<string, ReturnType<typeof setTimeout>> = {};

  constructor(id: string) {
    this.id = id;
  }

  get playerCount() {
    return Object.keys(this.gameState.players).length;
  }

  // Call after any full GameState snapshot is emitted (join/game_started/new_round/disconnect)
  // so the next delta diffs against a clean baseline instead of stale pre-snapshot values.
  resetBroadcastBaseline() {
    this.lastBroadcastPlayers = {};
    this.lastBroadcastBulletIds = new Set();
    this.lastBroadcastAt = 0;
  }

  tick() {
    const now = Date.now();
    const dt = (now - this.lastTick) / 1000;
    this.lastTick = now;

    if (this.gameState.status !== 'playing') return;

    const players = this.gameState.players;
    const alivePlayers = Object.values(players).filter(p => p.alive);

    // Update player positions
    for (const player of alivePlayers) {
      const input = this.inputs[player.id];
      if (!input) continue;

      player.x = Math.max(PLAYER_RADIUS, Math.min(ARENA_WIDTH - PLAYER_RADIUS,
        player.x + input.dx * PLAYER_SPEED * dt));
      player.y = Math.max(PLAYER_RADIUS, Math.min(ARENA_HEIGHT - PLAYER_RADIUS,
        player.y + input.dy * PLAYER_SPEED * dt));
      player.angle = input.angle;

      // Handle firing
      if (this.fireCooldowns[player.id] === undefined) this.fireCooldowns[player.id] = 0;
      this.fireCooldowns[player.id] -= dt;
      if (input.firing && this.fireCooldowns[player.id] <= 0) {
        this.fireCooldowns[player.id] = FIRE_COOLDOWN;
        const angle = input.angle;
        this.gameState.bullets.push({
          id: `b${this.bulletIdCounter++}`,
          ownerId: player.id,
          x: player.x + Math.cos(angle) * PLAYER_RADIUS,
          y: player.y + Math.sin(angle) * PLAYER_RADIUS,
          vx: Math.cos(angle) * BULLET_SPEED,
          vy: Math.sin(angle) * BULLET_SPEED,
          lifetime: BULLET_LIFETIME,
        });
      }
    }

    // Update bullets
    const bulletsToRemove = new Set<string>();
    for (const bullet of this.gameState.bullets) {
      bullet.x += bullet.vx * dt;
      bullet.y += bullet.vy * dt;
      bullet.lifetime -= dt;

      if (
        bullet.lifetime <= 0 ||
        bullet.x < 0 || bullet.x > ARENA_WIDTH ||
        bullet.y < 0 || bullet.y > ARENA_HEIGHT
      ) {
        bulletsToRemove.add(bullet.id);
        continue;
      }

      // Collision detection
      for (const player of alivePlayers) {
        if (player.id === bullet.ownerId) continue;
        if (dist(bullet.x, bullet.y, player.x, player.y) < PLAYER_RADIUS + BULLET_RADIUS) {
          bulletsToRemove.add(bullet.id);
          player.lives -= 1;
          if (player.lives <= 0) {
            player.alive = false;
            const shooter = players[bullet.ownerId];
            if (shooter) shooter.kills += 1;
            io.to(this.id).emit('player_died', { playerId: player.id, killerId: bullet.ownerId });
          }
          break;
        }
      }
    }

    this.gameState.bullets = this.gameState.bullets.filter(b => !bulletsToRemove.has(b.id));

    // Check round end
    const stillAlive = Object.values(players).filter(p => p.alive);
    if (stillAlive.length <= 1 && alivePlayers.length > 1) {
      this.gameState.status = 'round_end';
      const winner = stillAlive[0];
      if (winner) {
        winner.wins += 1;
        this.gameState.winnerId = winner.id;
      }
      io.to(this.id).emit('round_end', { gameState: this.gameState });
      return;
    }

    if (now - this.lastBroadcastAt >= 1000 / NETWORK_TICK_RATE) {
      this.lastBroadcastAt = now;
      this.broadcastDelta();
      this.broadcastAcks();
    }
  }

  // Tells each player which of their own inputs is now reflected in the
  // position just broadcast, so their client can discard acknowledged
  // buffered inputs and reconcile. Sent as its own per-socket event (socket.io
  // rooms every socket into a room named after its own id) instead of a field
  // on PlayerDelta, since only the owning client cares about their own ack —
  // broadcasting it to everyone would bloat the room-wide delta payload.
  private broadcastAcks() {
    for (const playerId of Object.keys(this.gameState.players)) {
      const seq = this.lastProcessedSeq[playerId];
      if (seq !== undefined) {
        io.to(playerId).emit('input_ack', { seq });
      }
    }
  }

  private broadcastDelta() {
    const playersDelta: Record<string, PlayerDelta> = {};

    for (const player of Object.values(this.gameState.players)) {
      const prev = this.lastBroadcastPlayers[player.id];
      const x = Math.round(player.x);
      const y = Math.round(player.y);
      const changed: PlayerDelta = {};

      if (!prev || prev.x !== x) changed.x = x;
      if (!prev || prev.y !== y) changed.y = y;
      if (!prev || prev.angle !== player.angle) changed.angle = player.angle;
      if (!prev || prev.lives !== player.lives) changed.lives = player.lives;
      if (!prev || prev.alive !== player.alive) changed.alive = player.alive;
      if (!prev || prev.kills !== player.kills) changed.kills = player.kills;
      if (!prev || prev.wins !== player.wins) changed.wins = player.wins;

      if (Object.keys(changed).length > 0) {
        playersDelta[player.id] = changed;
      }
      this.lastBroadcastPlayers[player.id] = {
        x, y, angle: player.angle, lives: player.lives, alive: player.alive, kills: player.kills, wins: player.wins,
      };
    }
    for (const id of Object.keys(this.lastBroadcastPlayers)) {
      if (!this.gameState.players[id]) delete this.lastBroadcastPlayers[id];
    }

    const currentBulletIds = new Set(this.gameState.bullets.map(b => b.id));
    const bulletsSpawned: BulletState[] = this.gameState.bullets
      .filter(b => !this.lastBroadcastBulletIds.has(b.id))
      .map(b => ({ ...b, x: Math.round(b.x), y: Math.round(b.y) }));
    const bulletsRemoved = [...this.lastBroadcastBulletIds].filter(id => !currentBulletIds.has(id));
    this.lastBroadcastBulletIds = currentBulletIds;

    if (Object.keys(playersDelta).length === 0 && bulletsSpawned.length === 0 && bulletsRemoved.length === 0) {
      return;
    }

    io.to(this.id).emit('state_delta', { players: playersDelta, bulletsSpawned, bulletsRemoved });
  }
}

const rooms = new Map<string, GameRoom>();

function getOrCreateRoom(roomId: string): GameRoom {
  let room = rooms.get(roomId);
  if (!room) {
    room = new GameRoom(roomId);
    rooms.set(roomId, room);
  }
  return room;
}

function generateRoomCode(): string {
  let code: string;
  do {
    code = Array.from({ length: 4 }, () => ROOM_CODE_CHARS[Math.floor(Math.random() * ROOM_CODE_CHARS.length)]).join('');
  } while (rooms.has(code));
  return code;
}

// Fully removes a player from a room (after the reconnect grace period
// expires, or immediately for a lobby disconnect/genuine leave), reaping the
// room itself if that was the last player.
function removePlayer(room: GameRoom, roomId: string, playerId: string) {
  const timer = room.pendingRemovals[playerId];
  if (timer) {
    clearTimeout(timer);
    delete room.pendingRemovals[playerId];
  }
  delete room.gameState.players[playerId];
  delete room.inputs[playerId];
  delete room.fireCooldowns[playerId];
  delete room.lastProcessedSeq[playerId];

  if (room.playerCount === 0) {
    rooms.delete(roomId);
    console.log(`[*] Room ${roomId} empty — removed`);
    return;
  }

  room.resetBroadcastBaseline();
  io.to(roomId).emit('game_state', room.gameState);
}

// Phase 6: orchestrator/load-balancer health check. Reports 503 while
// draining so a deploy stops routing new traffic here before it exits.
app.get('/health', (req, res) => {
  const players = [...rooms.values()].reduce((sum, r) => sum + r.playerCount, 0);
  res.status(draining ? 503 : 200).json({
    status: draining ? 'draining' : 'ok',
    rooms: rooms.size,
    players,
    uptimeSeconds: Math.round(process.uptime()),
  });
});

app.post('/rooms', (req, res) => {
  if (draining) {
    res.status(503).json({ error: 'server_draining' });
    return;
  }
  const code = generateRoomCode();
  getOrCreateRoom(code);

  // No "disconnect" event fires if nobody ever joins, so reap it on a timer.
  setTimeout(() => {
    const room = rooms.get(code);
    if (room && room.playerCount === 0) {
      rooms.delete(code);
      console.log(`[*] Room ${code} reaped — nobody joined within ${EMPTY_ROOM_TIMEOUT_MS}ms`);
    }
  }, EMPTY_ROOM_TIMEOUT_MS);

  res.json({ code });
});

app.get('/rooms/:code', (req, res) => {
  const room = rooms.get(req.params.code.toUpperCase());
  if (!room) {
    res.json({ exists: false, playerCount: 0 });
    return;
  }
  res.json({ exists: true, playerCount: room.playerCount });
});

io.on('connection', (socket) => {
  console.log('Client connected:', socket.id);

  socket.on('join', (info: { nickname: string; color: string; roomId?: string; playerId: string }) => {
    const roomId = info.roomId || DEFAULT_ROOM_ID;
    const room = getOrCreateRoom(roomId);
    const playerId = info.playerId;

    // Phase 5: a matching persistent playerId already in this room's state
    // means this is a reconnect (grace-period rejoin, or socket.io's own
    // automatic reconnection after a network drop) — resume in place rather
    // than treating them as a brand-new player.
    const existing = room.gameState.players[playerId];

    if (!existing && room.playerCount >= MAX_PLAYERS) {
      socket.emit('join_rejected', { reason: 'room_full' });
      return;
    }

    socket.join(roomId);
    socket.join(playerId); // per-player room, used to target input_ack at just this client
    socket.data.roomId = roomId;
    socket.data.playerId = playerId;

    const pendingTimer = room.pendingRemovals[playerId];
    if (pendingTimer) {
      clearTimeout(pendingTimer);
      delete room.pendingRemovals[playerId];
    }

    if (existing) {
      // Reconnect: keep lives/kills/wins/position, just update identity
      // fields and unfreeze their input.
      existing.nickname = info.nickname;
      existing.color = info.color;
      room.inputs[playerId] = { dx: 0, dy: 0, angle: existing.angle, firing: false, seq: room.lastProcessedSeq[playerId] ?? 0 };
    } else {
      const spawnIndex = room.playerCount;
      const spawn = getSpawnPosition(spawnIndex);
      room.gameState.players[playerId] = {
        id: playerId,
        nickname: info.nickname,
        color: info.color,
        x: spawn.x,
        y: spawn.y,
        angle: 0,
        lives: 3,
        kills: 0,
        wins: 0,
        alive: true,
      };
      room.inputs[playerId] = { dx: 0, dy: 0, angle: 0, firing: false, seq: 0 };
    }

    room.resetBroadcastBaseline();
    io.to(roomId).emit('game_state', room.gameState);
  });

  socket.on('input', (input: InputState) => {
    const roomId = socket.data.roomId as string | undefined;
    const playerId = socket.data.playerId as string | undefined;
    if (!roomId || !playerId) return;
    const room = rooms.get(roomId);
    if (!room) return;
    if (input.seq <= (room.lastProcessedSeq[playerId] ?? -1)) return; // stale/duplicate, ignore
    room.lastProcessedSeq[playerId] = input.seq;
    room.inputs[playerId] = input;
  });

  socket.on('start_game', () => {
    const roomId = socket.data.roomId as string | undefined;
    if (!roomId) return;
    const room = rooms.get(roomId);
    if (!room) return;

    if (room.gameState.status === 'lobby') {
      room.gameState.status = 'playing';
      room.lastTick = Date.now();
      room.resetBroadcastBaseline();
      io.to(roomId).emit('game_started', { gameState: room.gameState });
    }
  });

  socket.on('new_round', () => {
    const roomId = socket.data.roomId as string | undefined;
    if (!roomId) return;
    const room = rooms.get(roomId);
    if (!room) return;

    // Reset for new round
    room.gameState.status = 'playing';
    room.gameState.round += 1;
    room.gameState.winnerId = undefined;
    let i = 0;
    for (const player of Object.values(room.gameState.players)) {
      const spawn = getSpawnPosition(i++);
      player.x = spawn.x;
      player.y = spawn.y;
      player.lives = 3;
      player.alive = true;
      player.angle = 0;
    }
    room.gameState.bullets = [];
    room.lastTick = Date.now();
    room.resetBroadcastBaseline();
    io.to(roomId).emit('game_state', room.gameState);
  });

  socket.on('disconnect', () => {
    console.log('Client disconnected:', socket.id);
    const roomId = socket.data.roomId as string | undefined;
    const playerId = socket.data.playerId as string | undefined;
    if (!roomId || !playerId) return;
    const room = rooms.get(roomId);
    if (!room) return;

    const inProgress = room.gameState.status === 'playing' || room.gameState.status === 'round_end';
    if (!inProgress) {
      // Nothing mid-match to preserve — remove immediately, same as before.
      removePlayer(room, roomId, playerId);
      return;
    }

    // Phase 5: grace period — freeze the player in place instead of
    // removing them, so a reconnect within the window resumes their
    // lives/kills instead of appearing as a new player.
    const player = room.gameState.players[playerId];
    if (player) {
      room.inputs[playerId] = { dx: 0, dy: 0, angle: player.angle, firing: false, seq: room.lastProcessedSeq[playerId] ?? 0 };
    }
    room.pendingRemovals[playerId] = setTimeout(() => {
      delete room.pendingRemovals[playerId];
      removePlayer(room, roomId, playerId);
    }, RECONNECT_GRACE_MS);
  });

  // App Store readiness: minimal abuse-reporting path (Apple Guideline 1.2
  // expects live user-to-user interaction to have a way to report abuse).
  // Logged to a file for the operator to review — no moderation dashboard,
  // this is intentionally the smallest thing that satisfies the requirement.
  socket.on('report_player', (data: { reportedPlayerId: string; reason?: string }) => {
    const roomId = socket.data.roomId as string | undefined;
    const reporterId = socket.data.playerId as string | undefined;
    if (!reporterId || !data?.reportedPlayerId) return;
    const entry = {
      time: new Date().toISOString(),
      roomId: roomId ?? null,
      reporterId,
      reportedPlayerId: data.reportedPlayerId,
      reason: data.reason ?? null,
    };
    fs.appendFile(REPORTS_LOG_PATH, JSON.stringify(entry) + '\n', (err) => {
      if (err) console.error('[!] Failed to write report:', err);
    });
    console.log('[report]', entry);
  });
});

// Single shared tick loop; each room tracks its own lastTick so dt stays
// correct regardless of when the room was created or last had players.
setInterval(() => {
  for (const room of rooms.values()) {
    room.tick();
  }
}, 1000 / GAME_TICK_RATE);

export function startServer() {
  return new Promise<void>((resolve, reject) => {
    httpServer.listen(SERVER_PORT, () => {
      console.log(`NEON BLITZ server running on port ${SERVER_PORT}`);
      resolve();
    });
    httpServer.on('error', reject);
  });
}

// Phase 6: graceful drain — deploys (docker stop / orchestrator rollout)
// send SIGTERM. Stop admitting new rooms (see /health and POST /rooms
// above) and wait for in-progress matches to finish naturally instead of
// killing them mid-round, capped at DRAIN_TIMEOUT_MS so an abandoned or
// stuck match can't block a deploy forever.
function gracefulShutdown(signal: string) {
  if (draining) return;
  draining = true;

  const inProgressCount = () =>
    [...rooms.values()].filter(r => r.gameState.status === 'playing' || r.gameState.status === 'round_end').length;

  console.log(`[*] ${signal} received — draining (${inProgressCount()} in-progress match(es))...`);

  const finish = () => {
    console.log('[*] Shutdown complete.');
    httpServer.close(() => process.exit(0));
    // In case some socket keeps the server from closing promptly.
    setTimeout(() => process.exit(0), 5000).unref();
  };

  const poll = setInterval(() => {
    if (inProgressCount() === 0) {
      clearInterval(poll);
      clearTimeout(hardCap);
      finish();
    }
  }, 1000);

  const hardCap = setTimeout(() => {
    clearInterval(poll);
    console.log('[*] Drain timeout reached with matches still in progress — forcing shutdown.');
    finish();
  }, DRAIN_TIMEOUT_MS);
}

process.on('SIGTERM', () => gracefulShutdown('SIGTERM'));
process.on('SIGINT', () => gracefulShutdown('SIGINT'));

export { io };
