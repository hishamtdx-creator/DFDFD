import express from 'express';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import { WebSocketServer, WebSocket } from 'ws';
import { verifyFirebaseIdToken } from './src/server/firebaseTokenVerifier.ts';
import {
  generateReconnectToken,
  hashRoomPassword,
  isRoomExpired,
  RECONNECT_GRACE_MS,
  sanitizeRoomName,
  verifyRoomPassword,
} from './src/server/roomSecurity.ts';
import { getCharacterConfig } from './src/shared/characters.ts';
import { resolveCircleWallCollision } from './src/shared/collision.ts';
import {
  applyPlayerCharacter,
  createPlayerState,
  createRoomState,
  generateRoomCode,
  handleActivatePower,
  handleFireGun,
  handlePlayerInteraction,
  MAX_ROOM_PLAYERS,
  PLAYER_RADIUS,
  resetRoomForMatch,
  sanitizePlayerName,
  stepRoomSimulation,
} from './src/shared/gameRules.ts';
import { getLevelConfig, TOTAL_LEVELS } from './src/shared/levels.ts';
import type {
  ClientWSMessage,
  GameEventMessage,
  RoomSnapshot,
  RoomSummary,
  ServerWSMessage,
} from './src/shared/types.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

interface ClientMeta {
  id: string;
  ws: WebSocket;
  roomCode: string | null;
  authUid: string | null;
  authEmail: string | null;
  authVerified: boolean;
}

interface DisconnectGraceEntry {
  timer: ReturnType<typeof setTimeout>;
  expiresAtMs: number;
}

interface ManagedRoom {
  state: RoomSnapshot;
  clients: Map<string, ClientMeta>;
  passwordHash: string | null;
  reconnectTokens: Map<string, string>; // playerId -> reconnectToken
  disconnectTimers: Map<string, DisconnectGraceEntry>; // playerId -> grace timer
  lastTickMs: number;
  lastActivityMs: number;
}

const rooms = new Map<string, ManagedRoom>();
const clients = new Map<WebSocket, ClientMeta>();
let nextClientSeq = 1;

function sendMsg(ws: WebSocket, msg: ServerWSMessage): void {
  if (ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify(msg));
  }
}

function getRoomSummaries(): RoomSummary[] {
  const list: RoomSummary[] = [];
  for (const managed of rooms.values()) {
    const s = managed.state;
    // Private rooms are hidden from the public room browser; players join via private room code
    if (s.isPrivate) continue;
    const host = s.players.find((p) => p.id === s.hostId) ?? s.players[0];
    const lvl = getLevelConfig(s.levelId);
    list.push({
      roomCode: s.roomCode,
      roomName: s.roomName,
      hostName: host?.name ?? 'Host',
      levelId: s.levelId,
      levelName: lvl.name,
      playerCount: s.players.length,
      maxPlayers: s.maxPlayers,
      phase: s.phase,
      isPrivate: s.isPrivate,
      hasPassword: s.hasPassword,
      createdAtMs: s.createdAtMs,
    });
  }
  return list;
}

function broadcastRoomList(): void {
  const payload: ServerWSMessage = { type: 'rooms_list', rooms: getRoomSummaries() };
  const raw = JSON.stringify(payload);
  for (const client of clients.values()) {
    if (!client.roomCode && client.ws.readyState === WebSocket.OPEN) {
      client.ws.send(raw);
    }
  }
}

function broadcastRoomState(managed: ManagedRoom): void {
  const raw = JSON.stringify({ type: 'room_state', room: managed.state } satisfies ServerWSMessage);
  for (const c of managed.clients.values()) {
    if (c.ws.readyState === WebSocket.OPEN) {
      c.ws.send(raw);
    }
  }
}

function broadcastEvents(managed: ManagedRoom, events: GameEventMessage[]): void {
  for (const ev of events) {
    const raw = JSON.stringify({ type: 'game_event', event: ev } satisfies ServerWSMessage);
    for (const c of managed.clients.values()) {
      if (c.ws.readyState === WebSocket.OPEN) {
        c.ws.send(raw);
      }
    }
  }
}

