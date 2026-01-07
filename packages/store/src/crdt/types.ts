/**
 * CRDT Types for Local-First Sync
 * 
 * Uses Last-Writer-Wins (LWW) conflict resolution with vector clocks
 * for causal ordering across devices.
 */

/**
 * Vector clock for tracking causal ordering across devices
 * Maps device IDs to logical timestamps
 */
export type VectorClock = Record<string, number>;

/**
 * Entity types stored in the database
 */
export type EntityType = 'task' | 'context' | 'view';

/**
 * CRDT entry wrapper for any entity
 * Contains the entity data plus sync metadata
 */
export interface CRDTEntry<T> {
  /** Unique identifier for this entity */
  id: string;
  /** Entity type for deserialization */
  type: EntityType;
  /** The actual entity data */
  value: T;
  /** Vector clock for causal ordering */
  clock: VectorClock;
  /** Unix timestamp of last modification */
  modified: number;
  /** Device ID that made this change */
  device: string;
  /** Tombstone flag for deletions */
  deleted: boolean;
}

/**
 * Result of comparing two vector clocks
 */
export type ClockComparison = 
  | 'before'      // a happened before b
  | 'after'       // a happened after b
  | 'concurrent'  // a and b are concurrent (conflict)
  | 'equal';      // a and b are the same

/**
 * Compare two vector clocks to determine causal ordering
 */
export function compareClocks(a: VectorClock, b: VectorClock): ClockComparison {
  const allDevices = new Set([...Object.keys(a), ...Object.keys(b)]);
  
  let aBeforeB = false;
  let bBeforeA = false;
  
  for (const device of allDevices) {
    const aTime = a[device] ?? 0;
    const bTime = b[device] ?? 0;
    
    if (aTime < bTime) {
      aBeforeB = true;
    } else if (aTime > bTime) {
      bBeforeA = true;
    }
  }
  
  if (aBeforeB && bBeforeA) {
    return 'concurrent';
  } else if (aBeforeB) {
    return 'before';
  } else if (bBeforeA) {
    return 'after';
  } else {
    return 'equal';
  }
}

/**
 * Merge two vector clocks by taking the maximum of each component
 */
export function mergeClocks(a: VectorClock, b: VectorClock): VectorClock {
  const result: VectorClock = { ...a };
  
  for (const [device, time] of Object.entries(b)) {
    result[device] = Math.max(result[device] ?? 0, time);
  }
  
  return result;
}

/**
 * Increment a vector clock for a specific device
 */
export function incrementClock(clock: VectorClock, deviceId: string): VectorClock {
  return {
    ...clock,
    [deviceId]: (clock[deviceId] ?? 0) + 1,
  };
}

/**
 * Create a new vector clock with a single device entry
 */
export function createClock(deviceId: string): VectorClock {
  return { [deviceId]: 1 };
}

/**
 * Merge two CRDT entries using Last-Writer-Wins strategy
 * In case of concurrent updates, the one with the later timestamp wins
 * If timestamps are equal, use device ID as tiebreaker for determinism
 */
export function mergeEntries<T>(
  local: CRDTEntry<T>,
  remote: CRDTEntry<T>,
): CRDTEntry<T> {
  const comparison = compareClocks(local.clock, remote.clock);
  
  switch (comparison) {
    case 'after':
      // Local is newer, keep local
      return {
        ...local,
        clock: mergeClocks(local.clock, remote.clock),
      };
      
    case 'before':
      // Remote is newer, use remote
      return {
        ...remote,
        clock: mergeClocks(local.clock, remote.clock),
      };
      
    case 'equal':
      // Same state, merge clocks just in case
      return {
        ...local,
        clock: mergeClocks(local.clock, remote.clock),
      };
      
    case 'concurrent':
      // Conflict! Use LWW with timestamp, then device ID as tiebreaker
      const winner = 
        local.modified > remote.modified ? local :
        remote.modified > local.modified ? remote :
        local.device > remote.device ? local : remote;
      
      return {
        ...winner,
        clock: mergeClocks(local.clock, remote.clock),
      };
  }
}

/**
 * Create a new CRDT entry for an entity
 */
export function createEntry<T>(
  id: string,
  type: EntityType,
  value: T,
  deviceId: string,
): CRDTEntry<T> {
  return {
    id,
    type,
    value,
    clock: createClock(deviceId),
    modified: Date.now(),
    device: deviceId,
    deleted: false,
  };
}

/**
 * Update an existing CRDT entry
 */
export function updateEntry<T>(
  entry: CRDTEntry<T>,
  value: T,
  deviceId: string,
): CRDTEntry<T> {
  return {
    ...entry,
    value,
    clock: incrementClock(entry.clock, deviceId),
    modified: Date.now(),
    device: deviceId,
  };
}

/**
 * Mark a CRDT entry as deleted (tombstone)
 */
export function deleteEntry<T>(
  entry: CRDTEntry<T>,
  deviceId: string,
): CRDTEntry<T> {
  return {
    ...entry,
    deleted: true,
    clock: incrementClock(entry.clock, deviceId),
    modified: Date.now(),
    device: deviceId,
  };
}

/**
 * Generate a unique device ID
 */
export function generateDeviceId(): string {
  const timestamp = Date.now().toString(36);
  const random = Math.random().toString(36).substring(2, 9);
  return `${timestamp}-${random}`;
}

/**
 * Generate a unique entity ID
 */
export function generateId(): string {
  const timestamp = Date.now().toString(36);
  const random = Math.random().toString(36).substring(2, 9);
  return `${timestamp}-${random}`;
}
