// Standalone entry point for the NEON BLITZ server — a laptop on the LAN,
// or a container on a real host (see Dockerfile / docker-compose.yml).
import os from 'os';
import { startServer } from './src/network/server';
import { SERVER_PORT } from './src/game/constants';

function lanAddresses(): string[] {
  return Object.values(os.networkInterfaces())
    .flat()
    .filter((iface): iface is os.NetworkInterfaceInfo => !!iface && iface.family === 'IPv4' && !iface.internal)
    .map(iface => iface.address);
}

startServer().then(() => {
  console.log('');
  console.log('================================');
  console.log('  ⚡ NEON BLITZ SERVER READY  ');
  console.log('================================');
  console.log(`  Port: ${SERVER_PORT}`);
  console.log(`  Health: /health`);
  for (const address of lanAddresses()) {
    console.log(`  LAN: http://${address}:${SERVER_PORT}`);
  }
  console.log('================================');
  console.log('  Waiting for players...');
  console.log('');
});
