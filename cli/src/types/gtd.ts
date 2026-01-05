/**
 * GTD Domain Types for CLI
 * 
 * These types mirror the main app's types but are self-contained
 * to avoid React Native dependencies in the CLI.
 */

export type TaskId = string;
export type ContextId = string;
export type ViewId = string;

export enum TaskStatus {
  ACTIVE = 'active',
  COMPLETED = 'completed',
  ON_HOLD = 'on_hold',
  CANCELLED = 'cancelled',
}

export interface GTDContext {
  id: ContextId;
  name: string;
  icon?: string | undefined;
}

export interface GTDTask {
  id: TaskId;
  title: string;
  description?: string | undefined;
  parentId?: TaskId | undefined;
  contexts: ContextId[];
  tags?: string[] | undefined;
  status: TaskStatus;
}

export interface TaskFilter {
  status?: TaskStatus[];
  contexts?: ContextId[];
  hasChildren?: boolean;
  tags?: string[];
}

export interface GTDView {
  id: ViewId;
  name: string;
  filter: TaskFilter;
  icon?: string | undefined;
  order: number;
}

/**
 * Special parent ID for inbox items
 */
export const INBOX_PARENT_ID: TaskId = '__INBOX__';

/**
 * Check if a task is in the inbox
 */
export function isInboxItem(task: GTDTask): boolean {
  return task.parentId === INBOX_PARENT_ID;
}

/**
 * Check if a task is a project (has children)
 */
export function isProject(task: GTDTask, allTasks: Map<TaskId, GTDTask>): boolean {
  for (const t of allTasks.values()) {
    if (t.parentId === task.id) {
      return true;
    }
  }
  return false;
}

/**
 * Check if a task is actionable (leaf task that's active)
 */
export function isActionable(task: GTDTask, allTasks: Map<TaskId, GTDTask>): boolean {
  return !isProject(task, allTasks) && task.status === TaskStatus.ACTIVE;
}

/**
 * Get child task IDs
 */
export function getChildIds(task: GTDTask, allTasks: Map<TaskId, GTDTask>): TaskId[] {
  const children: TaskId[] = [];
  for (const t of allTasks.values()) {
    if (t.parentId === task.id) {
      children.push(t.id);
    }
  }
  return children;
}
