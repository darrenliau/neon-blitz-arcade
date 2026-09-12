# NEON BLITZ — Multiplayer Architecture Plan

Plan to move from LAN/manual-IP to a matchmade, room-isolated, internet-playable setup.

## Where we are today

| Concern | Current implementation |
|---|---|
| Discovery | Player types host IP by hand (`src/screens/SetupScreen.tsx:49`), port hardcoded to 3000 |
| Server model | Already authoritative — server owns movement, firing, collisions (`src/network/server.ts:33`) |
| Match isolation | **One global match per process** — single module-level `gameState` (`src/network/server.ts:13`) |
| State sync | Full `gameState` broadcast every tick at 60hz (`src/network/server.ts:119`) |
| Prediction | None — client renders only what the server sends |
| Transport | Socket.IO, websocket-only (`src/network/client.ts:23`) |
| Identity | `socket.id` is the player id; stats vanish on disconnect (`src/network/server.ts:177`) |
| Hosting from phone | Not possible — stub throws `SERVER_NOT_SUPPORTED` (`src/network/server.native.ts:21`) |

The authoritative-server foundation is solid. The gaps are all around **connection flow, room isolation, and bandwidth**.

## Target flow

```
Client → [Lobby/Matchmaking service] → assigned room id
       → [Game server]  (joins socket.io room, receives deltas)
```

---

## Phase 1 — Room isolation (highest value, unblocks everything else)

Today two groups of friends cannot play separate games against the same server; they all land in one arena.

1. Introduce `GameRoom` — move `gameState`, `inputs`, `fireCooldowns`, `bulletIdCounter`, `lastTick` off module scope into a class/factory instance.
2. Keep `rooms: Map<string, GameRoom>` in the server; each room ticks its own simulation.
3. Replace every `io.emit(...)` with `io.to(roomId).emit(...)` so broadcasts stay scoped.
4. `join` handler takes a room code: `socket.join(roomId)`, create the room if absent.
5. Reap empty rooms on disconnect instead of resetting one global lobby (replaces `src/network/server.ts:180-184`).
6. Cap rooms at `MAX_PLAYERS` (8, already in constants) and reject joins beyond it.

**Test:** two browser clients on room `AAAA`, two on `BBBB` — verify no cross-talk of bullets or scores.

## Phase 2 — Room codes instead of IP entry

1. Add `POST /rooms` (create → returns 4-char code) and `GET /rooms/:code` (exists? player count?) on the existing Express app.
2. `SetupScreen` HOST → calls `POST /rooms`, shows the code on screen.
3. `SetupScreen` JOIN → player types the **code**, not an IP. Server base URL comes from config/env, not user input.
4. Add `src/network/config.ts` for the server base URL so LAN/tunnel/prod all switch in one place — remove the hardcoded `3000` and `192.168.100.5` assumptions (`server-start.ts:12`).

**Test:** join a game across networks (cellular + wifi) using only a code.

## Phase 3 — Bandwidth: deltas + tick decoupling

60hz full-state broadcast to 8 players is the main scaling wall — every bullet of every player, serialized 60×/sec.

1. Decouple **simulation tick** (keep 60hz) from **network broadcast tick** (target 20hz). Add `NETWORK_TICK_RATE = 20` to `src/game/constants.ts`.
2. Send deltas: only players whose fields changed, plus bullet spawn/despawn events rather than the whole array each frame.
3. Round positions to integers before sending — halves payload with no visible difference at these speeds.
4. Send lobby-status changes event-driven, not per-tick.

**Test:** measure bytes/sec per client with 8 players before/after; expect a large drop.

## Phase 4 — Client-side prediction + reconciliation

At 20hz broadcast, remote input latency becomes visible, so this phase must follow Phase 3.

1. Stamp each input with a sequence number in `sendInput` (`src/network/client.ts:56`).
2. Client applies its own input immediately to a local copy of its ship, keeping a buffer of unacknowledged inputs.
3. Server echoes the last processed sequence number per player in state updates.
4. On each state packet: snap to the server position, then replay any inputs newer than the acknowledged sequence.
5. Interpolate *other* players between the last two received positions rather than snapping.

**Test:** simulate 150ms latency (Chrome devtools throttling / `tc`) and confirm own-ship movement stays responsive.

## Phase 5 — Identity and reconnection

1. Generate a persistent `playerId` on first launch, store it on device; keep `socket.id` as connection id only.
2. Key `players` by `playerId` so a dropped player reconnecting mid-match resumes their lives/kills instead of appearing as a new player.
3. Grace period (~30s) before removing a disconnected player from an in-progress match.

## Phase 6 — Deployment and scale-out (only if it outgrows one box)

1. Containerize the server; run it on a real host instead of a laptop + Cloudflare tunnel (`cf-tunnel.log`).
2. Rooms are already isolated after Phase 1, so vertical scaling covers a lot — one process handles many rooms.
3. If it outgrows one process: put room→server mapping in Redis and have the lobby service hand back the right server URL. Regional pools go here if latency demands it.
4. Health endpoint + graceful drain so deploys don't kill live matches.

---

## Decisions worth making before starting

- **Keep Socket.IO or move to raw WebSocket / WebRTC?** Recommend keeping Socket.IO — rooms, reconnection, and RN support are already working, and this game's pace doesn't need UDP.
- **Can hosting from a phone be dropped?** Phases 2+ assume a central server. If yes, delete `server.native.ts` and the HOST-runs-a-server path entirely; it simplifies `SetupScreen` a lot.
- **Do stats need to persist across sessions?** `LeaderboardScreen` exists; persistence needs a datastore, which is currently absent.

## Suggested order

Phase 1 → 2 gets internet play with room codes. Phase 3 → 4 is the netcode quality pass. 5 and 6 are hardening — do them only when there are real players to keep.
