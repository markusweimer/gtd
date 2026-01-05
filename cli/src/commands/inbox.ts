/**
 * Inbox Commands
 * 
 * Commands for managing the GTD inbox - the capture point for new items.
 */

import type { Command } from 'commander';
import type { GTDDatabase } from '../storage/GTDDatabase.js';
import type { OutputOptions } from '../utils/output.js';
import {
  output,
  outputError,
  formatTask,
  printHeader,
  printCount,
} from '../utils/output.js';

/**
 * Register inbox commands
 */
export function registerInboxCommands(
  program: Command,
  getDb: () => Promise<GTDDatabase>,
  getOptions: () => OutputOptions
): void {
  const inbox = program
    .command('inbox')
    .description('Manage inbox items');

  // List inbox items
  inbox
    .command('list')
    .alias('ls')
    .description('List all inbox items')
    .action(async () => {
      const options = getOptions();
      try {
        const db = await getDb();
        const items = await db.getInboxItems();
        const tasksMap = await db.getTasksMap();

        if (options.json) {
          output({ success: true, data: items }, options);
        } else {
          printHeader('📥 Inbox');
          if (items.length === 0) {
            console.log('  No items in inbox. Great job!');
          } else {
            for (const item of items) {
              console.log(formatTask(item, tasksMap, { indent: 1 }));
            }
          }
          console.log();
          printCount('Total items', items.length);
        }
      } catch (error) {
        outputError(error instanceof Error ? error.message : String(error), options);
      }
    });

  // Add to inbox
  inbox
    .command('add <title>')
    .description('Add a new item to the inbox')
    .option('-d, --description <text>', 'Add a description')
    .action(async (title: string, cmdOptions: { description?: string }) => {
      const options = getOptions();
      try {
        const db = await getDb();
        const task = await db.addToInbox(title);
        
        if (cmdOptions.description) {
          await db.updateTask({ ...task, description: cmdOptions.description });
        }

        output(
          {
            success: true,
            data: task,
            message: `Added to inbox: "${title}"`,
          },
          options
        );
      } catch (error) {
        outputError(error instanceof Error ? error.message : String(error), options);
      }
    });

  // Quick add (shortcut at root level)
  program
    .command('add <title>')
    .description('Quick add to inbox (shortcut for "inbox add")')
    .option('-d, --description <text>', 'Add a description')
    .action(async (title: string, cmdOptions: { description?: string }) => {
      const options = getOptions();
      try {
        const db = await getDb();
        const task = await db.addToInbox(title);
        
        if (cmdOptions.description) {
          await db.updateTask({ ...task, description: cmdOptions.description });
        }

        output(
          {
            success: true,
            data: task,
            message: `Added to inbox: "${title}"`,
          },
          options
        );
      } catch (error) {
        outputError(error instanceof Error ? error.message : String(error), options);
      }
    });
}
