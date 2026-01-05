/**
 * Tests for GTD domain types and helper functions
 */

import { describe, it, expect } from 'vitest';
import {
  TaskStatus,
  INBOX_PARENT_ID,
  isInboxItem,
  isProject,
  isActionable,
  getChildIds,
  type GTDTask,
  type TaskId,
} from './gtd.js';

// Test fixtures
function createTask(overrides: Partial<GTDTask> & { id: TaskId }): GTDTask {
  return {
    title: 'Test Task',
    contexts: [],
    status: TaskStatus.ACTIVE,
    ...overrides,
  };
}

function createTasksMap(tasks: GTDTask[]): Map<TaskId, GTDTask> {
  return new Map(tasks.map(t => [t.id, t]));
}

describe('GTD Types', () => {
  describe('TaskStatus enum', () => {
    it('should have correct values', () => {
      expect(TaskStatus.ACTIVE).toBe('active');
      expect(TaskStatus.COMPLETED).toBe('completed');
      expect(TaskStatus.ON_HOLD).toBe('on_hold');
      expect(TaskStatus.CANCELLED).toBe('cancelled');
    });
  });

  describe('INBOX_PARENT_ID', () => {
    it('should be the special inbox marker', () => {
      expect(INBOX_PARENT_ID).toBe('__INBOX__');
    });
  });
});

describe('isInboxItem', () => {
  it('should return true for tasks with INBOX_PARENT_ID', () => {
    const task = createTask({ id: 'task-1', parentId: INBOX_PARENT_ID });
    expect(isInboxItem(task)).toBe(true);
  });

  it('should return false for tasks with no parent', () => {
    const task = createTask({ id: 'task-1' });
    expect(isInboxItem(task)).toBe(false);
  });

  it('should return false for tasks with a regular parent', () => {
    const task = createTask({ id: 'task-1', parentId: 'parent-1' });
    expect(isInboxItem(task)).toBe(false);
  });
});

describe('isProject', () => {
  it('should return true for tasks with children', () => {
    const parent = createTask({ id: 'parent' });
    const child = createTask({ id: 'child', parentId: 'parent' });
    const tasksMap = createTasksMap([parent, child]);

    expect(isProject(parent, tasksMap)).toBe(true);
  });

  it('should return false for tasks without children', () => {
    const task = createTask({ id: 'task-1' });
    const tasksMap = createTasksMap([task]);

    expect(isProject(task, tasksMap)).toBe(false);
  });

  it('should return false for leaf tasks in a hierarchy', () => {
    const parent = createTask({ id: 'parent' });
    const child = createTask({ id: 'child', parentId: 'parent' });
    const tasksMap = createTasksMap([parent, child]);

    expect(isProject(child, tasksMap)).toBe(false);
  });

  it('should handle multiple children', () => {
    const parent = createTask({ id: 'parent' });
    const child1 = createTask({ id: 'child-1', parentId: 'parent' });
    const child2 = createTask({ id: 'child-2', parentId: 'parent' });
    const tasksMap = createTasksMap([parent, child1, child2]);

    expect(isProject(parent, tasksMap)).toBe(true);
  });
});

describe('isActionable', () => {
  it('should return true for active leaf tasks', () => {
    const task = createTask({ id: 'task-1', status: TaskStatus.ACTIVE });
    const tasksMap = createTasksMap([task]);

    expect(isActionable(task, tasksMap)).toBe(true);
  });

  it('should return false for completed tasks', () => {
    const task = createTask({ id: 'task-1', status: TaskStatus.COMPLETED });
    const tasksMap = createTasksMap([task]);

    expect(isActionable(task, tasksMap)).toBe(false);
  });

  it('should return false for on-hold tasks', () => {
    const task = createTask({ id: 'task-1', status: TaskStatus.ON_HOLD });
    const tasksMap = createTasksMap([task]);

    expect(isActionable(task, tasksMap)).toBe(false);
  });

  it('should return false for cancelled tasks', () => {
    const task = createTask({ id: 'task-1', status: TaskStatus.CANCELLED });
    const tasksMap = createTasksMap([task]);

    expect(isActionable(task, tasksMap)).toBe(false);
  });

  it('should return false for projects (tasks with children)', () => {
    const parent = createTask({ id: 'parent', status: TaskStatus.ACTIVE });
    const child = createTask({ id: 'child', parentId: 'parent' });
    const tasksMap = createTasksMap([parent, child]);

    expect(isActionable(parent, tasksMap)).toBe(false);
  });
});

describe('getChildIds', () => {
  it('should return empty array for leaf tasks', () => {
    const task = createTask({ id: 'task-1' });
    const tasksMap = createTasksMap([task]);

    expect(getChildIds(task, tasksMap)).toEqual([]);
  });

  it('should return child IDs for projects', () => {
    const parent = createTask({ id: 'parent' });
    const child1 = createTask({ id: 'child-1', parentId: 'parent' });
    const child2 = createTask({ id: 'child-2', parentId: 'parent' });
    const tasksMap = createTasksMap([parent, child1, child2]);

    const childIds = getChildIds(parent, tasksMap);
    expect(childIds).toHaveLength(2);
    expect(childIds).toContain('child-1');
    expect(childIds).toContain('child-2');
  });

  it('should not include grandchildren', () => {
    const grandparent = createTask({ id: 'grandparent' });
    const parent = createTask({ id: 'parent', parentId: 'grandparent' });
    const child = createTask({ id: 'child', parentId: 'parent' });
    const tasksMap = createTasksMap([grandparent, parent, child]);

    const childIds = getChildIds(grandparent, tasksMap);
    expect(childIds).toEqual(['parent']);
  });
});
