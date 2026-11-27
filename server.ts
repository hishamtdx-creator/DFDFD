import express from 'express';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import { WebSocketServer, WebSocket } from 'ws';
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
}

interface ManagedRoom {
  state: RoomSnapshot;
  clients: Map<string, ClientMeta>;
  lastTickMs: number;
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
    const host = s.players.find((p) => p.id === s.hostId) ?? s.players[0];
    const lvl = getLevelConfig(s.levelId);
    list.push({
      roomCode: s.roomCode,
      hostName: host?.name ?? 'Host',
      levelId: s.levelId,
      levelName: lvl.name,
      playerCount: s.players.length,
      maxPlayers: s.maxPlayers,
      phase: s.phase,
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

function removeClientFromRoom(client: ClientMeta): void {
  if (!client.roomCode) return;
  const managed = rooms.get(client.roomCode);
  client.roomCode = null;
  if (!managed) return;

  managed.clients.delete(client.id);
  const idx = managed.state.players.findIndex((p) => p.id === client.id);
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
    rooms.delete(managed.state.roomCode);
  } else {
    if (managed.state.hostId === client.id) {
      const nextHost = managed.state.players[0];
      managed.state.hostId = nextHost.id;
      nextHost.isHost = true;
      nextHost.ready = true;
    }
    broadcastRoomState(managed);
  }
  broadcastRoomList();
}

function handleMessage(client: ClientMeta, msg: ClientWSMessage): void {
  switch (msg.type) {
    case 'list_rooms': {
      sendMsg(client.ws, { type: 'rooms_list', rooms: getRoomSummaries() });
      return;
    }

    case 'create_room': {
      removeClientFromRoom(client);
      let code = generateRoomCode();
      while (rooms.has(code)) code = generateRoomCode();
      const levelId = Math.max(1, Math.min(TOTAL_LEVELS, Math.floor(msg.levelId || 1)));
      const maxPlayers = Math.max(2, Math.min(5, Math.floor(msg.maxPlayers || 5)));
      const host = createPlayerState(
        client.id,
        msg.uid ?? null,
        sanitizePlayerName(msg.playerName || 'Survivor'),
        0,
        levelId,
        true,
        msg.characterId
      );
      const roomState = createRoomState(code, host, levelId, maxPlayers);
      if (msg.soloQuickStart) {
        resetRoomForMatch(roomState, levelId);
      }
      const managed: ManagedRoom = {
        state: roomState,
        clients: new Map([[client.id, client]]),
        lastTickMs: Date.now(),
      };
      rooms.set(code, managed);
      client.roomCode = code;
      sendMsg(client.ws, { type: 'room_joined', room: roomState, playerId: client.id });
      broadcastRoomList();
      return;
    }

    case 'join_room': {
      const code = String(msg.roomCode || '').trim().toUpperCase();
      const managed = rooms.get(code);
      if (!managed) {
        sendMsg(client.ws, { type: 'error', message: `Room "${code}" not found.` });
        return;
      }
      if (managed.state.players.length >= managed.state.maxPlayers) {
        sendMsg(client.ws, { type: 'error', message: `Room "${code}" is full (${managed.state.maxPlayers}/${managed.state.maxPlayers}).` });
        return;
      }
      if (managed.state.phase !== 'lobby') {
        sendMsg(client.ws, { type: 'error', message: `Room "${code}" is already in progress.` });
        return;
      }

      removeClientFromRoom(client);
      const slotIdx = managed.state.players.length;
      const player = createPlayerState(
        client.id,
        msg.uid ?? null,
        sanitizePlayerName(msg.playerName || 'Survivor'),
        slotIdx,
        managed.state.levelId,
        false,
        msg.characterId
      );
      managed.state.players.push(player);
      managed.clients.set(client.id, client);
      client.roomCode = code;

      sendMsg(client.ws, { type: 'room_joined', room: managed.state, playerId: client.id });
      broadcastRoomState(managed);
      broadcastRoomList();
      return;
    }

    case 'leave_room': {
      removeClientFromRoom(client);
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
      broadcastRoomState(managed);
      broadcastRoomList();
      return;
    }

    case 'start_match': {
      if (!client.roomCode) return;
      const managed = rooms.get(client.roomCode);
      if (!managed || managed.state.hostId !== client.id || managed.state.phase !== 'lobby') return;
      resetRoomForMatch(managed.state, managed.state.levelId);
      managed.lastTickMs = Date.now();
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
      managed.lastTickMs = Date.now();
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
      return;
    }

    case 'activate_power': {
      if (!client.roomCode) return;
      const managed = rooms.get(client.roomCode);
      if (!managed || managed.state.phase !== 'playing') return;
      const events = handleActivatePower(managed.state, client.id, Date.now());
      if (events.length > 0) {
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
  const wss = new WebSocketServer({ server, path: '/ws' });

  app.get('/api/health', (_req, res) => {
    res.json({
      status: 'ok',
      activeRooms: rooms.size,
      connectedPlayers: clients.size,
    });
  });

  app.get('/api/rooms', (_req, res) => {
    res.json({ rooms: getRoomSummaries() });
  });

  wss.on('connection', (ws) => {
    const id = `srv-${Date.now().toString(36)}-${nextClientSeq++}`;
    const meta: ClientMeta = { id, ws, roomCode: null };
    clients.set(ws, meta);
    sendMsg(ws, { type: 'welcome', playerId: id });
    sendMsg(ws, { type: 'rooms_list', rooms: getRoomSummaries() });

    ws.on('message', (raw) => {
      try {
        const parsed = JSON.parse(String(raw)) as ClientWSMessage;
        if (parsed && typeof parsed.type === 'string') {
          handleMessage(meta, parsed);
        }
      } catch {
        // Ignore malformed packets
      }
    });

    ws.on('close', () => {
      removeClientFromRoom(meta);
      clients.delete(ws);
    });
  });

  // Authoritative 20Hz simulation loop across all active rooms
  setInterval(() => {
    const now = Date.now();
    for (const managed of rooms.values()) {
      if (managed.state.phase !== 'playing') continue;
      const dt = Math.min(0.1, Math.max(0.01, (now - managed.lastTickMs) / 1000));
      managed.lastTickMs = now;
      const events = stepRoomSimulation(managed.state, dt, now);
      if (events.length > 0) {
        broadcastEvents(managed, events);
      }
      broadcastRoomState(managed);
      if (managed.state.phase !== 'playing') {
        broadcastRoomList();
      }
    }
  }, 50);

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

  const PORT = 3000;
  server.listen(PORT, '0.0.0.0', () => {
    console.log(`DON'T GET CAUGHT! server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
