/**
 * @gtd/store - Local-first sync-enabled data store for GTD
 * 
 * This package provides a sync-enabled storage layer for GTD applications.
 * It supports local-only operation as well as file-based sync (Dropbox, iCloud, etc.)
 * and can be extended to support server-based sync.
 */

// Main store
export { GTDStore, type GTDStoreOptions, type CreateTaskOptions } from './GTDStore.js';

// CRDT types and utilities
export {
  type VectorClock,
  type EntityType,
  type CRDTEntry,
  type ClockComparison,
  compareClocks,
  mergeClocks,
  incrementClock,
  createClock,
  mergeEntries,
  createEntry,
  updateEntry,
  deleteEntry,
  generateDeviceId,
  generateId,
} from './crdt/index.js';

// Storage
export type { IStorage } from './storage/index.js';
export { FileStorage } from './storage/index.js';

// Sync providers
export type { 
  ISyncProvider, 
  SyncState, 
  SyncResult,
  SyncStateCallback,
  ChangesCallback,
} from './sync/index.js';
export { 
  NoOpSync, 
  FileSync, 
  type FileSyncOptions,
  WebSocketSync,
  type WebSocketSyncOptions,
} from './sync/index.js';

// Re-export shared types for convenience
export {
  type GTDTask,
  type GTDContext,
  type GTDView,
  type TaskId,
  type ContextId,
  type ViewId,
  type TaskFilter,
  TaskStatus,
  INBOX_PARENT_ID,
  DEFAULT_VIEWS,
  DEFAULT_VIEW_ALL,
  DEFAULT_VIEW_PROJECTS,
  DEFAULT_VIEW_ACTIONS,
  isInboxItem,
  isProject,
  isActionable,
  isNextAction,
  getChildIds,
  getAncestorIds,
  getDescendantIds,
  taskMatchesFilter,
} from '@gtd/shared';
