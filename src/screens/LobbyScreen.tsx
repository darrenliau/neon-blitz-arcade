import React, { useState, useEffect, useCallback } from 'react';
import { View, StyleSheet, TouchableOpacity, Text, FlatList, Alert } from 'react-native';
import { useNavigation, useRoute, RouteProp } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import NeonText from '../components/NeonText';
import { getSocket, startGame, getMyPlayerId, reportPlayer } from '../network/client';
import { getBlockedPlayerIds, blockPlayer } from '../network/moderation';
import { GameState, PlayerState } from '../network/types';
import { RootStackParamList } from '../navigation/AppNavigator';

type NavProp = NativeStackNavigationProp<RootStackParamList, 'Lobby'>;
type RoutePropType = RouteProp<RootStackParamList, 'Lobby'>;

export default function LobbyScreen() {
  const navigation = useNavigation<NavProp>();
  const route = useRoute<RoutePropType>();
  const { isHost, nickname, color, serverMode, roomCode } = route.params;
  const [players, setPlayers] = useState<PlayerState[]>([]);
  const [blockedIds, setBlockedIds] = useState<Set<string>>(new Set());
  const myPlayerId = getMyPlayerId();

  useEffect(() => {
    getBlockedPlayerIds().then(ids => setBlockedIds(new Set(ids)));
  }, []);

  // App Store readiness: tapping another player offers block/report — the
  // minimal abuse-handling path for apps with live user-to-user interaction.
  const handlePlayerPress = useCallback((player: PlayerState) => {
    if (player.id === myPlayerId) return;
    Alert.alert(player.nickname, undefined, [
      {
        text: 'Block Player',
        style: 'destructive',
        onPress: () => {
          blockPlayer(player.id).then(() => {
            setBlockedIds(prev => new Set(prev).add(player.id));
          });
        },
      },
      {
        text: 'Report Player',
        onPress: () => {
          reportPlayer(player.id, 'reported_from_lobby');
          Alert.alert('Reported', 'Thanks — this has been sent to the developer.');
        },
      },
      { text: 'Cancel', style: 'cancel' },
    ]);
  }, [myPlayerId]);

  const visiblePlayers = players.filter(p => !blockedIds.has(p.id));

  useEffect(() => {
    const socket = getSocket();
    if (!socket) return;

    socket.on('game_state', (state: GameState) => {
      setPlayers(Object.values(state.players));
    });

    socket.on('game_started', (data: { gameState: GameState }) => {
      // GameScreen now only receives incremental state_delta events once
      // playing; pass the full snapshot so it has a baseline before the
      // first delta arrives (it can't rely on a periodic full re-broadcast
      // anymore, and this event won't fire again for a late listener).
      navigation.navigate('Game', { nickname, color, initialGameState: data.gameState, serverMode });
    });

    return () => {
      socket.off('game_state');
      socket.off('game_started');
    };
  }, [navigation, nickname, color, serverMode]);

  return (
    <View style={styles.container}>
      <NeonText size={28} color="#00FFFF" style={styles.title}>LOBBY</NeonText>
      <NeonText size={10} color={serverMode === 'central' ? '#00FF41' : '#FFE600'} style={styles.modeLabel}>
        {serverMode === 'central' ? `SERVER: CENTRAL${roomCode ? ` · ROOM ${roomCode}` : ''}` : 'SERVER: THIS PHONE (LAN)'}
      </NeonText>
      <NeonText size={12} color="#888" style={styles.sub}>WAITING FOR PLAYERS...</NeonText>
      <FlatList
        data={visiblePlayers}
        keyExtractor={item => item.id}
        renderItem={({ item }) => (
          <TouchableOpacity
            style={styles.playerRow}
            disabled={item.id === myPlayerId}
            onPress={() => handlePlayerPress(item)}
          >
            <View style={[styles.colorDot, { backgroundColor: item.color }]} />
            <Text style={[styles.playerName, { color: item.color }]}>{item.nickname}</Text>
          </TouchableOpacity>
        )}
        style={styles.list}
      />
      {isHost && players.length >= 1 && (
        <TouchableOpacity style={styles.startButton} onPress={startGame}>
          <Text style={styles.startText}>START GAME</Text>
        </TouchableOpacity>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#0A0A0F', padding: 24, alignItems: 'center' },
  title: { marginTop: 48, marginBottom: 8 },
  modeLabel: { marginBottom: 8 },
  sub: { marginBottom: 32 },
  list: { width: '100%' },
  playerRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: '#1A1A2E' },
  colorDot: { width: 12, height: 12, borderRadius: 6, marginRight: 12 },
  playerName: { fontFamily: 'monospace', fontSize: 16, letterSpacing: 2 },
  startButton: { marginTop: 32, borderWidth: 2, borderColor: '#00FF41', padding: 16, borderRadius: 4, width: '100%', alignItems: 'center' },
  startText: { color: '#00FF41', fontFamily: 'monospace', fontWeight: 'bold', fontSize: 16, letterSpacing: 3 },
});
