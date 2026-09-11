/**
 * Web stub for the game server.
 *
 * The actual Socket.IO server (server.ts) imports Node.js built-ins (http,
 * express, fs, path) that don't exist in a browser. Bundling it into the web
 * build doesn't just fail to run — it throws at module-load time (a
 * transitive Node `stream` polyfill dereferences `process.version`, which is
 * undefined in a browser `process` shim), which crashes before React ever
 * mounts and renders as a permanently blank page with no on-screen error.
 * Metro resolves this .web.ts file instead of server.ts for platform=web,
 * mirroring the existing server.native.ts stub for iOS/Android.
 *
 * "Host on this device" (phone-hosted LAN mode) is a native/desktop-process
 * concept — it isn't offered on web, same as it isn't functional on native
 * without a companion Node runtime.
 */

export async function startServer(): Promise<void> {
  throw new Error(
    'SERVER_NOT_SUPPORTED: The Socket.IO server cannot run inside a browser tab. ' +
      'Use Central Server mode instead, or run the server separately and join as a client.',
  );
}

// Exported so imports compile — not functional on web.
export const io = null;