function cleanupRoomTimers(managed: ManagedRoom): void {
  for (const entry of managed.disconnectTimers.values()) {
    clearTimeout(entry.timer);
  }
  managed.disconnectTimers.clear();
}

function permanentlyRemovePlayerFromRoom(managed: ManagedRoom, playerId: string): void {
  const grace = managed.disconnectTimers.get(playerId);
  if (grace) {
    clearTimeout(grace.timer);
    managed.disconnectTimers.delete(playerId);
  }
  managed.reconnectTokens.delete(playerId);
  const client = managed.clients.get(playerId);
  if (client) {
    client.roomCode = null;
    managed.clients.delete(playerId);
  }

  const idx = managed.state.players.findIndex((p) => p.id === playerId);
  if (idx >= 0) {
    const removed = managed.state.players[idx];
    if (removed.hidingLockerId) {
      const locker = managed.state.lockers.find((l) => l.id === removed.hidingLockerId);
      if (locker && locker.occupiedBy === removed.id) {
        locker.occupiedBy = null;
      }
    }
    managed.state.players.splice(idx, 1);
  }

  if (managed.state.players.length === 0) {
    cleanupRoomTimers(managed);
    rooms.delete(managed.state.roomCode);
  } else {
    if (managed.state.hostId === playerId) {
      const nextHost =
        managed.state.players.find((p) => p.connected) ?? managed.state.players[0];
      managed.state.hostId = nextHost.id;
      nextHost.isHost = true;
      nextHost.ready = true;
    }
    managed.lastActivityMs = Date.now();
    broadcastRoomState(managed);
  }
  broadcastRoomList();
}

function removeClientFromRoom(client: ClientMeta, allowReconnectGrace = false): void {
  if (!client.roomCode) return;
  const managed = rooms.get(client.roomCode);
  if (!managed) {
    client.roomCode = null;
    return;
  }

  const player = managed.state.players.find((p) => p.id === client.id);
  const shouldGrace =
    allowReconnectGrace &&
    Boolean(player) &&
    managed.state.players.length > 0 &&
    (managed.state.phase === 'playing' || managed.state.players.length > 1);

  if (!shouldGrace || !player) {
    permanentlyRemovePlayerFromRoom(managed, client.id);
    return;
  }

  // Unexpected disconnect: keep PlayerState alive for 45s reconnect grace window
  managed.clients.delete(client.id);
  client.roomCode = null;
  player.connected = false;
  managed.lastActivityMs = Date.now();

  const existingGrace = managed.disconnectTimers.get(player.id);
  if (existingGrace) clearTimeout(existingGrace.timer);

  const timer = setTimeout(() => {
    const activeManaged = rooms.get(managed.state.roomCode);
    if (!activeManaged) return;
    const stillHere = activeManaged.state.players.find((p) => p.id === player.id);
    if (stillHere && !stillHere.connected) {
      permanentlyRemovePlayerFromRoom(activeManaged, player.id);
    }
  }, RECONNECT_GRACE_MS);

  managed.disconnectTimers.set(player.id, {
    timer,
    expiresAtMs: Date.now() + RECONNECT_GRACE_MS,
  });

  broadcastEvents(managed, [
    {
      type: 'player_disconnected',
      actorId: player.id,
      actorName: player.name,
      message: `${player.name} lost connection — 45s to reconnect.`,
      timestamp: Date.now(),
    },
  ]);
  broadcastRoomState(managed);
  broadcastRoomList();
}

