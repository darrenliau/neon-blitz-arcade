import { io, Socket } from 'socket.io-client';
import { GameState, InputState } from './types';

let socket: Socket | null = null;
let lastInputTime = 0;
let inputSeq = 0;
const INPUT_THROTTLE_MS = 1000 / 60; // 60/sec max

interface JoinInfo { nickname: string; color: string; roomId?: string; playerId: string }
let lastJoinInfo: JoinInfo | null = null;

export function connectToServer(
  ip: string,
  port: number,
  onState: (state: GameState) => void,
  onRoundEnd: (data: { gameState: GameState }) => void,
  onStarted: (data: { gameState: GameState }) => void,
  onPlayerDied: (data: { playerId: string; killerId: string }) => void,
  secure: boolean = false, // true selects https:// (socket.io then negotiates wss); LAN/phone hosts have no TLS cert, so they stay plain http
): Promise<Socket> {
  return new Promise((resolve, reject) => {
    if (socket) {
      socket.disconnect();
    }

    const scheme = secure ? 'https' : 'http';
    socket = io(`${scheme}://${ip}:${port}`, {
      transports: ['websocket'],   // polling breaks in React Native
      forceNew: true,
      reconnection: true,
      reconnectionAttempts: 10,
      reconnectionDelay: 1000,
      timeout: 10000,
    });

    let resolved = false;
    socket.on('connect', () => {
      console.log('Connected to server');
      // Automatic rejoin: covers socket.io's own reconnection after a
      // transient network drop, so a dropped mid-match player resumes
      // instead of sitting connected but absent from any room (Phase 5).
      if (lastJoinInfo) socket!.emit('join', lastJoinInfo);
      if (!resolved) {
        resolved = true;
        resolve(socket!);
      }
    });

    socket.on('connect_error', (err) => {
      console.error('Connection error:', err);
      reject(err);
    });

    socket.on('game_state', onState);
    socket.on('round_end', onRoundEnd);
    socket.on('game_started', onStarted);
    socket.on('player_died', onPlayerDied);
    socket.on('join_rejected', (data: { reason: string }) => {
      console.warn('Join rejected:', data.reason);
    });
  });
}

export function joinGame(nickname: string, color: string, playerId: string, roomId?: string) {
  lastJoinInfo = { nickname, color, roomId, playerId };
  socket?.emit('join', lastJoinInfo);
}

// The persistent per-device id passed to the most recent joinGame() call,
// i.e. this client's own key into GameState.players (Phase 5) — distinct
// from the ephemeral socket.id, which changes on every reconnect.
export function getMyPlayerId(): string | null {
  return lastJoinInfo?.playerId ?? null;
}

// Returns the sequence number assigned to this input (for client-side
// prediction bookkeeping), or null if the call was throttled and nothing
// was actually sent.
export function sendInput(input: Omit<InputState, 'seq'>): number | null {
  const now = Date.now();
  if (now - lastInputTime < INPUT_THROTTLE_MS) return null;
  lastInputTime = now;
  const seq = ++inputSeq;
  socket?.emit('input', { ...input, seq });
  return seq;
}

export function startGame() {
  socket?.emit('start_game');
}

export function requestNewRound() {
  socket?.emit('new_round');
}

// App Store readiness: reports another player's persistent id to the server
// operator (logged server-side, see server.ts) — the minimal abuse-reporting
// path expected for apps with live user-to-user interaction.
export function reportPlayer(reportedPlayerId: string, reason?: string) {
  socket?.emit('report_player', { reportedPlayerId, reason });
}

export function disconnectFromServer() {
  socket?.disconnect();
  socket = null;
  lastJoinInfo = null;
}

export function getSocket() {
  return socket;
}
