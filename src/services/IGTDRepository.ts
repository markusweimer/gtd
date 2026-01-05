/**
 * Repository interface for GTD data operations
 * Abstracts all CRUD operations on the GTD database
 * Allows multiple frontends (CLI, web, mobile) to use the same business logic
 */
import type { GTDTask, GTDContext, GTDView, TaskId, ContextId, ViewId } from '../types/gtd';
import type { TaskStatus } from '../types/gtd';

/**
 * Options for creating a new task
 */
export interface CreateTaskOptions {
  description?: string;
  parentId?: TaskId;
  contexts?: ContextId[];
  tags?: string[];
  status?: TaskStatus;
}

/**
 * Repository interface for GTD database operations
 */
export interface IGTDRepository {
  // ============================================================================
  // Initialization
  // ============================================================================

  /**
   * Initialize the repository (create folders, setup storage, etc.)
   */
  initialize(): Promise<void>;

  /**
   * Get the storage location (file path or storage identifier)
   */
  getStorageLocation(): string;

  // ============================================================================
  // Task Operations
  // ============================================================================

  /**
   * Get a task by ID
   */
  getTask(taskId: TaskId): Promise<GTDTask | undefined>;

  /**
   * Get all tasks
   */
  getAllTasks(): Promise<GTDTask[]>;

  /**
   * Get inbox items (tasks with special INBOX_PARENT_ID)
   */
  getInboxItems(): Promise<GTDTask[]>;

  /**
   * Create a new task
   */
  createTask(title: string, options?: CreateTaskOptions): Promise<GTDTask>;

  /**
   * Update an existing task
   */
  updateTask(task: GTDTask): Promise<void>;

  /**
   * Delete a task
   */
  deleteTask(taskId: TaskId): Promise<void>;

  /**
   * Add an item to the inbox (convenience method)
   */
  addToInbox(title: string): Promise<GTDTask>;

  // ============================================================================
  // Context Operations
  // ============================================================================

  /**
   * Get a context by ID
   */
  getContext(contextId: ContextId): Promise<GTDContext | undefined>;

  /**
   * Get all contexts
   */
  getAllContexts(): Promise<GTDContext[]>;

  /**
   * Create a new context
   */
  createContext(id: ContextId, name: string, icon?: string): Promise<GTDContext>;

  /**
   * Update an existing context
   */
  updateContext(context: GTDContext): Promise<void>;

  /**
   * Delete a context
   */
  deleteContext(contextId: ContextId): Promise<void>;

  // ============================================================================
  // View Operations
  // ============================================================================

  /**
   * Get a view by ID
   */
  getView(viewId: ViewId): Promise<GTDView | undefined>;

  /**
   * Get all views (including default views)
   */
  getAllViews(): Promise<GTDView[]>;

  /**
   * Create a new custom view
   */
  createView(view: Omit<GTDView, 'id'>): Promise<GTDView>;

  /**
   * Update an existing view
   */
  updateView(view: GTDView): Promise<void>;

  /**
   * Delete a custom view (cannot delete default views)
   */
  deleteView(viewId: ViewId): Promise<void>;

  // ============================================================================
  // Maintenance Operations
  // ============================================================================

  /**
   * Compact the database (remove old versions, optimize storage)
   */
  compact(): Promise<void>;

  /**
   * Check if compaction is needed and perform if necessary
   * @returns true if compaction was performed
   */
  compactIfNeeded(): Promise<boolean>;
}
