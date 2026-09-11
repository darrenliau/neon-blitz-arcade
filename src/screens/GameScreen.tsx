import React, { useState, useEffect, useRef, useCallback } from 'react';
import { View, StyleSheet, Dimensions } from 'react-native';
import { useNavigation, useRoute, RouteProp } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { GameState, StateDelta } from '../network/types';
import { getSocket, sendInput, getMyPlayerId } from '../network/client';
import { ARENA_WIDTH, ARENA_HEIGHT, PLAYER_SPEED, PLAYER_RADIUS, NETWORK_TICK_RATE } from '../game/constants';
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

// Fixed per-input dt for prediction replay, matching the input send cadence
// below — the client has no visibility into the server's actual per-tick dt,
// so this is an approximation good enough for cosmetic responsiveness (the
// server position always wins on reconciliation).
const INPUT_DT = 1 / 60;
const INTERP_INTERVAL_MS = 1000 / NETWORK_TICK_RATE;

function stepPosition(pos: { x: number; y: number }, input: { dx: number; dy: number }, dt: number) {
  return {
    x: Math.max(PLAYER_RADIUS, Math.min(ARENA_WIDTH - PLAYER_RADIUS, pos.x + input.dx * PLAYER_SPEED * dt)),
    y: Math.max(PLAYER_RADIUS, Math.min(ARENA_HEIGHT - PLAYER_RADIUS, pos.y + input.dy * PLAYER_SPEED * dt)),
  };
}

function lerp(a: number, b: number, t: number) {
  return a + (b - a) * t;
}

interface PendingInput { seq: number; dx: number; dy: number }
interface InterpSample { x: number; y: number; t: number }

