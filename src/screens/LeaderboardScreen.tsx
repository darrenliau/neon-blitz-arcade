import React, { useState, useEffect } from 'react';
import { View, StyleSheet, TouchableOpacity, Text, FlatList } from 'react-native';
import { useNavigation, useRoute, RouteProp } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import NeonText from '../components/NeonText';
import { disconnectFromServer } from '../network/client';
import { getBlockedPlayerIds } from '../network/moderation';
import { RootStackParamList } from '../navigation/AppNavigator';

type NavProp = NativeStackNavigationProp<RootStackParamList, 'Leaderboard'>;
type RoutePropType = RouteProp<RootStackParamList, 'Leaderboard'>;

export default function LeaderboardScreen() {
  const navigation = useNavigation<NavProp>();
  const route = useRoute<RoutePropType>();
  const { gameState } = route.params;
  const [blockedIds, setBlockedIds] = useState<Set<string>>(new Set());

  useEffect(() => {
    getBlockedPlayerIds().then(ids => setBlockedIds(new Set(ids)));
  }, []);

  const sorted = Object.values(gameState.players)
    .filter(p => !blockedIds.has(p.id))
    .sort((a, b) => b.wins - a.wins || b.kills - a.kills);

  function handleMainMenu() {
    disconnectFromServer();
    navigation.navigate('Setup');
  }

  return (
    <View style={styles.container}>
      <NeonText size={28} color="#00FFFF" style={styles.title}>LEADERBOARD</NeonText>
      <FlatList
        data={sorted}
        keyExtractor={item => item.id}
        renderItem={({ item, index }) => (
          <View style={styles.row}>
            <Text style={[styles.rank, { color: index === 0 ? '#FFE600' : '#888' }]}>#{index + 1}</Text>
            <View style={[styles.colorDot, { backgroundColor: item.color }]} />
            <Text style={[styles.name, { color: item.color }]}>{item.nickname}</Text>
            <Text style={styles.stat}>WINS: {item.wins}</Text>
            <Text style={styles.stat}>K: {item.kills}</Text>
          </View>
        )}
        style={styles.list}
      />
      <TouchableOpacity style={styles.button} onPress={handleMainMenu}>
        <Text style={styles.buttonText}>MAIN MENU</Text>
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#0A0A0F', padding: 24, alignItems: 'center' },
  title: { marginTop: 48, marginBottom: 32 },
  list: { width: '100%' },
  row: { flexDirection: 'row', alignItems: 'center', paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: '#1A1A2E' },
  rank: { width: 36, fontFamily: 'monospace', fontWeight: 'bold', fontSize: 14 },
  colorDot: { width: 10, height: 10, borderRadius: 5, marginRight: 10 },
  name: { flex: 1, fontFamily: 'monospace', fontSize: 14, letterSpacing: 1 },
  stat: { color: '#888', fontFamily: 'monospace', fontSize: 12, marginLeft: 8 },
  button: { width: '100%', borderWidth: 2, borderColor: '#FF00FF', borderRadius: 4, padding: 14, alignItems: 'center', marginTop: 16 },
  buttonText: { color: '#FF00FF', fontFamily: 'monospace', fontWeight: 'bold', fontSize: 15, letterSpacing: 3 },
});
