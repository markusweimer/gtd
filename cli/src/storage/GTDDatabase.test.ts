/**
 * Tests for GTDDatabase
 */

import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import * as os from 'node:os';
import { NodeStorageBackend } from './NodeStorageBackend.js';
import { GTDDatabase } from './GTDDatabase.js';
import { TaskStatus, INBOX_PARENT_ID } from '../types/gtd.js';

describe('GTDDatabase', () => {
  let tempDir: string;
  let testFilePath: string;
  let db: GTDDatabase;

  beforeEach(async () => {
    tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'gtd-db-test-'));
    testFilePath = path.join(tempDir, 'gtd.jsonl');
    const storage = new NodeStorageBackend(testFilePath);
    db = new GTDDatabase(storage);
  });

  afterEach(async () => {
    try {
      await fs.rm(tempDir, { recursive: true, force: true });
    } catch {
      // Ignore cleanup errors
    }
  });

  describe('getLocation', () => {
    it('should return the storage location', () => {
      expect(db.getLocation()).toBe(testFilePath);
    });
  });

  describe('exists', () => {
    it('should return false for non-existent database', async () => {
      expect(await db.exists()).toBe(false);
    });

    it('should return true after initialization', async () => {
      await db.initialize();
      await db.createTask('Test'); // Creates the file
      expect(await db.exists()).toBe(true);
    });
  });

  describe('Task Operations', () => {
    describe('createTask', () => {
      it('should create a task with default values', async () => {
        const task = await db.createTask('Test Task');

        expect(task.id).toMatch(/^task-\d+-[a-z0-9]+$/);
        expect(task.title).toBe('Test Task');
        expect(task.status).toBe(TaskStatus.ACTIVE);
        expect(task.contexts).toEqual([]);
        expect(task.parentId).toBeUndefined();
        expect(task.description).toBeUndefined();
        expect(task.tags).toBeUndefined();
      });

      it('should create a task with all options', async () => {
        const task = await db.createTask('Full Task', {
          description: 'A description',
          parentId: 'parent-1',
          contexts: ['@home', '@computer'],
          tags: ['urgent', 'important'],
          status: TaskStatus.ON_HOLD,
        });

        expect(task.title).toBe('Full Task');
        expect(task.description).toBe('A description');
        expect(task.parentId).toBe('parent-1');
        expect(task.contexts).toEqual(['@home', '@computer']);
        expect(task.tags).toEqual(['urgent', 'important']);
        expect(task.status).toBe(TaskStatus.ON_HOLD);
      });

      it('should persist task to storage', async () => {
        const task = await db.createTask('Persisted Task');
        db.invalidateCache();

        const retrieved = await db.getTask(task.id);
        expect(retrieved).toBeDefined();
        expect(retrieved?.title).toBe('Persisted Task');
      });
    });

    describe('getTask', () => {
      it('should return undefined for non-existent task', async () => {
        const task = await db.getTask('non-existent');
        expect(task).toBeUndefined();
      });

      it('should return the correct task', async () => {
        const created = await db.createTask('Find Me');
        const found = await db.getTask(created.id);

        expect(found).toBeDefined();
        expect(found?.id).toBe(created.id);
        expect(found?.title).toBe('Find Me');
      });
    });

    describe('getAllTasks', () => {
      it('should return empty array for empty database', async () => {
        const tasks = await db.getAllTasks();
        expect(tasks).toEqual([]);
      });

      it('should return all tasks', async () => {
        await db.createTask('Task 1');
        await db.createTask('Task 2');
        await db.createTask('Task 3');

        const tasks = await db.getAllTasks();
        expect(tasks).toHaveLength(3);
      });

      it('should not include deleted tasks', async () => {
        const task1 = await db.createTask('Keep Me');
        const task2 = await db.createTask('Delete Me');
        await db.deleteTask(task2.id);

        const tasks = await db.getAllTasks();
        expect(tasks).toHaveLength(1);
        expect(tasks[0]?.id).toBe(task1.id);
      });
    });

    describe('updateTask', () => {
      it('should update task title', async () => {
        const task = await db.createTask('Original Title');
        await db.updateTask({ ...task, title: 'New Title' });

        const updated = await db.getTask(task.id);
        expect(updated?.title).toBe('New Title');
      });

      it('should update task status', async () => {
        const task = await db.createTask('To Complete');
        await db.updateTask({ ...task, status: TaskStatus.COMPLETED });

        const updated = await db.getTask(task.id);
        expect(updated?.status).toBe(TaskStatus.COMPLETED);
      });

      it('should update task contexts', async () => {
        const task = await db.createTask('Add Contexts');
        await db.updateTask({ ...task, contexts: ['@home', '@computer'] });

        const updated = await db.getTask(task.id);
        expect(updated?.contexts).toEqual(['@home', '@computer']);
      });

      it('should update task parent', async () => {
        const parent = await db.createTask('Parent');
        const child = await db.createTask('Child');
        await db.updateTask({ ...child, parentId: parent.id });

        const updated = await db.getTask(child.id);
        expect(updated?.parentId).toBe(parent.id);
      });
    });

    describe('deleteTask', () => {
      it('should remove task from getAllTasks', async () => {
        const task = await db.createTask('To Delete');
        await db.deleteTask(task.id);

        const tasks = await db.getAllTasks();
        expect(tasks.find(t => t.id === task.id)).toBeUndefined();
      });

      it('should make getTask return undefined', async () => {
        const task = await db.createTask('To Delete');
        await db.deleteTask(task.id);

        const deleted = await db.getTask(task.id);
        expect(deleted).toBeUndefined();
      });

      it('should throw for non-existent task', async () => {
        await expect(db.deleteTask('non-existent')).rejects.toThrow('Task not found');
      });
    });

    describe('completeTask', () => {
      it('should mark task as completed', async () => {
        const task = await db.createTask('To Complete');
        const completed = await db.completeTask(task.id);

        expect(completed.status).toBe(TaskStatus.COMPLETED);
      });

      it('should persist completion', async () => {
        const task = await db.createTask('To Complete');
        await db.completeTask(task.id);
        db.invalidateCache();

        const retrieved = await db.getTask(task.id);
        expect(retrieved?.status).toBe(TaskStatus.COMPLETED);
      });

      it('should throw for non-existent task', async () => {
        await expect(db.completeTask('non-existent')).rejects.toThrow('Task not found');
      });
    });
  });

  describe('Inbox Operations', () => {
    describe('addToInbox', () => {
      it('should create task with INBOX_PARENT_ID', async () => {
        const task = await db.addToInbox('Inbox Item');

        expect(task.title).toBe('Inbox Item');
        expect(task.parentId).toBe(INBOX_PARENT_ID);
      });
    });

    describe('getInboxItems', () => {
      it('should return empty array when no inbox items', async () => {
        await db.createTask('Regular Task');
        const inbox = await db.getInboxItems();
        expect(inbox).toEqual([]);
      });

      it('should return only inbox items', async () => {
        await db.createTask('Regular Task');
        await db.addToInbox('Inbox 1');
        await db.addToInbox('Inbox 2');

        const inbox = await db.getInboxItems();
        expect(inbox).toHaveLength(2);
        expect(inbox.every(t => t.parentId === INBOX_PARENT_ID)).toBe(true);
      });
    });
  });

  describe('Context Operations', () => {
    describe('createContext', () => {
      it('should create a context with required fields', async () => {
        const context = await db.createContext('@home', 'Home');

        expect(context.id).toBe('@home');
        expect(context.name).toBe('Home');
        expect(context.icon).toBeUndefined();
      });

      it('should create a context with icon', async () => {
        const context = await db.createContext('@computer', 'Computer', '💻');

        expect(context.id).toBe('@computer');
        expect(context.name).toBe('Computer');
        expect(context.icon).toBe('💻');
      });

      it('should persist context', async () => {
        await db.createContext('@test', 'Test', '🧪');
        db.invalidateCache();

        const context = await db.getContext('@test');
        expect(context).toBeDefined();
        expect(context?.name).toBe('Test');
        expect(context?.icon).toBe('🧪');
      });
    });

    describe('getContext', () => {
      it('should return undefined for non-existent context', async () => {
        const context = await db.getContext('@non-existent');
        expect(context).toBeUndefined();
      });
    });

    describe('getAllContexts', () => {
      it('should return empty array for empty database', async () => {
        const contexts = await db.getAllContexts();
        expect(contexts).toEqual([]);
      });

      it('should return all contexts', async () => {
        await db.createContext('@home', 'Home');
        await db.createContext('@office', 'Office');

        const contexts = await db.getAllContexts();
        expect(contexts).toHaveLength(2);
      });
    });
  });

  describe('JSONL Format', () => {
    it('should handle later versions overwriting earlier', async () => {
      const task = await db.createTask('Version 1');
      await db.updateTask({ ...task, title: 'Version 2' });
      await db.updateTask({ ...task, title: 'Version 3' });

      const retrieved = await db.getTask(task.id);
      expect(retrieved?.title).toBe('Version 3');
    });

    it('should handle malformed lines gracefully', async () => {
      // Write some valid and invalid lines
      await fs.writeFile(testFilePath, [
        '{"type":"task","id":"valid","title":"Valid Task","contexts":[],"status":"active"}',
        'not valid json',
        '{"type":"task","id":"also-valid","title":"Also Valid","contexts":[],"status":"active"}',
      ].join('\n'));

      db.invalidateCache();
      const tasks = await db.getAllTasks();

      // Should have the two valid tasks
      expect(tasks).toHaveLength(2);
    });

    it('should handle empty lines', async () => {
      await fs.writeFile(testFilePath, [
        '{"type":"task","id":"task-1","title":"Task 1","contexts":[],"status":"active"}',
        '',
        '{"type":"task","id":"task-2","title":"Task 2","contexts":[],"status":"active"}',
        '',
      ].join('\n'));

      db.invalidateCache();
      const tasks = await db.getAllTasks();
      expect(tasks).toHaveLength(2);
    });
  });

  describe('getTasksMap', () => {
    it('should return a Map of all tasks', async () => {
      const task1 = await db.createTask('Task 1');
      const task2 = await db.createTask('Task 2');

      const map = await db.getTasksMap();

      expect(map.size).toBe(2);
      expect(map.get(task1.id)?.title).toBe('Task 1');
      expect(map.get(task2.id)?.title).toBe('Task 2');
    });
  });
});
