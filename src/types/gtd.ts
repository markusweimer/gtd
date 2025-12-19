/**
 * GTD (Getting Things Done) Domain Types
 * Hierarchical Task-based model
 */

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
  id: string;
  name: string; // e.g., "computer", "home", "calls"
  icon?: string; // Optional icon for UI
  createdAt: Date;
}

/**
 * GTD Task - the core hierarchical unit of work
 * A Task can have child Tasks, creating a hierarchy
 * Leaf tasks are actionable, parent tasks are goals/projects
 */
export interface GTDTask {
  id: string;
  title: string;
  description?: string;

  // Hierarchy
  parentId?: string; // Parent task ID (null for root tasks)
  childIds: string[]; // Child task IDs

  // Context and organization
  contexts: string[]; // Context IDs (e.g., ["@computer", "@home"])
  tags?: string[]; // Optional tags for categorization

  // Status and timing
  status: TaskStatus;
  estimatedMinutes?: number; // Time estimate
  energyLevel?: 'high' | 'medium' | 'low'; // Required energy

  // Metadata
  createdAt: Date;
  updatedAt: Date;
  completedAt?: Date;
  filePath: string; // Path to markdown file

  // GTD-specific fields
  desiredOutcome?: string; // The vision for this task/project
  isWaitingFor?: boolean; // Is this delegated/waiting on someone?
  waitingForPerson?: string; // Who you're waiting for
  isSomedayMaybe?: boolean; // Is this a someday/maybe item?
}

/**
 * GTD Inbox Item - uncategorized item awaiting processing
 * These are NOT tasks yet - they need to be processed first
 */
export interface GTDInboxItem {
  id: string;
  content: string;
  createdAt: Date;
  filePath: string;
}

/**
 * GTD Reference Material - supporting information (not actionable)
 */
export interface GTDReference {
  id: string;
  title: string;
  content: string;
  tags: string[];
  createdAt: Date;
  updatedAt: Date;
  filePath: string;
}

/**
 * GTD Weekly Review data
 */
export interface GTDWeeklyReview {
  id: string;
  date: Date;
  notes: string;
  completedTasks: string[]; // IDs of completed tasks
  newTasks: string[]; // IDs of newly created tasks
  filePath: string;
}

/**
 * Helper type for filtering tasks
 */
export interface TaskFilter {
  status?: TaskStatus[];
  contexts?: string[];
  hasChildren?: boolean; // true = projects, false = leaf tasks
  isWaitingFor?: boolean;
  isSomedayMaybe?: boolean;
  energyLevel?: ('high' | 'medium' | 'low')[];
}

/**
 * Helper functions for working with task hierarchies
 */

/**
 * Check if a task is a project (has children)
 */
export function isProject(task: GTDTask): boolean {
  return task.childIds.length > 0;
}

/**
 * Check if a task is a leaf task (actionable)
 */
export function isActionable(task: GTDTask): boolean {
  return (
    task.childIds.length === 0 &&
    task.status === TaskStatus.ACTIVE &&
    !task.isWaitingFor &&
    !task.isSomedayMaybe
  );
}

/**
 * Check if a task is a next action (actionable + has context)
 */
export function isNextAction(task: GTDTask): boolean {
  return isActionable(task) && task.contexts.length > 0;
}

/**
 * Get all ancestor IDs of a task (parent, grandparent, etc.)
 */
export function getAncestorIds(
  task: GTDTask,
  allTasks: Map<string, GTDTask>,
): string[] {
  const ancestors: string[] = [];
  let current = task;

  while (current.parentId) {
    const parent = allTasks.get(current.parentId);
    if (!parent) break;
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
  allTasks: Map<string, GTDTask>,
): string[] {
  const descendants: string[] = [];

  function collectDescendants(taskId: string) {
    const t = allTasks.get(taskId);
    if (!t) return;

    for (const childId of t.childIds) {
      descendants.push(childId);
      collectDescendants(childId);
    }
  }

  collectDescendants(task.id);
  return descendants;
}
