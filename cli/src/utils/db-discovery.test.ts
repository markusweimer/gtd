/**
 * Tests for database discovery utilities
 */

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import * as os from 'node:os';
import {
  discoverDatabase,
  resolveDatabasePath,
  describeSource,
} from './db-discovery.js';

describe('discoverDatabase', () => {
  let tempDir: string;

  beforeEach(async () => {
    tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'gtd-discovery-test-'));
  });

  afterEach(async () => {
    try {
      await fs.rm(tempDir, { recursive: true, force: true });
    } catch {
      // Ignore cleanup errors
    }
  });

  it('should find database in current directory', async () => {
    const dbPath = path.join(tempDir, 'gtd.jsonl');
    await fs.writeFile(dbPath, '');

    const result = await discoverDatabase(tempDir);

    expect(result.found).toBe(true);
    expect(result.path).toBe(dbPath);
  });

  it('should find database in parent directory', async () => {
    const dbPath = path.join(tempDir, 'gtd.jsonl');
    await fs.writeFile(dbPath, '');

    const subDir = path.join(tempDir, 'sub', 'deep');
    await fs.mkdir(subDir, { recursive: true });

    const result = await discoverDatabase(subDir);

    expect(result.found).toBe(true);
    expect(result.path).toBe(dbPath);
  });

  it('should find database multiple levels up', async () => {
    const dbPath = path.join(tempDir, 'gtd.jsonl');
    await fs.writeFile(dbPath, '');

    const deepDir = path.join(tempDir, 'a', 'b', 'c', 'd', 'e');
    await fs.mkdir(deepDir, { recursive: true });

    const result = await discoverDatabase(deepDir);

    expect(result.found).toBe(true);
    expect(result.path).toBe(dbPath);
  });

  it('should return found=false when no database exists', async () => {
    const emptyDir = path.join(tempDir, 'empty');
    await fs.mkdir(emptyDir);

    const result = await discoverDatabase(emptyDir);

    expect(result.found).toBe(false);
    expect(result.path).toBeNull();
  });

  it('should track searched paths', async () => {
    const subDir = path.join(tempDir, 'sub');
    await fs.mkdir(subDir);

    const result = await discoverDatabase(subDir);

    expect(result.searchedPaths.length).toBeGreaterThan(0);
    expect(result.searchedPaths[0]).toBe(path.join(subDir, 'gtd.jsonl'));
    expect(result.searchedPaths[1]).toBe(path.join(tempDir, 'gtd.jsonl'));
  });

  it('should use custom filename', async () => {
    const customPath = path.join(tempDir, 'custom.jsonl');
    await fs.writeFile(customPath, '');

    const result = await discoverDatabase(tempDir, 'custom.jsonl');

    expect(result.found).toBe(true);
    expect(result.path).toBe(customPath);
  });

  it('should prefer nearest database file', async () => {
    // Create database in both parent and child
    const parentDb = path.join(tempDir, 'gtd.jsonl');
    await fs.writeFile(parentDb, '');

    const subDir = path.join(tempDir, 'sub');
    await fs.mkdir(subDir);
    const childDb = path.join(subDir, 'gtd.jsonl');
    await fs.writeFile(childDb, '');

    const result = await discoverDatabase(subDir);

    expect(result.found).toBe(true);
    expect(result.path).toBe(childDb); // Should find the child one first
  });
});

describe('resolveDatabasePath', () => {
  let tempDir: string;
  const originalEnv = process.env;

  beforeEach(async () => {
    tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'gtd-resolve-test-'));
    vi.resetModules();
    process.env = { ...originalEnv };
  });

  afterEach(async () => {
    process.env = originalEnv;
    try {
      await fs.rm(tempDir, { recursive: true, force: true });
    } catch {
      // Ignore cleanup errors
    }
  });

  it('should prioritize explicit path', async () => {
    const explicitPath = path.join(tempDir, 'explicit.jsonl');

    const result = await resolveDatabasePath(explicitPath);

    expect(result?.source).toBe('explicit');
    expect(result?.path).toBe(explicitPath);
  });

  it('should use environment variable when no explicit path', async () => {
    const envPath = path.join(tempDir, 'env.jsonl');
    process.env['GTD_DATABASE'] = envPath;

    const result = await resolveDatabasePath();

    expect(result?.source).toBe('env');
    expect(result?.path).toBe(envPath);
  });

  it('should use auto-discovery as fallback', async () => {
    delete process.env['GTD_DATABASE'];

    // Create a database file in temp dir
    const dbPath = path.join(tempDir, 'gtd.jsonl');
    await fs.writeFile(dbPath, '');

    // Change to temp dir for discovery
    const originalCwd = process.cwd();
    process.chdir(tempDir);

    try {
      const result = await resolveDatabasePath();

      expect(result?.source).toBe('discovered');
      // Use realpath to handle macOS /var -> /private/var symlink
      const expectedPath = await fs.realpath(dbPath);
      const actualPath = await fs.realpath(result?.path ?? '');
      expect(actualPath).toBe(expectedPath);
    } finally {
      process.chdir(originalCwd);
    }
  });

  it('should return null when nothing found', async () => {
    delete process.env['GTD_DATABASE'];

    // Create empty temp dir with no database
    const emptyDir = path.join(tempDir, 'empty');
    await fs.mkdir(emptyDir);

    const originalCwd = process.cwd();
    process.chdir(emptyDir);

    try {
      const result = await resolveDatabasePath();
      expect(result).toBeNull();
    } finally {
      process.chdir(originalCwd);
    }
  });

  it('should resolve relative explicit paths to absolute', async () => {
    const result = await resolveDatabasePath('relative/path.jsonl');

    expect(result?.path).toMatch(/^[/\\]/); // Starts with / or \ (absolute)
  });
});

describe('describeSource', () => {
  it('should describe explicit source', () => {
    expect(describeSource('explicit')).toBe('specified via --db flag');
  });

  it('should describe env source', () => {
    expect(describeSource('env')).toBe('from GTD_DATABASE environment variable');
  });

  it('should describe discovered source', () => {
    expect(describeSource('discovered')).toBe('auto-discovered');
  });
});
