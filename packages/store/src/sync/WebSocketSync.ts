/**
 * WebSocket Sync Provider
 * 
 * Syncs CRDT entries via WebSocket connection to a sync server.
 * Supports automatic reconnection and offline queuing.
 * 
 * Note: This provider is designed for browser environments.
 * For Node.js, use the 'ws' package with this provider.
 */

import type { CRDTEntry } from '../crdt/index.js';
import type { 
  ISyncProvider, 
  SyncState, 
  SyncStateCallback, 
  ChangesCallback 
} from './ISyncProvider.js';

/**
 * WebSocket message types (must match server protocol)
 */
interface JoinMessage {
  type: 'join';
  roomId: string;
  deviceId: string;
  token?: string | undefined;
}

interface PushMessage {
  type: 'push';
  roomId: string;
  entries: CRDTEntry<unknown>[];
}

interface PullMessage {
  type: 'pull';
  roomId: string;
  since: number;
}

interface ServerChangesMessage {
  type: 'changes';
  roomId: string;
  entries: CRDTEntry<unknown>[];
  fromDevice: string;
}

interface ServerJoinedMessage {
  type: 'joined';
  roomId: string;
  deviceCount: number;
}

interface ServerErrorMessage {
  type: 'error';
  code: string;
  message: string;
}

type ServerMessage = 
  | ServerChangesMessage 
  | ServerJoinedMessage 
  | ServerErrorMessage 
  | { type: 'pong'; timestamp: number } 
  | { type: 'left'; roomId: string };

/**
 * Options for WebSocketSync
 */
export interface WebSocketSyncOptions {
  /** WebSocket server URL (e.g., ws://localhost:8080/sync) */
  serverUrl: string;
  /** Room ID (typically user ID or database ID) */
  roomId: string;
  /** Device ID for this client */
  deviceId: string;
  /** Optional authentication token */
  token?: string | undefined;
  /** Reconnect delay in ms (default: 1000) */
  reconnectDelayMs?: number | undefined;
  /** Max reconnect delay in ms (default: 30000) */
  maxReconnectDelayMs?: number | undefined;
  /** Ping interval in ms (default: 30000) */
  pingIntervalMs?: number | undefined;
}

/**
 * WebSocket-based sync provider
 */
export class WebSocketSync implements ISyncProvider {
  readonly mode = 'websocket' as const;

  private readonly serverUrl: string;
  private readonly roomId: string;
  private readonly deviceId: string;
  private readonly token?: string | undefined;
  private readonly reconnectDelayMs: number;
  private readonly maxReconnectDelayMs: number;
  private readonly pingIntervalMs: number;

  private ws: WebSocket | null = null;
  private reconnectAttempts = 0;
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private pingTimer: ReturnType<typeof setInterval> | null = null;
  private pendingChanges: CRDTEntry<unknown>[] = [];
  private isStarted = false;

  private state: SyncState = {
    mode: 'websocket',
    status: 'idle',
    lastSync: null,
    error: undefined,
  };

  private stateCallbacks: Set<SyncStateCallback> = new Set();
  private changesCallbacks: Set<ChangesCallback> = new Set();

  constructor(options: WebSocketSyncOptions) {
    this.serverUrl = options.serverUrl;
    this.roomId = options.roomId;
    this.deviceId = options.deviceId;
    this.token = options.token;
    this.reconnectDelayMs = options.reconnectDelayMs ?? 1000;
    this.maxReconnectDelayMs = options.maxReconnectDelayMs ?? 30000;
    this.pingIntervalMs = options.pingIntervalMs ?? 30000;
  }

  getState(): SyncState {
    return { ...this.state };
  }

  onStateChange(callback: SyncStateCallback): () => void {
    this.stateCallbacks.add(callback);
    return () => this.stateCallbacks.delete(callback);
  }

  onChanges(callback: ChangesCallback): () => void {
    this.changesCallbacks.add(callback);
    return () => this.changesCallbacks.delete(callback);
  }

  async start(): Promise<void> {
    this.isStarted = true;
    this.connect();
  }

  async stop(): Promise<void> {
    this.isStarted = false;
    this.cleanup();
    this.updateState({ status: 'idle', error: undefined });
  }

  async pushChanges(entries: CRDTEntry<unknown>[]): Promise<void> {
    if (entries.length === 0) return;

    if (this.ws?.readyState === WebSocket.OPEN) {
      this.sendMessage({
        type: 'push',
        roomId: this.roomId,
        entries,
      });
    } else {
      // Queue for later
      this.pendingChanges.push(...entries);
    }
  }

  async pullChanges(since: number): Promise<CRDTEntry<unknown>[]> {
    // Pull is handled by the server pushing changes to us
    // We can request a full sync by sending a pull message
    if (this.ws?.readyState === WebSocket.OPEN) {
      this.sendMessage({
        type: 'pull',
        roomId: this.roomId,
        since,
      });
    }
    // Changes will come back via onChanges callback
    return [];
  }

