import http from 'http';
import { Server } from 'socket.io';
import {
  ARENA_WIDTH, ARENA_HEIGHT, PLAYER_SPEED, BULLET_SPEED,
  PLAYER_RADIUS, BULLET_RADIUS, BULLET_LIFETIME, FIRE_COOLDOWN,
  SERVER_PORT, SPAWN_POSITIONS, GAME_TICK_RATE,
} from '../game/constants';
import { GameState, PlayerState, BulletState, InputState } from './types';

const httpServer = http.createServer();
const io = new Server(httpServer, { cors: { origin: '*' } });

let gameState: GameState = {
  players: {},
  bullets: [],
  status: 'lobby',
  round: 1,
};

const inputs: Record<string, InputState> = {};
const fireCooldowns: Record<string, number> = {};
let bulletIdCounter = 0;
let lastTick = Date.now();

function getSpawnPosition(index: number) {
  return SPAWN_POSITIONS[index % SPAWN_POSITIONS.length];
}

function dist(ax: number, ay: number, bx: number, by: number) {
  return Math.sqrt((ax - bx) ** 2 + (ay - by) ** 2);
}

function gameTick() {
  const now = Date.now();
  const dt = (now - lastTick) / 1000;
  lastTick = now;

  if (gameState.status !== 'playing') return;

  const players = gameState.players;
  const alivePlayers = Object.values(players).filter(p => p.alive);

  // Update player positions
  for (const player of alivePlayers) {
    const input = inputs[player.id];
    if (!input) continue;

    player.x = Math.max(PLAYER_RADIUS, Math.min(ARENA_WIDTH - PLAYER_RADIUS,
      player.x + input.dx * PLAYER_SPEED * dt));
    player.y = Math.max(PLAYER_RADIUS, Math.min(ARENA_HEIGHT - PLAYER_RADIUS,
      player.y + input.dy * PLAYER_SPEED * dt));
    player.angle = input.angle;

    // Handle firing
    if (fireCooldowns[player.id] === undefined) fireCooldowns[player.id] = 0;
    fireCooldowns[player.id] -= dt;
    if (input.firing && fireCooldowns[player.id] <= 0) {
      fireCooldowns[player.id] = FIRE_COOLDOWN;
      const angle = input.angle;
      gameState.bullets.push({
        id: `b${bulletIdCounter++}`,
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
  for (const bullet of gameState.bullets) {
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
          io.emit('player_died', { playerId: player.id, killerId: bullet.ownerId });
        }
        break;
      }
    }
  }

  gameState.bullets = gameState.bullets.filter(b => !bulletsToRemove.has(b.id));

  // Check round end
  const stillAlive = Object.values(players).filter(p => p.alive);
  if (stillAlive.length <= 1 && alivePlayers.length > 1) {
    gameState.status = 'round_end';
    const winner = stillAlive[0];
    if (winner) {
      winner.wins += 1;
      gameState.winnerId = winner.id;
    }
    io.emit('round_end', { gameState });
  }

  io.emit('game_state', gameState);
}

io.on('connection', (socket) => {
  console.log('Client connected:', socket.id);

  socket.on('join', (info: { nickname: string; color: string }) => {
    const spawnIndex = Object.keys(gameState.players).length;
    const spawn = getSpawnPosition(spawnIndex);
    gameState.players[socket.id] = {
      id: socket.id,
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
    inputs[socket.id] = { dx: 0, dy: 0, angle: 0, firing: false };
    io.emit('game_state', gameState);
  });

  socket.on('input', (input: InputState) => {
    inputs[socket.id] = input;
  });

  socket.on('start_game', () => {
    if (gameState.status === 'lobby') {
      gameState.status = 'playing';
      lastTick = Date.now();
      io.emit('game_started', { gameState });
    }
  });

  socket.on('new_round', () => {
    // Reset for new round
    gameState.status = 'playing';
    gameState.round += 1;
    gameState.winnerId = undefined;
    let i = 0;
    for (const player of Object.values(gameState.players)) {
      const spawn = getSpawnPosition(i++);
      player.x = spawn.x;
      player.y = spawn.y;
      player.lives = 3;
      player.alive = true;
      player.angle = 0;
    }
    gameState.bullets = [];
    lastTick = Date.now();
    io.emit('game_state', gameState);
  });

  socket.on('disconnect', () => {
    console.log('Client disconnected:', socket.id);
    delete gameState.players[socket.id];
    delete inputs[socket.id];
    delete fireCooldowns[socket.id];
    // Reset to lobby if everyone left so the next session starts fresh
    if (Object.keys(gameState.players).length === 0) {
      gameState = { players: {}, bullets: [], status: 'lobby', round: 1 };
      console.log('[*] All players left — server reset to lobby');
    }
    io.emit('game_state', gameState);
  });
});

setInterval(gameTick, 1000 / GAME_TICK_RATE);

export function startServer() {
  return new Promise<void>((resolve, reject) => {
    httpServer.listen(SERVER_PORT, () => {
      console.log(`NEON BLITZ server running on port ${SERVER_PORT}`);
      resolve();
    });
    httpServer.on('error', reject);
  });
}

export { io };
