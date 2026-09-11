export interface PlayerState {
  id: string;
  nickname: string;
  color: string;
  x: number;
  y: number;
  angle: number;
  lives: number;
  kills: number;
  wins: number;
  alive: boolean;
}

export interface BulletState {
  id: string;
  ownerId: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  lifetime: number;
}

export interface GameState {
  players: Record<string, PlayerState>;
  bullets: BulletState[];
  status: 'lobby' | 'playing' | 'round_end' | 'game_over';
  round: number;
  winnerId?: string;
  overallWinnerId?: string;
}

export interface InputState {
  dx: number;
  dy: number;
  angle: number;
  firing: boolean;
  seq: number;
}

// Fields diffed against the last broadcast, keyed by player id.
export type PlayerDelta = Partial<Pick<PlayerState, 'x' | 'y' | 'angle' | 'lives' | 'alive' | 'kills' | 'wins'>>;

export interface StateDelta {
  players: Record<string, PlayerDelta>;
  bulletsSpawned: BulletState[];
  bulletsRemoved: string[];
}
