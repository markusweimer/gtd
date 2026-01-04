/**
 * Unit tests for JSONL Storage Service
 */

import { describe, it, expect, beforeEach, vi, afterEach } from 'vitest';
import {
  loadDatabase,
  saveTask,
  saveContext,
  deleteTask,
  compactDatabase,
  createTask,
  createContext,
  getAllTasks,
  getAllContexts,
  getInboxItems,
  addToInbox,
  type GTDDatabase,
} from './jsonlStorage';
import { TaskStatus, INBOX_PARENT_ID } from '../types/gtd';
import type { GTDTask, GTDContext } from '../types/gtd';

// Mock expo-file-system
vi.mock('expo-file-system/legacy', () => ({
  documentDirectory: '/mock/documents/',
  getInfoAsync: vi.fn(),
  makeDirectoryAsync: vi.fn(),
  writeAsStringAsync: vi.fn(),
  readAsStringAsync: vi.fn(),
  deleteAsync: vi.fn(),
}));

// Import mocked functions
import {
  getInfoAsync,
  makeDirectoryAsync,
  writeAsStringAsync,
  readAsStringAsync,
  deleteAsync,
} from 'expo-file-system/legacy';

describe('JSONL Storage Service', () => {
  // In-memory mock file system
  let mockFileSystem: Map<string, string>;

  beforeEach(() => {
    // Reset mock file system
    mockFileSystem = new Map();

    // Setup mock implementations
    vi.mocked(getInfoAsync).mockImplementation(async (path: string) => {
      return {
        exists: mockFileSystem.has(path),
        isDirectory: false,
        uri: path,
        size: mockFileSystem.get(path)?.length || 0,
        modificationTime: Date.now(),
      };
    });

    vi.mocked(makeDirectoryAsync).mockImplementation(async () => {
      return Promise.resolve();
    });

    vi.mocked(writeAsStringAsync).mockImplementation(
      async (path: string, content: string) => {
        mockFileSystem.set(path, content);
        return Promise.resolve();
      },
    );

    vi.mocked(readAsStringAsync).mockImplementation(async (path: string) => {
      const content = mockFileSystem.get(path);
      if (content === undefined) {
        throw new Error(`File not found: ${path}`);
      }
      return content;
    });

    vi.mocked(deleteAsync).mockImplementation(async (path: string) => {
      mockFileSystem.delete(path);
      return Promise.resolve();
    });

    // Initialize empty database
    mockFileSystem.set('/mock/documents/gtd/gtd.jsonl', '');
  });

  afterEach(() => {
    vi.clearAllMocks();
  });

  describe('loadDatabase', () => {
    it('should return empty database when file is empty', async () => {
      const db = await loadDatabase();

      expect(db.tasks.size).toBe(0);
      expect(db.contexts.size).toBe(0);
    });

    it('should load tasks from JSONL file', async () => {
      const jsonl = `{"type":"task","id":"task-1","title":"Task 1","contexts":[],"status":"active"}
{"type":"task","id":"task-2","title":"Task 2","contexts":["@home"],"status":"active"}
`;
      mockFileSystem.set('/mock/documents/gtd/gtd.jsonl', jsonl);

      const db = await loadDatabase();

      expect(db.tasks.size).toBe(2);
      expect(db.tasks.get('task-1')?.title).toBe('Task 1');
      expect(db.tasks.get('task-2')?.title).toBe('Task 2');
      expect(db.tasks.get('task-2')?.contexts).toEqual(['@home']);
    });

    it('should load contexts from JSONL file', async () => {
      const jsonl = `{"type":"context","id":"@computer","name":"Computer","icon":"💻"}
{"type":"context","id":"@home","name":"Home"}
`;
      mockFileSystem.set('/mock/documents/gtd/gtd.jsonl', jsonl);

      const db = await loadDatabase();

      expect(db.contexts.size).toBe(2);
      expect(db.contexts.get('@computer')?.name).toBe('Computer');
      expect(db.contexts.get('@computer')?.icon).toBe('💻');
      expect(db.contexts.get('@home')?.name).toBe('Home');
    });

    it('should load mixed tasks and contexts', async () => {
      const jsonl = `{"type":"task","id":"task-1","title":"Task 1","contexts":[],"status":"active"}
{"type":"context","id":"@computer","name":"Computer"}
{"type":"task","id":"task-2","title":"Task 2","contexts":["@computer"],"status":"active"}
`;
      mockFileSystem.set('/mock/documents/gtd/gtd.jsonl', jsonl);

      const db = await loadDatabase();

      expect(db.tasks.size).toBe(2);
      expect(db.contexts.size).toBe(1);
    });

    it('should handle later versions overwriting earlier ones', async () => {
      const jsonl = `{"type":"task","id":"task-1","title":"Task 1 v1","contexts":[],"status":"active"}
{"type":"task","id":"task-1","title":"Task 1 v2","contexts":["@home"],"status":"active"}
{"type":"task","id":"task-1","title":"Task 1 v3","contexts":["@office"],"status":"completed"}
`;
      mockFileSystem.set('/mock/documents/gtd/gtd.jsonl', jsonl);

      const db = await loadDatabase();

      expect(db.tasks.size).toBe(1);
      expect(db.tasks.get('task-1')?.title).toBe('Task 1 v3');
      expect(db.tasks.get('task-1')?.contexts).toEqual(['@office']);
      expect(db.tasks.get('task-1')?.status).toBe(TaskStatus.COMPLETED);
    });

    it('should skip empty lines', async () => {
      const jsonl = `{"type":"task","id":"task-1","title":"Task 1","contexts":[],"status":"active"}

{"type":"task","id":"task-2","title":"Task 2","contexts":[],"status":"active"}

`;
      mockFileSystem.set('/mock/documents/gtd/gtd.jsonl', jsonl);

      const db = await loadDatabase();

      expect(db.tasks.size).toBe(2);
    });

    it('should handle malformed lines gracefully', async () => {
      const jsonl = `{"type":"task","id":"task-1","title":"Task 1","contexts":[],"status":"active"}
{invalid json
{"type":"task","id":"task-2","title":"Task 2","contexts":[],"status":"active"}
`;
      mockFileSystem.set('/mock/documents/gtd/gtd.jsonl', jsonl);

      const db = await loadDatabase();

      // Should load valid tasks and skip invalid lines
      expect(db.tasks.size).toBe(2);
      expect(db.tasks.get('task-1')).toBeDefined();
      expect(db.tasks.get('task-2')).toBeDefined();
    });
  });

  describe('saveTask', () => {
    it('should append task to database file', async () => {
      const task: GTDTask = {
        id: 'task-1',
        title: 'New Task',
        contexts: ['@computer'],
        status: TaskStatus.ACTIVE,
      };

      await saveTask(task);

      const content = mockFileSystem.get('/mock/documents/gtd/gtd.jsonl');
      expect(content).toContain('"type":"task"');
      expect(content).toContain('"id":"task-1"');
      expect(content).toContain('"title":"New Task"');
      expect(content).toContain('"contexts":["@computer"]');
    });

    it('should preserve existing content when appending', async () => {
      const existing = `{"type":"task","id":"task-1","title":"Task 1","contexts":[],"status":"active"}\n`;
      mockFileSystem.set('/mock/documents/gtd/gtd.jsonl', existing);

      const task: GTDTask = {
        id: 'task-2',
        title: 'Task 2',
        contexts: [],
        status: TaskStatus.ACTIVE,
      };

      await saveTask(task);

      const content = mockFileSystem.get('/mock/documents/gtd/gtd.jsonl');
      const lines = content!.split('\n').filter(l => l.trim());

      expect(lines).toHaveLength(2);
      expect(lines[0]).toContain('task-1');
      expect(lines[1]).toContain('task-2');
    });

    it('should handle optional fields correctly', async () => {
      const task: GTDTask = {
        id: 'task-1',
        title: 'Task with description',
        description: 'Detailed description',
        parentId: 'parent-1',
        contexts: [],
        tags: ['urgent', 'important'],
        status: TaskStatus.ACTIVE,
      };

      await saveTask(task);

      const db = await loadDatabase();
      const loaded = db.tasks.get('task-1');

      expect(loaded?.description).toBe('Detailed description');
      expect(loaded?.parentId).toBe('parent-1');
      expect(loaded?.tags).toEqual(['urgent', 'important']);
    });
  });

  describe('saveContext', () => {
    it('should append context to database file', async () => {
      const context: GTDContext = {
        id: '@computer',
        name: 'Computer',
        icon: '💻',
      };

      await saveContext(context);

      const content = mockFileSystem.get('/mock/documents/gtd/gtd.jsonl');
      expect(content).toContain('"type":"context"');
      expect(content).toContain('"id":"@computer"');
      expect(content).toContain('"name":"Computer"');
      expect(content).toContain('"icon":"💻"');
    });
  });

  describe('deleteTask', () => {
    it('should append deletion marker for task', async () => {
      const task: GTDTask = {
        id: 'task-1',
        title: 'Task to delete',
        contexts: [],
        status: TaskStatus.ACTIVE,
      };

      await saveTask(task);
      await deleteTask('task-1');

      const db = await loadDatabase();
      const deleted = db.tasks.get('task-1');

      // Deleted task should have empty title
      expect(deleted?.title).toBe('');
      expect(deleted?.status).toBe(TaskStatus.CANCELLED);
    });
  });

  describe('compactDatabase', () => {
    it('should keep only latest version of each entity', async () => {
      const jsonl = `{"type":"task","id":"task-1","title":"v1","contexts":[],"status":"active"}
{"type":"task","id":"task-2","title":"Task 2","contexts":[],"status":"active"}
{"type":"task","id":"task-1","title":"v2","contexts":["@home"],"status":"active"}
{"type":"task","id":"task-1","title":"v3 final","contexts":["@office"],"status":"active"}
`;
      mockFileSystem.set('/mock/documents/gtd/gtd.jsonl', jsonl);

      await compactDatabase();

      const content = mockFileSystem.get('/mock/documents/gtd/gtd.jsonl');
      const lines = content!.split('\n').filter(l => l.trim());

      expect(lines).toHaveLength(2); // task-1 (latest) and task-2
      expect(lines[0]).toContain('v3 final');
      expect(lines[1]).toContain('Task 2');
    });

    it('should remove deleted tasks', async () => {
      const jsonl = `{"type":"task","id":"task-1","title":"Task 1","contexts":[],"status":"active"}
{"type":"task","id":"task-2","title":"Task 2","contexts":[],"status":"active"}
{"type":"task","id":"task-1","title":"","contexts":[],"status":"cancelled"}
`;
      mockFileSystem.set('/mock/documents/gtd/gtd.jsonl', jsonl);

      await compactDatabase();

      const content = mockFileSystem.get('/mock/documents/gtd/gtd.jsonl');
      const lines = content!.split('\n').filter(l => l.trim());

      expect(lines).toHaveLength(1); // Only task-2 remains
      expect(lines[0]).toContain('Task 2');
    });

    it('should preserve all fields after compaction', async () => {
      const jsonl = `{"type":"task","id":"task-1","title":"Complex Task","description":"Details","parentId":"parent-1","contexts":["@computer","@home"],"tags":["urgent"],"status":"active"}
`;
      mockFileSystem.set('/mock/documents/gtd/gtd.jsonl', jsonl);

      await compactDatabase();

      const db = await loadDatabase();
      const task = db.tasks.get('task-1');

      expect(task?.title).toBe('Complex Task');
      expect(task?.description).toBe('Details');
      expect(task?.parentId).toBe('parent-1');
      expect(task?.contexts).toEqual(['@computer', '@home']);
      expect(task?.tags).toEqual(['urgent']);
    });
  });

  describe('createTask', () => {
    it('should create task with generated ID', async () => {
      const task = await createTask('New Task');

      expect(task.id).toBeDefined();
      expect(task.title).toBe('New Task');
      expect(task.status).toBe(TaskStatus.ACTIVE);
      expect(task.contexts).toEqual([]);
    });

    it('should create task with options', async () => {
      const task = await createTask('Task with options', {
        description: 'Description',
        parentId: 'parent-1',
        contexts: ['@computer'],
        tags: ['urgent'],
        status: TaskStatus.ON_HOLD,
      });

      expect(task.description).toBe('Description');
      expect(task.parentId).toBe('parent-1');
      expect(task.contexts).toEqual(['@computer']);
      expect(task.tags).toEqual(['urgent']);
      expect(task.status).toBe(TaskStatus.ON_HOLD);
    });

    it('should save task to database', async () => {
      const task = await createTask('Saved Task');

      const db = await loadDatabase();
      const loaded = db.tasks.get(task.id);

      expect(loaded).toBeDefined();
      expect(loaded?.title).toBe('Saved Task');
    });
  });

  describe('createContext', () => {
    it('should create context with specified ID', async () => {
      const context = await createContext('@office', 'Office', '🏢');

      expect(context.id).toBe('@office');
      expect(context.name).toBe('Office');
      expect(context.icon).toBe('🏢');
    });

    it('should save context to database', async () => {
      await createContext('@office', 'Office');

      const db = await loadDatabase();
      const loaded = db.contexts.get('@office');

      expect(loaded).toBeDefined();
      expect(loaded?.name).toBe('Office');
    });
  });

  describe('getAllTasks', () => {
    it('should return all tasks', async () => {
      await createTask('Task 1');
      await createTask('Task 2');
      await createTask('Task 3');

      const tasks = await getAllTasks();

      expect(tasks).toHaveLength(3);
    });

    it('should return empty array when no tasks', async () => {
      const tasks = await getAllTasks();

      expect(tasks).toEqual([]);
    });
  });

  describe('getAllContexts', () => {
    it('should return all contexts', async () => {
      await createContext('@computer', 'Computer');
      await createContext('@home', 'Home');

      const contexts = await getAllContexts();

      expect(contexts).toHaveLength(2);
    });
  });

  describe('getInboxItems', () => {
    it('should return only inbox items', async () => {
      await createTask('Regular Task');
      await createTask('Inbox Item 1', { parentId: INBOX_PARENT_ID });
      await createTask('Another Regular Task');
      await createTask('Inbox Item 2', { parentId: INBOX_PARENT_ID });

      const inboxItems = await getInboxItems();

      expect(inboxItems).toHaveLength(2);
      expect(inboxItems.every(t => t.parentId === INBOX_PARENT_ID)).toBe(true);
    });

    it('should return empty array when no inbox items', async () => {
      await createTask('Regular Task');

      const inboxItems = await getInboxItems();

      expect(inboxItems).toEqual([]);
    });
  });

  describe('addToInbox', () => {
    it('should create task with INBOX_PARENT_ID', async () => {
      const task = await addToInbox('Inbox Item');

      expect(task.title).toBe('Inbox Item');
      expect(task.parentId).toBe(INBOX_PARENT_ID);
    });

    it('should be retrievable via getInboxItems', async () => {
      await addToInbox('Item 1');
      await addToInbox('Item 2');

      const items = await getInboxItems();

      expect(items).toHaveLength(2);
      expect(items.map(i => i.title)).toContain('Item 1');
      expect(items.map(i => i.title)).toContain('Item 2');
    });
  });

  describe('Integration Tests', () => {
    it('should handle complete CRUD workflow', async () => {
      // Create
      const task1 = await createTask('Task 1');
      const task2 = await createTask('Task 2', {
        parentId: task1.id,
        contexts: ['@computer'],
      });

      // Read
      let tasks = await getAllTasks();
      expect(tasks).toHaveLength(2);

      // Update
      const updated = { ...task2, title: 'Updated Task 2' };
      await saveTask(updated);

      tasks = await getAllTasks();
      expect(tasks.find(t => t.id === task2.id)?.title).toBe('Updated Task 2');

      // Delete
      await deleteTask(task1.id);
      await compactDatabase();

      tasks = await getAllTasks();
      expect(tasks).toHaveLength(1);
      expect(tasks[0].id).toBe(task2.id);
    });

    it('should maintain data integrity across operations', async () => {
      // Create complex task hierarchy
      const root = await createTask('Root Project');
      const child1 = await createTask('Child 1', { parentId: root.id });
      const child2 = await createTask('Child 2', {
        parentId: root.id,
        contexts: ['@home', '@computer'],
        tags: ['urgent'],
      });
      const grandchild = await createTask('Grandchild', {
        parentId: child1.id,
        description: 'Detailed work',
      });

      // Create contexts
      await createContext('@home', 'Home', '🏠');
      await createContext('@computer', 'Computer', '💻');

      // Load and verify
      const db = await loadDatabase();

      expect(db.tasks.size).toBe(4);
      expect(db.contexts.size).toBe(2);

      // Verify relationships
      const loadedChild2 = db.tasks.get(child2.id);
      expect(loadedChild2?.parentId).toBe(root.id);
      expect(loadedChild2?.contexts).toEqual(['@home', '@computer']);
      expect(loadedChild2?.tags).toEqual(['urgent']);

      const loadedGrandchild = db.tasks.get(grandchild.id);
      expect(loadedGrandchild?.parentId).toBe(child1.id);
      expect(loadedGrandchild?.description).toBe('Detailed work');
    });

    it('should handle append-only with compaction correctly', async () => {
      // Create initial task
      const task = await createTask('Initial Title');

      // Update multiple times (append-only)
      await saveTask({ ...task, title: 'Update 1' });
      await saveTask({ ...task, title: 'Update 2' });
      await saveTask({ ...task, title: 'Final Title' });

      // Before compaction - file should have multiple versions
      let content = mockFileSystem.get('/mock/documents/gtd/gtd.jsonl');
      let lines = content!.split('\n').filter(l => l.trim());
      expect(lines.length).toBeGreaterThan(1);

      // After compaction - only latest version
      await compactDatabase();

      content = mockFileSystem.get('/mock/documents/gtd/gtd.jsonl');
      lines = content!.split('\n').filter(l => l.trim());
      expect(lines).toHaveLength(1);

      // Verify data is still correct
      const db = await loadDatabase();
      expect(db.tasks.get(task.id)?.title).toBe('Final Title');
    });
  });
});
