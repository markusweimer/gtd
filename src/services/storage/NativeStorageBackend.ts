/**
 * Native storage backend using expo-file-system
 */
import type { IStorageBackend } from './IStorageBackend';
import { GTD_DATABASE, GTD_FOLDERS } from '../../constants/storage';

// Import expo-file-system (only available on native platforms)
import {
  documentDirectory,
  getInfoAsync,
  makeDirectoryAsync,
  writeAsStringAsync,
  readAsStringAsync,
} from 'expo-file-system/legacy';

export class NativeStorageBackend implements IStorageBackend {
  private readonly dbPath: string;

  constructor() {
    if (!documentDirectory) {
      throw new Error('Document directory not available');
    }
    this.dbPath = `${documentDirectory}${GTD_DATABASE.PATH}`;
  }

  async read(): Promise<string> {
    try {
      return await readAsStringAsync(this.dbPath);
    } catch (_error) {
      // File doesn't exist yet
      return '';
    }
  }

  async write(content: string): Promise<void> {
    await writeAsStringAsync(this.dbPath, content);
  }

  async getSize(): Promise<number> {
    try {
      const info = await getInfoAsync(this.dbPath);
      if (!info.exists) {
        return 0;
      }
      // FileInfo has size property when file exists, but TypeScript doesn't know this
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      return (info as any).size || 0;
    } catch (_error) {
      return 0;
    }
  }

  async initialize(): Promise<void> {
    if (!documentDirectory) {
      throw new Error('Document directory not available');
    }

    // Create root folder
    const rootPath = `${documentDirectory}${GTD_FOLDERS.ROOT}`;
    const rootInfo = await getInfoAsync(rootPath);
    if (!rootInfo.exists) {
      await makeDirectoryAsync(rootPath, { intermediates: true });
    }

    // Create reference and reviews folders
    for (const folder of [GTD_FOLDERS.REFERENCE, GTD_FOLDERS.REVIEWS]) {
      const folderPath = `${documentDirectory}${folder}`;
      const folderInfo = await getInfoAsync(folderPath);
      if (!folderInfo.exists) {
        await makeDirectoryAsync(folderPath, { intermediates: true });
      }
    }

    // Create backups folder
    const backupsPath = `${documentDirectory}gtd/backups`;
    const backupsInfo = await getInfoAsync(backupsPath);
    if (!backupsInfo.exists) {
      await makeDirectoryAsync(backupsPath, { intermediates: true });
    }

    // Create database file if it doesn't exist
    const dbInfo = await getInfoAsync(this.dbPath);
    if (!dbInfo.exists) {
      await writeAsStringAsync(this.dbPath, '');
    }

    // Create a README in the root GTD folder
    const readmePath = `${documentDirectory}${GTD_FOLDERS.ROOT}/README.md`;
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
  }

  getLocation(): string {
    return this.dbPath;
  }
}
