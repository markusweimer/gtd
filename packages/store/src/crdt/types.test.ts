/**
 * Tests for CRDT types and utilities
 */

import { describe, it, expect } from 'vitest';
import {
  compareClocks,
  mergeClocks,
  incrementClock,
  createClock,
  mergeEntries,
  createEntry,
  updateEntry,
  deleteEntry,
  type CRDTEntry,
} from './types.js';

describe('Vector Clock Operations', () => {
  describe('compareClocks', () => {
    it('should return "equal" for identical clocks', () => {
      const a = { deviceA: 1, deviceB: 2 };
      const b = { deviceA: 1, deviceB: 2 };
      expect(compareClocks(a, b)).toBe('equal');
    });

    it('should return "before" when a is strictly before b', () => {
      const a = { deviceA: 1 };
      const b = { deviceA: 2 };
      expect(compareClocks(a, b)).toBe('before');
    });

    it('should return "after" when a is strictly after b', () => {
      const a = { deviceA: 3 };
      const b = { deviceA: 1 };
      expect(compareClocks(a, b)).toBe('after');
    });

    it('should return "concurrent" for concurrent clocks', () => {
      const a = { deviceA: 2, deviceB: 1 };
      const b = { deviceA: 1, deviceB: 2 };
      expect(compareClocks(a, b)).toBe('concurrent');
    });

    it('should handle missing device entries', () => {
      const a = { deviceA: 1 };
      const b = { deviceB: 1 };
      expect(compareClocks(a, b)).toBe('concurrent');
    });

    it('should return "before" when a has subset of b', () => {
      const a = { deviceA: 1 };
      const b = { deviceA: 1, deviceB: 1 };
      expect(compareClocks(a, b)).toBe('before');
    });
  });

  describe('mergeClocks', () => {
    it('should take maximum of each component', () => {
      const a = { deviceA: 2, deviceB: 1 };
      const b = { deviceA: 1, deviceB: 3 };
      expect(mergeClocks(a, b)).toEqual({ deviceA: 2, deviceB: 3 });
    });

    it('should include devices from both clocks', () => {
      const a = { deviceA: 1 };
      const b = { deviceB: 2 };
      expect(mergeClocks(a, b)).toEqual({ deviceA: 1, deviceB: 2 });
    });
  });

  describe('incrementClock', () => {
    it('should increment existing device entry', () => {
      const clock = { deviceA: 1 };
      expect(incrementClock(clock, 'deviceA')).toEqual({ deviceA: 2 });
    });

    it('should create new device entry if missing', () => {
      const clock = { deviceA: 1 };
      expect(incrementClock(clock, 'deviceB')).toEqual({ deviceA: 1, deviceB: 1 });
    });

    it('should not mutate original clock', () => {
      const clock = { deviceA: 1 };
      incrementClock(clock, 'deviceA');
      expect(clock).toEqual({ deviceA: 1 });
    });
  });

  describe('createClock', () => {
    it('should create clock with single device at 1', () => {
      expect(createClock('device1')).toEqual({ device1: 1 });
    });
  });
});

