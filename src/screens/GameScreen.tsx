import React, { useState, useEffect, useRef, useCallback } from 'react';
import { View, StyleSheet, Dimensions } from 'react-native';
import { useNavigation, useRoute, RouteProp } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { GameState } from '../network/types';
import { getSocket, sendInput } from '../network/client';
import PlayerShip from '../components/PlayerShip';
import BulletSprite from '../components/BulletSprite';
import Joystick from '../components/Joystick';
import FireButton from '../components/FireButton';
import NeonText from '../components/NeonText';
import { RootStackParamList } from '../navigation/AppNavigator';

type NavProp = NativeStackNavigationProp<RootStackParamList, 'Game'>;
type RoutePropType = RouteProp<RootStackParamList, 'Game'>;

const { width: SCREEN_WIDTH } = Dimensions.get('window');
const ARENA_DISPLAY_WIDTH = SCREEN_WIDTH;
const ARENA_DISPLAY_HEIGHT = SCREEN_WIDTH * (700 / 375);

export default function GameScreen() {
  const navigation = useNavigation<NavProp>();
  const route = useRoute<RoutePropType>();
  const { nickname, color } = route.params;
  const [gameState, setGameState] = useState<GameState | null>(null);
  const inputRef = useRef({ dx: 0, dy: 0, angle: 0, firing: false });

  useEffect(() => {
    const socket = getSocket();
    if (!socket) return;

    socket.on('game_state', (state: GameState) => setGameState(state));

    socket.on('round_end', (data: { gameState: GameState }) => {
      navigation.navigate('RoundEnd', {
        gameState: data.gameState,
        nickname,
        color,
      });
    });

    const inputInterval = setInterval(() => {
      sendInput(inputRef.current);
    }, 1000 / 60);

    return () => {
      socket.off('game_state');
      socket.off('round_end');
      clearInterval(inputInterval);
    };
  }, [navigation, nickname, color]);

  const handleMove = useCallback((dx: number, dy: number, angle: number) => {
    inputRef.current = { ...inputRef.current, dx, dy, angle };
  }, []);

  const handleRelease = useCallback(() => {
    inputRef.current = { ...inputRef.current, dx: 0, dy: 0 };
  }, []);

  const handleFireIn = useCallback(() => {
    inputRef.current = { ...inputRef.current, firing: true };
  }, []);

  const handleFireOut = useCallback(() => {
    inputRef.current = { ...inputRef.current, firing: false };
  }, []);

  const scaleX = ARENA_DISPLAY_WIDTH / 375;
  const scaleY = ARENA_DISPLAY_HEIGHT / 700;

  return (
    <View style={styles.container}>
      <View style={[styles.arena, { width: ARENA_DISPLAY_WIDTH, height: ARENA_DISPLAY_HEIGHT }]}>
        {gameState && Object.values(gameState.players)
          .filter(p => p.alive)
          .map(player => (
            <PlayerShip
              key={player.id}
              player={{
                ...player,
                x: player.x * scaleX,
                y: player.y * scaleY,
              }}
            />
          ))}
        {gameState && gameState.bullets.map(bullet => {
          const owner = gameState.players[bullet.ownerId];
          return (
            <BulletSprite
              key={bullet.id}
              bullet={{ ...bullet, x: bullet.x * scaleX, y: bullet.y * scaleY }}
              color={owner?.color ?? '#FFFFFF'}
            />
          );
        })}
      </View>
      <View style={styles.hud}>
        <NeonText size={12} color="#888">
          {gameState ? `ROUND ${gameState.round}` : ''}
        </NeonText>
      </View>
      <View style={styles.controls}>
        <Joystick onMove={handleMove} onRelease={handleRelease} />
        <FireButton onPressIn={handleFireIn} onPressOut={handleFireOut} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#0A0A0F', alignItems: 'center' },
  arena: { backgroundColor: '#0A0A0F', borderWidth: 1, borderColor: '#1A1A2E' },
  hud: { position: 'absolute', top: 10, alignSelf: 'center' },
  controls: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 32,
    paddingVertical: 16,
    width: '100%',
  },
});
