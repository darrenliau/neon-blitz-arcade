import React from 'react';
import { View, StyleSheet } from 'react-native';
import { PlayerState } from '../network/types';
import { PLAYER_RADIUS } from '../game/constants';

interface Props {
  player: PlayerState;
}

export default function PlayerShip({ player }: Props) {
  const size = PLAYER_RADIUS * 2;
  return (
    <View
      style={[
        styles.ship,
        {
          left: player.x - PLAYER_RADIUS,
          top: player.y - PLAYER_RADIUS,
          width: size,
          height: size,
          borderRadius: PLAYER_RADIUS,
          borderColor: player.color,
          shadowColor: player.color,
          transform: [{ rotate: `${player.angle}rad` }],
        },
      ]}
    />
  );
}

const styles = StyleSheet.create({
  ship: {
    position: 'absolute',
    backgroundColor: 'rgba(0,0,0,0.6)',
    borderWidth: 2,
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 1,
    shadowRadius: 8,
  },
});
