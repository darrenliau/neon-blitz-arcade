import AsyncStorage from '@react-native-async-storage/async-storage';

const BLOCKED_PLAYERS_KEY = 'neon_blitz_blocked_players';

let cachedBlocked: Set<string> | null = null;

async function loadBlocked(): Promise<Set<string>> {
  if (cachedBlocked) return cachedBlocked;
  const stored = await AsyncStorage.getItem(BLOCKED_PLAYERS_KEY);
  cachedBlocked = new Set(stored ? (JSON.parse(stored) as string[]) : []);
  return cachedBlocked;
}

async function persist() {
  await AsyncStorage.setItem(BLOCKED_PLAYERS_KEY, JSON.stringify([...(cachedBlocked ?? [])]));
}

// App Store readiness: a purely local, per-device block list (Apple
// Guideline 1.2 expects a way to stop seeing an abusive user). Blocking
// only affects what this device displays — it doesn't notify the server or
// the blocked player.
export async function getBlockedPlayerIds(): Promise<string[]> {
  const blocked = await loadBlocked();
  return [...blocked];
}

export async function blockPlayer(playerId: string): Promise<void> {
  const blocked = await loadBlocked();
  blocked.add(playerId);
  await persist();
}

export async function isBlocked(playerId: string): Promise<boolean> {
  const blocked = await loadBlocked();
  return blocked.has(playerId);
}
