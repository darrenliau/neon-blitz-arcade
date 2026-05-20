import { BulletState } from '../../network/types';

export interface BulletEntity extends BulletState {
  type: 'bullet';
}

export function createBullet(state: BulletState): BulletEntity {
  return { ...state, type: 'bullet' };
}
