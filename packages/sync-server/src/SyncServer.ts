/**
 * GTD Sync Server
 * 
 * WebSocket server that enables real-time sync between GTD clients.
 * Uses CRDT for conflict-free merging of concurrent changes.
 */

import { WebSocketServer, WebSocket } from 'ws';
import type { IncomingMessage } from 'node:http';
import type { 
  ClientMessage, 
  ServerMessage, 
  CRDTEntry,
  JoinMessage,
  PushMessage,
  PullMessage,
} from './protocol.js';
import { SyncRoom } from './SyncRoom.js';

/**
 * Server options
 */
export interface SyncServerOptions {
  /** Port to listen on */
  port: number;
  /** Optional authentication token */
  authToken?: string | undefined;
  /** Room idle timeout in ms (default: 1 hour) */
  roomIdleTimeoutMs?: number | undefined;
}

/**
 * Client state tracked by server
 */
interface ClientState {
  deviceId: string | null;
  rooms: Set<string>;
}

/**
 * GTD Sync Server
 */
export class SyncServer {
  private wss: WebSocketServer | null = null;
  private rooms: Map<string, SyncRoom> = new Map();
  private clientStates: Map<WebSocket, ClientState> = new Map();
  private options: Required<SyncServerOptions>;
  private roomCleanupTimers: Map<string, ReturnType<typeof setTimeout>> = new Map();

  constructor(options: SyncServerOptions) {
    this.options = {
      port: options.port,
      authToken: options.authToken ?? '',
      roomIdleTimeoutMs: options.roomIdleTimeoutMs ?? 60 * 60 * 1000, // 1 hour
    };
  }

  /**
   * Start the server
   */
  start(): Promise<void> {
    return new Promise((resolve, reject) => {
      try {
        this.wss = new WebSocketServer({ 
          port: this.options.port,
          path: '/sync',
        });

        this.wss.on('connection', (ws, req) => this.handleConnection(ws, req));
        this.wss.on('error', (error) => {
          console.error('[SyncServer] WebSocket server error:', error);
        });

        this.wss.on('listening', () => {
          console.log(`[SyncServer] Listening on port ${this.options.port}`);
          resolve();
        });
      } catch (error) {
        reject(error);
      }
    });
  }

  /**
   * Stop the server
   */
  async stop(): Promise<void> {
    // Clear all room timers
    for (const timer of this.roomCleanupTimers.values()) {
      clearTimeout(timer);
    }
    this.roomCleanupTimers.clear();

    // Close all connections
    if (this.wss) {
      for (const ws of this.wss.clients) {
        ws.close(1000, 'Server shutting down');
      }

      return new Promise((resolve) => {
        this.wss!.close(() => {
          this.wss = null;
          this.rooms.clear();
          this.clientStates.clear();
          resolve();
        });
      });
    }
  }

  /**
   * Get server stats
   */
  getStats(): { rooms: number; clients: number } {
    return {
      rooms: this.rooms.size,
      clients: this.clientStates.size,
    };
  }

  /**
   * Handle new WebSocket connection
   */
  private handleConnection(ws: WebSocket, req: IncomingMessage): void {
    console.log(`[SyncServer] New connection from ${req.socket.remoteAddress}`);

    // Initialize client state
    this.clientStates.set(ws, {
      deviceId: null,
      rooms: new Set(),
    });

    ws.on('message', (data) => this.handleMessage(ws, data));
    ws.on('close', () => this.handleClose(ws));
    ws.on('error', (error) => {
      console.error('[SyncServer] WebSocket error:', error);
    });
  }

  /**
   * Handle incoming message
   */
  private handleMessage(ws: WebSocket, data: unknown): void {
    try {
      const message: ClientMessage = JSON.parse(String(data));
      
      switch (message.type) {
        case 'join':
          this.handleJoin(ws, message);
          break;
        case 'leave':
          this.handleLeave(ws, message.roomId);
          break;
        case 'push':
          this.handlePush(ws, message);
          break;
        case 'pull':
          this.handlePull(ws, message);
          break;
        case 'ping':
          this.send(ws, { type: 'pong', timestamp: Date.now() });
          break;
        default:
          this.sendError(ws, 'UNKNOWN_MESSAGE', 'Unknown message type');
      }
    } catch (error) {
      console.error('[SyncServer] Error handling message:', error);
      this.sendError(ws, 'PARSE_ERROR', 'Failed to parse message');
    }
  }

