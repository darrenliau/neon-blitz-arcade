export interface ArenaEntity {
  type: 'arena';
  width: number;
  height: number;
}

export function createArena(width: number, height: number): ArenaEntity {
  return { type: 'arena', width, height };
}
