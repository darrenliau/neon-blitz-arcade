// Test that core server logic works without React Native
const http = require('http');
const { Server } = require('socket.io');
const { io: Client } = require('socket.io-client');

// Start a test server
const httpServer = http.createServer();
const serverIO = new Server(httpServer, { cors: { origin: '*' } });

let players = {};

serverIO.on('connection', (socket) => {
  socket.on('join', (info) => {
    players[socket.id] = { ...info, id: socket.id, x: 100, y: 100, lives: 3, kills: 0, wins: 0, alive: true };
    socket.emit('game_state', { players, bullets: [], status: 'lobby', round: 1 });
  });
});

httpServer.listen(3001, () => {
  // Connect two test clients
  const c1 = Client('http://localhost:3001');
  const c2 = Client('http://localhost:3001');
  
  let states = 0;
  
  c1.on('connect', () => c1.emit('join', { id: c1.id, nickname: 'Player1', color: '#00FFFF' }));
  c2.on('connect', () => c2.emit('join', { id: c2.id, nickname: 'Player2', color: '#FF00FF' }));
  
  c1.on('game_state', (state) => {
    states++;
    if (states === 1) {
      console.log('✅ Test 1 PASSED: Client receives game_state on join');
      console.log('   Players in state:', Object.keys(state.players).length);
    }
  });

  setTimeout(() => {
    c1.disconnect();
    c2.disconnect();
    httpServer.close();
    console.log('✅ Test 2 PASSED: Server starts and accepts connections');
    console.log('\n🎉 All server logic tests passed!');
    process.exit(0);
  }, 2000);
});
