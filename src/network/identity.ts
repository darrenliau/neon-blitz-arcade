import AsyncStorage from '@react-native-async-storage/async-storage';

const PLAYER_ID_KEY = 'neon_blitz_player_id';

function generateId(): string {
  return `p_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`;
}

let cachedPlayerId: string | null = null;

// Persistent per-device identity (Phase 5) — separate from the ephemeral
// socket.id assigned on each connection. The server keys players by this id
// so a dropped player reconnecting mid-match resumes their lives/kills
// instead of appearing as a new player.
export async function getOrCreatePlayerId(): Promise<string> {
  if (cachedPlayerId) return cachedPlayerId;
  const stored = await AsyncStorage.getItem(PLAYER_ID_KEY);
  if (stored) {
    cachedPlayerId = stored;
    return stored;
  }
  const fresh = generateId();
  await AsyncStorage.setItem(PLAYER_ID_KEY, fresh);
  cachedPlayerId = fresh;
  return fresh;
}
