/**
 * CRDT Module
 * 
 * Exports all CRDT types and utilities for local-first sync
 */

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
} from './types.js';
