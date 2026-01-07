/**
 * GTDStore - Main Store API
 * 
 * High-level API for GTD operations with local-first sync support.
 * Wraps storage and sync providers to provide a unified interface.
 */

import type { 
  GTDTask, 
  GTDContext, 
  GTDView, 
  TaskId, 
  ContextId, 
  ViewId,
  TaskFilter,
} from '@gtd/shared';
import { 
  TaskStatus, 
  INBOX_PARENT_ID, 
  DEFAULT_VIEWS,
  taskMatchesFilter,
} from '@gtd/shared';

import type { CRDTEntry } from './crdt/index.js';
import { 
  createEntry, 
  updateEntry, 
  deleteEntry, 
  generateId 
} from './crdt/index.js';

import type { IStorage } from './storage/index.js';
import type { ISyncProvider, SyncState, SyncResult } from './sync/index.js';
import { NoOpSync } from './sync/index.js';

/**
 * Options for creating a task
 */
export interface CreateTaskOptions {
  description?: string | undefined;
  parentId?: TaskId | undefined;
  contexts?: ContextId[] | undefined;
  tags?: string[] | undefined;
  status?: TaskStatus | undefined;
}

/**
 * Options for creating the GTDStore
 */
export interface GTDStoreOptions {
  /** Storage backend */
  storage: IStorage;
  /** Sync provider (optional, defaults to NoOpSync) */
  sync?: ISyncProvider | undefined;
}

/**
 * Callback types for subscriptions
 */
export type TasksChangeCallback = (tasks: GTDTask[]) => void;
export type ContextsChangeCallback = (contexts: GTDContext[]) => void;
export type ViewsChangeCallback = (views: GTDView[]) => void;

/**
 * GTD Store - Local-first data store with sync support
 */
export class GTDStore {
  private readonly storage: IStorage;
  private readonly syncProvider: ISyncProvider;
  
  private tasksCallbacks: Set<TasksChangeCallback> = new Set();
  private contextsCallbacks: Set<ContextsChangeCallback> = new Set();
  private viewsCallbacks: Set<ViewsChangeCallback> = new Set();

  constructor(options: GTDStoreOptions) {
    this.storage = options.storage;
    this.syncProvider = options.sync ?? new NoOpSync();
  }

  // ============================================================================
  // Initialization
  // ============================================================================

  /**
   * Initialize the store (must be called before use)
   */
  async initialize(): Promise<void> {
    await this.storage.initialize();
    await this.syncProvider.start();

    // Set up sync listener for incoming changes
    this.syncProvider.onChanges(async (changes) => {
      await this.storage.applyChanges(changes);
      await this.notifyChanges(changes);
    });
  }

  /**
   * Shut down the store
   */
  async close(): Promise<void> {
    await this.syncProvider.stop();
  }

  /**
   * Get the storage location
   */
  getStorageLocation(): string {
    return this.storage.getLocation();
  }

  /**
   * Get the device ID
   */
  getDeviceId(): string {
    return this.storage.getDeviceId();
  }

  // ============================================================================
  // Task Operations
  // ============================================================================

  /**
   * Create a new task
   */
  async createTask(title: string, options?: CreateTaskOptions): Promise<GTDTask> {
    const task: GTDTask = {
      id: generateId(),
      title,
      description: options?.description,
      parentId: options?.parentId,
      contexts: options?.contexts ?? [],
      tags: options?.tags,
      status: options?.status ?? TaskStatus.ACTIVE,
    };

    const entry = createEntry(task.id, 'task', task, this.storage.getDeviceId());
    await this.storage.put(entry);
    await this.pushChange(entry);
    await this.notifyTasksChange();

    return task;
  }

  /**
   * Add a task directly to the inbox
   */
  async addToInbox(title: string): Promise<GTDTask> {
    return this.createTask(title, { parentId: INBOX_PARENT_ID });
  }

  /**
   * Get a task by ID
   */
  async getTask(taskId: TaskId): Promise<GTDTask | null> {
    const entry = await this.storage.get<GTDTask>('task', taskId);
    return entry?.value ?? null;
  }

  /**
   * Get all tasks
   */
  async getAllTasks(): Promise<GTDTask[]> {
    const entries = await this.storage.getAll<GTDTask>('task');
    return entries.map(e => e.value);
  }

  /**
   * Get inbox items
   */
  async getInboxItems(): Promise<GTDTask[]> {
    const tasks = await this.getAllTasks();
    return tasks.filter(t => t.parentId === INBOX_PARENT_ID);
  }

  /**
   * Get tasks matching a filter
   */
  async getFilteredTasks(filter: TaskFilter): Promise<GTDTask[]> {
    const tasks = await this.getAllTasks();
    const tasksMap = new Map(tasks.map(t => [t.id, t]));
    return tasks.filter(t => taskMatchesFilter(t, filter, tasksMap));
  }

