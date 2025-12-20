/**
 * Unit tests for GTD type helper functions
 */

import { describe, it, expect, beforeEach } from 'vitest';
import {
  TaskStatus,
  INBOX_PARENT_ID,
  isProject,
  isActionable,
  isNextAction,
  isInboxItem,
  getChildIds,
  getDescendantIds,
  getAncestorIds,
  type GTDTask,
  type TaskId,
} from './gtd';

describe('GTD Type Helper Functions', () => {
  // Test data setup
  let tasksMap: Map<TaskId, GTDTask>;
  let rootTask: GTDTask;
  let childTask1: GTDTask;
  let childTask2: GTDTask;
  let grandchildTask: GTDTask;
  let leafTask: GTDTask;
  let inboxTask: GTDTask;

  beforeEach(() => {
    // Create a task hierarchy for testing:
    // rootTask
    // ├── childTask1
    // │   └── grandchildTask
    // └── childTask2
    // leafTask (no parent, no children)
    // inboxTask (special inbox item)

    const now = new Date();

    rootTask = {
      id: 'root-1',
      title: 'Root Project',
      parentId: undefined,
      contexts: [],
      status: TaskStatus.ACTIVE,
      createdAt: now,
      updatedAt: now,
      filePath: '/path/root-1.md',
    };

    childTask1 = {
      id: 'child-1',
      title: 'Child Task 1',
      parentId: 'root-1',
      contexts: ['@computer'],
      status: TaskStatus.ACTIVE,
      createdAt: now,
      updatedAt: now,
      filePath: '/path/child-1.md',
    };

    childTask2 = {
      id: 'child-2',
      title: 'Child Task 2',
      parentId: 'root-1',
      contexts: ['@home'],
      status: TaskStatus.ACTIVE,
      createdAt: now,
      updatedAt: now,
      filePath: '/path/child-2.md',
    };

    grandchildTask = {
      id: 'grandchild-1',
      title: 'Grandchild Task',
      parentId: 'child-1',
      contexts: ['@computer'],
      status: TaskStatus.ACTIVE,
      createdAt: now,
      updatedAt: now,
      filePath: '/path/grandchild-1.md',
    };

    leafTask = {
      id: 'leaf-1',
      title: 'Standalone Leaf Task',
      parentId: undefined,
      contexts: ['@office'],
      status: TaskStatus.ACTIVE,
      createdAt: now,
      updatedAt: now,
      filePath: '/path/leaf-1.md',
    };

    inboxTask = {
      id: 'inbox-1',
      title: 'Inbox Item',
      parentId: INBOX_PARENT_ID,
      contexts: [],
      status: TaskStatus.ACTIVE,
      createdAt: now,
      updatedAt: now,
      filePath: '/path/inbox-1.md',
    };

    tasksMap = new Map([
      [rootTask.id, rootTask],
      [childTask1.id, childTask1],
      [childTask2.id, childTask2],
      [grandchildTask.id, grandchildTask],
      [leafTask.id, leafTask],
      [inboxTask.id, inboxTask],
    ]);
  });

  describe('isProject', () => {
    it('should return true for tasks with children', () => {
      expect(isProject(rootTask, tasksMap)).toBe(true);
      expect(isProject(childTask1, tasksMap)).toBe(true);
    });

    it('should return false for tasks without children', () => {
      expect(isProject(childTask2, tasksMap)).toBe(false);
      expect(isProject(grandchildTask, tasksMap)).toBe(false);
      expect(isProject(leafTask, tasksMap)).toBe(false);
    });

    it('should return false for inbox items', () => {
      expect(isProject(inboxTask, tasksMap)).toBe(false);
    });

    it('should work with empty task map', () => {
      const emptyMap = new Map<TaskId, GTDTask>();
      expect(isProject(leafTask, emptyMap)).toBe(false);
    });
  });

  describe('isActionable', () => {
    it('should return true for leaf tasks with ACTIVE status', () => {
      expect(isActionable(childTask2, tasksMap)).toBe(true);
      expect(isActionable(grandchildTask, tasksMap)).toBe(true);
      expect(isActionable(leafTask, tasksMap)).toBe(true);
    });

    it('should return false for project tasks', () => {
      expect(isActionable(rootTask, tasksMap)).toBe(false);
      expect(isActionable(childTask1, tasksMap)).toBe(false);
    });

    it('should return false for non-active tasks', () => {
      const completedTask: GTDTask = {
        ...leafTask,
        status: TaskStatus.COMPLETED,
      };
      expect(isActionable(completedTask, tasksMap)).toBe(false);

      const onHoldTask: GTDTask = {
        ...leafTask,
        status: TaskStatus.ON_HOLD,
      };
      expect(isActionable(onHoldTask, tasksMap)).toBe(false);

      const cancelledTask: GTDTask = {
        ...leafTask,
        status: TaskStatus.CANCELLED,
      };
      expect(isActionable(cancelledTask, tasksMap)).toBe(false);
    });
  });

  describe('isNextAction', () => {
    it('should return true for actionable tasks with contexts', () => {
      expect(isNextAction(childTask2, tasksMap)).toBe(true);
      expect(isNextAction(grandchildTask, tasksMap)).toBe(true);
      expect(isNextAction(leafTask, tasksMap)).toBe(true);
    });

    it('should return false for actionable tasks without contexts', () => {
      const taskNoContext: GTDTask = {
        ...leafTask,
        contexts: [],
      };
      expect(isNextAction(taskNoContext, tasksMap)).toBe(false);
    });

    it('should return false for non-actionable tasks', () => {
      expect(isNextAction(rootTask, tasksMap)).toBe(false);
      expect(isNextAction(childTask1, tasksMap)).toBe(false);
    });

    it('should return false for completed tasks even with contexts', () => {
      const completedTask: GTDTask = {
        ...leafTask,
        status: TaskStatus.COMPLETED,
      };
      expect(isNextAction(completedTask, tasksMap)).toBe(false);
    });
  });

  describe('isInboxItem', () => {
    it('should return true for tasks with INBOX_PARENT_ID', () => {
      expect(isInboxItem(inboxTask)).toBe(true);
    });

    it('should return false for regular tasks', () => {
      expect(isInboxItem(rootTask)).toBe(false);
      expect(isInboxItem(childTask1)).toBe(false);
      expect(isInboxItem(leafTask)).toBe(false);
    });
  });

  describe('getChildIds', () => {
    it('should return all direct children IDs', () => {
      const children = getChildIds(rootTask, tasksMap);
      expect(children).toHaveLength(2);
      expect(children).toContain('child-1');
      expect(children).toContain('child-2');
    });

    it('should return single child ID', () => {
      const children = getChildIds(childTask1, tasksMap);
      expect(children).toHaveLength(1);
      expect(children).toContain('grandchild-1');
    });

    it('should return empty array for leaf tasks', () => {
      const children = getChildIds(leafTask, tasksMap);
      expect(children).toHaveLength(0);
      expect(children).toEqual([]);
    });

    it('should return empty array for tasks with no children', () => {
      const children = getChildIds(grandchildTask, tasksMap);
      expect(children).toHaveLength(0);
    });
  });

  describe('getDescendantIds', () => {
    it('should return all descendants (children and grandchildren)', () => {
      const descendants = getDescendantIds(rootTask, tasksMap);
      expect(descendants).toHaveLength(3);
      expect(descendants).toContain('child-1');
      expect(descendants).toContain('child-2');
      expect(descendants).toContain('grandchild-1');
    });

    it('should return only direct children if no grandchildren', () => {
      const descendants = getDescendantIds(childTask1, tasksMap);
      expect(descendants).toHaveLength(1);
      expect(descendants).toContain('grandchild-1');
    });

    it('should return empty array for leaf tasks', () => {
      const descendants = getDescendantIds(leafTask, tasksMap);
      expect(descendants).toHaveLength(0);
      expect(descendants).toEqual([]);
    });

    it('should handle deep hierarchies', () => {
      // Add a great-grandchild
      const greatGrandchild: GTDTask = {
        id: 'great-grandchild-1',
        title: 'Great Grandchild',
        parentId: 'grandchild-1',
        contexts: [],
        status: TaskStatus.ACTIVE,
        createdAt: new Date(),
        updatedAt: new Date(),
        filePath: '/path/great-grandchild-1.md',
      };
      tasksMap.set(greatGrandchild.id, greatGrandchild);

      const descendants = getDescendantIds(rootTask, tasksMap);
      expect(descendants).toHaveLength(4);
      expect(descendants).toContain('great-grandchild-1');
    });
  });

  describe('getAncestorIds', () => {
    it('should return all ancestors (parent and grandparent)', () => {
      const ancestors = getAncestorIds(grandchildTask, tasksMap);
      expect(ancestors).toHaveLength(2);
      expect(ancestors[0]).toBe('child-1'); // Immediate parent first
      expect(ancestors[1]).toBe('root-1'); // Then grandparent
    });

    it('should return single ancestor for direct child', () => {
      const ancestors = getAncestorIds(childTask1, tasksMap);
      expect(ancestors).toHaveLength(1);
      expect(ancestors[0]).toBe('root-1');
    });

    it('should return empty array for root tasks', () => {
      const ancestors = getAncestorIds(rootTask, tasksMap);
      expect(ancestors).toHaveLength(0);
      expect(ancestors).toEqual([]);
    });

    it('should return empty array for tasks without parents', () => {
      const ancestors = getAncestorIds(leafTask, tasksMap);
      expect(ancestors).toHaveLength(0);
    });

    it('should handle broken parent chains gracefully', () => {
      const orphanTask: GTDTask = {
        id: 'orphan-1',
        title: 'Orphan Task',
        parentId: 'non-existent-parent',
        contexts: [],
        status: TaskStatus.ACTIVE,
        createdAt: new Date(),
        updatedAt: new Date(),
        filePath: '/path/orphan-1.md',
      };

      const ancestors = getAncestorIds(orphanTask, tasksMap);
      expect(ancestors).toHaveLength(0);
    });
  });

  describe('Edge Cases', () => {
    it('should handle circular references without infinite loops', () => {
      // Create a circular reference: task A -> task B -> task A
      const taskA: GTDTask = {
        id: 'task-a',
        title: 'Task A',
        parentId: 'task-b',
        contexts: [],
        status: TaskStatus.ACTIVE,
        createdAt: new Date(),
        updatedAt: new Date(),
        filePath: '/path/task-a.md',
      };

      const taskB: GTDTask = {
        id: 'task-b',
        title: 'Task B',
        parentId: 'task-a',
        contexts: [],
        status: TaskStatus.ACTIVE,
        createdAt: new Date(),
        updatedAt: new Date(),
        filePath: '/path/task-b.md',
      };

      const circularMap = new Map<TaskId, GTDTask>([
        [taskA.id, taskA],
        [taskB.id, taskB],
      ]);

      // getAncestorIds should stop when it can't find the next parent
      // It will try to find task-b as parent of task-a, then try to find
      // task-a as parent of task-b, but task-a is already in the chain
      const ancestors = getAncestorIds(taskA, circularMap);
      // Should terminate without infinite loop
      expect(ancestors.length).toBeGreaterThanOrEqual(0);
    });

    it('should handle tasks with same ID as INBOX_PARENT_ID', () => {
      const specialTask: GTDTask = {
        id: INBOX_PARENT_ID,
        title: 'Special Task',
        parentId: undefined,
        contexts: [],
        status: TaskStatus.ACTIVE,
        createdAt: new Date(),
        updatedAt: new Date(),
        filePath: '/path/special.md',
      };

      expect(isInboxItem(specialTask)).toBe(false);
    });
  });

  describe('Integration Tests', () => {
    it('should correctly identify task roles in hierarchy', () => {
      // Root task is a project, not actionable, not a next action
      expect(isProject(rootTask, tasksMap)).toBe(true);
      expect(isActionable(rootTask, tasksMap)).toBe(false);
      expect(isNextAction(rootTask, tasksMap)).toBe(false);

      // Child with grandchild is a project, not actionable
      expect(isProject(childTask1, tasksMap)).toBe(true);
      expect(isActionable(childTask1, tasksMap)).toBe(false);
      expect(isNextAction(childTask1, tasksMap)).toBe(false);

      // Leaf child is actionable and a next action (has context)
      expect(isProject(childTask2, tasksMap)).toBe(false);
      expect(isActionable(childTask2, tasksMap)).toBe(true);
      expect(isNextAction(childTask2, tasksMap)).toBe(true);

      // Standalone leaf is actionable and a next action
      expect(isProject(leafTask, tasksMap)).toBe(false);
      expect(isActionable(leafTask, tasksMap)).toBe(true);
      expect(isNextAction(leafTask, tasksMap)).toBe(true);
    });

    it('should maintain hierarchy integrity', () => {
      // Verify bidirectional relationships
      const rootChildren = getChildIds(rootTask, tasksMap);
      rootChildren.forEach(childId => {
        const child = tasksMap.get(childId);
        expect(child?.parentId).toBe(rootTask.id);
      });

      // Verify descendants match recursive traversal
      const allDescendants = getDescendantIds(rootTask, tasksMap);
      const directChildren = getChildIds(rootTask, tasksMap);

      expect(allDescendants.length).toBeGreaterThan(directChildren.length);
      directChildren.forEach(childId => {
        expect(allDescendants).toContain(childId);
      });
    });
  });
});
