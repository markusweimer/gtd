/**
 * Default implementation of GTDRepository using JSON Lines storage
 */
import type { IGTDRepository, CreateTaskOptions } from './IGTDRepository';
import type { GTDTask, GTDContext, GTDView, TaskId, ContextId, ViewId } from '../types/gtd';
import type { IStorageBackend } from './storage/IStorageBackend';
import { createStorageBackend } from './storage/StorageBackendFactory';
import { COMPACTION_THRESHOLD_BYTES } from '../constants/storage';
import { TaskStatus, INBOX_PARENT_ID, DEFAULT_VIEWS } from '../types/gtd';

/**
 * Entity types for discrimination in JSONL
 */
type EntityType = 'task' | 'context' | 'view';

/**
 * Base entity with type discrimination
 */
interface BaseEntity {
  type: EntityType;
}

/**
 * Task entity for JSONL serialization
 */
interface TaskEntity extends BaseEntity {
  type: 'task';
  id: TaskId;
  title: string;
  description?: string;
  parentId?: TaskId;
  contexts: ContextId[];
  tags?: string[];
  status: TaskStatus;
}

/**
 * Context entity for JSONL serialization
 */
interface ContextEntity extends BaseEntity {
  type: 'context';
  id: ContextId;
  name: string;
  icon?: string;
}

/**
 * View entity for JSONL serialization
 */
interface ViewEntity extends BaseEntity {
  type: 'view';
  id: ViewId;
  name: string;
  filter: GTDView['filter'];
  icon?: string;
  order: number;
}

/**
 * Union type for all entities
 */
type Entity = TaskEntity | ContextEntity | ViewEntity;

/**
 * In-memory database cache
 */
interface DatabaseCache {
  tasks: Map<TaskId, GTDTask>;
  contexts: Map<ContextId, GTDContext>;
  views: Map<ViewId, GTDView>;
}

/**
 * GTD Repository implementation using JSONL storage
 */
export class GTDRepository implements IGTDRepository {
  private storage: IStorageBackend;
  private cache: DatabaseCache | null = null;

  constructor(storage?: IStorageBackend) {
    this.storage = storage || createStorageBackend();
  }

  // ============================================================================
  // Private Helper Methods
  // ============================================================================

  /**
   * Convert GTDTask to TaskEntity for serialization
   */
  private taskToEntity(task: GTDTask): TaskEntity {
    return {
      type: 'task',
      id: task.id,
      title: task.title,
      description: task.description,
      parentId: task.parentId,
      contexts: task.contexts,
      tags: task.tags,
      status: task.status,
    };
  }

  /**
   * Convert TaskEntity to GTDTask for deserialization
   */
  private entityToTask(entity: TaskEntity): GTDTask {
    return {
      id: entity.id,
      title: entity.title,
      description: entity.description,
      parentId: entity.parentId,
      contexts: entity.contexts,
      tags: entity.tags,
      status: entity.status,
    };
  }

  /**
   * Convert GTDContext to ContextEntity for serialization
   */
  private contextToEntity(context: GTDContext): ContextEntity {
    return {
      type: 'context',
      id: context.id,
      name: context.name,
      icon: context.icon,
    };
  }

  /**
   * Convert ContextEntity to GTDContext for deserialization
   */
  private entityToContext(entity: ContextEntity): GTDContext {
    return {
      id: entity.id,
      name: entity.name,
      icon: entity.icon,
    };
  }

  /**
   * Convert GTDView to ViewEntity for serialization
   */
  private viewToEntity(view: GTDView): ViewEntity {
    return {
      type: 'view',
      id: view.id,
      name: view.name,
      filter: view.filter,
      icon: view.icon,
      order: view.order,
    };
  }

  /**
   * Convert ViewEntity to GTDView for deserialization
   */
  private entityToView(entity: ViewEntity): GTDView {
    return {
      id: entity.id,
      name: entity.name,
      filter: entity.filter,
      icon: entity.icon,
      order: entity.order,
    };
  }

  /**
   * Load the database from storage into cache
   */
  private async loadDatabase(): Promise<DatabaseCache> {
    const tasks = new Map<TaskId, GTDTask>();
    const contexts = new Map<ContextId, GTDContext>();
    const views = new Map<ViewId, GTDView>();

    try {
      const content = await this.storage.read();
      const lines = content.split('\n');

      for (const line of lines) {
        const trimmed = line.trim();
        if (!trimmed) continue; // Skip empty lines

        try {
          const entity = JSON.parse(trimmed) as Entity;

          if (entity.type === 'task') {
            tasks.set(entity.id, this.entityToTask(entity));
          } else if (entity.type === 'context') {
            contexts.set(entity.id, this.entityToContext(entity));
          } else if (entity.type === 'view') {
            views.set(entity.id, this.entityToView(entity));
          }
        } catch (parseError) {
          console.error('Failed to parse JSONL line:', trimmed, parseError);
          // Continue processing other lines
        }
      }
    } catch (error) {
      console.error('Failed to load database:', error);
    }

    // Add default views if they don't exist in storage
    for (const defaultView of DEFAULT_VIEWS) {
      if (!views.has(defaultView.id)) {
        views.set(defaultView.id, defaultView);
      }
    }

    return { tasks, contexts, views };
  }