  /**
   * Connect to the WebSocket server
   */
  private connect(): void {
    if (!this.isStarted) return;

    this.cleanup();
    this.updateState({ status: 'syncing' });

    try {
      this.ws = new WebSocket(this.serverUrl);

      this.ws.onopen = () => this.handleOpen();
      this.ws.onmessage = (event) => this.handleMessage(event);
      this.ws.onclose = (event) => this.handleClose(event);
      this.ws.onerror = () => this.handleError(new Error('WebSocket error'));
    } catch (error) {
      this.handleError(error);
    }
  }

  /**
   * Handle connection open
   */
  private handleOpen(): void {
    console.log('[WebSocketSync] Connected to server');
    this.reconnectAttempts = 0;

    // Join the room
    const joinMessage: JoinMessage = {
      type: 'join',
      roomId: this.roomId,
      deviceId: this.deviceId,
    };
    if (this.token) {
      joinMessage.token = this.token;
    }
    this.sendMessage(joinMessage);

    // Start ping timer
    this.pingTimer = setInterval(() => {
      if (this.ws?.readyState === WebSocket.OPEN) {
        this.ws.send(JSON.stringify({ type: 'ping' }));
      }
    }, this.pingIntervalMs);
  }

  /**
   * Handle incoming message
   */
  private handleMessage(event: MessageEvent): void {
    try {
      const message: ServerMessage = JSON.parse(String(event.data));

      switch (message.type) {
        case 'joined':
          console.log(`[WebSocketSync] Joined room ${message.roomId} (${message.deviceCount} devices)`);
          this.updateState({ status: 'synced', error: undefined, lastSync: Date.now() });
          
          // Flush pending changes
          if (this.pendingChanges.length > 0) {
            this.pushChanges(this.pendingChanges);
            this.pendingChanges = [];
          }
          break;

        case 'changes':
          console.log(`[WebSocketSync] Received ${message.entries.length} changes from ${message.fromDevice}`);
          this.updateState({ lastSync: Date.now() });
          
          // Notify listeners
          for (const callback of this.changesCallbacks) {
            callback(message.entries);
          }
          break;

        case 'error':
          console.error(`[WebSocketSync] Server error: ${message.code} - ${message.message}`);
          this.updateState({ error: message.message });
          break;

        case 'left':
          console.log(`[WebSocketSync] Left room ${message.roomId}`);
          break;

        case 'pong':
          // Heartbeat received
          break;
      }
    } catch (error) {
      console.error('[WebSocketSync] Error parsing message:', error);
    }
  }

  /**
   * Handle connection close
   */
  private handleClose(event: { code: number; reason: string }): void {
    console.log(`[WebSocketSync] Connection closed: ${event.code} ${event.reason}`);
    this.cleanup();

    if (this.isStarted && event.code !== 1000) {
      this.updateState({ status: 'error', error: 'Connection lost' });
      this.scheduleReconnect();
    } else {
      this.updateState({ status: 'idle' });
    }
  }

  /**
   * Handle connection error
   */
  private handleError(error: unknown): void {
    console.error('[WebSocketSync] Connection error:', error);
    this.updateState({ 
      status: 'error', 
      error: error instanceof Error ? error.message : 'Connection error' 
    });
  }

  /**
   * Schedule a reconnection attempt
   */
  private scheduleReconnect(): void {
    if (!this.isStarted) return;

    const delay = Math.min(
      this.reconnectDelayMs * Math.pow(2, this.reconnectAttempts),
      this.maxReconnectDelayMs
    );
    this.reconnectAttempts++;

    console.log(`[WebSocketSync] Reconnecting in ${delay}ms (attempt ${this.reconnectAttempts})`);

    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = null;
      this.connect();
    }, delay);
  }

  /**
   * Send a message to the server
   */
  private sendMessage(message: JoinMessage | PushMessage | PullMessage | { type: 'ping' }): void {
    if (this.ws?.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(message));
    }
  }

  /**
   * Update state and notify listeners
   */
  private updateState(update: Partial<SyncState>): void {
    this.state = { ...this.state, ...update };
    for (const callback of this.stateCallbacks) {
      callback(this.state);
    }
  }

  /**
   * Cleanup resources
   */
  private cleanup(): void {
    if (this.pingTimer) {
      clearInterval(this.pingTimer);
      this.pingTimer = null;
    }
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    if (this.ws) {
      this.ws.onopen = null;
      this.ws.onmessage = null;
      this.ws.onclose = null;
      this.ws.onerror = null;
      if (this.ws.readyState === WebSocket.OPEN) {
        this.ws.close(1000);
      }
      this.ws = null;
    }
  }
}
