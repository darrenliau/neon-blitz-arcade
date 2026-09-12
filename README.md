# ⚡ NEON BLITZ

> A fast-paced, neon-themed LAN arena shooter for iOS — built with Expo & React Native.  
> Up to **8 players** battle over **local WiFi**. No internet required.

---

## Table of Contents

1. [How to Play](#how-to-play)
2. [LAN Setup Guide](#lan-setup-guide)
3. [Developer Setup](#developer-setup)
4. [Project Architecture](#project-architecture)
5. [Networking Internals](#networking-internals)
6. [Game Constants & Tuning](#game-constants--tuning)
7. [Troubleshooting](#troubleshoo ting)
8. [App Store Deployment](./DEPLOYMENT.md)

---

## How to Play

### 🎮 Controls

| Control | Action |
|---|---|
| **Left joystick** | Move your ship |
| **Fire button (right)** | Shoot bullets |

### 🏟️ Objective

- Every player starts with **3 lives**
- Shoot enemy ships to reduce their lives
- Last player standing **wins the round**
- **Kills and wins** are tracked across all rounds in a session
- The player with the most wins at the end is the **champion**

### 🔄 Round Flow

```
Setup → Lobby → Arena → Round End → (next round or Leaderboard)
```

1. **Setup** — Enter your nickname and pick your neon color
2. **Lobby** — Wait for friends to join; host taps **START GAME**
3. **Arena** — Battle! Move and shoot until one player remains
4. **Round End** — See the round winner and kill feed
5. **Leaderboard** — Full session standings after all rounds

### 💡 Tips

- Keep moving — standing still makes you an easy target
- Bullets travel in the direction your ship is facing
- Brief invincibility after respawning — use it to reposition
- Watch the mini kill feed to know who's left alive

---

## LAN Setup Guide

> All players must be connected to the **same WiFi network**.

### Step 1 — Host starts the game

1. Open **NEON BLITZ** on your device
2. Enter a nickname and pick a color
3. Tap **HOST GAME**
4. Your **local IP address** will be displayed in the lobby screen (e.g. `192.168.1.42`)
5. Share this IP with other players

### Step 2 — Other players join

1. Open **NEON BLITZ** on each device
2. Enter a nickname and pick a color
3. Tap **JOIN GAME**
4. Enter the host's IP address shown in step 1
5. Tap **Connect**

### Step 3 — Start the game

- Once all players appear in the lobby, the **host taps START GAME**
- The game begins for all connected players simultaneously

```
┌─────────────────────────────────────────┐
│           Same WiFi Network             │
│                                         │
│   📱 Host (192.168.1.42)                │
│      └── Runs game server               │
│      └── Also plays as a player         │
│                                         │
│   📱 Player 2 → connects to 192.168.1.42│
│   📱 Player 3 → connects to 192.168.1.42│
│   📱 Player 4 → connects to 192.168.1.42│
└─────────────────────────────────────────┘
```

### Network Requirements

| Requirement | Detail |
|---|---|
| WiFi | All devices on the **same network** |
| Port | `3000` (TCP) — must not be blocked |
| Internet | ❌ Not required |
| Max players | 8 |

---

## Developer Setup

### Prerequisites

| Tool | Version |
|---|---|
| Node.js | >= 18 |
| npm | >= 9 |
| Expo CLI | Latest (`npm install -g expo-cli`) |
| iOS device or simulator | iOS 15+ |
| Expo Go app | Installed on each iOS device |

### Installation

```bash
# 1. Clone / navigate to the project
cd /path/to/myproject/neon-blitz

# 2. Install dependencies
npm install

# 3. Start the Expo development server
npx expo start
```

### Running on iOS

**Option A — Expo Go (recommended for development)**
1. Install [Expo Go](https://apps.apple.com/app/expo-go/id982107779) on each iPhone
2. Run `npx expo start`
3. Scan the QR code with the Camera app (or Expo Go)
4. All devices must be on the **same WiFi** as your development machine

**Option B — iOS Simulator**
```bash
npx expo start --ios
```

**Option C — Build a standalone IPA**
```bash
npx eas build --platform ios
```

### Available Scripts

```bash
npm start          # Start Expo dev server
npx expo start     # Same as above
npx tsc --noEmit   # TypeScript type check
node test-server-logic.js  # Run server unit tests
npx expo export --platform ios  # Export bundle (CI check)
```

---

## Project Architecture

```
neon-blitz/
├── App.tsx                        # Entry point, NavigationContainer
├── app.json                       # Expo config
├── src/
│   ├── screens/
│   │   ├── SetupScreen.tsx        # Nickname + color picker
│   │   ├── LobbyScreen.tsx        # Waiting room, IP display
│   │   ├── GameScreen.tsx         # Live arena gameplay
│   │   ├── RoundEndScreen.tsx     # Winner + kill feed
│   │   └── LeaderboardScreen.tsx  # Session standings
│   ├── game/
│   │   ├── GameEngine.tsx         # react-native-game-engine wrapper
│   │   └── constants.ts           # Arena size, speeds, colors
│   ├── network/
│   │   ├── server.ts              # Socket.IO server (host only)
│   │   ├── client.ts              # Socket.IO client (all devices)
│   │   └── types.ts               # Shared event/state types
│   ├── components/
│   │   ├── Joystick.tsx           # Virtual joystick (PanResponder)
│   │   ├── FireButton.tsx         # Shoot button (hold to fire)
│   │   ├── PlayerShip.tsx         # Ship renderer with neon glow
│   │   ├── BulletSprite.tsx       # Bullet renderer
│   │   └── NeonText.tsx           # Glowing text component
│   ├── theme/
│   │   ├── colors.ts              # Neon color palette
│   │   └── styles.ts              # Shared styles
│   └── navigation/
│       └── AppNavigator.tsx       # React Navigation stack
└── test-server-logic.js           # Node.js server unit tests
```

### Screen Flow

```
SetupScreen
    │
    ├── [HOST GAME] ──► startServer() ──► connectToServer('localhost')
    │                                          │
    └── [JOIN GAME] ──► IP input ──► connectToServer(ip)
                                               │
                                          LobbyScreen
                                               │
                                    [Host: START GAME]
                                               │
                                          GameScreen
                                               │
                                    [Round ends: 1 alive]
                                               │
                                       RoundEndScreen
                                               │
                                    [More rounds / end session]
                                               │
                                     LeaderboardScreen
```

---

## Networking Internals

### Host/Client Model

```
Host Device                         Client Devices
┌──────────────────────┐            ┌──────────────────┐
│  Socket.IO Server    │            │  Socket.IO Client│
│  (port 3000)         │◄──────────►│                  │
│                      │  WebSocket │  Sends:          │
│  Authoritative state │            │  - join event    │
│  - Player positions  │            │  - input events  │
│  - Bullet positions  │            │                  │
│  - Collision detect  │  Receives: │  Receives:       │
│  - Win condition     │────────────►  - game_state    │
│                      │            │  - round_end     │
│  Also runs client UI │            └──────────────────┘
└──────────────────────┘
```

### Socket.IO Events

**Client → Server**

| Event | Payload | Description |
|---|---|---|
| `join` | `{ id, nickname, color }` | Player joins the lobby |
| `input` | `{ vx, vy, angle, shooting }` | Player input (60fps) |
| `start_game` | — | Host starts the round (host only) |

**Server → Client**

| Event | Payload | Description |
|---|---|---|
| `game_state` | `GameState` | Full state broadcast (60fps) |
| `player_joined` | `PlayerInfo` | New player connected |
| `player_left` | `playerId` | Player disconnected |
| `round_end` | `{ winnerId, leaderboard }` | Round over |

### Game Tick (60fps on host)

```
Every 16ms:
  1. Apply inputs → update player positions
  2. Clamp positions to arena bounds
  3. Move all bullets forward
  4. Check bullet ↔ player collisions
     └── Hit: decrement lives, track kill, remove bullet
  5. Check win condition (≤1 player alive)
     └── Win: emit round_end, update wins, schedule next round
  6. Broadcast game_state to all clients
```

### State Types

```ts
interface GameState {
  players: Record<string, PlayerState>;
  bullets: BulletState[];
  status: 'lobby' | 'playing' | 'round_end';
  round: number;
}

interface PlayerState {
  id: string;
  nickname: string;
  color: string;      // hex color e.g. '#00FFFF'
  x: number;          // 0–375 logical units
  y: number;          // 0–700 logical units
  angle: number;      // radians, 0 = right
  lives: number;      // 0–3
  kills: number;      // session total
  wins: number;       // round wins
  alive: boolean;
}
```

---

## Game Constants & Tuning

File: `src/game/constants.ts`

| Constant | Default | Description |
|---|---|---|
| `ARENA_WIDTH` | `375` | Arena width in logical units |
| `ARENA_HEIGHT` | `700` | Arena height in logical units |
| `PLAYER_SPEED` | `180` | Player movement speed (units/sec) |
| `BULLET_SPEED` | `400` | Bullet travel speed (units/sec) |
| `BULLET_RADIUS` | `5` | Bullet collision radius |
| `PLAYER_RADIUS` | `18` | Player collision radius |
| `BULLET_LIFETIME` | `1.5` | Seconds before bullet despawns |

### Neon Color Palette

| Color | Hex | Used for |
|---|---|---|
| Cyan | `#00FFFF` | Player 1, UI accent |
| Magenta | `#FF00FF` | Player 2 |
| Matrix Green | `#00FF41` | Player 3 |
| Neon Orange | `#FF6B00` | Player 4 |
| Hot Pink | `#FF0055` | Player 5 |
| Purple | `#7B00FF` | Player 6 |
| Electric Yellow | `#FFE600` | Player 7 |
| Deep Sky Blue | `#00BFFF` | Player 8 |

---

## Troubleshooting

### "Can't connect to host"
- ✅ Confirm all devices are on the **same WiFi network** (not mobile data)
- ✅ Check the IP address shown in the host's lobby screen
- ✅ Ensure port `3000` is not blocked by a firewall
- ✅ Try disabling VPN on all devices

### "Game is laggy"
- ✅ Move devices closer to the WiFi router
- ✅ Reduce number of players (fewer state updates)
- ✅ Close other apps on the host device

### "App crashes on startup"
- ✅ Run `npm install` to ensure all dependencies are installed
- ✅ Run `npx tsc --noEmit` to check for TypeScript errors
- ✅ Check Expo SDK compatibility: `npx expo doctor`

### "TypeScript errors"
```bash
cd neon-blitz
npx tsc --noEmit
```
Fix any reported errors, then re-run to verify.

### "Metro bundler error"
```bash
# Clear cache and restart
npx expo start --clear
```

### Running server tests
```bash
node test-server-logic.js
# Expected output:
# ✅ Test 1 PASSED: Client receives game_state on join
# ✅ Test 2 PASSED: Server starts and accepts connections
# 🎉 All server logic tests passed!
```

---

## Built With

- [Expo](https://expo.dev/) — React Native framework
- [react-native-game-engine](https://github.com/bberak/react-native-game-engine) — Game loop
- [Socket.IO](https://socket.io/) — Real-time LAN networking
- [React Navigation](https://reactnavigation.org/) — Screen navigation

---

*NEON BLITZ — Built for iOS, played on LAN, designed for teenagers and young adults who love fast competitive games.*
