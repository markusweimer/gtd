/**
 * Node.js Storage Backend for CLI
 * 
 * Implements file-based JSONL storage using Node.js fs APIs.
 * This is the CLI equivalent of NativeStorageBackend in the app.
 */

import * as fs from 'node:fs/promises';
import * as path from 'node:path';

export interface IStorageBackend {
  read(): Promise<string>;
  write(content: string): Promise<void>;
  append(line: string): Promise<void>;
  getSize(): Promise<number>;
  initialize(): Promise<void>;
  getLocation(): string;
  exists(): Promise<boolean>;
}

export class NodeStorageBackend implements IStorageBackend {
  private readonly filePath: string;

  constructor(filePath: string) {
    this.filePath = path.resolve(filePath);
  }

  async read(): Promise<string> {
    try {
      return await fs.readFile(this.filePath, 'utf-8');
    } catch (error) {
      if (isNodeError(error) && error.code === 'ENOENT') {
        return '';
      }
      throw error;
    }
  }

  async write(content: string): Promise<void> {
    const dir = path.dirname(this.filePath);
    await fs.mkdir(dir, { recursive: true });
    await fs.writeFile(this.filePath, content, 'utf-8');
  }

  async append(line: string): Promise<void> {
    const dir = path.dirname(this.filePath);
    await fs.mkdir(dir, { recursive: true });
    
    // Ensure line ends with newline
    const lineWithNewline = line.endsWith('\n') ? line : line + '\n';
    await fs.appendFile(this.filePath, lineWithNewline, 'utf-8');
  }

  async getSize(): Promise<number> {
    try {
      const stats = await fs.stat(this.filePath);
      return stats.size;
    } catch (error) {
      if (isNodeError(error) && error.code === 'ENOENT') {
        return 0;
      }
      throw error;
    }
  }

  async initialize(): Promise<void> {
    const dir = path.dirname(this.filePath);
    await fs.mkdir(dir, { recursive: true });
  }

  getLocation(): string {
    return this.filePath;
  }

  async exists(): Promise<boolean> {
    try {
      await fs.access(this.filePath);
      return true;
    } catch {
      return false;
    }
  }
}

/**
 * Type guard for Node.js errors with code property
 */
function isNodeError(error: unknown): error is NodeJS.ErrnoException {
  return error instanceof Error && 'code' in error;
}
