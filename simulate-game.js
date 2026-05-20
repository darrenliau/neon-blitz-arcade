const { io } = require('socket.io-client');

const SERVER = 'http://localhost:3000';

const BOTS = [
  { nickname: 'CyberAce',   color: '#00FFFF' },
  { nickname: 'NeonViper',  color: '#FF00FF' },
  { nickname: 'GlitchKing', color: '#00FF41' },
  { nickname: 'VoltFury',   color: '#FF6B00' },
];

const ARENA_WIDTH = 375;
const ARENA_HEIGHT = 700;

// Each bot has a target position it moves toward; changes randomly
const botTargets = {};
const botSockets = [];
let gameState = null;
let roundsPlayed = 0;
const MAX_ROUNDS = 2;
let simulationDone = false;

function randomTarget() {
  return {
    x: 30 + Math.random() * (ARENA_WIDTH - 60),
    y: 30 + Math.random() * (ARENA_HEIGHT - 60),
  };
}

function log(msg) {
  const time = new Date().toLocaleTimeString('en-NZ', { hour12: false });
  console.log(`[${time}] ${msg}`);
}

function connectBot(botInfo, index) {
  const isHost = index === 0;
  return new Promise((resolve) => {
    const socket = io(SERVER, { transports: ['websocket'], forceNew: true });

    socket.on('connect', () => {
      log(`🔌 ${botInfo.nickname} connected (${socket.id.slice(0,6)}...)`);
      socket.emit('join', { nickname: botInfo.nickname, color: botInfo.color });
      botTargets[socket.id] = randomTarget();
      botSockets.push(socket);
      resolve(socket);
    });

    socket.on('game_state', (state) => {
      gameState = state;
    });

    socket.on('game_started', (data) => {
      gameState = data.gameState;
      if (isHost) log('🎮 GAME STARTED! Round ' + gameState.round);
    });

    socket.on('player_died', ({ playerId, killerId }) => {
      if (!isHost) return; // only host bot logs kills
      const victim = gameState?.players[playerId];
      const killer = gameState?.players[killerId];
      if (victim && killer) {
        log(`💀 ${killer.nickname} eliminated ${victim.nickname}!`);
      }
    });

    socket.on('round_end', ({ gameState: endState }) => {
      if (!isHost) return; // only host bot manages round progression
      roundsPlayed++;
      const winner = endState.players[endState.winnerId];
      log('');
      log('════════════════════════════════');
      log(`🏆 ROUND ${endState.round} WINNER: ${winner ? winner.nickname : 'Nobody'}!`);
      log('────────────────────────────────');
      const sorted = Object.values(endState.players).sort((a, b) => b.kills - a.kills);
      sorted.forEach((p, i) => {
        const medal = i === 0 ? '🥇' : i === 1 ? '🥈' : i === 2 ? '🥉' : '  ';
        log(`  ${medal} ${p.nickname.padEnd(12)} Kills: ${p.kills}  Wins: ${p.wins}`);
      });
      log('════════════════════════════════');
      log('');

      if (roundsPlayed >= MAX_ROUNDS) {
        setTimeout(() => {
          printFinalLeaderboard(endState);
          simulationDone = true;
        }, 1000);
      } else {
        setTimeout(() => {
          log('⏳ Starting next round in 3s...');
          botSockets[0].emit('new_round');
        }, 3000);
      }
    });

    socket.on('connect_error', (err) => {
      console.error(`❌ ${botInfo.nickname} failed to connect:`, err.message);
      resolve(null);
    });
  });
}

function printFinalLeaderboard(state) {
  log('');
  log('╔══════════════════════════════════╗');
  log('║     ⚡ NEON BLITZ RESULTS ⚡     ║');
  log('╠══════════════════════════════════╣');
  const sorted = Object.values(state.players).sort((a, b) => b.wins - a.wins || b.kills - a.kills);
  sorted.forEach((p, i) => {
    const rank = ['🥇','🥈','🥉','4️⃣ '][i] || `${i+1}.`;
    log(`║ ${rank} ${p.nickname.padEnd(11)} W:${String(p.wins).padStart(2)}  K:${String(p.kills).padStart(2)}       ║`);
  });
  log('╚══════════════════════════════════╝');
  log('');
  log('✅ Simulation complete! Disconnecting bots...');
}

// Bot AI: chase nearest enemy, strafe to avoid bullets, always shoot
function runBotAI() {
  if (!gameState || gameState.status !== 'playing') return;

  for (const socket of botSockets) {
    const me = gameState.players[socket.id];
    if (!me || !me.alive) continue;

    // Find nearest living enemy
    let nearestEnemy = null;
    let nearestDist = Infinity;
    for (const [id, player] of Object.entries(gameState.players)) {
      if (id === socket.id || !player.alive) continue;
      const d = Math.sqrt((player.x - me.x) ** 2 + (player.y - me.y) ** 2);
      if (d < nearestDist) { nearestDist = d; nearestEnemy = player; }
    }

    let moveX = 0, moveY = 0, angle = me.angle, firing = false;

    if (nearestEnemy) {
      // Always aim at nearest enemy
      angle = Math.atan2(nearestEnemy.y - me.y, nearestEnemy.x - me.x);
      firing = true; // always shoot when there's an enemy

      if (nearestDist > 80) {
        // Chase enemy directly, with a small random strafe to avoid being predictable
        const strafe = (Math.random() - 0.5) * 0.4;
        moveX = Math.cos(angle) + Math.cos(angle + Math.PI / 2) * strafe;
        moveY = Math.sin(angle) + Math.sin(angle + Math.PI / 2) * strafe;
        const mag = Math.sqrt(moveX * moveX + moveY * moveY);
        moveX /= mag; moveY /= mag;
      } else {
        // Too close — strafe sideways to avoid collision
        moveX = Math.cos(angle + Math.PI / 2) * (Math.random() > 0.5 ? 1 : -1);
        moveY = Math.sin(angle + Math.PI / 2) * (Math.random() > 0.5 ? 1 : -1);
      }
    }

    socket.emit('input', { dx: moveX, dy: moveY, angle, firing });
  }
}

// Main
async function main() {
  log('');
  log('⚡ NEON BLITZ — Game Simulation Starting...');
  log(`📡 Connecting 4 bots to ${SERVER}`);
  log('');

  // Connect all bots with a small delay between each
  for (let i = 0; i < BOTS.length; i++) {
    await connectBot(BOTS[i], i);
    await new Promise(r => setTimeout(r, 500));
  }

  log('');
  log(`✅ All ${botSockets.filter(Boolean).length} bots connected!`);
  log('🚀 Host bot starting the game...');
  log('');

  await new Promise(r => setTimeout(r, 1000));
  botSockets[0].emit('start_game');

  // Run bot AI loop at 20fps
  const aiInterval = setInterval(runBotAI, 50);

  // Wait for simulation to complete (max 3 minutes)
  await new Promise((resolve) => {
    const check = setInterval(() => {
      if (simulationDone) { clearInterval(check); resolve(); }
    }, 500);
    setTimeout(() => { clearInterval(check); resolve(); }, 180000);
  });

  clearInterval(aiInterval);
  botSockets.forEach(s => s.disconnect());
  process.exit(0);
}

main().catch(console.error);
