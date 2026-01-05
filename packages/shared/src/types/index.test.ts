/**
 * Tests for GTD domain types and helper functions
 */

import { describe, it, expect } from 'vitest';
import {
  TaskStatus,
  INBOX_PARENT_ID,
  DEFAULT_VIEWS,
  DEFAULT_VIEW_ALL,
  DEFAULT_VIEW_PROJECTS,
  DEFAULT_VIEW_ACTIONS,
  isInboxItem,
  isProject,
  isActionable,
  isNextAction,
  getChildIds,
  getAncestorIds,
  getDescendantIds,
  taskMatchesFilter,
  type GTDTask,
  type TaskId,
  type TaskFilter,
} from './index.js';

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

describe('TaskStatus enum', () => {
  it('should have correct values', () => {
    expect(TaskStatus.ACTIVE).toBe('active');
    expect(TaskStatus.COMPLETED).toBe('completed');
    expect(TaskStatus.ON_HOLD).toBe('on_hold');
    expect(TaskStatus.CANCELLED).toBe('cancelled');
  });
});

describe('Constants', () => {
  it('INBOX_PARENT_ID should be the special inbox marker', () => {
    expect(INBOX_PARENT_ID).toBe('__INBOX__');
  });

  it('DEFAULT_VIEWS should have expected views', () => {
    expect(DEFAULT_VIEWS).toHaveLength(3);
    expect(DEFAULT_VIEWS.map(v => v.id)).toContain(DEFAULT_VIEW_ALL);
    expect(DEFAULT_VIEWS.map(v => v.id)).toContain(DEFAULT_VIEW_PROJECTS);
    expect(DEFAULT_VIEWS.map(v => v.id)).toContain(DEFAULT_VIEW_ACTIONS);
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

  it('should return false for projects', () => {
    const parent = createTask({ id: 'parent', status: TaskStatus.ACTIVE });
    const child = createTask({ id: 'child', parentId: 'parent' });
    const tasksMap = createTasksMap([parent, child]);

    expect(isActionable(parent, tasksMap)).toBe(false);
  });
});

describe('isNextAction', () => {
  it('should return true for actionable tasks with contexts', () => {
    const task = createTask({ id: 'task-1', contexts: ['@home'] });
    const tasksMap = createTasksMap([task]);

    expect(isNextAction(task, tasksMap)).toBe(true);
  });

  it('should return false for actionable tasks without contexts', () => {
    const task = createTask({ id: 'task-1', contexts: [] });
    const tasksMap = createTasksMap([task]);

    expect(isNextAction(task, tasksMap)).toBe(false);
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
});

describe('getAncestorIds', () => {
  it('should return empty array for root tasks', () => {
    const task = createTask({ id: 'task-1' });
    const tasksMap = createTasksMap([task]);

    expect(getAncestorIds(task, tasksMap)).toEqual([]);
  });

  it('should return parent IDs', () => {
    const grandparent = createTask({ id: 'gp' });
    const parent = createTask({ id: 'p', parentId: 'gp' });
    const child = createTask({ id: 'c', parentId: 'p' });
    const tasksMap = createTasksMap([grandparent, parent, child]);

    expect(getAncestorIds(child, tasksMap)).toEqual(['p', 'gp']);
  });

  it('should handle circular references safely', () => {
    // Create circular reference: a -> b -> a
    const taskA = createTask({ id: 'a', parentId: 'b' });
    const taskB = createTask({ id: 'b', parentId: 'a' });
    const tasksMap = createTasksMap([taskA, taskB]);

    // Should not infinite loop
    const ancestors = getAncestorIds(taskA, tasksMap);
    expect(ancestors.length).toBeLessThan(10); // Should stop
  });
});

describe('getDescendantIds', () => {
  it('should return empty array for leaf tasks', () => {
    const task = createTask({ id: 'task-1' });
    const tasksMap = createTasksMap([task]);

    expect(getDescendantIds(task, tasksMap)).toEqual([]);
  });

  it('should return all descendant IDs', () => {
    const grandparent = createTask({ id: 'gp' });
    const parent = createTask({ id: 'p', parentId: 'gp' });
    const child = createTask({ id: 'c', parentId: 'p' });
    const tasksMap = createTasksMap([grandparent, parent, child]);

    const descendants = getDescendantIds(grandparent, tasksMap);
    expect(descendants).toHaveLength(2);
    expect(descendants).toContain('p');
    expect(descendants).toContain('c');
  });
});

describe('taskMatchesFilter', () => {
  it('should match task with empty filter', () => {
    const task = createTask({ id: 'task-1' });
    const tasksMap = createTasksMap([task]);
    const filter: TaskFilter = {};

    expect(taskMatchesFilter(task, filter, tasksMap)).toBe(true);
  });

  it('should filter by status', () => {
    const active = createTask({ id: 'active', status: TaskStatus.ACTIVE });
    const completed = createTask({ id: 'completed', status: TaskStatus.COMPLETED });
    const tasksMap = createTasksMap([active, completed]);
    const filter: TaskFilter = { status: [TaskStatus.ACTIVE] };

    expect(taskMatchesFilter(active, filter, tasksMap)).toBe(true);
    expect(taskMatchesFilter(completed, filter, tasksMap)).toBe(false);
  });

  it('should filter by context', () => {
    const homeTask = createTask({ id: 'home', contexts: ['@home'] });
    const officeTask = createTask({ id: 'office', contexts: ['@office'] });
    const tasksMap = createTasksMap([homeTask, officeTask]);
    const filter: TaskFilter = { contexts: ['@home'] };

    expect(taskMatchesFilter(homeTask, filter, tasksMap)).toBe(true);
    expect(taskMatchesFilter(officeTask, filter, tasksMap)).toBe(false);
  });

  it('should filter by hasChildren', () => {
    const parent = createTask({ id: 'parent' });
    const child = createTask({ id: 'child', parentId: 'parent' });
    const tasksMap = createTasksMap([parent, child]);

    expect(taskMatchesFilter(parent, { hasChildren: true }, tasksMap)).toBe(true);
    expect(taskMatchesFilter(parent, { hasChildren: false }, tasksMap)).toBe(false);
    expect(taskMatchesFilter(child, { hasChildren: true }, tasksMap)).toBe(false);
    expect(taskMatchesFilter(child, { hasChildren: false }, tasksMap)).toBe(true);
  });

  it('should filter by tags', () => {
    const urgent = createTask({ id: 'urgent', tags: ['urgent'] });
    const normal = createTask({ id: 'normal', tags: ['normal'] });
    const noTags = createTask({ id: 'none' });
    const tasksMap = createTasksMap([urgent, normal, noTags]);
    const filter: TaskFilter = { tags: ['urgent'] };

    expect(taskMatchesFilter(urgent, filter, tasksMap)).toBe(true);
    expect(taskMatchesFilter(normal, filter, tasksMap)).toBe(false);
    expect(taskMatchesFilter(noTags, filter, tasksMap)).toBe(false);
  });
});
