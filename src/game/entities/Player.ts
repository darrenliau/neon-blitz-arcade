import { PlayerState } from '../../network/types';

export interface PlayerEntity extends PlayerState {
  type: 'player';
}

export function createPlayer(state: PlayerState): PlayerEntity {
  return { ...state, type: 'player' };
}
