/**
 * Tests for GTDStore
 */

import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import * as fs from 'node:fs';
import * as path from 'node:path';
import * as os from 'node:os';
import { GTDStore } from './GTDStore.js';
import { FileStorage } from './storage/index.js';
import { NoOpSync } from './sync/index.js';
import { TaskStatus, INBOX_PARENT_ID } from '@gtd/shared';

describe('GTDStore', () => {
  let tempDir: string;
  let store: GTDStore;

  beforeEach(async () => {
    tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'gtd-store-test-'));
    const dbPath = path.join(tempDir, 'test.jsonl');
    
    store = new GTDStore({
      storage: new FileStorage(dbPath),
      sync: new NoOpSync(),
    });
    await store.initialize();
  });

  afterEach(async () => {
    await store.close();
    fs.rmSync(tempDir, { recursive: true, force: true });
  });

  describe('Task Operations', () => {
    it('should create a task', async () => {
      const task = await store.createTask('Test Task');
      
      expect(task.id).toBeTruthy();
      expect(task.title).toBe('Test Task');
      expect(task.status).toBe(TaskStatus.ACTIVE);
      expect(task.contexts).toEqual([]);
    });

    it('should create a task with options', async () => {
      const task = await store.createTask('Test Task', {
        description: 'A description',
        contexts: ['@home'],
        tags: ['important'],
        status: TaskStatus.ON_HOLD,
      });
      
      expect(task.description).toBe('A description');
      expect(task.contexts).toEqual(['@home']);
      expect(task.tags).toEqual(['important']);
      expect(task.status).toBe(TaskStatus.ON_HOLD);
    });

    it('should add task to inbox', async () => {
      const task = await store.addToInbox('Inbox Item');
      
      expect(task.parentId).toBe(INBOX_PARENT_ID);
    });

    it('should get a task by ID', async () => {
      const created = await store.createTask('Test');
      const retrieved = await store.getTask(created.id);
      
      expect(retrieved).toEqual(created);
    });

    it('should return null for non-existent task', async () => {
      const result = await store.getTask('non-existent');
      expect(result).toBeNull();
    });

    it('should get all tasks', async () => {
      await store.createTask('Task 1');
      await store.createTask('Task 2');
      await store.createTask('Task 3');
      
      const tasks = await store.getAllTasks();
      expect(tasks).toHaveLength(3);
    });

    it('should get inbox items', async () => {
      await store.addToInbox('Inbox 1');
      await store.addToInbox('Inbox 2');
      await store.createTask('Not Inbox', { parentId: 'some-parent' });
      
      const inbox = await store.getInboxItems();
      expect(inbox).toHaveLength(2);
    });

    it('should update a task', async () => {
      const task = await store.createTask('Original');
      
      await store.updateTask({
        ...task,
        title: 'Updated',
        status: TaskStatus.COMPLETED,
      });
      
      const updated = await store.getTask(task.id);
      expect(updated?.title).toBe('Updated');
      expect(updated?.status).toBe(TaskStatus.COMPLETED);
    });

    it('should delete a task', async () => {
      const task = await store.createTask('To Delete');
      await store.deleteTask(task.id);
      
      const result = await store.getTask(task.id);
      expect(result).toBeNull();
    });

    it('should delete child tasks when deleting parent', async () => {
      const parent = await store.createTask('Parent');
      const child = await store.createTask('Child', { parentId: parent.id });
      
      await store.deleteTask(parent.id, true);
      
      expect(await store.getTask(parent.id)).toBeNull();
      expect(await store.getTask(child.id)).toBeNull();
    });
  });

  describe('Context Operations', () => {
    it('should create a context', async () => {
      const context = await store.createContext('@home', 'Home', '🏠');
      
      expect(context.id).toBe('@home');
      expect(context.name).toBe('Home');
      expect(context.icon).toBe('🏠');
    });

    it('should get all contexts', async () => {
      await store.createContext('@home', 'Home');
      await store.createContext('@work', 'Work');
      
      const contexts = await store.getAllContexts();
      expect(contexts).toHaveLength(2);
    });

    it('should include ad-hoc contexts from tasks', async () => {
      await store.createTask('Task', { contexts: ['@adhoc'] });
      
      const contexts = await store.getAllContexts();
      const adhoc = contexts.find(c => c.id === '@adhoc');
      
      expect(adhoc).toBeTruthy();
      expect(adhoc?.name).toBe('Adhoc'); // Auto-generated name
    });

    it('should get defined context IDs', async () => {
      await store.createContext('@home', 'Home');
      await store.createTask('Task', { contexts: ['@adhoc'] });
      
      const definedIds = await store.getDefinedContextIds();
      
      expect(definedIds.has('@home')).toBe(true);
      expect(definedIds.has('@adhoc')).toBe(false);
    });

    it('should update a context', async () => {
      await store.createContext('@home', 'Home');
      await store.updateContext({ id: '@home', name: 'My Home', icon: '🏡' });
      
      const contexts = await store.getAllContexts();
      const home = contexts.find(c => c.id === '@home');
      
      expect(home?.name).toBe('My Home');
      expect(home?.icon).toBe('🏡');
    });

    it('should formalize an ad-hoc context', async () => {
      await store.createTask('Task', { contexts: ['@adhoc'] });
      await store.updateContext({ id: '@adhoc', name: 'Ad Hoc Context', icon: '✨' });
      
      const definedIds = await store.getDefinedContextIds();
      expect(definedIds.has('@adhoc')).toBe(true);
    });

    it('should delete a context', async () => {
      await store.createContext('@temp', 'Temporary');
      await store.deleteContext('@temp');
      
      const contexts = await store.getAllContexts();
      expect(contexts.find(c => c.id === '@temp')).toBeUndefined();
    });

    it('should not delete context in use', async () => {
      await store.createContext('@home', 'Home');
      await store.createTask('Task', { contexts: ['@home'] });
      
      await expect(store.deleteContext('@home')).rejects.toThrow(/task.*using/i);
    });
  });

  describe('View Operations', () => {
    it('should get default views', async () => {
      const views = await store.getAllViews();
      
      expect(views.length).toBeGreaterThanOrEqual(3);
      expect(views.find(v => v.id === '__VIEW_ALL__')).toBeTruthy();
      expect(views.find(v => v.id === '__VIEW_PROJECTS__')).toBeTruthy();
      expect(views.find(v => v.id === '__VIEW_ACTIONS__')).toBeTruthy();
    });

    it('should create a custom view', async () => {
      const view = await store.createView({
        name: 'My View',
        filter: { status: [TaskStatus.ACTIVE] },
        order: 10,
      });
      
      expect(view.id).toMatch(/^view_/);
      expect(view.name).toBe('My View');
    });

    it('should get a view by ID', async () => {
      const view = await store.getView('__VIEW_ALL__');
      expect(view).toBeTruthy();
      expect(view?.name).toBe('All');
    });

    it('should update a custom view', async () => {
      const view = await store.createView({
        name: 'Original',
        filter: {},
        order: 10,
      });
      
      await store.updateView({ ...view, name: 'Updated' });
      
      const updated = await store.getView(view.id);
      expect(updated?.name).toBe('Updated');
    });

    it('should not update default views', async () => {
      await expect(
        store.updateView({
          id: '__VIEW_ALL__',
          name: 'Renamed',
          filter: {},
          order: 0,
        })
      ).rejects.toThrow(/default/i);
    });

    it('should delete a custom view', async () => {
      const view = await store.createView({
        name: 'To Delete',
        filter: {},
        order: 10,
      });
      
      await store.deleteView(view.id);
      
      const result = await store.getView(view.id);
      expect(result).toBeNull();
    });

    it('should not delete default views', async () => {
      await expect(store.deleteView('__VIEW_ALL__')).rejects.toThrow(/default/i);
    });
  });

  describe('Subscriptions', () => {
    it('should notify on task changes', async () => {
      const changes: any[] = [];
      store.onTasksChange((tasks) => changes.push(tasks));
      
      await store.createTask('Test');
      
      expect(changes.length).toBeGreaterThan(0);
      expect(changes[changes.length - 1]).toHaveLength(1);
    });

    it('should notify on context changes', async () => {
      const changes: any[] = [];
      store.onContextsChange((contexts) => changes.push(contexts));
      
      await store.createContext('@test', 'Test');
      
      expect(changes.length).toBeGreaterThan(0);
    });

    it('should allow unsubscribing', async () => {
      const changes: any[] = [];
      const unsub = store.onTasksChange((tasks) => changes.push(tasks));
      
      await store.createTask('Test 1');
      unsub();
      await store.createTask('Test 2');
      
      // Should only have been called once
      expect(changes).toHaveLength(1);
    });
  });

  describe('Sync', () => {
    it('should return sync state', () => {
      const state = store.getSyncState();
      expect(state.mode).toBe('none');
      expect(state.status).toBe('idle');
    });

    it('should perform manual sync', async () => {
      const result = await store.sync();
      expect(result.success).toBe(true);
      expect(result.pulled).toBe(0);
      expect(result.pushed).toBe(0);
    });
  });
});
