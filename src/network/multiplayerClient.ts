import type {
  ClientWSMessage,
  GameEventMessage,
  PlayerAnimState,
  RoomSnapshot,
  RoomSummary,
  ServerWSMessage,
} from '../shared/types';

import type { ReleaseFeatureFlags } from '../shared/shopCatalog';

export type ConnectionState = 'connected' | 'reconnecting' | 'disconnected';

export interface MultiplayerCallbacks {
  onConnectionChange?: (connected: boolean, state: ConnectionState) => void;
  onLatencyUpdate?: (latencyMs: number) => void;
  onAuthResult?: (ok: boolean, message?: string) => void;
  onFeatureFlags?: (flags: ReleaseFeatureFlags) => void;
  onWelcome?: (playerId: string) => void;
  onRoomsList?: (rooms: RoomSummary[]) => void;
  onRoomJoined?: (room: RoomSnapshot, playerId: string) => void;
  onRoomState?: (room: RoomSnapshot) => void;
  onGameEvent?: (event: GameEventMessage) => void;
  onKicked?: (reason: string) => void;
  onError?: (message: string) => void;
}

export class MultiplayerClient {
  private ws: WebSocket | null = null;
  private callbacks: MultiplayerCallbacks = {};
  private reconnectTimer: number | null = null;
  private pingTimer: number | null = null;
  private disposed = false;
  private pendingQueue: ClientWSMessage[] = [];
  private lastUpdateSentMs = 0;
  private reconnectAttempt = 0;

  private authIdToken: string | null = null;
  private activeRoomCode: string | null = null;
  private activeReconnectToken: string | null = null;

  public playerId: string | null = null;
  public connected = false;
  public connectionState: ConnectionState = 'disconnected';
  public latencyMs: number | null = null;

  public setCallbacks(cb: MultiplayerCallbacks): void {
    this.callbacks = cb;
  }

