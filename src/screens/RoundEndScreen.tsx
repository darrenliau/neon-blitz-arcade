import React, { useState, useEffect } from 'react';
import { View, StyleSheet, TouchableOpacity, Text, FlatList } from 'react-native';
import { useNavigation, useRoute, RouteProp } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import NeonText from '../components/NeonText';
import { requestNewRound } from '../network/client';
import { getBlockedPlayerIds } from '../network/moderation';
import { PlayerState } from '../network/types';
import { RootStackParamList } from '../navigation/AppNavigator';

type NavProp = NativeStackNavigationProp<RootStackParamList, 'RoundEnd'>;
type RoutePropType = RouteProp<RootStackParamList, 'RoundEnd'>;

export default function RoundEndScreen() {
  const navigation = useNavigation<NavProp>();
  const route = useRoute<RoutePropType>();
  const { gameState, nickname, color, serverMode } = route.params;
  const [blockedIds, setBlockedIds] = useState<Set<string>>(new Set());

  useEffect(() => {
    getBlockedPlayerIds().then(ids => setBlockedIds(new Set(ids)));
  }, []);

  const winner = gameState.winnerId ? gameState.players[gameState.winnerId] : null;
  const sorted = Object.values(gameState.players)
    .filter(p => !blockedIds.has(p.id))
    .sort((a, b) => b.kills - a.kills);

  function handleNextRound() {
    requestNewRound();
    navigation.navigate('Game', { nickname, color, serverMode });
  }

  function handleLeaderboard() {
    navigation.navigate('Leaderboard', { gameState });
  }

  return (
    <View style={styles.container}>
      <NeonText size={28} color="#FFE600" style={styles.title}>ROUND OVER</NeonText>
      {winner && (
        <NeonText size={18} color={winner.color} style={styles.winner}>
          {winner.nickname} WINS!
        </NeonText>
      )}
      <FlatList
        data={sorted}
        keyExtractor={item => item.id}
        renderItem={({ item, index }) => (
          <View style={styles.row}>
            <Text style={[styles.rank, { color: index === 0 ? '#FFE600' : '#888' }]}>
              #{index + 1}
            </Text>
            <Text style={[styles.name, { color: item.color }]}>{item.nickname}</Text>
            <Text style={styles.stat}>K: {item.kills}</Text>
            <Text style={styles.stat}>W: {item.wins}</Text>
          </View>
        )}
        style={styles.list}
      />
      <TouchableOpacity style={[styles.button, { borderColor: '#00FF41' }]} onPress={handleNextRound}>
        <Text style={[styles.buttonText, { color: '#00FF41' }]}>NEXT ROUND</Text>
      </TouchableOpacity>
      <TouchableOpacity style={[styles.button, { borderColor: '#00FFFF' }]} onPress={handleLeaderboard}>
        <Text style={[styles.buttonText, { color: '#00FFFF' }]}>LEADERBOARD</Text>
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#0A0A0F', padding: 24, alignItems: 'center' },
  title: { marginTop: 48, marginBottom: 8 },
  winner: { marginBottom: 24 },
  list: { width: '100%', marginBottom: 24 },
  row: { flexDirection: 'row', alignItems: 'center', paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: '#1A1A2E' },
  rank: { width: 36, fontFamily: 'monospace', fontWeight: 'bold', fontSize: 14 },
  name: { flex: 1, fontFamily: 'monospace', fontSize: 14, letterSpacing: 1 },
  stat: { color: '#888', fontFamily: 'monospace', fontSize: 12, marginLeft: 12 },
  button: { width: '100%', borderWidth: 2, borderRadius: 4, padding: 14, alignItems: 'center', marginBottom: 12, backgroundColor: 'rgba(255,255,255,0.03)' },
  buttonText: { fontFamily: 'monospace', fontWeight: 'bold', fontSize: 15, letterSpacing: 3 },
});
