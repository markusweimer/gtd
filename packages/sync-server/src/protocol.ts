/**
 * Sync Protocol Types
 * 
 * Defines the WebSocket message protocol for GTD sync.
 */

/**
 * Vector clock for CRDT ordering
 */
export interface VectorClock {
  [deviceId: string]: number;
}

/**
 * CRDT Entry (matches @gtd/store CRDTEntry)
 */
export interface CRDTEntry<T = unknown> {
  id: string;
  type: 'task' | 'context' | 'view';
  value: T;
  clock: VectorClock;
  modified: number;
  device: string;
  deleted: boolean;
}

/**
 * Client -> Server Messages
 */
export type ClientMessage =
  | JoinMessage
  | LeaveMessage
  | PushMessage
  | PullMessage
  | PingMessage;

export interface JoinMessage {
  type: 'join';
  roomId: string;
  deviceId: string;
  token?: string | undefined;
}

export interface LeaveMessage {
  type: 'leave';
  roomId: string;
}

export interface PushMessage {
  type: 'push';
  roomId: string;
  entries: CRDTEntry[];
}

export interface PullMessage {
  type: 'pull';
  roomId: string;
  since: number;
}

export interface PingMessage {
  type: 'ping';
}

/**
 * Server -> Client Messages
 */
export type ServerMessage =
  | JoinedMessage
  | LeftMessage
  | ChangesMessage
  | ErrorMessage
  | PongMessage;

export interface JoinedMessage {
  type: 'joined';
  roomId: string;
  deviceCount: number;
}

export interface LeftMessage {
  type: 'left';
  roomId: string;
}

export interface ChangesMessage {
  type: 'changes';
  roomId: string;
  entries: CRDTEntry[];
  fromDevice: string;
}

export interface ErrorMessage {
  type: 'error';
  code: string;
  message: string;
}

export interface PongMessage {
  type: 'pong';
  timestamp: number;
}
