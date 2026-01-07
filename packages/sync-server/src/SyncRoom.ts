/**
 * Sync Room
 * 
 * A room represents a shared GTD database that multiple devices can sync to.
 * Each room maintains its own set of CRDT entries and connected clients.
 */

import type { WebSocket } from 'ws';
import type { CRDTEntry, VectorClock } from './protocol.js';

/**
 * Compare two vector clocks
 */
function compareClocks(a: VectorClock, b: VectorClock): 'before' | 'after' | 'equal' | 'concurrent' {
  let aBeforeB = false;
  let bBeforeA = false;

  const allDevices = new Set([...Object.keys(a), ...Object.keys(b)]);

  for (const device of allDevices) {
    const aVal = a[device] ?? 0;
    const bVal = b[device] ?? 0;

    if (aVal < bVal) aBeforeB = true;
    if (bVal < aVal) bBeforeA = true;
  }

  if (aBeforeB && bBeforeA) return 'concurrent';
  if (aBeforeB) return 'before';
  if (bBeforeA) return 'after';
  return 'equal';
}

/**
 * Merge two vector clocks (take max of each component)
 */
function mergeClocks(a: VectorClock, b: VectorClock): VectorClock {
  const result: VectorClock = { ...a };
  for (const [device, val] of Object.entries(b)) {
    result[device] = Math.max(result[device] ?? 0, val);
  }
  return result;
}

/**
 * Merge two CRDT entries using LWW (Last-Writer-Wins)
 */
function mergeEntries<T>(local: CRDTEntry<T>, remote: CRDTEntry<T>): CRDTEntry<T> {
  const comparison = compareClocks(local.clock, remote.clock);

  let winner: CRDTEntry<T>;

  if (comparison === 'after' || comparison === 'equal') {
    winner = local;
  } else if (comparison === 'before') {
    winner = remote;
  } else {
    // Concurrent: use timestamp, then device ID as tiebreaker
    if (remote.modified > local.modified) {
      winner = remote;
    } else if (local.modified > remote.modified) {
      winner = local;
    } else {
      winner = remote.device > local.device ? remote : local;
    }
  }

  return {
    ...winner,
    clock: mergeClocks(local.clock, remote.clock),
  };
}

/**
 * Connected client info
 */
interface Client {
  ws: WebSocket;
  deviceId: string;
}

/**
 * Sync Room - manages CRDT state for a shared database
 */
export class SyncRoom {
  readonly id: string;
  
  private entries: Map<string, CRDTEntry> = new Map();
  private clients: Map<WebSocket, Client> = new Map();

  constructor(id: string) {
    this.id = id;
  }

  /**
   * Make a unique key for an entry
   */
  private makeKey(type: string, id: string): string {
    return `${type}:${id}`;
  }

  /**
   * Add a client to the room
   */
  join(ws: WebSocket, deviceId: string): number {
    this.clients.set(ws, { ws, deviceId });
    return this.clients.size;
  }

  /**
   * Remove a client from the room
   */
  leave(ws: WebSocket): number {
    this.clients.delete(ws);
    return this.clients.size;
  }

  /**
   * Check if room is empty
   */
  isEmpty(): boolean {
    return this.clients.size === 0;
  }

  /**
   * Get count of connected devices
   */
  getDeviceCount(): number {
    return this.clients.size;
  }

  /**
   * Apply entries from a client, merge with existing, return merged entries
   */
  applyChanges(entries: CRDTEntry[], fromDevice: string): CRDTEntry[] {
    const merged: CRDTEntry[] = [];

    for (const entry of entries) {
      const key = this.makeKey(entry.type, entry.id);
      const existing = this.entries.get(key);

      if (existing) {
        const mergedEntry = mergeEntries(existing, entry);
        this.entries.set(key, mergedEntry);
        merged.push(mergedEntry);
      } else {
        this.entries.set(key, entry);
        merged.push(entry);
      }
    }

    return merged;
  }

  /**
   * Get all entries modified since a timestamp
   */
  getChangesSince(since: number): CRDTEntry[] {
    const changes: CRDTEntry[] = [];
    for (const entry of this.entries.values()) {
      if (entry.modified > since) {
        changes.push(entry);
      }
    }
    return changes;
  }

  /**
   * Broadcast changes to all clients except the sender
   */
  broadcast(entries: CRDTEntry[], fromDevice: string, excludeWs?: WebSocket): void {
    const message = JSON.stringify({
      type: 'changes',
      roomId: this.id,
      entries,
      fromDevice,
    });

    for (const [ws, client] of this.clients) {
      if (ws !== excludeWs && ws.readyState === ws.OPEN) {
        ws.send(message);
      }
    }
  }

  /**
   * Get all entries (for persistence)
   */
  getAllEntries(): CRDTEntry[] {
    return Array.from(this.entries.values());
  }

  /**
   * Load entries (from persistence)
   */
  loadEntries(entries: CRDTEntry[]): void {
    for (const entry of entries) {
      const key = this.makeKey(entry.type, entry.id);
      this.entries.set(key, entry);
    }
  }
}
