import type {
  ClientWSMessage,
  GameEventMessage,
  PlayerAnimState,
  RoomSnapshot,
  RoomSummary,
  ServerWSMessage,
} from '../shared/types';

export interface MultiplayerCallbacks {
  onConnectionChange?: (connected: boolean) => void;
  onWelcome?: (playerId: string) => void;
  onRoomsList?: (rooms: RoomSummary[]) => void;
  onRoomJoined?: (room: RoomSnapshot, playerId: string) => void;
  onRoomState?: (room: RoomSnapshot) => void;
  onGameEvent?: (event: GameEventMessage) => void;
  onError?: (message: string) => void;
}

export class MultiplayerClient {
  private ws: WebSocket | null = null;
  private callbacks: MultiplayerCallbacks = {};
  private reconnectTimer: number | null = null;
  private disposed = false;
  private pendingQueue: ClientWSMessage[] = [];
  private lastUpdateSentMs = 0;

  public playerId: string | null = null;
  public connected = false;

  public setCallbacks(cb: MultiplayerCallbacks): void {
    this.callbacks = cb;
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
        this.connected = true;
        this.callbacks.onConnectionChange?.(true);
        while (this.pendingQueue.length > 0) {
          const msg = this.pendingQueue.shift();
          if (msg) this.send(msg);
        }
      };

      ws.onmessage = (ev) => {
        try {
          const msg = JSON.parse(String(ev.data)) as ServerWSMessage;
          switch (msg.type) {
            case 'welcome':
              this.playerId = msg.playerId;
              this.callbacks.onWelcome?.(msg.playerId);
              break;
            case 'rooms_list':
              this.callbacks.onRoomsList?.(msg.rooms);
              break;
            case 'room_joined':
              this.playerId = msg.playerId;
              this.callbacks.onRoomJoined?.(msg.room, msg.playerId);
              break;
            case 'room_state':
              this.callbacks.onRoomState?.(msg.room);
              break;
            case 'game_event':
              this.callbacks.onGameEvent?.(msg.event);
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
        this.connected = false;
        this.callbacks.onConnectionChange?.(false);
        this.ws = null;
        if (!this.disposed) {
          this.reconnectTimer = window.setTimeout(() => this.connect(), 1500);
        }
      };

      ws.onerror = () => {
        // Handled cleanly by onclose
      };
    } catch {
      if (!this.disposed) {
        this.reconnectTimer = window.setTimeout(() => this.connect(), 1500);
      }
    }
  }

  public send(msg: ClientWSMessage): void {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(msg));
    } else {
      if (msg.type !== 'player_update') {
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
    soloQuickStart?: boolean;
    characterId?: string;
  }): void {
    this.send({ type: 'create_room', ...opts });
  }

  public joinRoom(
    roomCode: string,
    playerName: string,
    uid: string | null,
    characterId?: string
  ): void {
    this.send({ type: 'join_room', roomCode, playerName, uid, characterId });
  }

  public selectCharacter(characterId: string): void {
    this.send({ type: 'select_character', characterId });
  }

  public activatePower(): void {
    this.send({ type: 'activate_power' });
  }

  public leaveRoom(): void {
    this.send({ type: 'leave_room' });
  }

  public toggleReady(): void {
    this.send({ type: 'toggle_ready' });
  }

  public setLevel(levelId: number): void {
    this.send({ type: 'set_level', levelId });
  }

  public startMatch(): void {
    this.send({ type: 'start_match' });
  }

  public restartMatch(levelId?: number): void {
    this.send({ type: 'restart_match', levelId });
  }

  public dispose(): void {
    this.disposed = true;
    if (this.reconnectTimer !== null) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    this.ws?.close();
    this.ws = null;
  }
}
