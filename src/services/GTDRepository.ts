/**
 * Default implementation of GTDRepository using JSON Lines storage
 */
import type { IGTDRepository, CreateTaskOptions } from './IGTDRepository';
import type { GTDTask, GTDContext, TaskId, ContextId } from '../types/gtd';
import type { IStorageBackend } from './storage/IStorageBackend';
import { createStorageBackend } from './storage/StorageBackendFactory';
import { COMPACTION_THRESHOLD_BYTES } from '../constants/storage';
import { TaskStatus, INBOX_PARENT_ID } from '../types/gtd';

/**
 * Entity types for discrimination in JSONL
 */
type EntityType = 'task' | 'context';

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
 * Union type for all entities
 */
type Entity = TaskEntity | ContextEntity;

/**
 * In-memory database cache
 */
interface DatabaseCache {
  tasks: Map<TaskId, GTDTask>;
  contexts: Map<ContextId, GTDContext>;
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
   * Load the database from storage into cache
   */
  private async loadDatabase(): Promise<DatabaseCache> {
    const tasks = new Map<TaskId, GTDTask>();
    const contexts = new Map<ContextId, GTDContext>();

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
          }
        } catch (parseError) {
          console.error('Failed to parse JSONL line:', trimmed, parseError);
          // Continue processing other lines
        }
      }
    } catch (error) {
      console.error('Failed to load database:', error);
    }

    return { tasks, contexts };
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
    return Array.from(cache.contexts.values());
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

  async deleteContext(_contextId: ContextId): Promise<void> {
    // For contexts, we could implement a similar tombstone pattern
    // For now, we'll just note that this should check for dependencies first
    throw new Error('Context deletion not yet implemented');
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
}