  /**
   * Update a task
   */
  async updateTask(task: GTDTask): Promise<void> {
    const existing = await this.storage.get<GTDTask>('task', task.id);
    if (!existing) {
      throw new Error(`Task not found: ${task.id}`);
    }

    const entry = updateEntry(existing, task, this.storage.getDeviceId());
    await this.storage.put(entry);
    await this.pushChange(entry);
    await this.notifyTasksChange();
  }

  /**
   * Delete a task (and optionally its children)
   */
  async deleteTask(taskId: TaskId, deleteChildren: boolean = true): Promise<void> {
    const existing = await this.storage.get<GTDTask>('task', taskId);
    if (!existing) {
      throw new Error(`Task not found: ${taskId}`);
    }

    // Delete children first if requested
    if (deleteChildren) {
      const allTasks = await this.getAllTasks();
      const children = allTasks.filter(t => t.parentId === taskId);
      for (const child of children) {
        await this.deleteTask(child.id, true);
      }
    }

    const entry = deleteEntry(existing, this.storage.getDeviceId());
    await this.storage.put(entry);
    await this.pushChange(entry);
    await this.notifyTasksChange();
  }

  // ============================================================================
  // Context Operations
  // ============================================================================

  /**
   * Create a new context
   */
  async createContext(id: ContextId, name: string, icon?: string): Promise<GTDContext> {
    const context: GTDContext = { id, name, icon };
    const entry = createEntry(id, 'context', context, this.storage.getDeviceId());
    await this.storage.put(entry);
    await this.pushChange(entry);
    await this.notifyContextsChange();
    return context;
  }

  /**
   * Get all contexts (including ad-hoc ones from tasks)
   */
  async getAllContexts(): Promise<GTDContext[]> {
    const entries = await this.storage.getAll<GTDContext>('context');
    const definedContexts = new Map(entries.map(e => [e.value.id, e.value]));

    // Find ad-hoc contexts from tasks
    const tasks = await this.getAllTasks();
    const usedContextIds = new Set<ContextId>();
    for (const task of tasks) {
      for (const ctxId of task.contexts) {
        usedContextIds.add(ctxId);
      }
    }

    // Create placeholder entries for ad-hoc contexts
    const allContexts: GTDContext[] = Array.from(definedContexts.values());
    for (const ctxId of usedContextIds) {
      if (!definedContexts.has(ctxId)) {
        const name = ctxId.startsWith('@')
          ? ctxId.slice(1).charAt(0).toUpperCase() + ctxId.slice(2)
          : ctxId;
        allContexts.push({ id: ctxId, name, icon: undefined });
      }
    }

    return allContexts;
  }

  /**
   * Get explicitly defined context IDs
   */
  async getDefinedContextIds(): Promise<Set<ContextId>> {
    const entries = await this.storage.getAll<GTDContext>('context');
    return new Set(entries.map(e => e.value.id));
  }

  /**
   * Update a context
   */
  async updateContext(context: GTDContext): Promise<void> {
    const existing = await this.storage.get<GTDContext>('context', context.id);
    
    let entry: CRDTEntry<GTDContext>;
    if (existing) {
      entry = updateEntry(existing, context, this.storage.getDeviceId());
    } else {
      // Creating a new context (formalizing an ad-hoc one)
      entry = createEntry(context.id, 'context', context, this.storage.getDeviceId());
    }
    
    await this.storage.put(entry);
    await this.pushChange(entry);
    await this.notifyContextsChange();
  }

  /**
   * Delete a context
   */
  async deleteContext(contextId: ContextId): Promise<void> {
    // Check if any tasks use this context
    const tasks = await this.getAllTasks();
    const usedBy = tasks.filter(t => t.contexts.includes(contextId));
    if (usedBy.length > 0) {
      throw new Error(
        `Cannot delete context: ${usedBy.length} task(s) are using it`
      );
    }

    const existing = await this.storage.get<GTDContext>('context', contextId);
    if (!existing) {
      throw new Error(`Context not found: ${contextId}`);
    }

    const entry = deleteEntry(existing, this.storage.getDeviceId());
    await this.storage.put(entry);
    await this.pushChange(entry);
    await this.notifyContextsChange();
  }

  // ============================================================================
  // View Operations
  // ============================================================================

  /**
   * Get all views (including default views)
   */
  async getAllViews(): Promise<GTDView[]> {
    const entries = await this.storage.getAll<GTDView>('view');
    const customViews = entries.map(e => e.value);
    
    // Merge with default views
    const viewsById = new Map<ViewId, GTDView>();
    for (const view of DEFAULT_VIEWS) {
      viewsById.set(view.id, view);
    }
    for (const view of customViews) {
      viewsById.set(view.id, view);
    }
    
    return Array.from(viewsById.values()).sort((a, b) => a.order - b.order);
  }

  /**
   * Get a view by ID
   */
  async getView(viewId: ViewId): Promise<GTDView | null> {
    // Check default views first
    const defaultView = DEFAULT_VIEWS.find(v => v.id === viewId);
    if (defaultView) {
      return defaultView;
    }
    
    const entry = await this.storage.get<GTDView>('view', viewId);
    return entry?.value ?? null;
  }

