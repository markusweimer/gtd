/**
 * Status Command
 * 
 * Shows overall GTD system status - useful for AI agents and dashboards.
 */

import type { Command } from 'commander';
import type { GTDDatabase } from '../storage/GTDDatabase.js';
import type { OutputOptions } from '../utils/output.js';
import { TaskStatus, isProject, isActionable, INBOX_PARENT_ID } from '../types/gtd.js';
import {
  output,
  outputError,
  printHeader,
} from '../utils/output.js';
import chalk from 'chalk';

interface GTDStatus {
  database: {
    path: string;
    exists: boolean;
  };
  counts: {
    inbox: number;
    tasks: {
      total: number;
      active: number;
      completed: number;
      onHold: number;
      cancelled: number;
    };
    projects: number;
    actions: number;
    contexts: number;
  };
}

/**
 * Register status command
 */
export function registerStatusCommand(
  program: Command,
  getDb: () => Promise<GTDDatabase>,
  getOptions: () => OutputOptions
): void {
  program
    .command('status')
    .description('Show GTD system status overview')
    .action(async () => {
      const options = getOptions();
      try {
        const db = await getDb();
        const tasks = await db.getAllTasks();
        const contexts = await db.getAllContexts();
        const tasksMap = await db.getTasksMap();

        const inboxItems = tasks.filter(t => t.parentId === INBOX_PARENT_ID);
        const projects = tasks.filter(t => isProject(t, tasksMap));
        const actions = tasks.filter(t => isActionable(t, tasksMap));

        const status: GTDStatus = {
          database: {
            path: db.getLocation(),
            exists: await db.exists(),
          },
          counts: {
            inbox: inboxItems.length,
            tasks: {
              total: tasks.length,
              active: tasks.filter(t => t.status === TaskStatus.ACTIVE).length,
              completed: tasks.filter(t => t.status === TaskStatus.COMPLETED).length,
              onHold: tasks.filter(t => t.status === TaskStatus.ON_HOLD).length,
              cancelled: tasks.filter(t => t.status === TaskStatus.CANCELLED).length,
            },
            projects: projects.length,
            actions: actions.length,
            contexts: contexts.length,
          },
        };

        if (options.json) {
          output({ success: true, data: status }, options);
        } else {
          printHeader('📊 GTD Status');
          
          console.log(chalk.dim('  Database:'), status.database.path);
          console.log();
          
          console.log(chalk.bold('  Inbox'));
          console.log(`    📥 Items to process: ${colorCount(status.counts.inbox)}`);
          console.log();
          
          console.log(chalk.bold('  Tasks'));
          console.log(`    ○  Active:    ${status.counts.tasks.active}`);
          console.log(`    ✓  Completed: ${chalk.dim(status.counts.tasks.completed.toString())}`);
          console.log(`    ⏸  On Hold:   ${status.counts.tasks.onHold}`);
          console.log(`    ✗  Cancelled: ${chalk.dim(status.counts.tasks.cancelled.toString())}`);
          console.log();
          
          console.log(chalk.bold('  Organization'));
          console.log(`    📁 Projects:  ${status.counts.projects}`);
          console.log(`    ⚡ Actions:   ${status.counts.actions}`);
          console.log(`    🏷️  Contexts:  ${status.counts.contexts}`);
        }
      } catch (error) {
        outputError(error instanceof Error ? error.message : String(error), options);
      }
    });
}

/**
 * Color count based on urgency
 */
function colorCount(count: number): string {
  if (count === 0) {
    return chalk.green('0');
  } else if (count <= 5) {
    return chalk.yellow(count.toString());
  } else {
    return chalk.red(count.toString());
  }
}
