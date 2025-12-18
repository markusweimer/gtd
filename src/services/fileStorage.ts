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
import type {
  GTDInboxItem,
  GTDNextAction,
  GTDProject,
  GTDWaitingFor,
  GTDSomedayMaybe,
} from '../types/gtd';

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
- **next-actions/** - Concrete actions organized by context
- **projects/** - Multi-step outcomes
- **waiting-for/** - Delegated items you're tracking
- **someday-maybe/** - Future possibilities
- **reference/** - Supporting information
- **reviews/** - Weekly review notes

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
    const [key, ...valueParts] = line.split(':');
    if (key && valueParts.length > 0) {
      const value = valueParts.join(':').trim();
      // Remove quotes if present
      const cleanValue = value.replace(/^"(.*)"$/, '$1');
      metadata[key.trim()] = cleanValue;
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
    createdAt,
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
