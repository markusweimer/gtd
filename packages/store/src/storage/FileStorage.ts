/**
 * File-based Storage Backend
 * 
 * Stores CRDT entries in a JSONL file, compatible with the existing
 * GTD app format but with added sync metadata.
 */

import * as fs from 'node:fs';
import * as path from 'node:path';
import type { IStorage } from './IStorage.js';
import type { CRDTEntry, EntityType } from '../crdt/index.js';
import { mergeEntries, generateDeviceId } from '../crdt/index.js';

/**
 * Metadata stored alongside the main database
 */
interface StorageMetadata {
  deviceId: string;
  lastSyncTime: number;
}

/**
 * File-based storage using JSONL format
 */
export class FileStorage implements IStorage {
  private readonly dbPath: string;
  private readonly metaPath: string;
  private deviceId: string = '';
  private cache: Map<string, CRDTEntry<unknown>> | null = null;

  constructor(dbPath: string) {
    // Expand ~ to home directory
    if (dbPath.startsWith('~')) {
      dbPath = path.join(process.env.HOME || '', dbPath.slice(1));
    }
    this.dbPath = dbPath;
    this.metaPath = dbPath.replace(/\.jsonl$/, '.meta.json');
  }

  /**
   * Make a unique key for an entry
   */
  private makeKey(type: EntityType, id: string): string {
    return `${type}:${id}`;
  }

  /**
   * Parse a key back to type and id
   */
  private parseKey(key: string): { type: EntityType; id: string } {
    const [type, ...idParts] = key.split(':');
    return { type: type as EntityType, id: idParts.join(':') };
  }

  getDeviceId(): string {
    return this.deviceId;
  }

  async initialize(): Promise<void> {
    // Create directory if needed
    const dir = path.dirname(this.dbPath);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }

    // Load or create metadata
    if (fs.existsSync(this.metaPath)) {
      const meta: StorageMetadata = JSON.parse(
        fs.readFileSync(this.metaPath, 'utf-8')
      );
      this.deviceId = meta.deviceId;
    } else {
      this.deviceId = generateDeviceId();
      await this.saveMetadata({ deviceId: this.deviceId, lastSyncTime: 0 });
    }

    // Create database file if needed
    if (!fs.existsSync(this.dbPath)) {
      fs.writeFileSync(this.dbPath, '');
    }
  }

  private async saveMetadata(meta: StorageMetadata): Promise<void> {
    fs.writeFileSync(this.metaPath, JSON.stringify(meta, null, 2));
  }

  private async loadMetadata(): Promise<StorageMetadata> {
    if (fs.existsSync(this.metaPath)) {
      return JSON.parse(fs.readFileSync(this.metaPath, 'utf-8'));
    }
    return { deviceId: this.deviceId, lastSyncTime: 0 };
  }

  /**
   * Load all entries from disk into cache
   */
  private async loadCache(): Promise<Map<string, CRDTEntry<unknown>>> {
    if (this.cache) {
      return this.cache;
    }

    const entries = new Map<string, CRDTEntry<unknown>>();

    if (!fs.existsSync(this.dbPath)) {
      this.cache = entries;
      return entries;
    }

    const content = fs.readFileSync(this.dbPath, 'utf-8');
    const lines = content.split('\n');

    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed) continue;

      try {
        const entry = JSON.parse(trimmed) as CRDTEntry<unknown>;
        const key = this.makeKey(entry.type, entry.id);
        
        // If we already have this entry, merge using CRDT rules
        const existing = entries.get(key);
        if (existing) {
          entries.set(key, mergeEntries(existing, entry));
        } else {
          entries.set(key, entry);
        }
      } catch (error) {
        console.warn('Skipping malformed JSONL line:', trimmed);
      }
    }

    this.cache = entries;
    return entries;
  }

  /**
   * Append an entry to the file
   */
  private async appendEntry(entry: CRDTEntry<unknown>): Promise<void> {
    const line = JSON.stringify(entry) + '\n';
    fs.appendFileSync(this.dbPath, line);
    
    // Update cache
    if (this.cache) {
      const key = this.makeKey(entry.type, entry.id);
      const existing = this.cache.get(key);
      if (existing) {
        this.cache.set(key, mergeEntries(existing, entry));
      } else {
        this.cache.set(key, entry);
      }
    }
  }

  async get<T>(type: EntityType, id: string): Promise<CRDTEntry<T> | null> {
    const cache = await this.loadCache();
    const key = this.makeKey(type, id);
    const entry = cache.get(key) as CRDTEntry<T> | undefined;
    
    if (!entry || entry.deleted) {
      return null;
    }
    
    return entry;
  }

  async getAll<T>(type: EntityType): Promise<CRDTEntry<T>[]> {
    const cache = await this.loadCache();
    const results: CRDTEntry<T>[] = [];

    for (const entry of cache.values()) {
      if (entry.type === type && !entry.deleted) {
        results.push(entry as CRDTEntry<T>);
      }
    }

    return results;
  }

  async getAllIncludingDeleted<T>(type: EntityType): Promise<CRDTEntry<T>[]> {
    const cache = await this.loadCache();
    const results: CRDTEntry<T>[] = [];

    for (const entry of cache.values()) {
      if (entry.type === type) {
        results.push(entry as CRDTEntry<T>);
      }
    }

    return results;
  }

  async put<T>(entry: CRDTEntry<T>): Promise<void> {
    const cache = await this.loadCache();
    const key = this.makeKey(entry.type, entry.id);
    const existing = cache.get(key);

    if (existing) {
      // Merge with existing using CRDT rules
      const merged = mergeEntries(existing, entry as CRDTEntry<unknown>);
      await this.appendEntry(merged);
    } else {
      await this.appendEntry(entry as CRDTEntry<unknown>);
    }
  }

  async getChangesSince(timestamp: number): Promise<CRDTEntry<unknown>[]> {
    const cache = await this.loadCache();
    const changes: CRDTEntry<unknown>[] = [];

    for (const entry of cache.values()) {
      if (entry.modified > timestamp) {
        changes.push(entry);
      }
    }

    return changes;
  }

  async applyChanges(changes: CRDTEntry<unknown>[]): Promise<void> {
    for (const change of changes) {
      await this.put(change);
    }
  }

  async getLastSyncTime(): Promise<number> {
    const meta = await this.loadMetadata();
    return meta.lastSyncTime;
  }

  async setLastSyncTime(timestamp: number): Promise<void> {
    const meta = await this.loadMetadata();
    meta.lastSyncTime = timestamp;
    await this.saveMetadata(meta);
  }

  getLocation(): string {
    return this.dbPath;
  }

  /**
   * Invalidate the cache (for testing or after external file changes)
   */
  invalidateCache(): void {
    this.cache = null;
  }

  /**
   * Compact the database by writing only the latest state
   */
  async compact(): Promise<void> {
    const cache = await this.loadCache();
    
    // Write compacted content
    let content = '';
    for (const entry of cache.values()) {
      content += JSON.stringify(entry) + '\n';
    }
    
    fs.writeFileSync(this.dbPath, content);
  }
}
