/**
 * GTD (Getting Things Done) Domain Types
 * Hierarchical Task-based model
 */

/**
 * Type aliases for IDs
 * These provide documentation while keeping runtime simplicity
 */
export type TaskId = string;
export type ContextId = string;
export type ViewId = string;

/**
 * Task Status
 */
export enum TaskStatus {
  ACTIVE = 'active',
  COMPLETED = 'completed',
  ON_HOLD = 'on_hold',
  CANCELLED = 'cancelled',
}

/**
 * GTD Contexts - where/how a task can be done
 * Examples: @home, @computer, @phone, @errands, @office
 */
export interface GTDContext {
  id: ContextId;
  name: string; // e.g., "computer", "home", "calls"
  icon?: string; // Optional icon for UI
}

/**
 * GTD Task - the core hierarchical unit of work
 * A Task can have child Tasks, creating a hierarchy
 * Leaf tasks are actionable, parent tasks are goals/projects
 */
export interface GTDTask {
  id: TaskId;
  title: string;
  description?: string;

  // Hierarchy
  parentId?: TaskId; // Parent task ID (null for root tasks)

  // Context and organization
  contexts: ContextId[]; // Context IDs (e.g., ["@computer", "@home"])
  tags?: string[]; // Optional tags for categorization

  // Status
  status: TaskStatus;
}

/**
 * Special parent ID for inbox items
 * Tasks with this parentId are inbox items awaiting processing
 */
export const INBOX_PARENT_ID: TaskId = '__INBOX__';

/**
 * Helper type for filtering tasks
 */
export interface TaskFilter {
  status?: TaskStatus[];
  contexts?: ContextId[];
  hasChildren?: boolean; // true = projects, false = leaf tasks
  tags?: string[];
}

/**
 * GTD View - a saved filter configuration for displaying tasks
 * Views allow users to create custom task list perspectives
 */
export interface GTDView {
  id: ViewId;
  name: string; // Display name (e.g., "All Tasks", "Projects", "Home Actions")
  filter: TaskFilter; // Filter criteria for this view
  icon?: string; // Optional icon for UI
  order: number; // Display order (lower numbers first)
}

/**
 * Helper functions for working with task hierarchies
 */

/**
 * Check if a task is a project (has children)
 * Requires passing all tasks to check for children
 */
export function isProject(
  task: GTDTask,
  allTasks: Map<TaskId, GTDTask>,
): boolean {
  // A task is a project if any other task has this task as its parent
  for (const t of allTasks.values()) {
    if (t.parentId === task.id) {
      return true;
    }
  }
  return false;
}

/**
 * Check if a task is a leaf task (actionable)
 * Requires passing all tasks to check for children
 */
export function isActionable(
  task: GTDTask,
  allTasks: Map<TaskId, GTDTask>,
): boolean {
  return !isProject(task, allTasks) && task.status === TaskStatus.ACTIVE;
}

/**
 * Check if a task is a next action (actionable + has context)
 */
export function isNextAction(
  task: GTDTask,
  allTasks: Map<TaskId, GTDTask>,
): boolean {
  return isActionable(task, allTasks) && task.contexts.length > 0;
}

/**
 * Get all ancestor IDs of a task (parent, grandparent, etc.)
 * Handles circular references by stopping when a cycle is detected
 */
export function getAncestorIds(
  task: GTDTask,
  allTasks: Map<TaskId, GTDTask>,
): TaskId[] {
  const ancestors: TaskId[] = [];
  const visited = new Set<TaskId>();
  let current = task;

  while (current.parentId) {
    // Detect circular reference
    if (visited.has(current.parentId)) {
      break;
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
 * Get all descendant IDs of a task (children, grandchildren, etc.)
 */
export function getDescendantIds(
  task: GTDTask,
  allTasks: Map<TaskId, GTDTask>,
): TaskId[] {
  const descendants: TaskId[] = [];

  function collectDescendants(taskId: TaskId) {
    // Find all tasks that have this task as their parent
    for (const [id, t] of allTasks.entries()) {
      if (t.parentId === taskId) {
        descendants.push(id);
        collectDescendants(id);
      }
    }
  }

  collectDescendants(task.id);
  return descendants;
}

/**
 * Get direct children IDs of a task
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
 * Check if a task is an inbox item
 */
export function isInboxItem(task: GTDTask): boolean {
  return task.parentId === INBOX_PARENT_ID;
}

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
    filter: {
      status: [TaskStatus.ACTIVE],
    },
    order: 0,
  },
  {
    id: DEFAULT_VIEW_PROJECTS,
    name: 'Projects',
    filter: {
      status: [TaskStatus.ACTIVE],
      hasChildren: true,
    },
    order: 1,
  },
  {
    id: DEFAULT_VIEW_ACTIONS,
    name: 'Actions',
    filter: {
      status: [TaskStatus.ACTIVE],
      hasChildren: false,
    },
    order: 2,
  },
];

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