  public authenticate(idToken: string | null): void {
    this.authIdToken = idToken;
    if (idToken && this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify({ type: 'authenticate', idToken } satisfies ClientWSMessage));
    }
  }

  public connect(): void {
    if (this.disposed) return;
    if (this.ws && (this.ws.readyState === WebSocket.OPEN || this.ws.readyState === WebSocket.CONNECTING)) {
      return;
    }

    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const url = `${proto}//${window.location.host}/ws`;

    try {
      const ws = new WebSocket(url);
      this.ws = ws;

      ws.onopen = () => {
        const wasReconnecting = this.reconnectAttempt > 0;
        this.reconnectAttempt = 0;
        this.connected = true;
        this.connectionState = 'connected';
        this.callbacks.onConnectionChange?.(true, 'connected');

        if (this.authIdToken) {
          ws.send(JSON.stringify({ type: 'authenticate', idToken: this.authIdToken } satisfies ClientWSMessage));
        }

        // Automatically rejoin active room after an unexpected connection drop
        if (wasReconnecting && this.activeRoomCode && this.activeReconnectToken) {
          ws.send(
            JSON.stringify({
              type: 'reconnect_room',
              roomCode: this.activeRoomCode,
              reconnectToken: this.activeReconnectToken,
              idToken: this.authIdToken ?? undefined,
            } satisfies ClientWSMessage)
          );
        }

        while (this.pendingQueue.length > 0) {
          const msg = this.pendingQueue.shift();
          if (msg) this.send(msg);
        }

        this.startHeartbeat();
      };

      ws.onmessage = (ev) => {
        try {
          const msg = JSON.parse(String(ev.data)) as ServerWSMessage;
          switch (msg.type) {
            case 'welcome':
              this.playerId = msg.playerId;
              this.callbacks.onWelcome?.(msg.playerId);
              break;
            case 'auth_ok':
              this.callbacks.onAuthResult?.(true);
              break;
            case 'auth_error':
              this.callbacks.onAuthResult?.(false, msg.message);
              break;
            case 'pong': {
              const rtt = Math.max(1, Math.round(Date.now() - msg.ts));
              this.latencyMs = rtt;
              this.callbacks.onLatencyUpdate?.(rtt);
              break;
            }
            case 'feature_flags':
              this.callbacks.onFeatureFlags?.(msg.flags);
              break;
            case 'rooms_list':
              this.callbacks.onRoomsList?.(msg.rooms);
              break;
            case 'room_joined':
              this.playerId = msg.playerId;
              this.activeRoomCode = msg.room.roomCode;
              if (msg.reconnectToken) {
                this.activeReconnectToken = msg.reconnectToken;
              }
              this.callbacks.onRoomJoined?.(msg.room, msg.playerId);
              break;
            case 'room_state':
              this.activeRoomCode = msg.room.roomCode;
              this.callbacks.onRoomState?.(msg.room);
              break;
            case 'game_event':
              this.callbacks.onGameEvent?.(msg.event);
              break;
            case 'kicked':
              this.activeRoomCode = null;
              this.activeReconnectToken = null;
              this.callbacks.onKicked?.(msg.reason);
              break;
            case 'error':
              this.callbacks.onError?.(msg.message);
              break;
          }
        } catch {
          // Ignore malformed server payload
        }
      };

      ws.onclose = () => {
        this.stopHeartbeat();
        this.connected = false;
        this.ws = null;
        if (!this.disposed) {
          this.reconnectAttempt++;
          this.connectionState = 'reconnecting';
          this.callbacks.onConnectionChange?.(false, 'reconnecting');
          const delayMs = Math.min(8000, 1000 * Math.pow(1.4, Math.min(5, this.reconnectAttempt - 1)));
          this.reconnectTimer = window.setTimeout(() => this.connect(), delayMs);
        } else {
          this.connectionState = 'disconnected';
          this.callbacks.onConnectionChange?.(false, 'disconnected');
        }
      };

      ws.onerror = () => {
        // Handled cleanly by onclose
      };
    } catch {
      if (!this.disposed) {
        this.reconnectAttempt++;
        this.connectionState = 'reconnecting';
        this.callbacks.onConnectionChange?.(false, 'reconnecting');
        this.reconnectTimer = window.setTimeout(() => this.connect(), 1500);
      }
    }
  }

  private startHeartbeat(): void {
    this.stopHeartbeat();
    const sendPing = () => {
      if (this.ws && this.ws.readyState === WebSocket.OPEN) {
        this.ws.send(JSON.stringify({ type: 'ping', ts: Date.now() } satisfies ClientWSMessage));
      }
    };
    sendPing();
    this.pingTimer = window.setInterval(sendPing, 5000);
  }

  private stopHeartbeat(): void {
    if (this.pingTimer !== null) {
      clearInterval(this.pingTimer);
      this.pingTimer = null;
    }
  }

  public send(msg: ClientWSMessage): void {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(msg));
    } else {
      if (msg.type !== 'player_update' && msg.type !== 'ping') {
        this.pendingQueue.push(msg);
      }
    }
  }

  public sendPlayerUpdate(payload: {
    x: number;
    y: number;
    z: number;
    yaw: number;
    pitch: number;
    stamina: number;
    battery: number;
    flashlightOn: boolean;
    crouching: boolean;
    sprinting: boolean;
    jumping: boolean;
    animState: PlayerAnimState;
  }): void {
    const now = performance.now();
    if (now - this.lastUpdateSentMs < 48) return; // ~20Hz throttle
    this.lastUpdateSentMs = now;
    this.send({ type: 'player_update', ...payload });
  }

  public sendInteract(
    action: 'key' | 'generator' | 'medkit' | 'gun' | 'locker' | 'secret' | 'exit',
    targetId: string,
    holdDt?: number
  ): void {
    this.send({ type: 'interact', action, targetId, holdDt });
  }

  public fireGun(yaw: number, pitch: number): void {
    this.send({ type: 'fire_gun', yaw, pitch });
  }

  public requestRoomList(): void {
    this.send({ type: 'list_rooms' });
  }

  public createRoom(opts: {
    playerName: string;
    uid: string | null;
    levelId: number;
    maxPlayers: number;
    roomName?: string;
    isPrivate?: boolean;
    roomPassword?: string;
    soloQuickStart?: boolean;
    characterId?: string;
    skinId?: string;
    flashlightId?: string;
    emoteId?: string;
    powerVfxId?: string;
  }): void {
    this.send({ type: 'create_room', ...opts });
  }

  public joinRoom(
    roomCode: string,
    playerName: string,
    uid: string | null,
    characterId?: string,
    roomPassword?: string,
    cosmetics?: { skinId?: string; flashlightId?: string; emoteId?: string; powerVfxId?: string }
  ): void {
    this.send({
      type: 'join_room',
      roomCode,
      playerName,
      uid,
      characterId,
      roomPassword,
      ...cosmetics,
    });
  }

  public quickMatch(opts: {
    playerName: string;
    characterId?: string;
    skinId?: string;
    flashlightId?: string;
    emoteId?: string;
    powerVfxId?: string;
    levelId?: number;
  }): void {
    this.send({ type: 'quick_match', ...opts });
  }

  public selectCharacter(characterId: string): void {
    this.send({ type: 'select_character', characterId });
  }

  public updateCosmetics(cosmetics: {
    skinId?: string;
    flashlightId?: string;
    emoteId?: string;
    powerVfxId?: string;
  }): void {
    this.send({ type: 'update_cosmetics', ...cosmetics });
  }

  public activatePower(adminPreview = false): void {
    this.send({ type: 'activate_power', adminPreview });
  }

  public triggerEmote(emoteId?: string): void {
    this.send({ type: 'trigger_emote', emoteId });
  }

  public adminSetFlags(flags: Omit<ReleaseFeatureFlags, 'updatedAtMs'>): void {
    this.send({ type: 'admin_set_flags', ...flags });
  }

  public leaveRoom(): void {
    this.activeRoomCode = null;
    this.activeReconnectToken = null;
    this.send({ type: 'leave_room' });
  }

  public toggleReady(): void {
    this.send({ type: 'toggle_ready' });
  }

  public setLevel(levelId: number): void {
    this.send({ type: 'set_level', levelId });
  }

  public updateRoomSettings(opts: { isPrivate?: boolean; roomName?: string }): void {
    this.send({ type: 'update_room_settings', ...opts });
  }

  public kickPlayer(targetPlayerId: string): void {
    this.send({ type: 'kick_player', targetPlayerId });
  }

  public startMatch(): void {
    this.send({ type: 'start_match' });
  }

  public restartMatch(levelId?: number): void {
    this.send({ type: 'restart_match', levelId });
  }

  public dispose(): void {
    this.disposed = true;
    this.stopHeartbeat();
    if (this.reconnectTimer !== null) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    this.ws?.close();
    this.ws = null;
  }
}
