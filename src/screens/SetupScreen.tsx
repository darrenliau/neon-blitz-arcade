import React, { useState, useEffect } from 'react';
import {
  View, TextInput, TouchableOpacity, StyleSheet, Text,
  ActivityIndicator, Alert, ScrollView, Platform,
} from 'react-native';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { COLORS } from '../theme/colors';
import NeonText from '../components/NeonText';
import { startServer } from '../network/server';
import { connectToServer, joinGame } from '../network/client';
import { getOrCreatePlayerId } from '../network/identity';
import { SERVER_BASE_URL, ARCADE_LOBBY_URL, parseServerUrl } from '../network/config';
import { GameState } from '../network/types';
import { RootStackParamList } from '../navigation/AppNavigator';

type NavProp = NativeStackNavigationProp<RootStackParamList, 'Setup'>;

const ARCADE_HANDOFF_DELAY_MS = 3000;

export default function SetupScreen() {
  const navigation = useNavigation<NavProp>();
  const [mode, setMode] = useState<'choose' | 'host' | 'join'>('choose');
  const [hostServerMode, setHostServerMode] = useState<'central' | 'phone'>('central');
  const [joinServerMode, setJoinServerMode] = useState<'code' | 'ip'>('code');
  const [nickname, setNickname] = useState('');
  const [ip, setIp] = useState('');
  const [roomCode, setRoomCode] = useState('');
  const [loading, setLoading] = useState(false);

  const playerColors = COLORS.playerColors;

  // Web demo convenience: the intro/choose screen briefly shows the Neon
  // Blitz branding, then hands off to the wider ARCADE 101 game hub if the
  // player doesn't interact first. Armed only while on 'choose' (the
  // cleanup below disarms it the instant they tap HOST/JOIN and switch
  // mode), so it never interrupts someone actually playing Neon Blitz.
  useEffect(() => {
    if (Platform.OS !== 'web' || mode !== 'choose') return;
    const timer = setTimeout(() => {
      window.location.href = ARCADE_LOBBY_URL;
    }, ARCADE_HANDOFF_DELAY_MS);
    return () => clearTimeout(timer);
  }, [mode]);

  async function handleHostPhone() {
    if (!nickname.trim()) { Alert.alert('Enter a nickname'); return; }
    setLoading(true);
    try {
      await startServer();
      const handleState = (_state: GameState) => {};
      const handleRoundEnd = (_data: { gameState: GameState }) => {};
      const handleStarted = (_data: { gameState: GameState }) => {
        navigation.navigate('Game', { nickname, color: playerColors[0], serverMode: 'phone' });
      };
      const handleDied = (_data: { playerId: string; killerId: string }) => {};
      await connectToServer('localhost', 3000, handleState, handleRoundEnd, handleStarted, handleDied);
      const playerId = await getOrCreatePlayerId();
      joinGame(nickname, playerColors[0], playerId);
      navigation.navigate('Lobby', { isHost: true, nickname, color: playerColors[0], serverMode: 'phone' });
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : String(e);
      Alert.alert('Error', msg);
    } finally {
      setLoading(false);
    }
  }

  async function handleHostCentral() {
    if (!nickname.trim()) { Alert.alert('Enter a nickname'); return; }
    setLoading(true);
    try {
      const res = await fetch(`${SERVER_BASE_URL}/rooms`, { method: 'POST' });
      if (!res.ok) throw new Error('Failed to create room on central server');
      const { code } = await res.json();
      const { host, port, secure } = parseServerUrl();
      const handleState = (_state: GameState) => {};
      const handleRoundEnd = (_data: { gameState: GameState }) => {};
      const handleStarted = (_data: { gameState: GameState }) => {
        navigation.navigate('Game', { nickname, color: playerColors[0], serverMode: 'central' });
      };
      const handleDied = (_data: { playerId: string; killerId: string }) => {};
      await connectToServer(host, port, handleState, handleRoundEnd, handleStarted, handleDied, secure);
      const playerId = await getOrCreatePlayerId();
      joinGame(nickname, playerColors[0], playerId, code);
      navigation.navigate('Lobby', { isHost: true, nickname, color: playerColors[0], serverMode: 'central', roomCode: code });
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : String(e);
      Alert.alert('Error', msg);
    } finally {
      setLoading(false);
    }
  }

  async function handleJoinIp() {
    if (!nickname.trim()) { Alert.alert('Enter a nickname'); return; }
    if (!ip.trim()) { Alert.alert('Enter the host IP address'); return; }
    setLoading(true);
    try {
      const colorIndex = Math.floor(Math.random() * playerColors.length);
      const color = playerColors[colorIndex];
      const handleState = (_state: GameState) => {};
      const handleRoundEnd = (_data: { gameState: GameState }) => {};
      const handleStarted = (_data: { gameState: GameState }) => {
        navigation.navigate('Game', { nickname, color, serverMode: 'phone' });
      };
      const handleDied = (_data: { playerId: string; killerId: string }) => {};
      await connectToServer(ip.trim(), 3000, handleState, handleRoundEnd, handleStarted, handleDied);
      const playerId = await getOrCreatePlayerId();
      joinGame(nickname, color, playerId);
      navigation.navigate('Lobby', { isHost: false, nickname, color, serverMode: 'phone' });
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : String(e);
      Alert.alert('Connection Failed', msg);
    } finally {
      setLoading(false);
    }
  }

  async function handleJoinCode() {
    if (!nickname.trim()) { Alert.alert('Enter a nickname'); return; }
    const code = roomCode.trim().toUpperCase();
    if (code.length !== 4) { Alert.alert('Enter the 4-character room code'); return; }
    setLoading(true);
    try {
      const checkRes = await fetch(`${SERVER_BASE_URL}/rooms/${code}`);
      const info = await checkRes.json();
      if (!info.exists) {
        Alert.alert('Room Not Found', `No room with code ${code}`);
        return;
      }
      const colorIndex = Math.floor(Math.random() * playerColors.length);
      const color = playerColors[colorIndex];
      const { host, port, secure } = parseServerUrl();
      const handleState = (_state: GameState) => {};
      const handleRoundEnd = (_data: { gameState: GameState }) => {};
      const handleStarted = (_data: { gameState: GameState }) => {
        navigation.navigate('Game', { nickname, color, serverMode: 'central' });
      };
      const handleDied = (_data: { playerId: string; killerId: string }) => {};
      await connectToServer(host, port, handleState, handleRoundEnd, handleStarted, handleDied, secure);
      const playerId = await getOrCreatePlayerId();
      joinGame(nickname, color, playerId, code);
      navigation.navigate('Lobby', { isHost: false, nickname, color, serverMode: 'central', roomCode: code });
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
        <NeonText size={14} color="#888888" style={styles.subtitle}>ARENA SHOOTER</NeonText>
        <TouchableOpacity style={[styles.button, { borderColor: '#00FFFF' }]} onPress={() => setMode('host')}>
          <Text style={[styles.buttonText, { color: '#00FFFF' }]}>HOST GAME</Text>
        </TouchableOpacity>
        <TouchableOpacity style={[styles.button, { borderColor: '#FF00FF' }]} onPress={() => setMode('join')}>
          <Text style={[styles.buttonText, { color: '#FF00FF' }]}>JOIN GAME</Text>
        </TouchableOpacity>
        {Platform.OS === 'web' && (
          <Text style={styles.arcadeHint}>Continuing to the full arcade shortly…</Text>
        )}
      </View>
    );
  }

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <NeonText size={24} color="#00FFFF" style={styles.title}>
        {mode === 'host' ? 'HOST GAME' : 'JOIN GAME'}
      </NeonText>

      {mode === 'host' && (
        <View style={styles.toggleRow}>
          <TouchableOpacity
            style={[styles.toggleButton, hostServerMode === 'central' && styles.toggleButtonActive]}
            onPress={() => setHostServerMode('central')}
          >
            <Text style={[styles.toggleText, hostServerMode === 'central' && styles.toggleTextActive]}>
              CENTRAL SERVER
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.toggleButton, hostServerMode === 'phone' && styles.toggleButtonActive]}
            onPress={() => setHostServerMode('phone')}
          >
            <Text style={[styles.toggleText, hostServerMode === 'phone' && styles.toggleTextActive]}>
              THIS PHONE (LAN)
            </Text>
          </TouchableOpacity>
        </View>
      )}

      {mode === 'join' && (
        <View style={styles.toggleRow}>
          <TouchableOpacity
            style={[styles.toggleButton, joinServerMode === 'code' && styles.toggleButtonActive]}
            onPress={() => setJoinServerMode('code')}
          >
            <Text style={[styles.toggleText, joinServerMode === 'code' && styles.toggleTextActive]}>
              ROOM CODE
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.toggleButton, joinServerMode === 'ip' && styles.toggleButtonActive]}
            onPress={() => setJoinServerMode('ip')}
          >
            <Text style={[styles.toggleText, joinServerMode === 'ip' && styles.toggleTextActive]}>
              IP ADDRESS (LAN)
            </Text>
          </TouchableOpacity>
        </View>
      )}

      <TextInput
        style={styles.input}
        placeholder="NICKNAME"
        placeholderTextColor="#444"
        value={nickname}
        onChangeText={setNickname}
        maxLength={16}
        autoCapitalize="characters"
      />
      {mode === 'join' && joinServerMode === 'ip' && (
        <TextInput
          style={styles.input}
          placeholder="HOST IP ADDRESS (e.g. 192.168.1.5)"
          placeholderTextColor="#444"
          value={ip}
          onChangeText={setIp}
          keyboardType="numeric"
        />
      )}
      {mode === 'join' && joinServerMode === 'code' && (
        <TextInput
          style={styles.input}
          placeholder="ROOM CODE (e.g. ABCD)"
          placeholderTextColor="#444"
          value={roomCode}
          onChangeText={setRoomCode}
          autoCapitalize="characters"
          maxLength={4}
        />
      )}
      {loading ? (
        <ActivityIndicator size="large" color="#00FFFF" style={{ marginTop: 24 }} />
      ) : (
        <TouchableOpacity
          style={[styles.button, { borderColor: '#00FF41' }]}
          onPress={() => {
            if (mode === 'host') {
              hostServerMode === 'central' ? handleHostCentral() : handleHostPhone();
            } else {
              joinServerMode === 'code' ? handleJoinCode() : handleJoinIp();
            }
          }}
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
  arcadeHint: {
    marginTop: 24,
    color: '#555',
    fontFamily: 'monospace',
    fontSize: 11,
    letterSpacing: 1,
  },
  toggleRow: {
    flexDirection: 'row',
    width: '100%',
    marginBottom: 16,
    borderWidth: 1,
    borderColor: '#1A1A2E',
    borderRadius: 4,
    overflow: 'hidden',
  },
  toggleButton: {
    flex: 1,
    paddingVertical: 12,
    alignItems: 'center',
    backgroundColor: '#0F0F1A',
  },
  toggleButtonActive: {
    backgroundColor: 'rgba(0,255,65,0.12)',
  },
  toggleText: {
    fontFamily: 'monospace',
    fontSize: 11,
    letterSpacing: 1,
    color: '#666',
  },
  toggleTextActive: {
    color: '#00FF41',
    fontWeight: 'bold',
  },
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
