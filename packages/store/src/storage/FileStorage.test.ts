/**
 * Tests for FileStorage
 */

import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import * as fs from 'node:fs';
import * as path from 'node:path';
import * as os from 'node:os';
import { FileStorage } from './FileStorage.js';
import { createEntry, updateEntry, deleteEntry } from '../crdt/index.js';

describe('FileStorage', () => {
  let tempDir: string;
  let dbPath: string;
  let storage: FileStorage;

  beforeEach(async () => {
    tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'gtd-test-'));
    dbPath = path.join(tempDir, 'test.jsonl');
    storage = new FileStorage(dbPath);
    await storage.initialize();
  });

  afterEach(() => {
    fs.rmSync(tempDir, { recursive: true, force: true });
  });

  describe('initialization', () => {
    it('should create database file if not exists', () => {
      expect(fs.existsSync(dbPath)).toBe(true);
    });

    it('should create metadata file with device ID', () => {
      const metaPath = dbPath.replace('.jsonl', '.meta.json');
      expect(fs.existsSync(metaPath)).toBe(true);
      
      const meta = JSON.parse(fs.readFileSync(metaPath, 'utf-8'));
      expect(meta.deviceId).toBeTruthy();
    });

    it('should generate unique device ID', () => {
      const deviceId = storage.getDeviceId();
      expect(deviceId).toBeTruthy();
      expect(typeof deviceId).toBe('string');
    });

    it('should preserve device ID across restarts', async () => {
      const originalDeviceId = storage.getDeviceId();
      
      const storage2 = new FileStorage(dbPath);
      await storage2.initialize();
      
      expect(storage2.getDeviceId()).toBe(originalDeviceId);
    });
  });

  describe('put and get', () => {
    it('should store and retrieve an entry', async () => {
      const entry = createEntry('task-1', 'task', { title: 'Test' }, storage.getDeviceId());
      await storage.put(entry);
      
      const retrieved = await storage.get('task', 'task-1');
      expect(retrieved?.value).toEqual({ title: 'Test' });
    });

    it('should return null for non-existent entry', async () => {
      const result = await storage.get('task', 'non-existent');
      expect(result).toBeNull();
    });

    it('should return null for deleted entry', async () => {
      const entry = createEntry('task-1', 'task', { title: 'Test' }, storage.getDeviceId());
      await storage.put(entry);
      
      const deleted = deleteEntry(entry, storage.getDeviceId());
      await storage.put(deleted);
      
      const result = await storage.get('task', 'task-1');
      expect(result).toBeNull();
    });
  });

  describe('getAll', () => {
    it('should return all entries of a type', async () => {
      await storage.put(createEntry('task-1', 'task', { title: 'Task 1' }, storage.getDeviceId()));
      await storage.put(createEntry('task-2', 'task', { title: 'Task 2' }, storage.getDeviceId()));
      await storage.put(createEntry('ctx-1', 'context', { name: 'Context' }, storage.getDeviceId()));
      
      const tasks = await storage.getAll('task');
      expect(tasks).toHaveLength(2);
    });

    it('should exclude deleted entries', async () => {
      const entry = createEntry('task-1', 'task', { title: 'Test' }, storage.getDeviceId());
      await storage.put(entry);
      await storage.put(deleteEntry(entry, storage.getDeviceId()));
      
      const tasks = await storage.getAll('task');
      expect(tasks).toHaveLength(0);
    });
  });

  describe('getAllIncludingDeleted', () => {
    it('should include deleted entries', async () => {
      const entry = createEntry('task-1', 'task', { title: 'Test' }, storage.getDeviceId());
      await storage.put(entry);
      await storage.put(deleteEntry(entry, storage.getDeviceId()));
      
      const tasks = await storage.getAllIncludingDeleted('task');
      expect(tasks).toHaveLength(1);
      expect(tasks[0].deleted).toBe(true);
    });
  });

  describe('CRDT merge', () => {
    it('should merge entries on conflict', async () => {
      const entry1 = createEntry('task-1', 'task', { title: 'Version 1' }, 'device-a');
      await storage.put(entry1);
      
      // Simulate update from another device with higher timestamp
      const entry2 = {
        ...entry1,
        value: { title: 'Version 2' },
        clock: { 'device-b': 1 },
        modified: entry1.modified + 1000,
        device: 'device-b',
      };
      await storage.put(entry2);
      
      const result = await storage.get('task', 'task-1');
      expect(result?.value).toEqual({ title: 'Version 2' });
      expect(result?.clock).toEqual({ 'device-a': 1, 'device-b': 1 });
    });
  });

  describe('getChangesSince', () => {
    it('should return entries modified after timestamp', async () => {
      const now = Date.now();
      
      const old = {
        ...createEntry('task-1', 'task', { title: 'Old' }, storage.getDeviceId()),
        modified: now - 10000,
      };
      await storage.put(old);
      
      const recent = createEntry('task-2', 'task', { title: 'Recent' }, storage.getDeviceId());
      await storage.put(recent);
      
      const changes = await storage.getChangesSince(now - 5000);
      expect(changes).toHaveLength(1);
      expect((changes[0].value as { title: string }).title).toBe('Recent');
    });
  });

  describe('sync time', () => {
    it('should store and retrieve last sync time', async () => {
      const time = Date.now();
      await storage.setLastSyncTime(time);
      
      const retrieved = await storage.getLastSyncTime();
      expect(retrieved).toBe(time);
    });
  });

  describe('compact', () => {
    it('should reduce file size by removing duplicates', async () => {
      const entry = createEntry('task-1', 'task', { title: 'V1' }, storage.getDeviceId());
      await storage.put(entry);
      
      const updated = updateEntry(entry, { title: 'V2' }, storage.getDeviceId());
      await storage.put(updated);
      
      const updated2 = updateEntry(updated, { title: 'V3' }, storage.getDeviceId());
      await storage.put(updated2);
      
      // File should have 3 lines before compaction
      const beforeContent = fs.readFileSync(dbPath, 'utf-8');
      expect(beforeContent.trim().split('\n')).toHaveLength(3);
      
      await storage.compact();
      
      // File should have 1 line after compaction
      const afterContent = fs.readFileSync(dbPath, 'utf-8');
      expect(afterContent.trim().split('\n')).toHaveLength(1);
      
      // Value should be the latest
      const result = await storage.get('task', 'task-1');
      expect(result?.value).toEqual({ title: 'V3' });
    });
  });

  describe('getLocation', () => {
    it('should return the database path', () => {
      expect(storage.getLocation()).toBe(dbPath);
    });
  });
});
