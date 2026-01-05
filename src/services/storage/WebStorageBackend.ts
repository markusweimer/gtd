/**
 * Web storage backend using localStorage
 */
import type { IStorageBackend } from './IStorageBackend';

const WEB_STORAGE_KEY = 'gtd-database-jsonl';

// Browser globals - disabled eslint checks for web APIs
/* global localStorage, Blob */

export class WebStorageBackend implements IStorageBackend {
  async read(): Promise<string> {
    try {
      return localStorage.getItem(WEB_STORAGE_KEY) || '';
    } catch (error) {
      console.error('Failed to read from localStorage:', error);
      return '';
    }
  }

  async write(content: string): Promise<void> {
    try {
      localStorage.setItem(WEB_STORAGE_KEY, content);
    } catch (error) {
      console.error('Failed to write to localStorage:', error);
      throw error;
    }
  }

  async getSize(): Promise<number> {
    const content = await this.read();
    return new Blob([content]).size;
  }

  async initialize(): Promise<void> {
    // Ensure localStorage is available
    if (typeof localStorage === 'undefined') {
      throw new Error('localStorage not available');
    }

    // Initialize with empty content if doesn't exist
    const existing = await this.read();
    if (!existing) {
      await this.write('');
    }
  }

  getLocation(): string {
    return `localStorage:${WEB_STORAGE_KEY}`;
  }
}
