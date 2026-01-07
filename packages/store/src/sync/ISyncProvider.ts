/**
 * Sync Provider Interface
 * 
 * Abstraction over different sync mechanisms (none, file, server)
 */

import type { CRDTEntry } from '../crdt/index.js';

/**
 * Sync state for UI feedback
 */
export interface SyncState {
  mode: 'none' | 'file' | 'server' | 'websocket';
  status: 'idle' | 'syncing' | 'synced' | 'error';
  lastSync: number | null;
  error?: string | undefined;
}

/**
 * Result of a sync operation
 */
export interface SyncResult {
  success: boolean;
  pulled: number;
  pushed: number;
  error?: string | undefined;
}

/**
 * Callback for sync state changes
 */
export type SyncStateCallback = (state: SyncState) => void;

/**
 * Callback for incoming changes
 */
export type ChangesCallback = (changes: CRDTEntry<unknown>[]) => void;

/**
 * Sync provider interface
 */
export interface ISyncProvider {
  /**
   * Sync mode identifier
   */
  readonly mode: 'none' | 'file' | 'server' | 'websocket';

  /**
   * Start the sync provider (begin watching, connect, etc.)
   */
  start(): Promise<void>;

  /**
   * Stop the sync provider
   */
  stop(): Promise<void>;

  /**
   * Push local changes to the sync target
   */
  pushChanges(changes: CRDTEntry<unknown>[]): Promise<void>;

  /**
   * Pull remote changes since a timestamp
   */
  pullChanges(since: number): Promise<CRDTEntry<unknown>[]>;

  /**
   * Get current sync state
   */
  getState(): SyncState;

  /**
   * Subscribe to sync state changes
   * Returns an unsubscribe function
   */
  onStateChange(callback: SyncStateCallback): () => void;

  /**
   * Subscribe to incoming changes (real-time sync)
   * Returns an unsubscribe function
   */
  onChanges(callback: ChangesCallback): () => void;
}
