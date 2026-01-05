/**
 * JSON Lines Storage Service (Facade)
 *
 * DEPRECATED: This module provides backward compatibility.
 * New code should use GTDRepository directly instead.
 *
 * This facade delegates all operations to the GTDRepository class.
 */

import type { GTDTask, GTDContext, GTDView, TaskId, ContextId, ViewId } from '../types/gtd';
import { GTDRepository } from './GTDRepository';
import type { CreateTaskOptions } from './IGTDRepository';

// Singleton repository instance
let repository: GTDRepository | null = null;

/**
 * Get or create the repository instance
 */
function getRepository(): GTDRepository {
  if (!repository) {
    repository = new GTDRepository();
  }
  return repository;
}

/**
 * Database structure in memory (for backward compatibility)
 */
export interface GTDDatabase {
  tasks: Map<TaskId, GTDTask>;
  contexts: Map<ContextId, GTDContext>;
}

// ============================================================================
// Initialization
// ============================================================================

/**
 * Get the database path/location for display purposes
 */
export const getDatabasePath = (): string => {
  return getRepository().getStorageLocation();
};

/**
 * Initialize the GTD folder structure
 */
export const initializeGTDFolders = async (): Promise<void> => {
  await getRepository().initialize();
};

// ============================================================================
// Database Operations
// ============================================================================

/**
 * Load the entire database from JSONL file
 * Later versions of entities overwrite earlier ones
 */
export const loadDatabase = async (): Promise<GTDDatabase> => {
  const repo = getRepository();
  const [tasks, contexts] = await Promise.all([
    repo.getAllTasks(),
    repo.getAllContexts(),
  ]);

  return {
    tasks: new Map(tasks.map(t => [t.id, t])),
    contexts: new Map(contexts.map(c => [c.id, c])),
  };
};

// ============================================================================
// Task Operations
// ============================================================================

/**
 * Save a task to the database (append operation)
 */
export const saveTask = async (task: GTDTask): Promise<void> => {
  await getRepository().updateTask(task);
};

/**
 * Delete a task by appending a deletion marker (tombstone)
 */
export const deleteTask = async (taskId: TaskId): Promise<void> => {
  await getRepository().deleteTask(taskId);
};

/**
 * Create a new task and save it
 */
export const createTask = async (
  title: string,
  options?: CreateTaskOptions,
): Promise<GTDTask> => {
  return getRepository().createTask(title, options);
};

/**
 * Update an existing task
 */
export const updateTask = async (task: GTDTask): Promise<void> => {
  await getRepository().updateTask(task);
};

/**
 * Get all tasks
 */
export const getAllTasks = async (): Promise<GTDTask[]> => {
  return getRepository().getAllTasks();
};

/**
 * Get inbox items (tasks with INBOX_PARENT_ID)
 */
export const getInboxItems = async (): Promise<GTDTask[]> => {
  return getRepository().getInboxItems();
};

/**
 * Add item to inbox
 */
export const addToInbox = async (title: string): Promise<GTDTask> => {
  return getRepository().addToInbox(title);
};

// ============================================================================
// Context Operations
// ============================================================================

/**
 * Save a context to the database (append operation)
 */
export const saveContext = async (context: GTDContext): Promise<void> => {
  await getRepository().updateContext(context);
};

/**
 * Create a new context and save it
 */
export const createContext = async (
  id: ContextId,
  name: string,
  icon?: string,
): Promise<GTDContext> => {
  return getRepository().createContext(id, name, icon);
};

/**
 * Get all contexts
 */
export const getAllContexts = async (): Promise<GTDContext[]> => {
  return getRepository().getAllContexts();
};

/**
 * Get the set of explicitly defined context IDs (not ad-hoc ones from tasks)
 */
export const getDefinedContextIds = async (): Promise<Set<ContextId>> => {
  return getRepository().getDefinedContextIds();
};

/**
 * Delete a context by ID
 * @throws Error if context is in use by any tasks
 */
export const deleteContext = async (contextId: ContextId): Promise<void> => {
  return getRepository().deleteContext(contextId);
};

// ============================================================================
// View Operations
// ============================================================================

/**
 * Get a view by ID
 */
export const getView = async (viewId: ViewId): Promise<GTDView | undefined> => {
  return getRepository().getView(viewId);
};

/**
 * Get all views (including default views)
 */
export const getAllViews = async (): Promise<GTDView[]> => {
  return getRepository().getAllViews();
};

/**
 * Create a new custom view
 */
export const createView = async (view: Omit<GTDView, 'id'>): Promise<GTDView> => {
  return getRepository().createView(view);
};

/**
 * Update an existing view
 */
export const updateView = async (view: GTDView): Promise<void> => {
  return getRepository().updateView(view);
};

/**
 * Delete a custom view (cannot delete default views)
 */
export const deleteView = async (viewId: ViewId): Promise<void> => {
  return getRepository().deleteView(viewId);
};

// ============================================================================
// Maintenance Operations
// ============================================================================

/**
 * Compact the database by keeping only the latest version of each entity
 * and removing deleted entities (those with empty title)
 */
export const compactDatabase = async (): Promise<void> => {
  await getRepository().compact();
};

/**
 * Check if database needs compaction and perform if necessary
 */
export const compactIfNeeded = async (): Promise<boolean> => {
  return getRepository().compactIfNeeded();
};

// ============================================================================
// Export/Download
// ============================================================================

/**
 * Get the raw database content for export/download
 * Returns the JSONL content as a string
 */
export const exportDatabase = async (): Promise<string> => {
  return getRepository().exportRawContent();
};

/**
 * Get database statistics for display
 */
export const getDatabaseStats = async (): Promise<{
  tasks: number;
  contexts: number;
  sizeBytes: number;
}> => {
  const [tasks, contexts] = await Promise.all([
    getRepository().getAllTasks(),
    getRepository().getAllContexts(),
  ]);
  const content = await getRepository().exportRawContent();
  return {
    tasks: tasks.length,
    contexts: contexts.length,
    sizeBytes: new Blob([content]).size,
  };
};

// ============================================================================
// Testing Support
// ============================================================================

/**
 * Reset the singleton repository instance (for testing only)
 * @internal
 */
export const _resetRepository = (): void => {
  repository = null;
};
