/**
 * File-based Sync Provider
 * 
 * Watches a folder for changes and syncs CRDT entries across devices
 * via shared file storage (Dropbox, iCloud, OneDrive, etc.)
 */

import * as fs from 'node:fs';
import * as path from 'node:path';
import type { FSWatcher } from 'chokidar';
import type { CRDTEntry } from '../crdt/index.js';
import { mergeEntries } from '../crdt/index.js';
import type { 
  ISyncProvider, 
  SyncState, 
  SyncStateCallback, 
  ChangesCallback 
} from './ISyncProvider.js';

/**
 * Options for FileSync
 */
export interface FileSyncOptions {
  /** Path to the sync folder (e.g., ~/Dropbox/GTD/) */
  syncFolder: string;
  /** Name of the sync file (default: sync.jsonl) */
  syncFile?: string | undefined;
  /** Device ID for this instance */
  deviceId: string;
  /** Debounce time for file changes in ms (default: 500) */
  debounceMs?: number | undefined;
}

/**
 * File-based sync provider using folder watching
 */
export class FileSync implements ISyncProvider {
  readonly mode = 'file' as const;

  private readonly syncPath: string;
  private readonly deviceId: string;
  private readonly debounceMs: number;
  
  private watcher: FSWatcher | null = null;
  private debounceTimer: ReturnType<typeof setTimeout> | null = null;
  
  private state: SyncState = {
    mode: 'file',
    status: 'idle',
    lastSync: null,
  };
  
  private stateCallbacks: Set<SyncStateCallback> = new Set();
  private changesCallbacks: Set<ChangesCallback> = new Set();
  private localChanges: Set<string> = new Set(); // Track our own changes to ignore

  constructor(options: FileSyncOptions) {
    let syncFolder = options.syncFolder;
    // Expand ~ to home directory
    if (syncFolder.startsWith('~')) {
      syncFolder = path.join(process.env.HOME || '', syncFolder.slice(1));
    }
    
    this.syncPath = path.join(syncFolder, options.syncFile || 'sync.jsonl');
    this.deviceId = options.deviceId;
    this.debounceMs = options.debounceMs ?? 500;
  }

  private updateState(updates: Partial<SyncState>): void {
    this.state = { ...this.state, ...updates };
    for (const callback of this.stateCallbacks) {
      callback(this.state);
    }
  }

  async start(): Promise<void> {
    // Create sync folder if needed
    const dir = path.dirname(this.syncPath);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }

    // Create sync file if needed
    if (!fs.existsSync(this.syncPath)) {
      fs.writeFileSync(this.syncPath, '');
    }

    // Start watching for changes
    try {
      // Dynamic import of chokidar (ESM)
      const { watch } = await import('chokidar');
      
      this.watcher = watch(this.syncPath, {
        persistent: true,
        ignoreInitial: true,
        awaitWriteFinish: {
          stabilityThreshold: 300,
          pollInterval: 100,
        },
      });

      this.watcher.on('change', () => {
        this.handleFileChange();
      });

      this.updateState({ status: 'idle', error: undefined });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unknown error';
      this.updateState({ status: 'error', error: message });
    }
  }

  async stop(): Promise<void> {
    if (this.watcher) {
      await this.watcher.close();
      this.watcher = null;
    }
    
    if (this.debounceTimer) {
      clearTimeout(this.debounceTimer);
      this.debounceTimer = null;
    }
  }

  private handleFileChange(): void {
    // Debounce rapid changes
    if (this.debounceTimer) {
      clearTimeout(this.debounceTimer);
    }

    this.debounceTimer = setTimeout(async () => {
      try {
        // Read the sync file and notify callbacks of new changes
        const changes = await this.readSyncFile();
        
        // Filter out our own changes
        const externalChanges = changes.filter(
          entry => !this.localChanges.has(`${entry.type}:${entry.id}:${entry.modified}`)
        );

        if (externalChanges.length > 0) {
          for (const callback of this.changesCallbacks) {
            callback(externalChanges);
          }
        }

        this.updateState({ lastSync: Date.now() });
      } catch (error) {
        const message = error instanceof Error ? error.message : 'Unknown error';
        this.updateState({ status: 'error', error: message });
      }
    }, this.debounceMs);
  }

  private async readSyncFile(): Promise<CRDTEntry<unknown>[]> {
    if (!fs.existsSync(this.syncPath)) {
      return [];
    }

    const content = fs.readFileSync(this.syncPath, 'utf-8');
    const lines = content.split('\n');
    const entries = new Map<string, CRDTEntry<unknown>>();

    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed) continue;

      try {
        const entry = JSON.parse(trimmed) as CRDTEntry<unknown>;
        const key = `${entry.type}:${entry.id}`;
        
        const existing = entries.get(key);
        if (existing) {
          entries.set(key, mergeEntries(existing, entry));
        } else {
          entries.set(key, entry);
        }
      } catch {
        // Skip malformed lines
      }
    }

    return Array.from(entries.values());
  }

  async pushChanges(changes: CRDTEntry<unknown>[]): Promise<void> {
    if (changes.length === 0) return;

    this.updateState({ status: 'syncing' });

    try {
      // Track our changes so we can ignore them when the file watcher triggers
      for (const change of changes) {
        this.localChanges.add(`${change.type}:${change.id}:${change.modified}`);
      }

      // Append changes to sync file
      const lines = changes.map(entry => JSON.stringify(entry)).join('\n') + '\n';
      fs.appendFileSync(this.syncPath, lines);

      this.updateState({ status: 'idle', lastSync: Date.now() });

      // Clean up tracked changes after a delay
      setTimeout(() => {
        for (const change of changes) {
          this.localChanges.delete(`${change.type}:${change.id}:${change.modified}`);
        }
      }, 5000);
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unknown error';
      this.updateState({ status: 'error', error: message });
      throw error;
    }
  }

  async pullChanges(since: number): Promise<CRDTEntry<unknown>[]> {
    this.updateState({ status: 'syncing' });

    try {
      const allEntries = await this.readSyncFile();
      const changes = allEntries.filter(entry => entry.modified > since);
      
      this.updateState({ status: 'idle', lastSync: Date.now() });
      return changes;
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unknown error';
      this.updateState({ status: 'error', error: message });
      throw error;
    }
  }

  getState(): SyncState {
    return this.state;
  }

  onStateChange(callback: SyncStateCallback): () => void {
    this.stateCallbacks.add(callback);
    return () => {
      this.stateCallbacks.delete(callback);
    };
  }

  onChanges(callback: ChangesCallback): () => void {
    this.changesCallbacks.add(callback);
    return () => {
      this.changesCallbacks.delete(callback);
    };
  }

  /**
   * Compact the sync file by keeping only the latest state
   */
  async compact(): Promise<void> {
    const entries = await this.readSyncFile();
    const content = entries.map(entry => JSON.stringify(entry)).join('\n') + '\n';
    fs.writeFileSync(this.syncPath, content);
  }
}