  /**
   * Append an entity to storage (append-only operation)
   */
  private async appendEntity(entity: Entity): Promise<void> {
    const line = JSON.stringify(entity) + '\n';
    const existing = await this.storage.read();
    await this.storage.write(existing + line);

    // Invalidate cache
    this.cache = null;
  }

  /**
   * Get or load the database cache
   */
  private async getCache(): Promise<DatabaseCache> {
    if (!this.cache) {
      this.cache = await this.loadDatabase();
    }
    return this.cache;
  }

  /**
   * Generate a simple unique ID
   */
  private generateId(): string {
    return `${Date.now()}-${Math.random().toString(36).substring(2, 9)}`;
  }

  // ============================================================================
  // Initialization
  // ============================================================================

  async initialize(): Promise<void> {
    await this.storage.initialize();
  }

  getStorageLocation(): string {
    return this.storage.getLocation();
  }

  // ============================================================================
  // Task Operations
  // ============================================================================

  async getTask(taskId: TaskId): Promise<GTDTask | undefined> {
    const cache = await this.getCache();
    return cache.tasks.get(taskId);
  }

  async getAllTasks(): Promise<GTDTask[]> {
    const cache = await this.getCache();
    return Array.from(cache.tasks.values()).filter(task => task.title !== '');
  }

  async getInboxItems(): Promise<GTDTask[]> {
    const tasks = await this.getAllTasks();
    return tasks.filter(task => task.parentId === INBOX_PARENT_ID);
  }

  async createTask(title: string, options?: CreateTaskOptions): Promise<GTDTask> {
    const task: GTDTask = {
      id: this.generateId(),
      title,
      description: options?.description,
      parentId: options?.parentId,
      contexts: options?.contexts || [],
      tags: options?.tags,
      status: options?.status || TaskStatus.ACTIVE,
    };

    await this.appendEntity(this.taskToEntity(task));
    await this.compactIfNeeded();

    return task;
  }

  async updateTask(task: GTDTask): Promise<void> {
    await this.appendEntity(this.taskToEntity(task));
    await this.compactIfNeeded();
  }

  async deleteTask(taskId: TaskId): Promise<void> {
    // Append a minimal "deleted" marker (empty title)
    const entity: TaskEntity = {
      type: 'task',
      id: taskId,
      title: '', // Empty title marks deletion
      contexts: [],
      status: TaskStatus.CANCELLED,
    };
    await this.appendEntity(entity);
  }

  async addToInbox(title: string): Promise<GTDTask> {
    return this.createTask(title, {
      parentId: INBOX_PARENT_ID,
    });
  }

  // ============================================================================
  // Context Operations
  // ============================================================================

  async getContext(contextId: ContextId): Promise<GTDContext | undefined> {
    const cache = await this.getCache();
    return cache.contexts.get(contextId);
  }

  async getAllContexts(): Promise<GTDContext[]> {
    const cache = await this.getCache();
    
    // Get all explicitly defined contexts (excluding deleted ones)
    const definedContexts = new Map<ContextId, GTDContext>();
    for (const ctx of cache.contexts.values()) {
      if (ctx.name !== '') {
        definedContexts.set(ctx.id, ctx);
      }
    }

    // Find all context IDs used in tasks
    const usedContextIds = new Set<ContextId>();
    for (const task of cache.tasks.values()) {
      if (task.title !== '') { // Skip deleted tasks
        for (const contextId of task.contexts) {
          usedContextIds.add(contextId);
        }
      }
    }

    // Create placeholder entries for ad-hoc contexts (used in tasks but not explicitly defined)
    const allContexts: GTDContext[] = Array.from(definedContexts.values());
    for (const contextId of usedContextIds) {
      if (!definedContexts.has(contextId)) {
        // Generate a display name from the ID (remove @ prefix, capitalize)
        const name = contextId.startsWith('@') 
          ? contextId.slice(1).charAt(0).toUpperCase() + contextId.slice(2)
          : contextId;
        allContexts.push({
          id: contextId,
          name,
          icon: undefined,
        });
      }
    }

    return allContexts;
  }

  /**
   * Get the set of explicitly defined context IDs (contexts that have been formally created)
   */
  async getDefinedContextIds(): Promise<Set<ContextId>> {
    const cache = await this.getCache();
    const definedIds = new Set<ContextId>();
    for (const ctx of cache.contexts.values()) {
      if (ctx.name !== '') {
        definedIds.add(ctx.id);
      }
    }
    return definedIds;
  }