  /**
   * Create a new view
   */
  async createView(viewData: Omit<GTDView, 'id'>): Promise<GTDView> {
    const view: GTDView = {
      id: `view_${generateId()}`,
      ...viewData,
    };

    const entry = createEntry(view.id, 'view', view, this.storage.getDeviceId());
    await this.storage.put(entry);
    await this.pushChange(entry);
    await this.notifyViewsChange();
    return view;
  }

  /**
   * Update a view
   */
  async updateView(view: GTDView): Promise<void> {
    // Can't update default views
    if (view.id.startsWith('__VIEW_')) {
      throw new Error('Cannot update default views');
    }

    const existing = await this.storage.get<GTDView>('view', view.id);
    if (!existing) {
      throw new Error(`View not found: ${view.id}`);
    }

    const entry = updateEntry(existing, view, this.storage.getDeviceId());
    await this.storage.put(entry);
    await this.pushChange(entry);
    await this.notifyViewsChange();
  }

  /**
   * Delete a view
   */
  async deleteView(viewId: ViewId): Promise<void> {
    // Can't delete default views
    if (viewId.startsWith('__VIEW_')) {
      throw new Error('Cannot delete default views');
    }

    const existing = await this.storage.get<GTDView>('view', viewId);
    if (!existing) {
      throw new Error(`View not found: ${viewId}`);
    }

    const entry = deleteEntry(existing, this.storage.getDeviceId());
    await this.storage.put(entry);
    await this.pushChange(entry);
    await this.notifyViewsChange();
  }

  // ============================================================================
  // Sync Operations
  // ============================================================================

  /**
   * Manually trigger a sync
   */
  async sync(): Promise<SyncResult> {
    try {
      const lastSync = await this.storage.getLastSyncTime();
      
      // Pull changes from remote
      const pulled = await this.syncProvider.pullChanges(lastSync);
      await this.storage.applyChanges(pulled);
      
      // Push local changes
      const localChanges = await this.storage.getChangesSince(lastSync);
      await this.syncProvider.pushChanges(localChanges);
      
      // Update sync time
      await this.storage.setLastSyncTime(Date.now());
      
      // Notify if there were changes
      if (pulled.length > 0) {
        await this.notifyChanges(pulled);
      }
      
      return {
        success: true,
        pulled: pulled.length,
        pushed: localChanges.length,
      };
    } catch (error) {
      return {
        success: false,
        pulled: 0,
        pushed: 0,
        error: error instanceof Error ? error.message : 'Unknown error',
      };
    }
  }

  /**
   * Get current sync state
   */
  getSyncState(): SyncState {
    return this.syncProvider.getState();
  }

  /**
   * Subscribe to sync state changes
   */
  onSyncStateChange(callback: (state: SyncState) => void): () => void {
    return this.syncProvider.onStateChange(callback);
  }

  // ============================================================================
  // Subscriptions
  // ============================================================================

  /**
   * Subscribe to task changes
   */
  onTasksChange(callback: TasksChangeCallback): () => void {
    this.tasksCallbacks.add(callback);
    return () => {
      this.tasksCallbacks.delete(callback);
    };
  }

  /**
   * Subscribe to context changes
   */
  onContextsChange(callback: ContextsChangeCallback): () => void {
    this.contextsCallbacks.add(callback);
    return () => {
      this.contextsCallbacks.delete(callback);
    };
  }

  /**
   * Subscribe to view changes
   */
  onViewsChange(callback: ViewsChangeCallback): () => void {
    this.viewsCallbacks.add(callback);
    return () => {
      this.viewsCallbacks.delete(callback);
    };
  }

  // ============================================================================
  // Private Helpers
  // ============================================================================

  private async pushChange(entry: CRDTEntry<unknown>): Promise<void> {
    await this.syncProvider.pushChanges([entry]);
  }

  private async notifyChanges(changes: CRDTEntry<unknown>[]): Promise<void> {
    const hasTaskChanges = changes.some(c => c.type === 'task');
    const hasContextChanges = changes.some(c => c.type === 'context');
    const hasViewChanges = changes.some(c => c.type === 'view');

    if (hasTaskChanges) await this.notifyTasksChange();
    if (hasContextChanges) await this.notifyContextsChange();
    if (hasViewChanges) await this.notifyViewsChange();
  }

  private async notifyTasksChange(): Promise<void> {
    if (this.tasksCallbacks.size === 0) return;
    const tasks = await this.getAllTasks();
    for (const callback of this.tasksCallbacks) {
      callback(tasks);
    }
  }

  private async notifyContextsChange(): Promise<void> {
    if (this.contextsCallbacks.size === 0) return;
    const contexts = await this.getAllContexts();
    for (const callback of this.contextsCallbacks) {
      callback(contexts);
    }
  }

  private async notifyViewsChange(): Promise<void> {
    if (this.viewsCallbacks.size === 0) return;
    const views = await this.getAllViews();
    for (const callback of this.viewsCallbacks) {
      callback(views);
    }
  }
}
