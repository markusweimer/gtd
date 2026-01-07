/**
 * GTD Database Operations for CLI
 * 
 * This is a CLI-specific wrapper around @gtd/store that provides
 * compatibility with the existing CLI commands while using the
 * sync-enabled store backend.
 */

import {
  GTDStore,
  FileStorage,
  NoOpSync,
  FileSync,
  generateDeviceId,
  type CreateTaskOptions as StoreCreateTaskOptions,
} from '@gtd/store';
import {
  type GTDTask,
  type GTDContext,
  type GTDView,
  type TaskId,
  type ContextId,
  TaskStatus,
  INBOX_PARENT_ID,
} from '@gtd/shared';

/**
 * Options for creating a new task
 */
export interface CreateTaskOptions {
  description?: string | undefined;
  parentId?: TaskId | undefined;
  contexts?: ContextId[] | undefined;
  tags?: string[] | undefined;
  status?: TaskStatus | undefined;
}

/**
 * Options for database initialization
 */
export interface GTDDatabaseOptions {
  /** Path to the JSONL database file */
  path: string;
  /** Optional: Path to sync folder (enables file-based sync) */
  syncFolder?: string;
}

/**
 * GTD Database class for CLI operations
 * 
 * Wraps @gtd/store to provide the API expected by CLI commands.
 */
export class GTDDatabase {
  private store: GTDStore;
  private path: string;
  private initialized = false;

  constructor(options: GTDDatabaseOptions | string) {
    // Handle both new options object and legacy string path
    const opts = typeof options === 'string' ? { path: options } : options;
    this.path = opts.path;

    const storage = new FileStorage(opts.path);
    const sync = opts.syncFolder 
      ? new FileSync({ syncFolder: opts.syncFolder, deviceId: generateDeviceId() })
      : new NoOpSync();

    this.store = new GTDStore({ storage, sync });
  }

  /**
   * Get storage location for display
   */
  getLocation(): string {
    return this.path;
  }

  /**
   * Check if database exists
   */
  async exists(): Promise<boolean> {
    const fs = await import('node:fs/promises');
    try {
      await fs.access(this.path);
      return true;
    } catch {
      return false;
    }
  }

  /**
   * Initialize the database
   */
  async initialize(): Promise<void> {
    if (!this.initialized) {
      await this.store.initialize();
      this.initialized = true;
    }
  }

  /**
   * Close the database (cleanup resources)
   */
  async close(): Promise<void> {
    await this.store.close();
    this.initialized = false;
  }

  // ============================================================================
  // Task Operations
  // ============================================================================

  async getAllTasks(): Promise<GTDTask[]> {
    await this.ensureInitialized();
    return this.store.getAllTasks();
  }

  async getTask(taskId: TaskId): Promise<GTDTask | undefined> {
    await this.ensureInitialized();
    const task = await this.store.getTask(taskId);
    return task ?? undefined;
  }

  async getInboxItems(): Promise<GTDTask[]> {
    await this.ensureInitialized();
    return this.store.getInboxItems();
  }

  async createTask(title: string, options: CreateTaskOptions = {}): Promise<GTDTask> {
    await this.ensureInitialized();
    return this.store.createTask(title, options as StoreCreateTaskOptions);
  }

  async addToInbox(title: string): Promise<GTDTask> {
    await this.ensureInitialized();
    return this.store.addToInbox(title);
  }

  async updateTask(task: GTDTask): Promise<void> {
    await this.ensureInitialized();
    await this.store.updateTask(task);
  }

  async deleteTask(taskId: TaskId, deleteChildren = false): Promise<void> {
    await this.ensureInitialized();
    await this.store.deleteTask(taskId, deleteChildren);
  }

  async completeTask(taskId: TaskId): Promise<GTDTask> {
    await this.ensureInitialized();
    const task = await this.store.getTask(taskId);
    if (!task) {
      throw new Error(`Task not found: ${taskId}`);
    }

    const updatedTask: GTDTask = {
      ...task,
      status: TaskStatus.COMPLETED,
    };
    await this.store.updateTask(updatedTask);
    return updatedTask;
  }

  // ============================================================================
  // Context Operations
  // ============================================================================

  async getAllContexts(): Promise<GTDContext[]> {
    await this.ensureInitialized();
    return this.store.getAllContexts();
  }

  async getContext(contextId: ContextId): Promise<GTDContext | undefined> {
    await this.ensureInitialized();
    const contexts = await this.store.getAllContexts();
    return contexts.find(c => c.id === contextId);
  }

  async createContext(id: ContextId, name: string, icon?: string): Promise<GTDContext> {
    await this.ensureInitialized();
    return this.store.createContext(id, name, icon);
  }

  // ============================================================================
  // View Operations
  // ============================================================================

  async getAllViews(): Promise<GTDView[]> {
    await this.ensureInitialized();
    return this.store.getAllViews();
  }

  // ============================================================================
  // Utility Methods
  // ============================================================================

  /**
   * Get tasks map for hierarchy operations
   */
  async getTasksMap(): Promise<Map<TaskId, GTDTask>> {
    await this.ensureInitialized();
    const tasks = await this.store.getAllTasks();
    return new Map(tasks.map(t => [t.id, t]));
  }

  /**
   * Trigger a manual sync (if sync is configured)
   */
  async sync(): Promise<{ success: boolean; pulled: number; pushed: number; error?: string | undefined }> {
    await this.ensureInitialized();
    return this.store.sync();
  }

  /**
   * Get current sync state
   */
  getSyncState(): { mode: string; status: string } {
    return this.store.getSyncState();
  }

  // ============================================================================
  // Private Helpers
  // ============================================================================

  private async ensureInitialized(): Promise<void> {
    if (!this.initialized) {
      await this.initialize();
    }
  }
}
