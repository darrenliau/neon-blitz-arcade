import React from 'react';
import { View, StyleSheet } from 'react-native';
import { BulletState } from '../network/types';
import { BULLET_RADIUS } from '../game/constants';

interface Props {
  bullet: BulletState;
  color: string;
}

export default function BulletSprite({ bullet, color }: Props) {
  const size = BULLET_RADIUS * 2;
  return (
    <View
      style={[
        styles.bullet,
        {
          left: bullet.x - BULLET_RADIUS,
          top: bullet.y - BULLET_RADIUS,
          width: size,
          height: size,
          borderRadius: BULLET_RADIUS,
          backgroundColor: color,
          shadowColor: color,
        },
      ]}
    />
  );
}

const styles = StyleSheet.create({
  bullet: {
    position: 'absolute',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 1,
    shadowRadius: 6,
  },
});
