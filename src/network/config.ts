// Central server base URL — the single place to switch between LAN dev,
// a tunnel, or a deployed prod server. Override at build time with
// EXPO_PUBLIC_SERVER_URL (Expo inlines EXPO_PUBLIC_* env vars automatically).
export const SERVER_BASE_URL = process.env.EXPO_PUBLIC_SERVER_URL || 'http://192.168.0.230:3000';

// Manual parse instead of the WHATWG URL global — not guaranteed to be
// polyfilled in the React Native runtime.
export function parseServerUrl(url: string = SERVER_BASE_URL): { host: string; port: number } {
  const match = url.match(/^https?:\/\/([^:/]+)(?::(\d+))?/);
  const host = match?.[1] ?? url;
  const port = match?.[2] ? parseInt(match[2], 10) : 3000;
  return { host, port };
}
