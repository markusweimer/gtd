/**
 * GTD Database Operations for CLI
 * 
 * Handles JSONL parsing, entity management, and CRUD operations.
 * Designed for both human and AI agent usage.
 */

import type { IStorageBackend } from './NodeStorageBackend.js';
import {
  type GTDTask,
  type GTDContext,
  type GTDView,
  type TaskId,
  type ContextId,
  type ViewId,
  TaskStatus,
  INBOX_PARENT_ID,
} from '../types/gtd.js';

/**
 * Entity types for JSONL discrimination
 */
type EntityType = 'task' | 'context' | 'view';

interface TaskEntity {
  type: 'task';
  id: TaskId;
  title: string;
  description?: string | undefined;
  parentId?: TaskId | undefined;
  contexts: ContextId[];
  tags?: string[] | undefined;
  status: TaskStatus;
  _deleted?: boolean | undefined;
}

interface ContextEntity {
  type: 'context';
  id: ContextId;
  name: string;
  icon?: string | undefined;
  _deleted?: boolean | undefined;
}

interface ViewEntity {
  type: 'view';
  id: ViewId;
  name: string;
  filter: GTDView['filter'];
  icon?: string | undefined;
  order: number;
  _deleted?: boolean | undefined;
}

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
 * GTD Database class for CLI operations
 */
export class GTDDatabase {
  private storage: IStorageBackend;
  private cache: DatabaseCache | null = null;

  constructor(storage: IStorageBackend) {
    this.storage = storage;
  }

  /**
   * Get storage location for display
   */
  getLocation(): string {
    return this.storage.getLocation();
  }

  /**
   * Check if database exists
   */
  async exists(): Promise<boolean> {
    return this.storage.exists();
  }

  /**
   * Initialize the database
   */
  async initialize(): Promise<void> {
    await this.storage.initialize();
  }

  /**
   * Load and parse the database, building the cache
   */
  private async loadCache(): Promise<DatabaseCache> {
    if (this.cache) {
      return this.cache;
    }

    const content = await this.storage.read();
    const cache: DatabaseCache = {
      tasks: new Map(),
      contexts: new Map(),
      views: new Map(),
    };

    if (!content.trim()) {
      this.cache = cache;
      return cache;
    }

    const lines = content.split('\n').filter(line => line.trim());

    for (const line of lines) {
      try {
        const entity = JSON.parse(line) as Entity;
        
        if (entity.type === 'task') {
          if (entity._deleted) {
            cache.tasks.delete(entity.id);
          } else {
            cache.tasks.set(entity.id, {
              id: entity.id,
              title: entity.title,
              description: entity.description,
              parentId: entity.parentId,
              contexts: entity.contexts,
              tags: entity.tags,
              status: entity.status,
            });
          }
        } else if (entity.type === 'context') {
          if (entity._deleted) {
            cache.contexts.delete(entity.id);
          } else {
            cache.contexts.set(entity.id, {
              id: entity.id,
              name: entity.name,
              icon: entity.icon,
            });
          }
        } else if (entity.type === 'view') {
          if (entity._deleted) {
            cache.views.delete(entity.id);
          } else {
            cache.views.set(entity.id, {
              id: entity.id,
              name: entity.name,
              filter: entity.filter,
              icon: entity.icon,
              order: entity.order,
            });
          }
        }
      } catch {
        // Skip malformed lines
        console.error(`Warning: Skipping malformed JSONL line: ${line.substring(0, 50)}...`);
      }
    }

    this.cache = cache;
    return cache;
  }

  /**
   * Invalidate cache (force reload on next operation)
   */
  invalidateCache(): void {
    this.cache = null;
  }

  /**
   * Append an entity to the JSONL file
   */
  private async appendEntity(entity: Entity): Promise<void> {
    const line = JSON.stringify(entity);
    await this.storage.append(line);
    this.invalidateCache();
  }

  // ============================================================================
  // Task Operations
  // ============================================================================

  async getAllTasks(): Promise<GTDTask[]> {
    const cache = await this.loadCache();
    return Array.from(cache.tasks.values());
  }

  async getTask(taskId: TaskId): Promise<GTDTask | undefined> {
    const cache = await this.loadCache();
    return cache.tasks.get(taskId);
  }

  async getInboxItems(): Promise<GTDTask[]> {
    const cache = await this.loadCache();
    return Array.from(cache.tasks.values()).filter(
      task => task.parentId === INBOX_PARENT_ID
    );
  }

  async createTask(title: string, options: CreateTaskOptions = {}): Promise<GTDTask> {
    const task: GTDTask = {
      id: `task-${Date.now()}-${Math.random().toString(36).substring(2, 9)}`,
      title,
      description: options.description,
      parentId: options.parentId,
      contexts: options.contexts ?? [],
      tags: options.tags,
      status: options.status ?? TaskStatus.ACTIVE,
    };

    const entity: TaskEntity = {
      type: 'task',
      ...task,
    };

    await this.appendEntity(entity);
    return task;
  }

  async addToInbox(title: string): Promise<GTDTask> {
    return this.createTask(title, { parentId: INBOX_PARENT_ID });
  }

  async updateTask(task: GTDTask): Promise<void> {
    const entity: TaskEntity = {
      type: 'task',
      ...task,
    };
    await this.appendEntity(entity);
  }

  async deleteTask(taskId: TaskId): Promise<void> {
    const cache = await this.loadCache();
    const task = cache.tasks.get(taskId);
    if (!task) {
      throw new Error(`Task not found: ${taskId}`);
    }

    const entity: TaskEntity = {
      type: 'task',
      id: taskId,
      title: task.title,
      contexts: task.contexts,
      status: task.status,
      _deleted: true,
    };
    await this.appendEntity(entity);
  }

  async completeTask(taskId: TaskId): Promise<GTDTask> {
    const cache = await this.loadCache();
    const task = cache.tasks.get(taskId);
    if (!task) {
      throw new Error(`Task not found: ${taskId}`);
    }

    const updatedTask: GTDTask = {
      ...task,
      status: TaskStatus.COMPLETED,
    };
    await this.updateTask(updatedTask);
    return updatedTask;
  }

  // ============================================================================
  // Context Operations
  // ============================================================================

  async getAllContexts(): Promise<GTDContext[]> {
    const cache = await this.loadCache();
    return Array.from(cache.contexts.values());
  }

  async getContext(contextId: ContextId): Promise<GTDContext | undefined> {
    const cache = await this.loadCache();
    return cache.contexts.get(contextId);
  }

  async createContext(id: ContextId, name: string, icon?: string): Promise<GTDContext> {
    const context: GTDContext = { id, name, icon };
    const entity: ContextEntity = {
      type: 'context',
      ...context,
    };
    await this.appendEntity(entity);
    return context;
  }

  // ============================================================================
  // View Operations
  // ============================================================================

  async getAllViews(): Promise<GTDView[]> {
    const cache = await this.loadCache();
    return Array.from(cache.views.values()).sort((a, b) => a.order - b.order);
  }

  // ============================================================================
  // Utility Methods
  // ============================================================================

  /**
   * Get tasks map for hierarchy operations
   */
  async getTasksMap(): Promise<Map<TaskId, GTDTask>> {
    const cache = await this.loadCache();
    return new Map(cache.tasks);
  }
}
