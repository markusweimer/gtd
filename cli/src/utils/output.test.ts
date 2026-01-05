/**
 * Tests for output formatting utilities
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import {
  output,
  formatTask,
  formatContext,
  formatTaskTree,
  type OutputOptions,
  type CLIResult,
} from './output.js';
import { TaskStatus, INBOX_PARENT_ID, type GTDTask, type GTDContext, type TaskId } from '../types/gtd.js';

// Mock chalk to get predictable output in tests
vi.mock('chalk', () => ({
  default: {
    green: (s: string) => `[green]${s}[/green]`,
    red: (s: string) => `[red]${s}[/red]`,
    blue: (s: string) => `[blue]${s}[/blue]`,
    yellow: (s: string) => `[yellow]${s}[/yellow]`,
    dim: (s: string) => `[dim]${s}[/dim]`,
    bold: {
      underline: (s: string) => `[bold.underline]${s}[/bold.underline]`,
    },
  },
}));

// Helper to create tasks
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

describe('output', () => {
  let consoleLogSpy: ReturnType<typeof vi.spyOn>;
  let consoleErrorSpy: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    consoleLogSpy = vi.spyOn(console, 'log').mockImplementation(() => {});
    consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
  });

  afterEach(() => {
    consoleLogSpy.mockRestore();
    consoleErrorSpy.mockRestore();
  });

  describe('JSON output', () => {
    it('should output JSON for successful result', () => {
      const result: CLIResult = { success: true, data: { foo: 'bar' } };
      const options: OutputOptions = { json: true };

      output(result, options);

      expect(consoleLogSpy).toHaveBeenCalledWith(JSON.stringify(result, null, 2));
    });

    it('should output JSON for error result', () => {
      const result: CLIResult = { success: false, error: 'Something went wrong' };
      const options: OutputOptions = { json: true };

      output(result, options);

      expect(consoleLogSpy).toHaveBeenCalledWith(JSON.stringify(result, null, 2));
    });
  });

  describe('Human-readable output', () => {
    it('should output success message with checkmark', () => {
      const result: CLIResult = { success: true, message: 'Task created' };
      const options: OutputOptions = { json: false };

      output(result, options);

      expect(consoleLogSpy).toHaveBeenCalledWith(
        expect.stringContaining('green'),
        'Task created'
      );
    });

    it('should output error message with X', () => {
      const result: CLIResult = { success: false, error: 'Task not found' };
      const options: OutputOptions = { json: false };

      output(result, options);

      expect(consoleErrorSpy).toHaveBeenCalledWith(
        expect.stringContaining('red'),
        'Task not found'
      );
    });

    it('should handle missing error message', () => {
      const result: CLIResult = { success: false };
      const options: OutputOptions = { json: false };

      output(result, options);

      expect(consoleErrorSpy).toHaveBeenCalledWith(
        expect.anything(),
        'Unknown error'
      );
    });
  });
});

describe('formatTask', () => {
  it('should format basic task', () => {
    const task = createTask({ id: 'task-1', title: 'Buy milk' });
    const tasksMap = createTasksMap([task]);

    const formatted = formatTask(task, tasksMap);

    expect(formatted).toContain('Buy milk');
    expect(formatted).toContain('task-1');
  });

  it('should show active status icon', () => {
    const task = createTask({ id: 'task-1', status: TaskStatus.ACTIVE });
    const tasksMap = createTasksMap([task]);

    const formatted = formatTask(task, tasksMap);

    expect(formatted).toContain('[blue]○[/blue]');
  });

  it('should show completed status icon', () => {
    const task = createTask({ id: 'task-1', status: TaskStatus.COMPLETED });
    const tasksMap = createTasksMap([task]);

    const formatted = formatTask(task, tasksMap);

    expect(formatted).toContain('[green]✓[/green]');
  });

  it('should show on-hold status icon', () => {
    const task = createTask({ id: 'task-1', status: TaskStatus.ON_HOLD });
    const tasksMap = createTasksMap([task]);

    const formatted = formatTask(task, tasksMap);

    expect(formatted).toContain('[yellow]⏸[/yellow]');
  });

  it('should show cancelled status icon', () => {
    const task = createTask({ id: 'task-1', status: TaskStatus.CANCELLED });
    const tasksMap = createTasksMap([task]);

    const formatted = formatTask(task, tasksMap);

    expect(formatted).toContain('[red]✗[/red]');
  });

  it('should show contexts', () => {
    const task = createTask({
      id: 'task-1',
      contexts: ['@home', '@computer'],
    });
    const tasksMap = createTasksMap([task]);

    const formatted = formatTask(task, tasksMap);

    expect(formatted).toContain('@home');
    expect(formatted).toContain('@computer');
  });

  it('should show inbox icon for inbox items', () => {
    const task = createTask({
      id: 'task-1',
      parentId: INBOX_PARENT_ID,
    });
    const tasksMap = createTasksMap([task]);

    const formatted = formatTask(task, tasksMap);

    expect(formatted).toContain('📥');
  });

  it('should show project icon for tasks with children', () => {
    const parent = createTask({ id: 'parent', title: 'Project' });
    const child = createTask({ id: 'child', parentId: 'parent' });
    const tasksMap = createTasksMap([parent, child]);

    const formatted = formatTask(parent, tasksMap);

    expect(formatted).toContain('📁');
  });

  it('should apply indentation', () => {
    const task = createTask({ id: 'task-1' });
    const tasksMap = createTasksMap([task]);

    const formatted = formatTask(task, tasksMap, { indent: 2 });

    expect(formatted).toMatch(/^    /); // 4 spaces (2 * 2)
  });

  it('should show parent when requested', () => {
    const parent = createTask({ id: 'parent', title: 'Parent Task' });
    const child = createTask({ id: 'child', title: 'Child Task', parentId: 'parent' });
    const tasksMap = createTasksMap([parent, child]);

    const formatted = formatTask(child, tasksMap, { showParent: true });

    expect(formatted).toContain('Parent Task');
  });
});

describe('formatContext', () => {
  it('should format context with icon', () => {
    const context: GTDContext = { id: '@home', name: 'Home', icon: '🏠' };

    const formatted = formatContext(context);

    expect(formatted).toContain('🏠');
    expect(formatted).toContain('Home');
    expect(formatted).toContain('@home');
  });

  it('should use default icon when none provided', () => {
    const context: GTDContext = { id: '@test', name: 'Test' };

    const formatted = formatContext(context);

    expect(formatted).toContain('🏷️');
  });
});

describe('formatTaskTree', () => {
  it('should return empty array for no tasks', () => {
    const lines = formatTaskTree([], new Map());
    expect(lines).toEqual([]);
  });

  it('should format flat list of tasks', () => {
    const tasks = [
      createTask({ id: 'task-1', title: 'Task 1' }),
      createTask({ id: 'task-2', title: 'Task 2' }),
    ];
    const tasksMap = createTasksMap(tasks);

    const lines = formatTaskTree(tasks, tasksMap);

    expect(lines).toHaveLength(2);
    expect(lines[0]).toContain('Task 1');
    expect(lines[1]).toContain('Task 2');
  });

  it('should format hierarchical tasks with indentation', () => {
    const parent = createTask({ id: 'parent', title: 'Parent' });
    const child = createTask({ id: 'child', title: 'Child', parentId: 'parent' });
    const tasks = [parent, child];
    const tasksMap = createTasksMap(tasks);

    const lines = formatTaskTree(tasks, tasksMap);

    expect(lines).toHaveLength(2);
    expect(lines[0]).toContain('Parent');
    expect(lines[1]).toContain('Child');
    expect(lines[1]).toMatch(/^  /); // Indented
  });

  it('should hide completed tasks by default', () => {
    const active = createTask({ id: 'active', title: 'Active', status: TaskStatus.ACTIVE });
    const completed = createTask({ id: 'completed', title: 'Completed', status: TaskStatus.COMPLETED });
    const tasks = [active, completed];
    const tasksMap = createTasksMap(tasks);

    const lines = formatTaskTree(tasks, tasksMap);

    expect(lines).toHaveLength(1);
    expect(lines[0]).toContain('Active');
  });

  it('should show completed tasks when requested', () => {
    const active = createTask({ id: 'active', title: 'Active', status: TaskStatus.ACTIVE });
    const completed = createTask({ id: 'completed', title: 'Completed', status: TaskStatus.COMPLETED });
    const tasks = [active, completed];
    const tasksMap = createTasksMap(tasks);

    const lines = formatTaskTree(tasks, tasksMap, { showCompleted: true });

    expect(lines).toHaveLength(2);
  });

  it('should handle multi-level hierarchy', () => {
    const grandparent = createTask({ id: 'gp', title: 'Grandparent' });
    const parent = createTask({ id: 'p', title: 'Parent', parentId: 'gp' });
    const child = createTask({ id: 'c', title: 'Child', parentId: 'p' });
    const tasks = [grandparent, parent, child];
    const tasksMap = createTasksMap(tasks);

    const lines = formatTaskTree(tasks, tasksMap);

    expect(lines).toHaveLength(3);
    expect(lines[0]).not.toMatch(/^  /); // No indent
    expect(lines[1]).toMatch(/^  /);     // 1 level
    expect(lines[2]).toMatch(/^    /);   // 2 levels
  });
});
