// Standalone entry point for running the NEON BLITZ server on a laptop
import { startServer } from './src/network/server';

startServer().then(() => {
  console.log('');
  console.log('================================');
  console.log('  ⚡ NEON BLITZ SERVER READY  ');
  console.log('================================');
  console.log('  Players: open the app and');
  console.log('  tap JOIN GAME, enter IP:');
  console.log('  → 192.168.100.5');
  console.log('  → Port: 3000');
  console.log('================================');
  console.log('  Waiting for players...');
  console.log('');
});
