/**
 * Database Discovery Utility
 * 
 * Finds the GTD database by searching upward from the current directory.
 * This allows the CLI to work from any subdirectory of a GTD project.
 */

import * as fs from 'node:fs/promises';
import * as path from 'node:path';

const DEFAULT_DB_FILENAME = 'gtd.jsonl';

export interface DiscoveryResult {
  found: boolean;
  path: string | null;
  searchedPaths: string[];
}

/**
 * Search upward from startDir for a gtd.jsonl file
 * 
 * @param startDir - Directory to start searching from (defaults to cwd)
 * @param filename - Database filename to look for (defaults to gtd.jsonl)
 * @returns Discovery result with path if found
 */
export async function discoverDatabase(
  startDir: string = process.cwd(),
  filename: string = DEFAULT_DB_FILENAME
): Promise<DiscoveryResult> {
  const searchedPaths: string[] = [];
  let currentDir = path.resolve(startDir);
  const root = path.parse(currentDir).root;

  while (true) {
    const candidatePath = path.join(currentDir, filename);
    searchedPaths.push(candidatePath);

    try {
      await fs.access(candidatePath);
      return {
        found: true,
        path: candidatePath,
        searchedPaths,
      };
    } catch {
      // File not found, continue searching
    }

    // Move to parent directory
    const parentDir = path.dirname(currentDir);
    
    // Stop if we've reached the root
    if (parentDir === currentDir || currentDir === root) {
      break;
    }
    
    currentDir = parentDir;
  }

  return {
    found: false,
    path: null,
    searchedPaths,
  };
}

/**
 * Resolve the database path from CLI options
 * 
 * Priority:
 * 1. Explicit --db path if provided
 * 2. GTD_DATABASE environment variable
 * 3. Auto-discovery from current directory upward
 * 
 * @param explicitPath - Explicit path from --db option
 * @returns Resolved database path or null if not found
 */
export async function resolveDatabasePath(
  explicitPath?: string
): Promise<{ path: string; source: 'explicit' | 'env' | 'discovered' } | null> {
  // 1. Explicit path takes priority
  if (explicitPath) {
    return { path: path.resolve(explicitPath), source: 'explicit' };
  }

  // 2. Environment variable
  const envPath = process.env['GTD_DATABASE'];
  if (envPath) {
    return { path: path.resolve(envPath), source: 'env' };
  }

  // 3. Auto-discovery
  const discovery = await discoverDatabase();
  if (discovery.found && discovery.path) {
    return { path: discovery.path, source: 'discovered' };
  }

  return null;
}

/**
 * Get a human-readable description of where the database was found
 */
export function describeSource(source: 'explicit' | 'env' | 'discovered'): string {
  switch (source) {
    case 'explicit':
      return 'specified via --db flag';
    case 'env':
      return 'from GTD_DATABASE environment variable';
    case 'discovered':
      return 'auto-discovered';
  }
}