describe('CRDT Entry Operations', () => {
  const deviceId = 'test-device';

  describe('createEntry', () => {
    it('should create an entry with correct metadata', () => {
      const entry = createEntry('task-1', 'task', { title: 'Test' }, deviceId);
      
      expect(entry.id).toBe('task-1');
      expect(entry.type).toBe('task');
      expect(entry.value).toEqual({ title: 'Test' });
      expect(entry.clock).toEqual({ [deviceId]: 1 });
      expect(entry.device).toBe(deviceId);
      expect(entry.deleted).toBe(false);
      expect(entry.modified).toBeGreaterThan(0);
    });
  });

  describe('updateEntry', () => {
    it('should update value and increment clock', () => {
      const original = createEntry('task-1', 'task', { title: 'Original' }, deviceId);
      const updated = updateEntry(original, { title: 'Updated' }, deviceId);
      
      expect(updated.value).toEqual({ title: 'Updated' });
      expect(updated.clock[deviceId]).toBe(2);
      expect(updated.modified).toBeGreaterThanOrEqual(original.modified);
    });
  });

  describe('deleteEntry', () => {
    it('should mark entry as deleted', () => {
      const original = createEntry('task-1', 'task', { title: 'Test' }, deviceId);
      const deleted = deleteEntry(original, deviceId);
      
      expect(deleted.deleted).toBe(true);
      expect(deleted.clock[deviceId]).toBe(2);
    });
  });

  describe('mergeEntries', () => {
    it('should keep local when local is strictly after remote', () => {
      const local: CRDTEntry<{ title: string }> = {
        id: 'task-1',
        type: 'task',
        value: { title: 'Local' },
        clock: { deviceA: 2 },
        modified: 2000,
        device: 'deviceA',
        deleted: false,
      };
      const remote: CRDTEntry<{ title: string }> = {
        id: 'task-1',
        type: 'task',
        value: { title: 'Remote' },
        clock: { deviceA: 1 },
        modified: 1000,
        device: 'deviceA',
        deleted: false,
      };

      const merged = mergeEntries(local, remote);
      expect(merged.value.title).toBe('Local');
    });

    it('should use remote when remote is strictly after local', () => {
      const local: CRDTEntry<{ title: string }> = {
        id: 'task-1',
        type: 'task',
        value: { title: 'Local' },
        clock: { deviceA: 1 },
        modified: 1000,
        device: 'deviceA',
        deleted: false,
      };
      const remote: CRDTEntry<{ title: string }> = {
        id: 'task-1',
        type: 'task',
        value: { title: 'Remote' },
        clock: { deviceA: 2 },
        modified: 2000,
        device: 'deviceA',
        deleted: false,
      };

      const merged = mergeEntries(local, remote);
      expect(merged.value.title).toBe('Remote');
    });

    it('should use LWW for concurrent changes (later timestamp wins)', () => {
      const local: CRDTEntry<{ title: string }> = {
        id: 'task-1',
        type: 'task',
        value: { title: 'Local' },
        clock: { deviceA: 1 },
        modified: 1000,
        device: 'deviceA',
        deleted: false,
      };
      const remote: CRDTEntry<{ title: string }> = {
        id: 'task-1',
        type: 'task',
        value: { title: 'Remote' },
        clock: { deviceB: 1 },
        modified: 2000,
        device: 'deviceB',
        deleted: false,
      };

      const merged = mergeEntries(local, remote);
      expect(merged.value.title).toBe('Remote'); // Later timestamp wins
    });

    it('should use device ID as tiebreaker for equal timestamps', () => {
      const local: CRDTEntry<{ title: string }> = {
        id: 'task-1',
        type: 'task',
        value: { title: 'Local' },
        clock: { deviceA: 1 },
        modified: 1000,
        device: 'deviceA',
        deleted: false,
      };
      const remote: CRDTEntry<{ title: string }> = {
        id: 'task-1',
        type: 'task',
        value: { title: 'Remote' },
        clock: { deviceB: 1 },
        modified: 1000,
        device: 'deviceB',
        deleted: false,
      };

      const merged = mergeEntries(local, remote);
      // deviceB > deviceA alphabetically
      expect(merged.value.title).toBe('Remote');
    });

    it('should merge clocks from both entries', () => {
      const local: CRDTEntry<{ title: string }> = {
        id: 'task-1',
        type: 'task',
        value: { title: 'Local' },
        clock: { deviceA: 2 },
        modified: 2000,
        device: 'deviceA',
        deleted: false,
      };
      const remote: CRDTEntry<{ title: string }> = {
        id: 'task-1',
        type: 'task',
        value: { title: 'Remote' },
        clock: { deviceB: 1 },
        modified: 1000,
        device: 'deviceB',
        deleted: false,
      };

      const merged = mergeEntries(local, remote);
      expect(merged.clock).toEqual({ deviceA: 2, deviceB: 1 });
    });
  });
});