async function handleMessage(client: ClientMeta, msg: ClientWSMessage): Promise<void> {
  switch (msg.type) {
    case 'ping': {
      sendMsg(client.ws, { type: 'pong', ts: Number(msg.ts) || Date.now() });
      return;
    }

    case 'authenticate': {
      const token = typeof msg.idToken === 'string' ? msg.idToken : '';
      if (!token) {
        client.authUid = null;
        client.authEmail = null;
        client.authVerified = false;
        sendMsg(client.ws, { type: 'auth_error', message: 'Missing authentication token.' });
        return;
      }
      const result = await verifyFirebaseIdToken(token);
      if (!result.ok) {
        client.authUid = null;
        client.authEmail = null;
        client.authVerified = false;
        sendMsg(client.ws, { type: 'auth_error', message: result.reason });
        return;
      }
      client.authUid = result.user.uid;
      client.authEmail = result.user.email;
      client.authVerified = result.user.emailVerified;
      sendMsg(client.ws, {
        type: 'auth_ok',
        uid: result.user.uid,
        email: result.user.email,
        emailVerified: result.user.emailVerified,
      });
      return;
    }

    case 'list_rooms': {
      sendMsg(client.ws, { type: 'rooms_list', rooms: getRoomSummaries() });
      return;
    }

    case 'create_room': {
      const isOnlineMultiplayer = !msg.soloQuickStart;
      if (isOnlineMultiplayer && !client.authUid) {
        sendMsg(client.ws, {
          type: 'error',
          message: 'Please sign in to your survivor account before creating an online multiplayer room.',
        });
        return;
      }

      removeClientFromRoom(client, false);
      let code = generateRoomCode();
      while (rooms.has(code)) code = generateRoomCode();

      const levelId = Math.max(1, Math.min(TOTAL_LEVELS, Math.floor(msg.levelId || 1)));
      const maxPlayers = Math.max(2, Math.min(MAX_ROOM_PLAYERS, Math.floor(msg.maxPlayers || 8)));
      const safeName = sanitizePlayerName(msg.playerName || 'Survivor');
      const isPrivate = Boolean(msg.isPrivate) || Boolean(msg.soloQuickStart);
      const rawPassword = typeof msg.roomPassword === 'string' ? msg.roomPassword.trim() : '';
      const passwordHash = isPrivate && rawPassword.length > 0 ? hashRoomPassword(rawPassword) : null;
      const roomName = sanitizeRoomName(msg.roomName, safeName);

      const host = createPlayerState(
        client.id,
        client.authUid ?? msg.uid ?? null,
        safeName,
        0,
        levelId,
        true,
        msg.characterId
      );
      const now = Date.now();
      const roomState = createRoomState(code, host, levelId, maxPlayers, Math.random, {
        roomName,
        isPrivate,
        hasPassword: Boolean(passwordHash),
        createdAtMs: now,
      });

      if (msg.soloQuickStart) {
        resetRoomForMatch(roomState, levelId);
      }

      const reconnectToken = generateReconnectToken();
      const managed: ManagedRoom = {
        state: roomState,
        clients: new Map([[client.id, client]]),
        passwordHash,
        reconnectTokens: new Map([[client.id, reconnectToken]]),
        disconnectTimers: new Map(),
        lastTickMs: now,
        lastActivityMs: now,
      };
      rooms.set(code, managed);
      client.roomCode = code;
      sendMsg(client.ws, {
        type: 'room_joined',
        room: roomState,
        playerId: client.id,
        reconnectToken,
      });
      broadcastRoomList();
      return;
    }

    case 'join_room': {
      if (!client.authUid) {
        sendMsg(client.ws, {
          type: 'error',
          message: 'Please sign in to your survivor account before joining an online multiplayer room.',
        });
        return;
      }

      const code = String(msg.roomCode || '').trim().toUpperCase();
      const managed = rooms.get(code);
      if (!managed) {
        sendMsg(client.ws, { type: 'error', message: `Room "${code}" not found or has expired.` });
        return;
      }
      if (managed.passwordHash && !verifyRoomPassword(msg.roomPassword, managed.passwordHash)) {
        sendMsg(client.ws, {
          type: 'error',
          message: 'Incorrect passcode for this private room.',
        });
        return;
      }
      if (managed.state.players.length >= managed.state.maxPlayers) {
        sendMsg(client.ws, {
          type: 'error',
          message: `Room "${code}" is full (${managed.state.maxPlayers}/${managed.state.maxPlayers}).`,
        });
        return;
      }
      if (managed.state.phase !== 'lobby') {
        sendMsg(client.ws, { type: 'error', message: `Room "${code}" is already in progress.` });
        return;
      }

      removeClientFromRoom(client, false);
      const slotIdx = managed.state.players.length;
      const player = createPlayerState(
        client.id,
        client.authUid,
        sanitizePlayerName(msg.playerName || 'Survivor'),
        slotIdx,
        managed.state.levelId,
        false,
        msg.characterId
      );
      managed.state.players.push(player);
      managed.clients.set(client.id, client);
      const reconnectToken = generateReconnectToken();
      managed.reconnectTokens.set(client.id, reconnectToken);
      managed.lastActivityMs = Date.now();
      client.roomCode = code;

      sendMsg(client.ws, {
        type: 'room_joined',
        room: managed.state,
        playerId: client.id,
        reconnectToken,
      });
      broadcastRoomState(managed);
      broadcastRoomList();
      return;
    }

    case 'reconnect_room': {
      const code = String(msg.roomCode || '').trim().toUpperCase();
      const token = String(msg.reconnectToken || '').trim();
      const managed = rooms.get(code);
      if (!managed || !token) {
        sendMsg(client.ws, { type: 'error', message: 'Reconnect session expired.' });
        return;
      }

      if (msg.idToken && !client.authUid) {
        const verified = await verifyFirebaseIdToken(msg.idToken);
        if (verified.ok) {
          client.authUid = verified.user.uid;
          client.authEmail = verified.user.email;
          client.authVerified = verified.user.emailVerified;
        }
      }

      let matchedPlayerId: string | null = null;
      for (const [pid, storedToken] of managed.reconnectTokens.entries()) {
        if (storedToken === token) {
          matchedPlayerId = pid;
          break;
        }
      }
      if (!matchedPlayerId) {
        sendMsg(client.ws, { type: 'error', message: 'Invalid reconnect token.' });
        return;
      }

      const player = managed.state.players.find((p) => p.id === matchedPlayerId);
      if (!player) {
        sendMsg(client.ws, { type: 'error', message: 'Survivor slot no longer available.' });
        return;
      }

      // Verify ownership if the player slot was bound to an authenticated UID
      if (player.uid && client.authUid && player.uid !== client.authUid) {
        sendMsg(client.ws, { type: 'error', message: 'Account mismatch on reconnect.' });
        return;
      }

      const grace = managed.disconnectTimers.get(player.id);
      if (grace) {
        clearTimeout(grace.timer);
        managed.disconnectTimers.delete(player.id);
      }

      // Re-bind this live WebSocket to the preserved playerId so game state & host status stay intact
      client.id = player.id;
      client.roomCode = code;
      managed.clients.set(player.id, client);
      player.connected = true;
      managed.lastActivityMs = Date.now();

      sendMsg(client.ws, {
        type: 'room_joined',
        room: managed.state,
        playerId: player.id,
        reconnectToken: token,
      });
      broadcastEvents(managed, [
        {
          type: 'player_reconnected',
          actorId: player.id,
          actorName: player.name,
          message: `${player.name} reconnected to the room!`,
          timestamp: Date.now(),
        },
      ]);
      broadcastRoomState(managed);
      broadcastRoomList();
      return;
    }

    case 'leave_room': {
      removeClientFromRoom(client, false);
      sendMsg(client.ws, { type: 'rooms_list', rooms: getRoomSummaries() });
      return;
    }

    case 'toggle_ready': {
      if (!client.roomCode) return;
      const managed = rooms.get(client.roomCode);
      if (!managed || managed.state.phase !== 'lobby') return;
      const player = managed.state.players.find((p) => p.id === client.id);
      if (!player) return;
      player.ready = !player.ready;
      managed.lastActivityMs = Date.now();
      broadcastRoomState(managed);
      return;
    }

    case 'select_character': {
      if (!client.roomCode) return;
      const managed = rooms.get(client.roomCode);
      if (!managed || managed.state.phase !== 'lobby') return;
      const player = managed.state.players.find((p) => p.id === client.id);
      if (!player) return;
      applyPlayerCharacter(player, msg.characterId);
      managed.lastActivityMs = Date.now();
      broadcastRoomState(managed);
      return;
    }

    case 'set_level': {
      if (!client.roomCode) return;
      const managed = rooms.get(client.roomCode);
      if (!managed || managed.state.hostId !== client.id || managed.state.phase !== 'lobby') return;
      const lvl = Math.max(1, Math.min(TOTAL_LEVELS, Math.floor(msg.levelId || 1)));
      managed.state.levelId = lvl;
      const cfg = getLevelConfig(lvl);
      managed.state.timeRemaining = cfg.timeLimitSec;
      managed.lastActivityMs = Date.now();
      broadcastRoomState(managed);
      broadcastRoomList();
      return;
    }

    case 'update_room_settings': {
      if (!client.roomCode) return;
      const managed = rooms.get(client.roomCode);
      if (!managed || managed.state.hostId !== client.id || managed.state.phase !== 'lobby') return;
      if (typeof msg.isPrivate === 'boolean') {
        managed.state.isPrivate = msg.isPrivate;
        if (!msg.isPrivate) {
          managed.passwordHash = null;
          managed.state.hasPassword = false;
        }
      }
      if (typeof msg.roomName === 'string') {
        const host = managed.state.players.find((p) => p.id === managed.state.hostId);
        managed.state.roomName = sanitizeRoomName(msg.roomName, host?.name ?? 'Survivor');
      }
      managed.lastActivityMs = Date.now();
      broadcastRoomState(managed);
      broadcastRoomList();
      return;
    }

    case 'kick_player': {
      if (!client.roomCode) return;
      const managed = rooms.get(client.roomCode);
      if (!managed || managed.state.hostId !== client.id) return;
      const targetId = String(msg.targetPlayerId || '');
      if (!targetId || targetId === client.id) return;

      const targetPlayer = managed.state.players.find((p) => p.id === targetId);
      if (!targetPlayer) return;
      const targetClient = managed.clients.get(targetId);
      if (targetClient) {
        sendMsg(targetClient.ws, {
          type: 'kicked',
          reason: 'You were removed from the room by the host.',
        });
      }
      permanentlyRemovePlayerFromRoom(managed, targetId);
      if (rooms.has(managed.state.roomCode)) {
        broadcastEvents(managed, [
          {
            type: 'player_kicked',
            targetId,
            actorName: targetPlayer.name,
            message: `${targetPlayer.name} was removed by the host.`,
            timestamp: Date.now(),
          },
        ]);
      }
      return;
    }

    case 'start_match': {
      if (!client.roomCode) return;
      const managed = rooms.get(client.roomCode);
      if (!managed || managed.state.hostId !== client.id || managed.state.phase !== 'lobby') return;
      resetRoomForMatch(managed.state, managed.state.levelId);
      const now = Date.now();
      managed.lastTickMs = now;
      managed.lastActivityMs = now;
      broadcastRoomState(managed);
      broadcastRoomList();
      return;
    }

    case 'restart_match': {
      if (!client.roomCode) return;
      const managed = rooms.get(client.roomCode);
      if (!managed || managed.state.hostId !== client.id) return;
      const nextLevel = msg.levelId
        ? Math.max(1, Math.min(TOTAL_LEVELS, Math.floor(msg.levelId)))
        : managed.state.levelId;
      resetRoomForMatch(managed.state, nextLevel);
      const now = Date.now();
      managed.lastTickMs = now;
      managed.lastActivityMs = now;
      broadcastRoomState(managed);
      broadcastRoomList();
      return;
    }

    case 'player_update': {
      if (!client.roomCode) return;
      const managed = rooms.get(client.roomCode);
      if (!managed || managed.state.phase !== 'playing') return;
      const player = managed.state.players.find((p) => p.id === client.id);
      if (!player || !player.alive || player.escaped) return;

      if (!player.hidingLockerId) {
        const level = getLevelConfig(managed.state.levelId);
        // Server-side wall collision enforcement + anti-teleport clamp
        const dx = msg.x - player.x;
        const dz = msg.z - player.z;
        const dist = Math.hypot(dx, dz);
        let nx = msg.x;
        let nz = msg.z;
        if (dist > 3.5) {
          nx = player.x + (dx / dist) * 3.5;
          nz = player.z + (dz / dist) * 3.5;
        }
        const resolved = resolveCircleWallCollision(
          nx,
          nz,
          PLAYER_RADIUS,
          level,
          managed.state.secretPassages,
          managed.state.exitUnlocked
        );
        player.x = resolved.x;
        player.z = resolved.z;
        player.y = Math.max(0, Math.min(2.2, Number(msg.y) || 0));
        player.animState = msg.animState;
      }

      const charCfg = getCharacterConfig(player.characterId);
      const justActivatedPower =
        player.powerActiveTimer > 0 &&
        player.powerCooldownTimer > charCfg.powerCooldownSec - 0.5;
      const incomingStam = Math.max(0, Math.min(player.maxStamina, Number(msg.stamina) || 0));
      const incomingBat = Math.max(0, Math.min(100, Number(msg.battery) || 0));

      player.yaw = Number(msg.yaw) || 0;
      player.pitch = Math.max(-1.45, Math.min(1.45, Number(msg.pitch) || 0));
      player.stamina = justActivatedPower ? Math.max(player.stamina, incomingStam) : incomingStam;
      player.battery = justActivatedPower ? Math.max(player.battery, incomingBat) : incomingBat;
      player.flashlightOn = Boolean(msg.flashlightOn) && player.battery > 0 && !player.hidingLockerId;
      player.crouching = Boolean(msg.crouching) && !player.hidingLockerId;
      player.sprinting = Boolean(msg.sprinting) && !player.crouching && !player.hidingLockerId;
      player.jumping = Boolean(msg.jumping);
      managed.lastActivityMs = Date.now();
      return;
    }

    case 'activate_power': {
      if (!client.roomCode) return;
      const managed = rooms.get(client.roomCode);
      if (!managed || managed.state.phase !== 'playing') return;
      const events = handleActivatePower(managed.state, client.id, Date.now());
      if (events.length > 0) {
        managed.lastActivityMs = Date.now();
        broadcastEvents(managed, events);
        broadcastRoomState(managed);
      }
      return;
    }

    case 'fire_gun': {
      if (!client.roomCode) return;
      const managed = rooms.get(client.roomCode);
      if (!managed || managed.state.phase !== 'playing') return;
      const yaw = Number(msg.yaw) || 0;
      const pitch = Math.max(-1.45, Math.min(1.45, Number(msg.pitch) || 0));
      const events = handleFireGun(managed.state, client.id, yaw, pitch, Date.now());
      if (events.length > 0) {
        managed.lastActivityMs = Date.now();
        broadcastEvents(managed, events);
        broadcastRoomState(managed);
      }
      return;
    }

    case 'interact': {
      if (!client.roomCode) return;
      const managed = rooms.get(client.roomCode);
      if (!managed || managed.state.phase !== 'playing') return;
      const events = handlePlayerInteraction(
        managed.state,
        client.id,
        msg.action,
        msg.targetId,
        msg.holdDt ?? 0.25,
        Date.now()
      );
      managed.lastActivityMs = Date.now();
      if (events.length > 0) {
        broadcastEvents(managed, events);
        broadcastRoomState(managed);
      } else if (msg.action === 'generator') {
        broadcastRoomState(managed);
      }
      return;
    }
  }
}