  /**
   * Handle join room request
   */
  private handleJoin(ws: WebSocket, message: JoinMessage): void {
    const { roomId, deviceId, token } = message;

    // Verify auth token if configured
    if (this.options.authToken && token !== this.options.authToken) {
      this.sendError(ws, 'AUTH_FAILED', 'Invalid authentication token');
      return;
    }

    // Get or create room
    let room = this.rooms.get(roomId);
    if (!room) {
      room = new SyncRoom(roomId);
      this.rooms.set(roomId, room);
      console.log(`[SyncServer] Created room: ${roomId}`);
    }

    // Cancel any pending cleanup
    const cleanupTimer = this.roomCleanupTimers.get(roomId);
    if (cleanupTimer) {
      clearTimeout(cleanupTimer);
      this.roomCleanupTimers.delete(roomId);
    }

    // Join room
    const deviceCount = room.join(ws, deviceId);
    
    // Update client state
    const state = this.clientStates.get(ws)!;
    state.deviceId = deviceId;
    state.rooms.add(roomId);

    console.log(`[SyncServer] Device ${deviceId} joined room ${roomId} (${deviceCount} devices)`);

    this.send(ws, {
      type: 'joined',
      roomId,
      deviceCount,
    });
  }

  /**
   * Handle leave room request
   */
  private handleLeave(ws: WebSocket, roomId: string): void {
    const room = this.rooms.get(roomId);
    if (!room) return;

    const deviceCount = room.leave(ws);
    
    // Update client state
    const state = this.clientStates.get(ws);
    if (state) {
      state.rooms.delete(roomId);
    }

    console.log(`[SyncServer] Device left room ${roomId} (${deviceCount} devices remaining)`);

    this.send(ws, { type: 'left', roomId });

    // Schedule room cleanup if empty
    if (room.isEmpty()) {
      this.scheduleRoomCleanup(roomId);
    }
  }

  /**
   * Handle push changes
   */
  private handlePush(ws: WebSocket, message: PushMessage): void {
    const { roomId, entries } = message;
    const state = this.clientStates.get(ws);

    if (!state?.deviceId || !state.rooms.has(roomId)) {
      this.sendError(ws, 'NOT_IN_ROOM', 'Not joined to room');
      return;
    }

    const room = this.rooms.get(roomId);
    if (!room) {
      this.sendError(ws, 'ROOM_NOT_FOUND', 'Room not found');
      return;
    }

    // Apply changes and get merged results
    const merged = room.applyChanges(entries, state.deviceId);

    // Broadcast to other clients
    room.broadcast(merged, state.deviceId, ws);

    console.log(`[SyncServer] Device ${state.deviceId} pushed ${entries.length} entries to ${roomId}`);
  }

  /**
   * Handle pull request
   */
  private handlePull(ws: WebSocket, message: PullMessage): void {
    const { roomId, since } = message;
    const state = this.clientStates.get(ws);

    if (!state?.deviceId || !state.rooms.has(roomId)) {
      this.sendError(ws, 'NOT_IN_ROOM', 'Not joined to room');
      return;
    }

    const room = this.rooms.get(roomId);
    if (!room) {
      this.sendError(ws, 'ROOM_NOT_FOUND', 'Room not found');
      return;
    }

    const entries = room.getChangesSince(since);

    this.send(ws, {
      type: 'changes',
      roomId,
      entries,
      fromDevice: 'server',
    });

    console.log(`[SyncServer] Sent ${entries.length} entries to device ${state.deviceId} (since ${since})`);
  }

  /**
   * Handle client disconnect
   */
  private handleClose(ws: WebSocket): void {
    const state = this.clientStates.get(ws);
    if (!state) return;

    // Leave all rooms
    for (const roomId of state.rooms) {
      const room = this.rooms.get(roomId);
      if (room) {
        room.leave(ws);
        if (room.isEmpty()) {
          this.scheduleRoomCleanup(roomId);
        }
      }
    }

    this.clientStates.delete(ws);
    console.log(`[SyncServer] Device ${state.deviceId} disconnected`);
  }

  /**
   * Schedule cleanup of an empty room
   */
  private scheduleRoomCleanup(roomId: string): void {
    const timer = setTimeout(() => {
      const room = this.rooms.get(roomId);
      if (room?.isEmpty()) {
        this.rooms.delete(roomId);
        console.log(`[SyncServer] Cleaned up empty room: ${roomId}`);
      }
      this.roomCleanupTimers.delete(roomId);
    }, this.options.roomIdleTimeoutMs);

    this.roomCleanupTimers.set(roomId, timer);
  }

  /**
   * Send a message to a client
   */
  private send(ws: WebSocket, message: ServerMessage): void {
    if (ws.readyState === ws.OPEN) {
      ws.send(JSON.stringify(message));
    }
  }

  /**
   * Send an error to a client
   */
  private sendError(ws: WebSocket, code: string, message: string): void {
    this.send(ws, { type: 'error', code, message });
  }
}
