/**
 * Storage Interface
 * 
 * Abstraction over different storage backends (file, SQLite, IndexedDB)
 */

import type { CRDTEntry, EntityType } from '../crdt/index.js';

/**
 * Storage backend interface
 */
export interface IStorage {
  /**
   * Get the device ID for this storage instance
   */
  getDeviceId(): string;

  /**
   * Get a single entry by ID and type
   */
  get<T>(type: EntityType, id: string): Promise<CRDTEntry<T> | null>;

  /**
   * Get all entries of a given type (excluding tombstones)
   */
  getAll<T>(type: EntityType): Promise<CRDTEntry<T>[]>;

  /**
   * Get all entries including tombstones (for sync)
   */
  getAllIncludingDeleted<T>(type: EntityType): Promise<CRDTEntry<T>[]>;

  /**
   * Put an entry (insert or update via CRDT merge)
   */
  put<T>(entry: CRDTEntry<T>): Promise<void>;

  /**
   * Get all changes since a given timestamp (for sync)
   */
  getChangesSince(timestamp: number): Promise<CRDTEntry<unknown>[]>;

  /**
   * Apply a batch of changes from sync (performs CRDT merge)
   */
  applyChanges(changes: CRDTEntry<unknown>[]): Promise<void>;

  /**
   * Get the timestamp of the last sync
   */
  getLastSyncTime(): Promise<number>;

  /**
   * Set the timestamp of the last sync
   */
  setLastSyncTime(timestamp: number): Promise<void>;

  /**
   * Initialize the storage (create directories, etc.)
   */
  initialize(): Promise<void>;

  /**
   * Get the storage location as a string (for display)
   */
  getLocation(): string;
}
