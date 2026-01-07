/**
 * No-Op Sync Provider
 * 
 * A sync provider that does nothing - for local-only operation.
 */

import type { CRDTEntry } from '../crdt/index.js';
import type { 
  ISyncProvider, 
  SyncState, 
  SyncStateCallback, 
  ChangesCallback 
} from './ISyncProvider.js';

/**
 * Sync provider that does nothing (local-only mode)
 */
export class NoOpSync implements ISyncProvider {
  readonly mode = 'none' as const;

  private state: SyncState = {
    mode: 'none',
    status: 'idle',
    lastSync: null,
  };

  async start(): Promise<void> {
    // Nothing to do
  }

  async stop(): Promise<void> {
    // Nothing to do
  }

  async pushChanges(_changes: CRDTEntry<unknown>[]): Promise<void> {
    // Nothing to do - local only
  }

  async pullChanges(_since: number): Promise<CRDTEntry<unknown>[]> {
    // Nothing to do - local only
    return [];
  }

  getState(): SyncState {
    return this.state;
  }

  onStateChange(_callback: SyncStateCallback): () => void {
    // State never changes in no-op mode
    return () => {};
  }

  onChanges(_callback: ChangesCallback): () => void {
    // No external changes in no-op mode
    return () => {};
  }
}
