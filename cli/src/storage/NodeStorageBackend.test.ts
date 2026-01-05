/**
 * Tests for NodeStorageBackend
 */

import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import * as os from 'node:os';
import { NodeStorageBackend } from './NodeStorageBackend.js';

describe('NodeStorageBackend', () => {
  let tempDir: string;
  let testFilePath: string;

  beforeEach(async () => {
    // Create a unique temp directory for each test
    tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'gtd-test-'));
    testFilePath = path.join(tempDir, 'test.jsonl');
  });

  afterEach(async () => {
    // Clean up temp directory
    try {
      await fs.rm(tempDir, { recursive: true, force: true });
    } catch {
      // Ignore cleanup errors
    }
  });

  describe('constructor', () => {
    it('should resolve relative paths to absolute', () => {
      const backend = new NodeStorageBackend('relative/path/file.jsonl');
      expect(path.isAbsolute(backend.getLocation())).toBe(true);
    });

    it('should preserve absolute paths', () => {
      const absPath = '/absolute/path/file.jsonl';
      const backend = new NodeStorageBackend(absPath);
      expect(backend.getLocation()).toBe(absPath);
    });
  });

  describe('getLocation', () => {
    it('should return the file path', () => {
      const backend = new NodeStorageBackend(testFilePath);
      expect(backend.getLocation()).toBe(testFilePath);
    });
  });

  describe('exists', () => {
    it('should return false for non-existent file', async () => {
      const backend = new NodeStorageBackend(testFilePath);
      expect(await backend.exists()).toBe(false);
    });

    it('should return true for existing file', async () => {
      await fs.writeFile(testFilePath, '');
      const backend = new NodeStorageBackend(testFilePath);
      expect(await backend.exists()).toBe(true);
    });
  });

  describe('initialize', () => {
    it('should create parent directories if they do not exist', async () => {
      const nestedPath = path.join(tempDir, 'nested', 'deep', 'file.jsonl');
      const backend = new NodeStorageBackend(nestedPath);

      await backend.initialize();

      const dirExists = await fs.access(path.dirname(nestedPath)).then(() => true).catch(() => false);
      expect(dirExists).toBe(true);
    });

    it('should not fail if directory already exists', async () => {
      const backend = new NodeStorageBackend(testFilePath);

      await backend.initialize();
      await backend.initialize(); // Second call should not throw

      const dirExists = await fs.access(path.dirname(testFilePath)).then(() => true).catch(() => false);
      expect(dirExists).toBe(true);
    });
  });

  describe('read', () => {
    it('should return empty string for non-existent file', async () => {
      const backend = new NodeStorageBackend(testFilePath);
      const content = await backend.read();
      expect(content).toBe('');
    });

    it('should return file contents for existing file', async () => {
      const testContent = '{"type":"task","id":"1"}\n{"type":"task","id":"2"}\n';
      await fs.writeFile(testFilePath, testContent);

      const backend = new NodeStorageBackend(testFilePath);
      const content = await backend.read();
      expect(content).toBe(testContent);
    });

    it('should handle empty files', async () => {
      await fs.writeFile(testFilePath, '');

      const backend = new NodeStorageBackend(testFilePath);
      const content = await backend.read();
      expect(content).toBe('');
    });
  });

  describe('write', () => {
    it('should create file with content', async () => {
      const backend = new NodeStorageBackend(testFilePath);
      const testContent = '{"type":"task","id":"1"}';

      await backend.write(testContent);

      const content = await fs.readFile(testFilePath, 'utf-8');
      expect(content).toBe(testContent);
    });

    it('should overwrite existing content', async () => {
      await fs.writeFile(testFilePath, 'old content');

      const backend = new NodeStorageBackend(testFilePath);
      await backend.write('new content');

      const content = await fs.readFile(testFilePath, 'utf-8');
      expect(content).toBe('new content');
    });

    it('should create parent directories if needed', async () => {
      const nestedPath = path.join(tempDir, 'new', 'dir', 'file.jsonl');
      const backend = new NodeStorageBackend(nestedPath);

      await backend.write('content');

      const content = await fs.readFile(nestedPath, 'utf-8');
      expect(content).toBe('content');
    });
  });

  describe('append', () => {
    it('should append line to empty file', async () => {
      const backend = new NodeStorageBackend(testFilePath);
      await backend.initialize();

      await backend.append('{"id":"1"}');

      const content = await fs.readFile(testFilePath, 'utf-8');
      expect(content).toBe('{"id":"1"}\n');
    });

    it('should append line to existing file', async () => {
      await fs.writeFile(testFilePath, '{"id":"1"}\n');

      const backend = new NodeStorageBackend(testFilePath);
      await backend.append('{"id":"2"}');

      const content = await fs.readFile(testFilePath, 'utf-8');
      expect(content).toBe('{"id":"1"}\n{"id":"2"}\n');
    });

    it('should add newline if not present', async () => {
      const backend = new NodeStorageBackend(testFilePath);
      await backend.initialize();

      await backend.append('line without newline');

      const content = await fs.readFile(testFilePath, 'utf-8');
      expect(content).toBe('line without newline\n');
    });

    it('should not double newlines', async () => {
      const backend = new NodeStorageBackend(testFilePath);
      await backend.initialize();

      await backend.append('line with newline\n');

      const content = await fs.readFile(testFilePath, 'utf-8');
      expect(content).toBe('line with newline\n');
    });

    it('should create parent directories if needed', async () => {
      const nestedPath = path.join(tempDir, 'append', 'dir', 'file.jsonl');
      const backend = new NodeStorageBackend(nestedPath);

      await backend.append('content');

      const content = await fs.readFile(nestedPath, 'utf-8');
      expect(content).toBe('content\n');
    });
  });

  describe('getSize', () => {
    it('should return 0 for non-existent file', async () => {
      const backend = new NodeStorageBackend(testFilePath);
      const size = await backend.getSize();
      expect(size).toBe(0);
    });

    it('should return 0 for empty file', async () => {
      await fs.writeFile(testFilePath, '');

      const backend = new NodeStorageBackend(testFilePath);
      const size = await backend.getSize();
      expect(size).toBe(0);
    });

    it('should return correct size for file with content', async () => {
      const content = '{"id":"test"}\n';
      await fs.writeFile(testFilePath, content);

      const backend = new NodeStorageBackend(testFilePath);
      const size = await backend.getSize();
      expect(size).toBe(Buffer.byteLength(content, 'utf-8'));
    });
  });
});
