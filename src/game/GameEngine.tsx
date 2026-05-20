import React, { useEffect, useRef, useState } from 'react';
import { View, StyleSheet, Dimensions, Text } from 'react-native';
import { GameState } from '../network/types';
import { sendInput } from '../network/client';
import PlayerShip from '../components/PlayerShip';
import BulletSprite from '../components/BulletSprite';
import Joystick from '../components/Joystick';
import FireButton from '../components/FireButton';
import { ARENA_WIDTH, ARENA_HEIGHT } from './constants';
import { COLORS } from '../theme/colors';

interface GameEngineProps {
  gameState: GameState;
  currentPlayerId: string;
}

const { width: SCREEN_WIDTH, height: SCREEN_HEIGHT } = Dimensions.get('window');
const SCALE_X = SCREEN_WIDTH / ARENA_WIDTH;
const SCALE_Y = (SCREEN_HEIGHT * 0.75) / ARENA_HEIGHT;

export default function GameEngineComponent({ gameState, currentPlayerId }: GameEngineProps) {
  const inputRef = useRef({ dx: 0, dy: 0, angle: 0, firing: false });
  const [_isFiring, setIsFiring] = useState(false);

  useEffect(() => {
    const interval = setInterval(() => {
      sendInput(inputRef.current);
    }, 50);
    return () => clearInterval(interval);
  }, []);

  const handleMove = (dx: number, dy: number, angle: number) => {
    inputRef.current.dx = dx;
    inputRef.current.dy = dy;
    if (dx !== 0 || dy !== 0) {
      inputRef.current.angle = angle;
    }
  };

  const handleRelease = () => {
    inputRef.current.dx = 0;
    inputRef.current.dy = 0;
  };

  const handleFireStart = () => {
    inputRef.current.firing = true;
    setIsFiring(true);
  };

  const handleFireEnd = () => {
    inputRef.current.firing = false;
    setIsFiring(false);
  };

  const alivePlayers = Object.values(gameState.players).filter(p => p.alive).length;

  return (
    <View style={styles.container}>
      <View style={styles.arena}>
        {Array.from({ length: 8 }).map((_, i) => (
          <View key={`h${i}`} style={[styles.gridLine, { top: (i / 8) * SCREEN_HEIGHT * 0.75, width: '100%', height: 1 }]} />
        ))}
        {Array.from({ length: 5 }).map((_, i) => (
          <View key={`v${i}`} style={[styles.gridLine, { left: (i / 5) * SCREEN_WIDTH, height: '100%', width: 1 }]} />
        ))}

        {gameState.bullets.map(bullet => {
          const owner = gameState.players[bullet.ownerId];
          const color = owner?.color ?? '#FFFFFF';
          return (
            <BulletSprite
              key={bullet.id}
              bullet={{ ...bullet, x: bullet.x * SCALE_X, y: bullet.y * SCALE_Y }}
              color={color}
            />
          );
        })}

        {Object.values(gameState.players).filter(p => p.alive).map(player => (
          <PlayerShip
            key={player.id}
            player={{ ...player, x: player.x * SCALE_X, y: player.y * SCALE_Y }}
          />
        ))}
      </View>

      <View style={styles.hud}>
        <Text style={styles.hudText}>ROUND {gameState.round}</Text>
        <Text style={styles.hudText}>ALIVE: {alivePlayers}</Text>
      </View>

      <View style={styles.controls}>
        <Joystick onMove={handleMove} onRelease={handleRelease} />
        <FireButton onPressIn={handleFireStart} onPressOut={handleFireEnd} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.background,
  },
  arena: {
    width: SCREEN_WIDTH,
    height: SCREEN_HEIGHT * 0.75,
    backgroundColor: '#050510',
    overflow: 'hidden',
    borderBottomWidth: 2,
    borderBottomColor: '#00FFFF33',
    position: 'relative',
  },
  gridLine: {
    position: 'absolute',
    backgroundColor: '#00FFFF08',
  },
  hud: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingVertical: 8,
    backgroundColor: COLORS.border,
  },
  hudText: {
    color: '#00FFFF',
    fontWeight: 'bold',
    letterSpacing: 2,
    textShadowColor: '#00FFFF',
    textShadowOffset: { width: 0, height: 0 },
    textShadowRadius: 6,
  },
  controls: {
    flex: 1,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 30,
    backgroundColor: COLORS.background,
  },
});