async function startServer() {
  const app = express();
  const server = http.createServer(app);
  const wss = new WebSocketServer({ server, path: '/ws', maxPayload: 64 * 1024 });

  app.get('/api/health', (_req, res) => {
    res.json({
      status: 'ok',
      activeRooms: rooms.size,
      publicRooms: getRoomSummaries().length,
      connectedPlayers: clients.size,
      maxPlayersPerRoom: MAX_ROOM_PLAYERS,
    });
  });

  app.get('/api/rooms', (_req, res) => {
    res.json({ rooms: getRoomSummaries() });
  });

  wss.on('connection', (ws) => {
    const id = `srv-${Date.now().toString(36)}-${nextClientSeq++}`;
    const meta: ClientMeta = {
      id,
      ws,
      roomCode: null,
      authUid: null,
      authEmail: null,
      authVerified: false,
    };
    clients.set(ws, meta);
    sendMsg(ws, { type: 'welcome', playerId: id });
    sendMsg(ws, { type: 'rooms_list', rooms: getRoomSummaries() });

    ws.on('message', (raw) => {
      try {
        const parsed = JSON.parse(String(raw)) as ClientWSMessage;
        if (parsed && typeof parsed.type === 'string') {
          void handleMessage(meta, parsed).catch(() => {
            sendMsg(ws, { type: 'error', message: 'Failed to process multiplayer message.' });
          });
        }
      } catch {
        // Ignore malformed packets
      }
    });

    ws.on('close', () => {
      removeClientFromRoom(meta, true);
      clients.delete(ws);
    });
  });

  // Authoritative 20Hz simulation loop across all active rooms
  const simInterval = setInterval(() => {
    const now = Date.now();
    for (const managed of rooms.values()) {
      if (managed.state.phase !== 'playing') continue;
      const dt = Math.min(0.1, Math.max(0.01, (now - managed.lastTickMs) / 1000));
      managed.lastTickMs = now;
      const events = stepRoomSimulation(managed.state, dt, now);
      if (events.length > 0) {
        managed.lastActivityMs = now;
        broadcastEvents(managed, events);
      }
      broadcastRoomState(managed);
      if (managed.state.phase !== 'playing') {
        managed.lastActivityMs = now;
        broadcastRoomList();
      }
    }
  }, 50);

  // Automatic expired room reaper every 15s (idle lobbies, finished matches, abandoned rooms)
  const reaperInterval = setInterval(() => {
    const now = Date.now();
    let changed = false;
    for (const [code, managed] of rooms.entries()) {
      const expired = isRoomExpired({
        phase: managed.state.phase,
        lastActivityMs: managed.lastActivityMs,
        nowMs: now,
        connectedCount: managed.clients.size,
        totalPlayers: managed.state.players.length,
      });
      if (expired) {
        for (const c of managed.clients.values()) {
          c.roomCode = null;
          sendMsg(c.ws, {
            type: 'kicked',
            reason: 'Room closed due to inactivity.',
          });
        }
        cleanupRoomTimers(managed);
        rooms.delete(code);
        changed = true;
      }
    }
    if (changed) {
      broadcastRoomList();
    }
  }, 15_000);

  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const PORT = Number(process.env.PORT) || 3000;
  server.listen(PORT, '0.0.0.0', () => {
    console.log(`DON'T GET CAUGHT! online server running on http://0.0.0.0:${PORT}`);
  });

  const shutdown = () => {
    clearInterval(simInterval);
    clearInterval(reaperInterval);
    for (const managed of rooms.values()) {
      cleanupRoomTimers(managed);
    }
    wss.close();
    server.close(() => process.exit(0));
  };
  process.on('SIGTERM', shutdown);
  process.on('SIGINT', shutdown);
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
