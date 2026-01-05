/**
 * Context Commands
 * 
 * Commands for managing GTD contexts (where/how tasks can be done).
 */

import type { Command } from 'commander';
import type { GTDDatabase } from '../storage/GTDDatabase.js';
import type { OutputOptions } from '../utils/output.js';
import {
  output,
  outputError,
  formatContext,
  printHeader,
  printCount,
} from '../utils/output.js';

/**
 * Register context commands
 */
export function registerContextCommands(
  program: Command,
  getDb: () => Promise<GTDDatabase>,
  getOptions: () => OutputOptions
): void {
  const contexts = program
    .command('contexts')
    .alias('context')
    .alias('ctx')
    .description('Manage contexts');

  // List all contexts
  contexts
    .command('list')
    .alias('ls')
    .description('List all contexts')
    .action(async () => {
      const options = getOptions();
      try {
        const db = await getDb();
        const contextsList = await db.getAllContexts();

        if (options.json) {
          output({ success: true, data: contextsList }, options);
        } else {
          printHeader('🏷️  Contexts');
          if (contextsList.length === 0) {
            console.log('  No contexts defined.');
            console.log('  Create one with: gtd contexts create @home "Home"');
          } else {
            for (const context of contextsList) {
              console.log(`  ${formatContext(context)}`);
            }
          }
          console.log();
          printCount('Total contexts', contextsList.length);
        }
      } catch (error) {
        outputError(error instanceof Error ? error.message : String(error), options);
      }
    });

  // Create a new context
  contexts
    .command('create <id> <name>')
    .description('Create a new context (e.g., gtd contexts create @home "Home")')
    .option('-i, --icon <icon>', 'Icon for the context (emoji)')
    .action(async (id: string, name: string, cmdOptions: { icon?: string }) => {
      const options = getOptions();
      try {
        const db = await getDb();
        const context = await db.createContext(id, name, cmdOptions.icon);

        output(
          {
            success: true,
            data: context,
            message: `Created context: ${formatContext(context)}`,
          },
          options
        );
      } catch (error) {
        outputError(error instanceof Error ? error.message : String(error), options);
      }
    });
}
