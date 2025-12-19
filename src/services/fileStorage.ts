/**
 * File Storage Service
 * Handles reading and writing GTD data to markdown files
 */

// Using legacy API from expo-file-system for now
// TODO: Migrate to new File/Directory API in the future
import {
  documentDirectory,
  getInfoAsync,
  makeDirectoryAsync,
  writeAsStringAsync,
  readDirectoryAsync,
  readAsStringAsync,
  deleteAsync,
} from 'expo-file-system/legacy';
import { GTD_FOLDERS, FILE_EXTENSIONS } from '../constants/storage';
import type { GTDInboxItem, GTDTask } from '../types/gtd';
import { TaskStatus } from '../types/gtd';

/**
 * Get the base directory for GTD files
 * Uses the app's document directory
 */
export const getGTDBaseDirectory = (): string => {
  return `${documentDirectory}${GTD_FOLDERS.ROOT}`;
};

/**
 * Initialize the GTD folder structure
 * Creates all necessary folders if they don't exist
 */
export const initializeGTDFolders = async (): Promise<void> => {
  const baseDir = documentDirectory;
  if (!baseDir) {
    throw new Error('Document directory not available');
  }

  // Create all GTD folders
  const folders = Object.values(GTD_FOLDERS);
  for (const folder of folders) {
    const folderPath = `${baseDir}${folder}`;
    const folderInfo = await getInfoAsync(folderPath);

    if (!folderInfo.exists) {
      await makeDirectoryAsync(folderPath, { intermediates: true });
      console.log(`Created folder: ${folderPath}`);
    }
  }

  // Create a README in the root GTD folder
  const readmePath = `${baseDir}${GTD_FOLDERS.ROOT}/README.md`;
  const readmeInfo = await getInfoAsync(readmePath);
  if (!readmeInfo.exists) {
    await writeAsStringAsync(
      readmePath,
      `# GTD System

This folder contains your Getting Things Done (GTD) system data.

## Folder Structure

- **inbox/** - Uncategorized items awaiting processing
- **tasks/** - All tasks in a hierarchical structure
- **reference/** - Supporting information
- **reviews/** - Weekly review notes

## Task Hierarchy

Tasks are organized hierarchically:
- **Root tasks** - Top-level goals or projects
- **Child tasks** - Sub-tasks that belong to a parent
- **Leaf tasks** - Actionable tasks with no children

All data is stored in plain markdown files for maximum portability.
`,
    );
  }
};

/**
 * Generate a simple unique ID
 */
const generateId = (): string => {
  return `${Date.now()}-${Math.random().toString(36).substring(2, 9)}`;
};

/**
 * Generate a safe filename from a title
 */
const sanitizeFilename = (title: string): string => {
  return title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
};

/**
 * Create frontmatter for markdown files
 */
const createFrontmatter = (data: Record<string, unknown>): string => {
  const lines = ['---'];
  for (const [key, value] of Object.entries(data)) {
    if (value instanceof Date) {
      lines.push(`${key}: ${value.toISOString()}`);
    } else if (typeof value === 'string') {
      lines.push(`${key}: "${value}"`);
    } else if (Array.isArray(value)) {
      lines.push(`${key}: ${JSON.stringify(value)}`);
    } else if (value === null || value === undefined) {
      // Skip null/undefined values
      continue;
    } else {
      lines.push(`${key}: ${JSON.stringify(value)}`);
    }
  }
  lines.push('---');
  return lines.join('\n');
};

/**
 * Parse frontmatter from markdown content
 */
const parseFrontmatter = (
  content: string,
): { metadata: Record<string, unknown>; body: string } => {
  const frontmatterRegex = /^---\n([\s\S]*?)\n---\n([\s\S]*)$/;
  const match = content.match(frontmatterRegex);

  if (!match) {
    return { metadata: {}, body: content };
  }

  const [, frontmatterStr, body] = match;
  const metadata: Record<string, unknown> = {};

  frontmatterStr.split('\n').forEach(line => {
    const colonIndex = line.indexOf(':');
    if (colonIndex === -1) return;

    const key = line.substring(0, colonIndex).trim();
    const value = line.substring(colonIndex + 1).trim();

    if (!key) return;

    // Try to parse as JSON
    try {
      metadata[key] = JSON.parse(value);
    } catch {
      // If not valid JSON, treat as string and remove quotes
      metadata[key] = value.replace(/^"(.*)"$/, '$1');
    }
  });

  return { metadata, body: body.trim() };
};

/**
 * Add an item to the inbox
 */
export const addToInbox = async (content: string): Promise<GTDInboxItem> => {
  const baseDir = documentDirectory;
  if (!baseDir) {
    throw new Error('Document directory not available');
  }

  const id = generateId();
  const createdAt = new Date();
  const filename = `inbox-${id}${FILE_EXTENSIONS.MARKDOWN}`;
  const filePath = `${baseDir}${GTD_FOLDERS.INBOX}/${filename}`;

  const frontmatter = createFrontmatter({
    id,
    type: 'inbox',
    createdAt: createdAt.toISOString(),
  });

  const fileContent = `${frontmatter}\n\n${content}`;
  await writeAsStringAsync(filePath, fileContent);

  return {
    id,
    content,
    createdAt,
    filePath,
  };
};

/**
 * Create a new task
 */
