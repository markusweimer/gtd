/**
 * JSON Lines Storage Service
 * Handles reading and writing GTD data to JSONL format
 * Platform-agnostic: Uses dependency injection for storage backend
 */

import { COMPACTION_THRESHOLD_BYTES } from '../constants/storage';
import type { GTDTask, GTDContext, TaskId, ContextId } from '../types/gtd';
import { TaskStatus, INBOX_PARENT_ID } from '../types/gtd';
import type { IStorageBackend } from './storage/IStorageBackend';
import { createStorageBackend } from './storage/StorageBackendFactory';

// Singleton storage backend instance
let storageBackend: IStorageBackend | null = null;

/**
 * Get or create the storage backend instance
 */
function getStorageBackend(): IStorageBackend {
  if (!storageBackend) {
    storageBackend = createStorageBackend();
  }
  return storageBackend;
}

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
 * Database structure in memory
 */
export interface GTDDatabase {
  tasks: Map<TaskId, GTDTask>;
  contexts: Map<ContextId, GTDContext>;
}

/**
 * Get the database path/location for display purposes
 */
export const getDatabasePath = (): string => {
  return getStorageBackend().getLocation();
};

/**
 * Initialize the GTD folder structure
 */
export const initializeGTDFolders = async (): Promise<void> => {
  await getStorageBackend().initialize();
};

/**
 * Convert GTDTask to TaskEntity for serialization
 */
const taskToEntity = (task: GTDTask): TaskEntity => ({
  type: 'task',
  id: task.id,
  title: task.title,
  description: task.description,
  parentId: task.parentId,
  contexts: task.contexts,
  tags: task.tags,
  status: task.status,
});

/**
 * Convert TaskEntity to GTDTask for deserialization
 */
const entityToTask = (entity: TaskEntity): GTDTask => ({
  id: entity.id,
  title: entity.title,
  description: entity.description,
  parentId: entity.parentId,
  contexts: entity.contexts,
  tags: entity.tags,
  status: entity.status,
});

/**
 * Convert GTDContext to ContextEntity for serialization
 */
const contextToEntity = (context: GTDContext): ContextEntity => ({
  type: 'context',
  id: context.id,
  name: context.name,
  icon: context.icon,
});

/**
 * Convert ContextEntity to GTDContext for deserialization
 */
const entityToContext = (entity: ContextEntity): GTDContext => ({
  id: entity.id,
  name: entity.name,
  icon: entity.icon,
});

/**
 * Append an entity to the database file (append-only operation)
 */
const appendEntity = async (entity: Entity): Promise<void> => {
  const backend = getStorageBackend();
  const line = JSON.stringify(entity) + '\n';

  // Read existing content
  const existing = await backend.read();

  // Append new line
  await backend.write(existing + line);
};

/**
 * Load the entire database from JSONL file
 * Later versions of entities overwrite earlier ones
 */
export const loadDatabase = async (): Promise<GTDDatabase> => {
  const tasks = new Map<TaskId, GTDTask>();
  const contexts = new Map<ContextId, GTDContext>();

  try {
    const content = await getStorageBackend().read();
    const lines = content.split('\n');

    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed) continue; // Skip empty lines

      try {
        const entity = JSON.parse(trimmed) as Entity;

        if (entity.type === 'task') {
          tasks.set(entity.id, entityToTask(entity));
        } else if (entity.type === 'context') {
          contexts.set(entity.id, entityToContext(entity));
        }
      } catch (parseError) {
        console.error('Failed to parse JSONL line:', trimmed, parseError);
        // Continue processing other lines
      }
    }
  } catch (error) {
    // If file doesn't exist or is empty, return empty database
    console.error('Failed to load database:', error);
  }

  return { tasks, contexts };
};

/**
 * Save a task to the database (append operation)
 */
export const saveTask = async (task: GTDTask): Promise<void> => {
  const entity = taskToEntity(task);
  await appendEntity(entity);
};

/**
 * Save a context to the database (append operation)
 */
export const saveContext = async (context: GTDContext): Promise<void> => {
  const entity = contextToEntity(context);
  await appendEntity(entity);
};

/**
 * Delete a task by appending a deletion marker (tombstone)
 * For simplicity, we'll use a task with empty title as deletion marker
 */
export const deleteTask = async (taskId: TaskId): Promise<void> => {
  // Append a minimal "deleted" marker
  const entity: TaskEntity = {
    type: 'task',
    id: taskId,
    title: '', // Empty title marks deletion
    contexts: [],
    status: TaskStatus.CANCELLED,
  };
  await appendEntity(entity);
};

/**
 * Compact the database by keeping only the latest version of each entity
 * and removing deleted entities (those with empty title)
 */
export const compactDatabase = async (): Promise<void> => {
  const db = await loadDatabase();

  // Build compacted content
  let content = '';

  for (const task of db.tasks.values()) {
    // Skip deleted tasks (empty title)
    if (!task.title) continue;

    const entity = taskToEntity(task);
    content += JSON.stringify(entity) + '\n';
  }

  for (const context of db.contexts.values()) {
    const entity = contextToEntity(context);
    content += JSON.stringify(entity) + '\n';
  }

  // Replace database content with compacted version
  await getStorageBackend().write(content);
};

/**
 * Check if database needs compaction and perform if necessary
 */
export const compactIfNeeded = async (): Promise<boolean> => {
  const backend = getStorageBackend();
  const sizeBytes = await backend.getSize();

  if (sizeBytes > COMPACTION_THRESHOLD_BYTES) {
    await compactDatabase();
    return true;
  }

  return false;
};

/**
 * Generate a simple unique ID
 */
const generateId = (): string => {
  return `${Date.now()}-${Math.random().toString(36).substring(2, 9)}`;
};

/**
 * Create a new task and save it
 */
export const createTask = async (
  title: string,
  options?: {
    description?: string;
    parentId?: TaskId;
    contexts?: ContextId[];
    tags?: string[];
    status?: TaskStatus;
  },
): Promise<GTDTask> => {
  const task: GTDTask = {
    id: generateId(),
    title,
    description: options?.description,
    parentId: options?.parentId,
    contexts: options?.contexts || [],
    tags: options?.tags,
    status: options?.status || TaskStatus.ACTIVE,
  };

  await saveTask(task);
  await compactIfNeeded();

  return task;
};

/**
 * Update an existing task
 */
export const updateTask = async (task: GTDTask): Promise<void> => {
  await saveTask(task);
  await compactIfNeeded();
};

/**
 * Create a new context and save it
 */
export const createContext = async (
  id: ContextId,
  name: string,
  icon?: string,
): Promise<GTDContext> => {
  const context: GTDContext = {
    id,
    name,
    icon,
  };

  await saveContext(context);
  return context;
};

/**
 * Get all tasks
 */
export const getAllTasks = async (): Promise<GTDTask[]> => {
  const db = await loadDatabase();
  return Array.from(db.tasks.values());
};

/**
 * Get all contexts
 */
export const getAllContexts = async (): Promise<GTDContext[]> => {
  const db = await loadDatabase();
  return Array.from(db.contexts.values());
};

/**
 * Get inbox items (tasks with INBOX_PARENT_ID)
 */
export const getInboxItems = async (): Promise<GTDTask[]> => {
  const tasks = await getAllTasks();
  return tasks.filter(task => task.parentId === INBOX_PARENT_ID);
};

/**
 * Add item to inbox
 */
export const addToInbox = async (title: string): Promise<GTDTask> => {
  return createTask(title, {
    parentId: INBOX_PARENT_ID,
  });
};
