import React, { useState } from 'react';
import {
  View, TextInput, TouchableOpacity, StyleSheet, Text,
  ActivityIndicator, Alert, ScrollView,
} from 'react-native';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { COLORS } from '../theme/colors';
import NeonText from '../components/NeonText';
import { startServer } from '../network/server';
import { connectToServer, joinGame } from '../network/client';
import { GameState } from '../network/types';
import { Root StackParamList } from '../navigation/AppNavigator';

type NavProp = NativeStackNavigationProp<RootStackParamList, 'Setup'>;

export default function SetupScreen() {
  const navigation = useNavigation<NavProp>();
  const [mode, setMode] = useState<'choose' | 'host' | 'join'>('choose');
  const [nickname, setNickname] = useState('');
  const [ip, setIp] = useState('');
  const [loading, setLoading] = useState(false);

  const playerColors = COLORS.playerColors;

  async function handleHost() {
    if (!nickname.trim()) { Alert.alert('Enter a nickname'); return; }
    setLoading(true);
    try {
      await startServer();
      const handleState = (_state: GameState) => {};
      const handleRoundEnd = (_data: { gameState: GameState }) => {};
      const handleStarted = (_data: { gameState: GameState }) => {
        navigation.navigate('Game', { nickname, color: playerColors[0] });
      };
      const handleDied = (_data: { playerId: string; killerId: string }) => {};
      await connectToServer('localhost', 3000, handleState, handleRoundEnd, handleStarted, handleDied);
      joinGame(nickname, playerColors[0]);
      navigation.navigate('Lobby', { isHost: true, nickname, color: playerColors[0] });
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : String(e);
      Alert.alert('Error', msg);
    } finally {
      setLoading(false);
    }
  }

  async function handleJoin() {
    if (!nickname.trim()) { Alert.alert('Enter a nickname'); return; }
    if (!ip.trim()) { Alert.alert('Enter the host IP address'); return; }
    setLoading(true);
    try {
      const colorIndex = Math.floor(Math.random() * playerColors.length);
      const color = playerColors[colorIndex];
      const handleState = (_state: GameState) => {};
      const handleRoundEnd = (_data: { gameState: GameState }) => {};
      const handleStarted = (_data: { gameState: GameState }) => {
        navigation.navigate('Game', { nickname, color });
      };
      const handleDied = (_data: { playerId: string; killerId: string }) => {};
      await connectToServer(ip.trim(), 3000, handleState, handleRoundEnd, handleStarted, handleDied);
      joinGame(nickname, color);
      navigation.navigate('Lobby', { isHost: false, nickname, color });
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : String(e);
      Alert.alert('Connection Failed', msg);
    } finally {
      setLoading(false);
    }
  }

  if (mode === 'choose') {
    return (
      <View style={styles.container}>
        <NeonText size={36} color="#00FFFF" style={styles.title}>NEON BLITZ</NeonText>
        <NeonText size={14} color="#888888" style={styles.subtitle}>LAN ARENA SHOOTER</NeonText>
        <TouchableOpacity style={[styles.button, { borderColor: '#00FFFF' }]} onPress={() => setMode('host')}>
          <Text style={[styles.buttonText, { color: '#00FFFF' }]}>HOST GAME</Text>
        </TouchableOpacity>
        <TouchableOpacity style={[styles.button, { borderColor: '#FF00FF' }]} onPress={() => setMode('join')}>
          <Text style={[styles.buttonText, { color: '#FF00FF' }]}>JOIN GAME</Text>
        </TouchableOpacity>
      </View>
    );
  }

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <NeonText size={24} color="#00FFFF" style={styles.title}>
        {mode === 'host' ? 'HOST GAME' : 'JOIN GAME'}
      </NeonText>
      <TextInput
        style={styles.input}
        placeholder="NICKNAME"
        placeholderTextColor="#444"
        value={nickname}
        onChangeText={setNickname}
        maxLength={16}
        autoCapitalize="characters"
      />
      {mode === 'join' && (
        <TextInput
          style={styles.input}
          placeholder="HOST IP ADDRESS (e.g. 192.168.1.5)"
          placeholderTextColor="#444"
          value={ip}
          onChangeText={setIp}
          keyboardType="numeric"
        />
      )}
      {loading ? (
        <ActivityIndicator size="large" color="#00FFFF" style={{ marginTop: 24 }} />
      ) : (
        <TouchableOpacity
          style={[styles.button, { borderColor: '#00FF41' }]}
          onPress={mode === 'host' ? handleHost : handleJoin}
        >
          <Text style={[styles.buttonText, { color: '#00FF41' }]}>
            {mode === 'host' ? 'START SERVER' : 'CONNECT'}
          </Text>
        </TouchableOpacity>
      )}
      <TouchableOpacity onPress={() => setMode('choose')} style={{ marginTop: 16 }}>
        <Text style={{ color: '#888', letterSpacing: 2 }}>← BACK</Text>
      </TouchableOpacity>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#0A0A0F',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  title: { marginBottom: 8, textAlign: 'center' },
  subtitle: { marginBottom: 40 },
  input: {
    width: '100%',
    borderWidth: 1,
    borderColor: '#1A1A2E',
    borderRadius: 4,
    padding: 12,
    color: '#FFF',
    fontFamily: 'monospace',
    marginBottom: 16,
    backgroundColor: '#0F0F1A',
    letterSpacing: 1,
  },
  button: {
    width: '100%',
    borderWidth: 2,
    borderRadius: 4,
    padding: 16,
    alignItems: 'center',
    marginBottom: 16,
    backgroundColor: 'rgba(255,255,255,0.03)',
  },
  buttonText: {
    fontFamily: 'monospace',
    fontWeight: 'bold',
    fontSize: 16,
    letterSpacing: 3,
  },
});