export const createTask = async (
  title: string,
  options?: {
    description?: string;
    parentId?: string;
    contexts?: string[];
    tags?: string[];
    estimatedMinutes?: number;
    energyLevel?: 'high' | 'medium' | 'low';
    desiredOutcome?: string;
  },
): Promise<GTDTask> => {
  const baseDir = documentDirectory;
  if (!baseDir) {
    throw new Error('Document directory not available');
  }

  const id = generateId();
  const now = new Date();
  const filename = `task-${id}${FILE_EXTENSIONS.MARKDOWN}`;
  const filePath = `${baseDir}${GTD_FOLDERS.TASKS}/${filename}`;

  const task: GTDTask = {
    id,
    title,
    description: options?.description,
    parentId: options?.parentId,
    childIds: [],
    contexts: options?.contexts || [],
    tags: options?.tags,
    status: TaskStatus.ACTIVE,
    estimatedMinutes: options?.estimatedMinutes,
    energyLevel: options?.energyLevel,
    createdAt: now,
    updatedAt: now,
    filePath,
    desiredOutcome: options?.desiredOutcome,
  };

  const frontmatter = createFrontmatter({
    id: task.id,
    parentId: task.parentId,
    childIds: task.childIds,
    contexts: task.contexts,
    tags: task.tags,
    status: task.status,
    estimatedMinutes: task.estimatedMinutes,
    energyLevel: task.energyLevel,
    createdAt: task.createdAt.toISOString(),
    updatedAt: task.updatedAt.toISOString(),
  });

  let body = `# ${title}\n\n`;
  if (options?.description) {
    body += `${options.description}\n\n`;
  }
  if (options?.desiredOutcome) {
    body += `## Desired Outcome\n\n${options.desiredOutcome}\n\n`;
  }

  const fileContent = `${frontmatter}\n${body}`;
  await writeAsStringAsync(filePath, fileContent);

  return task;
};

/**
 * Read all items from a folder
 */
export const readItemsFromFolder = async (
  folder: string,
): Promise<string[]> => {
  const baseDir = documentDirectory;
  if (!baseDir) {
    throw new Error('Document directory not available');
  }

  const folderPath = `${baseDir}${folder}`;
  const folderInfo = await getInfoAsync(folderPath);

  if (!folderInfo.exists) {
    return [];
  }

  const files = await readDirectoryAsync(folderPath);
  return files.filter(file => file.endsWith(FILE_EXTENSIONS.MARKDOWN));
};

/**
 * Read a single file
 */
export const readFile = async (filePath: string): Promise<string> => {
  const content = await readAsStringAsync(filePath);
  return content;
};

/**
 * Read all tasks from the tasks folder
 */
export const readAllTasks = async (): Promise<GTDTask[]> => {
  const files = await readItemsFromFolder(GTD_FOLDERS.TASKS);
  const tasks: GTDTask[] = [];

  for (const filename of files) {
    try {
      const baseDir = documentDirectory;
      if (!baseDir) continue;

      const filePath = `${baseDir}${GTD_FOLDERS.TASKS}/${filename}`;
      const content = await readFile(filePath);
      const { metadata, body } = parseFrontmatter(content);

      // Extract title from body or use filename
      const titleMatch = body.match(/^#\s+(.+)$/m);
      const title = titleMatch
        ? titleMatch[1]
        : filename
            .replace(FILE_EXTENSIONS.MARKDOWN, '')
            .replace(/^task-\d+-[a-z0-9]+-/, '');

      // Parse task from metadata
      const task: GTDTask = {
        id: metadata.id as string,
        title,
        description: metadata.description as string | undefined,
        parentId: metadata.parentId as string | undefined,
        childIds: (metadata.childIds as string[]) || [],
        contexts: (metadata.contexts as string[]) || [],
        tags: metadata.tags as string[] | undefined,
        status: (metadata.status as TaskStatus) || TaskStatus.ACTIVE,
        estimatedMinutes: metadata.estimatedMinutes as number | undefined,
        energyLevel: metadata.energyLevel as
          | 'high'
          | 'medium'
          | 'low'
          | undefined,
        createdAt: new Date(metadata.createdAt as string),
        updatedAt: new Date(metadata.updatedAt as string),
        completedAt: metadata.completedAt
          ? new Date(metadata.completedAt as string)
          : undefined,
        filePath,
        desiredOutcome: metadata.desiredOutcome as string | undefined,
        isWaitingFor: metadata.isWaitingFor as boolean | undefined,
        waitingForPerson: metadata.waitingForPerson as string | undefined,
        isSomedayMaybe: metadata.isSomedayMaybe as boolean | undefined,
      };

      tasks.push(task);
    } catch (error) {
      console.error(`Failed to read task from ${filename}:`, error);
    }
  }

  return tasks;
};

/**
 * Delete a file
 */
export const deleteFile = async (filePath: string): Promise<void> => {
  await deleteAsync(filePath);
};

/**
 * Check if GTD folders are initialized
 */
export const isGTDInitialized = async (): Promise<boolean> => {
  const baseDir = documentDirectory;
  if (!baseDir) {
    return false;
  }

  const gtdRootPath = `${baseDir}${GTD_FOLDERS.ROOT}`;
  const folderInfo = await getInfoAsync(gtdRootPath);
  return folderInfo.exists;
};
