/**
 * GTD (Getting Things Done) Domain Types
 * 
 * Platform-agnostic types and utilities for GTD task management.
 * Used by both the mobile app and CLI.
 */

// ============================================================================
// Type Aliases
// ============================================================================

/**
 * Unique identifier for a task
 */
export type TaskId = string;

/**
 * Unique identifier for a context (e.g., "@home", "@computer")
 */
export type ContextId = string;

/**
 * Unique identifier for a view
 */
export type ViewId = string;

// ============================================================================
// Enums
// ============================================================================

/**
 * Task lifecycle status
 */
export enum TaskStatus {
  ACTIVE = 'active',
  COMPLETED = 'completed',
  ON_HOLD = 'on_hold',
  CANCELLED = 'cancelled',
}

// ============================================================================
// Core Interfaces
// ============================================================================

/**
 * GTD Context - represents where/how a task can be done
 * 
 * @example
 * { id: "@home", name: "Home", icon: "🏠" }
 * { id: "@computer", name: "Computer", icon: "💻" }
 */
export interface GTDContext {
  id: ContextId;
  name: string;
  icon?: string | undefined;
}

/**
 * GTD Task - the core hierarchical unit of work
 * 
 * Tasks can have child tasks, creating a hierarchy:
 * - Leaf tasks are actionable items
 * - Parent tasks are projects/goals
 * 
 * @example
 * {
 *   id: "task-123",
 *   title: "Buy groceries",
 *   parentId: "__INBOX__",
 *   contexts: ["@errands"],
 *   status: TaskStatus.ACTIVE
 * }
 */
export interface GTDTask {
  id: TaskId;
  title: string;
  description?: string | undefined;
  parentId?: TaskId | undefined;
  contexts: ContextId[];
  tags?: string[] | undefined;
  status: TaskStatus;
}

/**
 * Filter criteria for querying tasks
 */
export interface TaskFilter {
  status?: TaskStatus[] | undefined;
  contexts?: ContextId[] | undefined;
  hasChildren?: boolean | undefined;
  tags?: string[] | undefined;
}

/**
 * GTD View - a saved filter configuration
 * 
 * Views allow users to create custom perspectives on their tasks.
 */
export interface GTDView {
  id: ViewId;
  name: string;
  filter: TaskFilter;
  icon?: string | undefined;
  order: number;
}

// ============================================================================
// Constants
// ============================================================================

/**
 * Special parent ID for inbox items
 * Tasks with this parentId are in the inbox awaiting processing
 */
export const INBOX_PARENT_ID: TaskId = '__INBOX__';

/**
 * Default view IDs
 */
export const DEFAULT_VIEW_ALL: ViewId = '__VIEW_ALL__';
export const DEFAULT_VIEW_PROJECTS: ViewId = '__VIEW_PROJECTS__';
export const DEFAULT_VIEW_ACTIONS: ViewId = '__VIEW_ACTIONS__';

/**
 * Default views that ship with the application
 */
export const DEFAULT_VIEWS: GTDView[] = [
  {
    id: DEFAULT_VIEW_ALL,
    name: 'All',
    filter: { status: [TaskStatus.ACTIVE] },
    order: 0,
  },
  {
    id: DEFAULT_VIEW_PROJECTS,
    name: 'Projects',
    filter: { status: [TaskStatus.ACTIVE], hasChildren: true },
    order: 1,
  },
  {
    id: DEFAULT_VIEW_ACTIONS,
    name: 'Actions',
    filter: { status: [TaskStatus.ACTIVE], hasChildren: false },
    order: 2,
  },
];

// ============================================================================
// Helper Functions
// ============================================================================

/**
 * Check if a task is in the inbox
 */
export function isInboxItem(task: GTDTask): boolean {
  return task.parentId === INBOX_PARENT_ID;
}

/**
 * Check if a task is a project (has children)
 */
export function isProject(
  task: GTDTask,
  allTasks: Map<TaskId, GTDTask>,
): boolean {
  for (const t of allTasks.values()) {
    if (t.parentId === task.id) {
      return true;
    }
  }
  return false;
}

/**
 * Check if a task is actionable (active leaf task)
 */
export function isActionable(
  task: GTDTask,
  allTasks: Map<TaskId, GTDTask>,
): boolean {
  return !isProject(task, allTasks) && task.status === TaskStatus.ACTIVE;
}

/**
 * Check if a task is a next action (actionable with context)
 */
export function isNextAction(
  task: GTDTask,
  allTasks: Map<TaskId, GTDTask>,
): boolean {
  return isActionable(task, allTasks) && task.contexts.length > 0;
}

/**
 * Get direct child task IDs
 */
export function getChildIds(
  task: GTDTask,
  allTasks: Map<TaskId, GTDTask>,
): TaskId[] {
  const children: TaskId[] = [];
  for (const [id, t] of allTasks.entries()) {
    if (t.parentId === task.id) {
      children.push(id);
    }
  }
  return children;
}

/**
 * Get all ancestor IDs (parent, grandparent, etc.)
 * Handles circular references safely
 */
export function getAncestorIds(
  task: GTDTask,
  allTasks: Map<TaskId, GTDTask>,
): TaskId[] {
  const ancestors: TaskId[] = [];
  const visited = new Set<TaskId>();
  let current = task;

  while (current.parentId) {
    if (visited.has(current.parentId)) {
      break; // Circular reference detected
    }

    const parent = allTasks.get(current.parentId);
    if (!parent) break;

    visited.add(current.id);
    ancestors.push(parent.id);
    current = parent;
  }

  return ancestors;
}

/**
 * Get all descendant IDs (children, grandchildren, etc.)
 */
export function getDescendantIds(
  task: GTDTask,
  allTasks: Map<TaskId, GTDTask>,
): TaskId[] {
  const descendants: TaskId[] = [];

  function collect(taskId: TaskId): void {
    for (const [id, t] of allTasks.entries()) {
      if (t.parentId === taskId) {
        descendants.push(id);
        collect(id);
      }
    }
  }

  collect(task.id);
  return descendants;
}

/**
 * Check if a task matches a filter
 */
export function taskMatchesFilter(
  task: GTDTask,
  filter: TaskFilter,
  allTasks: Map<TaskId, GTDTask>,
): boolean {
  // Status filter
  if (filter.status && !filter.status.includes(task.status)) {
    return false;
  }

  // Context filter (task must have at least one matching context)
  if (filter.contexts && filter.contexts.length > 0) {
    const hasMatchingContext = filter.contexts.some(ctx =>
      task.contexts.includes(ctx),
    );
    if (!hasMatchingContext) {
      return false;
    }
  }

  // Tag filter (task must have at least one matching tag)
  if (filter.tags && filter.tags.length > 0) {
    if (!task.tags || task.tags.length === 0) {
      return false;
    }
    const hasMatchingTag = filter.tags.some(tag => task.tags!.includes(tag));
    if (!hasMatchingTag) {
      return false;
    }
  }

  // HasChildren filter
  if (filter.hasChildren !== undefined) {
    const hasChildren = isProject(task, allTasks);
    if (filter.hasChildren !== hasChildren) {
      return false;
    }
  }

  return true;
}
