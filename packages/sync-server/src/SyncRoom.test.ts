/**
 * Tests for SyncRoom
 */

import { describe, it, expect, beforeEach } from 'vitest';
import { SyncRoom } from './SyncRoom.js';
import type { CRDTEntry } from './protocol.js';

describe('SyncRoom', () => {
  let room: SyncRoom;

  beforeEach(() => {
    room = new SyncRoom('test-room');
  });

  describe('initialization', () => {
    it('should have correct id', () => {
      expect(room.id).toBe('test-room');
    });

    it('should start empty', () => {
      expect(room.isEmpty()).toBe(true);
      expect(room.getDeviceCount()).toBe(0);
    });
  });

  describe('join/leave', () => {
    it('should track device count on join', () => {
      const ws1 = {} as any;
      const ws2 = {} as any;

      expect(room.join(ws1, 'device-1')).toBe(1);
      expect(room.join(ws2, 'device-2')).toBe(2);
      expect(room.getDeviceCount()).toBe(2);
    });

    it('should track device count on leave', () => {
      const ws1 = {} as any;
      const ws2 = {} as any;

      room.join(ws1, 'device-1');
      room.join(ws2, 'device-2');

      expect(room.leave(ws1)).toBe(1);
      expect(room.isEmpty()).toBe(false);
      expect(room.leave(ws2)).toBe(0);
      expect(room.isEmpty()).toBe(true);
    });
  });

  describe('applyChanges', () => {
    it('should store new entries', () => {
      const entry: CRDTEntry = {
        id: 'task-1',
        type: 'task',
        value: { title: 'Test' },
        clock: { 'device-1': 1 },
        modified: 1000,
        device: 'device-1',
        deleted: false,
      };

      const merged = room.applyChanges([entry], 'device-1');

      expect(merged).toHaveLength(1);
      expect(merged[0].value).toEqual({ title: 'Test' });
    });

    it('should merge conflicting entries using LWW', () => {
      const entry1: CRDTEntry = {
        id: 'task-1',
        type: 'task',
        value: { title: 'Version 1' },
        clock: { 'device-1': 1 },
        modified: 1000,
        device: 'device-1',
        deleted: false,
      };

      const entry2: CRDTEntry = {
        id: 'task-1',
        type: 'task',
        value: { title: 'Version 2' },
        clock: { 'device-2': 1 },
        modified: 2000, // Later timestamp wins
        device: 'device-2',
        deleted: false,
      };

      room.applyChanges([entry1], 'device-1');
      const merged = room.applyChanges([entry2], 'device-2');

      expect(merged[0].value).toEqual({ title: 'Version 2' });
      // Clocks should be merged
      expect(merged[0].clock).toEqual({ 'device-1': 1, 'device-2': 1 });
    });

    it('should use device ID as tiebreaker for equal timestamps', () => {
      const entry1: CRDTEntry = {
        id: 'task-1',
        type: 'task',
        value: { title: 'From A' },
        clock: { 'device-a': 1 },
        modified: 1000,
        device: 'device-a',
        deleted: false,
      };

      const entry2: CRDTEntry = {
        id: 'task-1',
        type: 'task',
        value: { title: 'From B' },
        clock: { 'device-b': 1 },
        modified: 1000, // Same timestamp
        device: 'device-b', // Comes after 'device-a' alphabetically
        deleted: false,
      };

      room.applyChanges([entry1], 'device-a');
      const merged = room.applyChanges([entry2], 'device-b');

      expect(merged[0].value).toEqual({ title: 'From B' }); // 'b' > 'a'
    });
  });

  describe('getChangesSince', () => {
    it('should return entries modified after timestamp', () => {
      const oldEntry: CRDTEntry = {
        id: 'task-old',
        type: 'task',
        value: { title: 'Old' },
        clock: { 'device-1': 1 },
        modified: 1000,
        device: 'device-1',
        deleted: false,
      };

      const newEntry: CRDTEntry = {
        id: 'task-new',
        type: 'task',
        value: { title: 'New' },
        clock: { 'device-1': 2 },
        modified: 3000,
        device: 'device-1',
        deleted: false,
      };

      room.applyChanges([oldEntry, newEntry], 'device-1');

      const changes = room.getChangesSince(2000);
      expect(changes).toHaveLength(1);
      expect(changes[0].id).toBe('task-new');
    });
  });

  describe('getAllEntries / loadEntries', () => {
    it('should return all entries', () => {
      const entries: CRDTEntry[] = [
        {
          id: 'task-1',
          type: 'task',
          value: { title: 'Task 1' },
          clock: { 'device-1': 1 },
          modified: 1000,
          device: 'device-1',
          deleted: false,
        },
        {
          id: 'ctx-1',
          type: 'context',
          value: { name: 'Home' },
          clock: { 'device-1': 2 },
          modified: 2000,
          device: 'device-1',
          deleted: false,
        },
      ];

      room.applyChanges(entries, 'device-1');
      const all = room.getAllEntries();

      expect(all).toHaveLength(2);
    });

    it('should load entries', () => {
      const entries: CRDTEntry[] = [
        {
          id: 'task-1',
          type: 'task',
          value: { title: 'Loaded Task' },
          clock: { 'device-1': 1 },
          modified: 1000,
          device: 'device-1',
          deleted: false,
        },
      ];

      room.loadEntries(entries);
      const all = room.getAllEntries();

      expect(all).toHaveLength(1);
      expect(all[0].value).toEqual({ title: 'Loaded Task' });
    });
  });
});
