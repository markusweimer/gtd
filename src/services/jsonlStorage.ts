/**
 * JSON Lines Storage Service
 * Handles reading and writing GTD data to JSONL format
 */

import {
  documentDirectory,
  getInfoAsync,
  makeDirectoryAsync,
  writeAsStringAsync,
  readAsStringAsync,
  deleteAsync,
} from 'expo-file-system/legacy';
import {
  GTD_DATABASE,
  GTD_FOLDERS,
  COMPACTION_THRESHOLD_BYTES,
} from '../constants/storage';
import type { GTDTask, GTDContext, TaskId, ContextId } from '../types/gtd';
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
 * Database structure in memory
 */
export interface GTDDatabase {
  tasks: Map<TaskId, GTDTask>;
  contexts: Map<ContextId, GTDContext>;
}

/**
 * Get the full path to the database file
 */
export const getDatabasePath = (): string => {
  return `${documentDirectory}${GTD_DATABASE.PATH}`;
};

/**
 * Get the full path to the temp database file
 */
const getTempDatabasePath = (): string => {
  return `${documentDirectory}${GTD_DATABASE.TEMP_PATH}`;
};

/**
 * Initialize the GTD folder structure
 */
export const initializeGTDFolders = async (): Promise<void> => {
  const baseDir = documentDirectory;
  if (!baseDir) {
    throw new Error('Document directory not available');
  }

  // Create root folder
  const rootPath = `${baseDir}${GTD_FOLDERS.ROOT}`;
  const rootInfo = await getInfoAsync(rootPath);
  if (!rootInfo.exists) {
    await makeDirectoryAsync(rootPath, { intermediates: true });
  }

  // Create reference and reviews folders
  for (const folder of [GTD_FOLDERS.REFERENCE, GTD_FOLDERS.REVIEWS]) {
    const folderPath = `${baseDir}${folder}`;
    const folderInfo = await getInfoAsync(folderPath);
    if (!folderInfo.exists) {
      await makeDirectoryAsync(folderPath, { intermediates: true });
    }
  }

  // Create backups folder
  const backupsPath = `${baseDir}gtd/backups`;
  const backupsInfo = await getInfoAsync(backupsPath);
  if (!backupsInfo.exists) {
    await makeDirectoryAsync(backupsPath, { intermediates: true });
  }

  // Create database file if it doesn't exist
  const dbPath = getDatabasePath();
  const dbInfo = await getInfoAsync(dbPath);
  if (!dbInfo.exists) {
    await writeAsStringAsync(dbPath, '');
  }

  // Create a README in the root GTD folder
  const readmePath = `${baseDir}${GTD_FOLDERS.ROOT}/README.md`;
  const readmeInfo = await getInfoAsync(readmePath);
  if (!readmeInfo.exists) {
    await writeAsStringAsync(
      readmePath,
      `# GTD System

This folder contains your Getting Things Done (GTD) system data.

## File Structure

- **gtd.jsonl** - Main database file in JSON Lines format
- **backups/** - Automatic backups of the database
- **reference/** - Supporting information
- **reviews/** - Weekly review notes

## JSON Lines Format

The database uses JSON Lines (one JSON object per line):
- Each line is a complete, valid JSON object
- Tasks and contexts are stored as separate entities
- The file is append-only for safety (old versions preserved)
- Periodic compaction removes old versions

## Backup

The database is automatically backed up. You can also manually backup
by copying the gtd.jsonl file.

All data is stored in plain text for maximum portability.
`,
    );
  }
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
  const dbPath = getDatabasePath();
  const line = JSON.stringify(entity) + '\n';

  // Read existing content
  const existing = await readAsStringAsync(dbPath);

  // Append new line
  await writeAsStringAsync(dbPath, existing + line);
};

/**
 * Load the entire database from JSONL file
 * Later versions of entities overwrite earlier ones
 */
export const loadDatabase = async (): Promise<GTDDatabase> => {
  const dbPath = getDatabasePath();

  const tasks = new Map<TaskId, GTDTask>();
  const contexts = new Map<ContextId, GTDContext>();

  try {
    const content = await readAsStringAsync(dbPath);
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
  const tempPath = getTempDatabasePath();

  // Write all current entities to temp file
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

  // Write to temp file
  await writeAsStringAsync(tempPath, content);

  // Replace old file with new one
  const dbPath = getDatabasePath();
  await deleteAsync(dbPath);

  // Read temp and write to final location
  const tempContent = await readAsStringAsync(tempPath);
  await writeAsStringAsync(dbPath, tempContent);

  // Clean up temp file
  await deleteAsync(tempPath);
};

/**
 * Check if database needs compaction and perform if necessary
 */
export const compactIfNeeded = async (): Promise<boolean> => {
  const dbPath = getDatabasePath();
  const info = await getInfoAsync(dbPath);

  if (!info.exists) return false;

  if (info.size && info.size > COMPACTION_THRESHOLD_BYTES) {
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
