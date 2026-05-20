/**
 * React Native stub for the game server.
 *
 * The actual Socket.IO server (server.ts) requires Node.js built-ins (http, net, tls)
 * that are not available in the React Native runtime. Metro will automatically resolve
 * this .native.ts file instead of server.ts on iOS/Android platforms.
 *
 * For production HOST functionality, integrate nodejs-mobile-react-native or
 * run the server as a companion Node.js process on the host device.
 *
 * During development/testing you can run the server manually:
 *   node -r ts-node/register src/network/server.ts
 */

export async function startServer(): Promise<void> {
  // In a real implementation this would delegate to a native module
  // (e.g. nodejs-mobile-react-native) that can run Node.js code on-device.
  // For now we throw so the SetupScreen can surface a meaningful error.
  throw new Error(
    'SERVER_NOT_SUPPORTED: The Socket.IO server cannot run inside the React Native ' +
      'JavaScript context. Run the server separately and join as a client, or integrate ' +
      'a native Node.js runtime (nodejs-mobile-react-native).',
  );
}

// Exported so imports compile — not functional in RN.
export const io = null;
