import { io, Socket } from 'socket.io-client';
import { GameState, InputState } from './types';

let socket: Socket | null = null;
let lastInputTime = 0;
let inputSeq = 0;
const INPUT_THROTTLE_MS = 1000 / 60; // 60/sec max

export function connectToServer(
  ip: string,
  port: number,
  onState: (state: GameState) => void,
  onRoundEnd: (data: { gameState: GameState }) => void,
  onStarted: (data: { gameState: GameState }) => void,
  onPlayerDied: (data: { playerId: string; killerId: string }) => void,
): Promise<Socket> {
  return new Promise((resolve, reject) => {
    if (socket) {
      socket.disconnect();
    }

    socket = io(`http://${ip}:${port}`, {
      transports: ['websocket'],   // polling breaks in React Native
      forceNew: true,
      reconnection: true,
      reconnectionAttempts: 10,
      reconnectionDelay: 1000,
      timeout: 10000,
    });

    socket.on('connect', () => {
      console.log('Connected to server');
      resolve(socket!);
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

export function joinGame(nickname: string, color: string, roomId?: string) {
  socket?.emit('join', { nickname, color, roomId });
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

export function disconnectFromServer() {
  socket?.disconnect();
  socket = null;
}

export function getSocket() {
  return socket;
}
