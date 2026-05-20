const {io} = require('socket.io-client');
const url = 'https://substitute-career-high-madonna.trycloudflare.com';
console.log('Connecting to tunnel:', url);
const s = io(url, { transports: ['websocket','polling'], forceNew: true });
s.on('connect', () => { console.log('✅ Connected! id:', s.id); s.emit('join',{nickname:'TUNNELTEST',color:'#00FFFF'}); });
s.on('game_state', gs => { console.log('✅ game_state ok, players:', Object.keys(gs.players).length); s.disconnect(); process.exit(0); });
s.on('connect_error', e => { console.log('❌ connect_error:', e.message); process.exit(1); });
setTimeout(() => { console.log('❌ timeout after 10s'); process.exit(1); }, 10000);
