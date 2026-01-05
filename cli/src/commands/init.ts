/**
 * Init Command
 * 
 * Initialize a new GTD database in the current directory.
 */

import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import type { Command } from 'commander';
import type { OutputOptions } from '../utils/output.js';
import { output, outputError } from '../utils/output.js';
import { NodeStorageBackend } from '../storage/NodeStorageBackend.js';
import { GTDDatabase } from '../storage/GTDDatabase.js';

const DEFAULT_CONTEXTS = [
  { id: '@computer', name: 'Computer', icon: '💻' },
  { id: '@home', name: 'Home', icon: '🏠' },
  { id: '@phone', name: 'Phone', icon: '📱' },
  { id: '@errands', name: 'Errands', icon: '🚗' },
  { id: '@office', name: 'Office', icon: '🏢' },
  { id: '@waiting', name: 'Waiting For', icon: '⏳' },
];

/**
 * Register init command
 */
export function registerInitCommand(
  program: Command,
  getOptions: () => OutputOptions
): void {
  program
    .command('init')
    .description('Initialize a new GTD database in the current directory')
    .option('--no-contexts', 'Skip creating default contexts')
    .option('-f, --force', 'Overwrite existing database')
    .action(async (cmdOptions: { contexts?: boolean; force?: boolean }) => {
      const options = getOptions();
      const dbPath = path.join(process.cwd(), 'gtd.jsonl');

      try {
        // Check if database already exists
        try {
          await fs.access(dbPath);
          if (!cmdOptions.force) {
            outputError(
              `Database already exists at ${dbPath}. Use --force to overwrite.`,
              options
            );
          }
        } catch {
          // File doesn't exist, that's fine
        }

        // Create the database
        const storage = new NodeStorageBackend(dbPath);
        await storage.initialize();
        
        const db = new GTDDatabase(storage);

        // Create default contexts if not disabled
        const createdContexts = [];
        if (cmdOptions.contexts !== false) {
          for (const ctx of DEFAULT_CONTEXTS) {
            await db.createContext(ctx.id, ctx.name, ctx.icon);
            createdContexts.push(ctx);
          }
        }

        output(
          {
            success: true,
            data: {
              path: dbPath,
              contexts: createdContexts,
            },
            message: `Initialized GTD database at ${dbPath}`,
          },
          options
        );

        if (!options.json && createdContexts.length > 0) {
          console.log();
          console.log('  Created default contexts:');
          for (const ctx of createdContexts) {
            console.log(`    ${ctx.icon} ${ctx.name} (${ctx.id})`);
          }
          console.log();
          console.log('  Get started:');
          console.log('    gtd add "My first task"');
          console.log('    gtd inbox list');
        }
      } catch (error) {
        outputError(error instanceof Error ? error.message : String(error), options);
      }
    });
}
