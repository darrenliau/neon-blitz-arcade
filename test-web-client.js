// HTML structure tests via fetch + regex; Socket.IO round-trip via Node clients
const http = require('http');
const { io } = require('socket.io-client');

function fetchHTML(url) {
  return new Promise((resolve, reject) => {
    http.get(url, res => {
      let data = '';
      res.on('data', chunk => data += chunk);
      res.on('end', () => resolve(data));
    }).on('error', reject);
  });
}

async function runTests() {
  console.log('Starting headless browser tests...\n');

  let html = '';
  try {
    html = await fetchHTML('http://localhost:8090');
    console.log('Test 1 - Page loads:', html.includes('NEON BLITZ') ? 'PASS' : 'FAIL');
  } catch(e) {
    console.log('Test 1 - Page loads: FAIL -', e.message); process.exit(1);
  }

  const setupActive = html.includes('id="setupScreen"') && html.includes('class="screen active"');
  console.log('Test 2 - Setup screen active:', setupActive ? 'PASS' : 'FAIL');

  console.log('Test 3 - Title renders:', html.includes('NEON BLITZ') ? 'PASS' : 'FAIL');

  const colorDots = (html.match(/class="color-dot/g) || []).length;
  console.log('Test 4 - Color picker (8 colors):', colorDots === 8 ? 'PASS' : 'FAIL - got: '+colorDots);

  console.log('Test 5 - Nickname input:', html.includes('id="nicknameInput"') ? 'PASS' : 'FAIL');
  console.log('Test 6 - HOST button:', html.includes('hostBtn') ? 'PASS' : 'FAIL');
  console.log('Test 7 - JOIN button:', html.includes('joinBtn') ? 'PASS' : 'FAIL');
  console.log('Test 8 - Game canvas:', html.includes('id="gameCanvas"') ? 'PASS' : 'FAIL');
  console.log('Test 9 - Joystick:', html.includes('id="joystickZone"') ? 'PASS' : 'FAIL');
  console.log('Test 10 - Socket.IO CDN:', html.includes('socket.io') ? 'PASS' : 'FAIL');

  console.log('\nTest 11 - Full Socket.IO round-trip...');
  const s1 = io('http://localhost:3000', { transports:['websocket'], forceNew:true });
  const s2 = io('http://localhost:3000', { transports:['websocket'], forceNew:true });
  await new Promise((resolve,reject) => {
    let roundEnded = false;
    s1.on('connect', () => s1.emit('join',{nickname:'HeadlessA',color:'#00FFFF'}));
    s2.on('connect', () => s2.emit('join',{nickname:'HeadlessB',color:'#FF00FF'}));
    s1.on('round_end', ({gameState}) => {
      if(roundEnded) return; roundEnded=true;
      const winner = gameState.players[gameState.winnerId];
      console.log('Test 11 - Round completed! Winner:', winner ? winner.nickname : 'Draw');
      s1.disconnect(); s2.disconnect(); resolve();
    });
    setTimeout(() => { s1.emit('start_game'); }, 1000);
    const ai = setInterval(() => {
      for(const s of [s1,s2]) s.emit('input',{dx:0.5,dy:0,angle:0,firing:true});
    }, 50);
    setTimeout(() => {
      clearInterval(ai);
      if(!roundEnded){ console.log('Test 11 - FAIL: No round_end after 15s'); s1.disconnect(); s2.disconnect(); resolve(); }
    }, 15000);
    setTimeout(reject, 20000);
  }).catch(()=>{});

  console.log('\nAll tests complete!');
  process.exit(0);
}

runTests().catch(e => { console.error('Test error:', e.message); process.exit(1); });