  async createContext(id: ContextId, name: string, icon?: string): Promise<GTDContext> {
    const context: GTDContext = {
      id,
      name,
      icon,
    };

    await this.appendEntity(this.contextToEntity(context));
    return context;
  }

  async updateContext(context: GTDContext): Promise<void> {
    await this.appendEntity(this.contextToEntity(context));
  }

  async deleteContext(contextId: ContextId): Promise<void> {
    const cache = await this.getCache();
    const context = cache.contexts.get(contextId);
    if (!context) {
      throw new Error(`Context not found: ${contextId}`);
    }

    // Check if any tasks use this context
    const tasksUsingContext = Array.from(cache.tasks.values()).filter(
      task => task.contexts.includes(contextId)
    );
    if (tasksUsingContext.length > 0) {
      throw new Error(
        `Cannot delete context "${context.name}": ${tasksUsingContext.length} task(s) are using it`
      );
    }

    // Delete by writing a tombstone (empty name)
    const tombstone: GTDContext = {
      id: contextId,
      name: '',
      icon: undefined,
    };
    await this.appendEntity(this.contextToEntity(tombstone));
  }

  // ============================================================================
  // View Operations
  // ============================================================================

  async getView(viewId: ViewId): Promise<GTDView | undefined> {
    const cache = await this.getCache();
    return cache.views.get(viewId);
  }

  async getAllViews(): Promise<GTDView[]> {
    const cache = await this.getCache();
    // Filter out deleted views (empty name)
    return Array.from(cache.views.values())
      .filter(view => view.name !== '')
      .sort((a, b) => a.order - b.order);
  }

  async createView(viewData: Omit<GTDView, 'id'>): Promise<GTDView> {
    const view: GTDView = {
      id: `view_${Date.now()}_${Math.random().toString(36).substring(7)}`,
      ...viewData,
    };

    await this.appendEntity(this.viewToEntity(view));
    return view;
  }

  async updateView(view: GTDView): Promise<void> {
    // Verify the view exists
    const cache = await this.getCache();
    const existing = cache.views.get(view.id);

    if (!existing) {
      throw new Error(`View with id ${view.id} not found`);
    }

    // Cannot update default views
    if (view.id.startsWith('__VIEW_')) {
      throw new Error('Cannot update default views');
    }

    await this.appendEntity(this.viewToEntity(view));
  }

  async deleteView(viewId: ViewId): Promise<void> {
    const cache = await this.getCache();
    const view = cache.views.get(viewId);

    if (!view) {
      throw new Error(`View with id ${viewId} not found`);
    }

    // Cannot delete default views
    if (viewId.startsWith('__VIEW_')) {
      throw new Error('Cannot delete default views');
    }

    // Delete by writing a tombstone (empty view with same ID)
    const tombstone: ViewEntity = {
      type: 'view',
      id: viewId,
      name: '',
      filter: {},
      order: 0,
    };

    await this.appendEntity(tombstone);
  }

  // ============================================================================
  // Maintenance Operations
  // ============================================================================

  async compact(): Promise<void> {
    const cache = await this.loadDatabase();

    // Build compacted content
    let content = '';

    for (const task of cache.tasks.values()) {
      // Skip deleted tasks (empty title)
      if (!task.title) continue;

      const entity = this.taskToEntity(task);
      content += JSON.stringify(entity) + '\n';
    }

    for (const context of cache.contexts.values()) {
      const entity = this.contextToEntity(context);
      content += JSON.stringify(entity) + '\n';
    }

    for (const view of cache.views.values()) {
      // Skip deleted views (empty name) and default views (stored in code)
      if (!view.name || view.id.startsWith('__VIEW_')) continue;

      const entity = this.viewToEntity(view);
      content += JSON.stringify(entity) + '\n';
    }

    // Replace database content with compacted version
    await this.storage.write(content);

    // Invalidate cache
    this.cache = null;
  }

  async compactIfNeeded(): Promise<boolean> {
    const sizeBytes = await this.storage.getSize();

    if (sizeBytes > COMPACTION_THRESHOLD_BYTES) {
      await this.compact();
      return true;
    }

    return false;
  }

  /**
   * Export the raw database content for download/backup
   * Returns the compacted JSONL content (latest state only)
   */
  async exportRawContent(): Promise<string> {
    const cache = await this.getCache();
    let content = '';

    // Export all tasks
    for (const task of cache.tasks.values()) {
      if (!task.title) continue; // Skip deleted tasks
      const entity = this.taskToEntity(task);
      content += JSON.stringify(entity) + '\n';
    }

    // Export all contexts
    for (const context of cache.contexts.values()) {
      const entity = this.contextToEntity(context);
      content += JSON.stringify(entity) + '\n';
    }

    // Export custom views (not default views)
    for (const view of cache.views.values()) {
      if (!view.name || view.id.startsWith('__VIEW_')) continue;
      const entity = this.viewToEntity(view);
      content += JSON.stringify(entity) + '\n';
    }

    return content;
  }
}
