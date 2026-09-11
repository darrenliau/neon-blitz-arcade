import React from 'react';
import { NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import SetupScreen from '../screens/SetupScreen';
import LobbyScreen from '../screens/LobbyScreen';
import GameScreen from '../screens/GameScreen';
import RoundEndScreen from '../screens/RoundEndScreen';
import LeaderboardScreen from '../screens/LeaderboardScreen';
import { GameState } from '../network/types';

export type RootStackParamList = {
  Setup: undefined;
  Lobby: { isHost: boolean; nickname: string; color: string; serverMode: 'central' | 'phone'; roomCode?: string };
  Game: { nickname: string; color: string; initialGameState?: GameState; serverMode: 'central' | 'phone' };
  RoundEnd: { gameState: GameState; nickname: string; color: string; serverMode: 'central' | 'phone' };
  Leaderboard: { gameState: GameState };
};

const Stack = createNativeStackNavigator<RootStackParamList>();

export default function AppNavigator() {
  return (
    <NavigationContainer>
      <Stack.Navigator
        initialRouteName="Setup"
        screenOptions={{
          headerStyle: { backgroundColor: '#0A0A0F' },
          headerTintColor: '#00FFFF',
          headerTitleStyle: { fontFamily: 'monospace' },
          contentStyle: { backgroundColor: '#0A0A0F' },
          headerShown: false,
        }}
      >
        <Stack.Screen name="Setup" component={SetupScreen} />
        <Stack.Screen name="Lobby" component={LobbyScreen} />
        <Stack.Screen name="Game" component={GameScreen} />
        <Stack.Screen name="RoundEnd" component={RoundEndScreen} />
        <Stack.Screen name="Leaderboard" component={LeaderboardScreen} />
      </Stack.Navigator>
    </NavigationContainer>
  );
}