export default function GameScreen() {
  const navigation = useNavigation<NavProp>();
  const route = useRoute<RoutePropType>();
  const { nickname, color, initialGameState, serverMode } = route.params;
  const isCentral = serverMode === 'central';
  const [gameState, setGameState] = useState<GameState | null>(initialGameState ?? null);
  const inputRef = useRef({ dx: 0, dy: 0, angle: 0, firing: false });

  // --- Phase 4: prediction/reconciliation (central mode only) ---
  // Seed the local player's own id and starting position from initialGameState
  // (passed via nav params, see LobbyScreen) rather than only from later
  // socket events — 'game_started' already fired and won't be redelivered to
  // this screen's listener, so without this the local ship would render at
  // (0,0) for the first broadcast interval after mounting.
  const localIdRef = useRef<string | null>(null);
  if (localIdRef.current === null) {
    // The persistent playerId (Phase 5), not socket.id — GameState.players
    // is now keyed by playerId so it survives a reconnect with a fresh socket.
    localIdRef.current = getMyPlayerId();
  }
  const initialLocalPos = (() => {
    if (!isCentral || !initialGameState || !localIdRef.current) return null;
    const lp = initialGameState.players[localIdRef.current];
    return lp ? { x: lp.x, y: lp.y } : null;
  })();

  const authoritativePosRef = useRef(initialLocalPos ?? { x: 0, y: 0 });
  const pendingInputsRef = useRef<PendingInput[]>([]);
  const [predictedPos, setPredictedPos] = useState<{ x: number; y: number } | null>(initialLocalPos);
  const otherPlayersInterpRef = useRef<Record<string, { prev: InterpSample; next: InterpSample }>>({});
  const [, setInterpTick] = useState(0);

  const recordOtherPlayerPosition = useCallback((id: string, x: number, y: number) => {
    const now = Date.now();
    const existing = otherPlayersInterpRef.current[id];
    const next = { x, y, t: now };
    otherPlayersInterpRef.current[id] = { prev: existing ? existing.next : next, next };
  }, []);

  const getInterpolatedPosition = useCallback((id: string): { x: number; y: number } | null => {
    const interp = otherPlayersInterpRef.current[id];
    if (!interp) return null;
    const alpha = Math.max(0, Math.min(1, (Date.now() - interp.next.t) / INTERP_INTERVAL_MS));
    return { x: lerp(interp.prev.x, interp.next.x, alpha), y: lerp(interp.prev.y, interp.next.y, alpha) };
  }, []);

  useEffect(() => {
    const socket = getSocket();
    if (!socket) return;

    // Full snapshots (join/new_round/disconnect) still replace state wholesale.
    socket.on('game_state', (state: GameState) => {
      setGameState(state);
      if (isCentral) {
        // A full resync is a legitimate discontinuity — reset prediction and
        // interpolation state rather than smoothing across it.
        otherPlayersInterpRef.current = {};
        pendingInputsRef.current = [];
        const localId = localIdRef.current;
        const lp = localId ? state.players[localId] : undefined;
        if (lp) {
          authoritativePosRef.current = { x: lp.x, y: lp.y };
          setPredictedPos({ x: lp.x, y: lp.y });
        }
      }
    });

    // Hot path while playing: merge the incremental delta into local state
    // instead of replacing it, since the server no longer broadcasts full
    // state every tick.
    socket.on('state_delta', (delta: StateDelta) => {
      setGameState(prev => {
        if (!prev) return prev;

        const players = { ...prev.players };
        for (const [id, change] of Object.entries(delta.players)) {
          const existing = players[id];
          if (!existing) continue;
          players[id] = { ...existing, ...change };

          if (isCentral && id !== localIdRef.current && (change.x !== undefined || change.y !== undefined)) {
            recordOtherPlayerPosition(id, players[id].x, players[id].y);
          }
        }

        let bullets = prev.bullets;
        if (delta.bulletsRemoved.length > 0) {
          const removed = new Set(delta.bulletsRemoved);
          bullets = bullets.filter(b => !removed.has(b.id));
        }
        if (delta.bulletsSpawned.length > 0) {
          bullets = [...bullets, ...delta.bulletsSpawned];
        }

        const merged = { ...prev, players, bullets };

        // Stash the local player's latest authoritative position synchronously
        // (refs aren't subject to React's async state batching) so input_ack,
        // which arrives independently, always reconciles against fresh data.
        const localId = localIdRef.current;
        if (isCentral && localId && merged.players[localId]) {
          authoritativePosRef.current = { x: merged.players[localId].x, y: merged.players[localId].y };
        }

        return merged;
      });
    });

    // Reconciliation: snap to the server-acknowledged position, discard
    // acknowledged buffered inputs, then replay whatever's left on top.
    socket.on('input_ack', (data: { seq: number }) => {
      if (!isCentral) return;
      pendingInputsRef.current = pendingInputsRef.current.filter(i => i.seq > data.seq);
      let pos = { ...authoritativePosRef.current };
      for (const input of pendingInputsRef.current) {
        pos = stepPosition(pos, input, INPUT_DT);
      }
      setPredictedPos(pos);
    });

    socket.on('round_end', (data: { gameState: GameState }) => {
      navigation.navigate('RoundEnd', {
        gameState: data.gameState,
        nickname,
        color,
        serverMode,
      });
    });

    const inputInterval = setInterval(() => {
      const cmd = inputRef.current;
      const seq = sendInput(cmd);
      if (isCentral && seq !== null) {
        pendingInputsRef.current.push({ seq, dx: cmd.dx, dy: cmd.dy });
        setPredictedPos(prev => stepPosition(prev ?? authoritativePosRef.current, cmd, INPUT_DT));
      }
    }, 1000 / 60);

    return () => {
      socket.off('game_state');
      socket.off('state_delta');
      socket.off('input_ack');
      socket.off('round_end');
      clearInterval(inputInterval);
    };
  }, [navigation, nickname, color, serverMode, isCentral, recordOtherPlayerPosition]);

  // Drives re-renders for other-player interpolation between sparse network
  // updates; only needed in central mode.
  useEffect(() => {
    if (!isCentral) return;
    const anim = setInterval(() => setInterpTick(t => t + 1), 1000 / 60);
    return () => clearInterval(anim);
  }, [isCentral]);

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
          .map(player => {
            let renderX = player.x;
            let renderY = player.y;
            let renderAngle = player.angle;

            if (isCentral) {
              if (player.id === localIdRef.current) {
                if (predictedPos) {
                  renderX = predictedPos.x;
                  renderY = predictedPos.y;
                }
                renderAngle = inputRef.current.angle;
              } else {
                const interp = getInterpolatedPosition(player.id);
                if (interp) {
                  renderX = interp.x;
                  renderY = interp.y;
                }
              }
            }

            return (
              <PlayerShip
                key={player.id}
                player={{
                  ...player,
                  x: renderX * scaleX,
                  y: renderY * scaleY,
                  angle: renderAngle,
                }}
              />
            );
          })}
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
