/**
 * Task Commands
 * 
 * Commands for managing tasks - listing, creating, updating, completing.
 */

import type { Command } from 'commander';
import type { GTDDatabase } from '../storage/GTDDatabase.js';
import type { OutputOptions } from '../utils/output.js';
import { TaskStatus, isProject, isActionable } from '../types/gtd.js';
import {
  output,
  outputError,
  formatTask,
  formatTaskTree,
  printHeader,
  printCount,
} from '../utils/output.js';

/**
 * Register task commands
 */
export function registerTaskCommands(
  program: Command,
  getDb: () => Promise<GTDDatabase>,
  getOptions: () => OutputOptions
): void {
  const tasks = program
    .command('tasks')
    .alias('task')
    .description('Manage tasks');

  // List all tasks
  tasks
    .command('list')
    .alias('ls')
    .description('List all tasks')
    .option('-a, --all', 'Include completed tasks')
    .option('-f, --flat', 'Show flat list instead of tree')
    .option('--projects', 'Show only projects (tasks with subtasks)')
    .option('--actions', 'Show only actionable tasks (leaf tasks)')
    .option('-c, --context <context>', 'Filter by context')
    .action(async (cmdOptions: {
      all?: boolean;
      flat?: boolean;
      projects?: boolean;
      actions?: boolean;
      context?: string;
    }) => {
      const options = getOptions();
      try {
        const db = await getDb();
        let tasks = await db.getAllTasks();
        const tasksMap = await db.getTasksMap();

        // Apply filters
        if (!cmdOptions.all) {
          tasks = tasks.filter(t => t.status !== TaskStatus.COMPLETED);
        }

        if (cmdOptions.projects) {
          tasks = tasks.filter(t => isProject(t, tasksMap));
        }

        if (cmdOptions.actions) {
          tasks = tasks.filter(t => isActionable(t, tasksMap));
        }

        if (cmdOptions.context) {
          tasks = tasks.filter(t => t.contexts.includes(cmdOptions.context!));
        }

        if (options.json) {
          output({ success: true, data: tasks }, options);
        } else {
          printHeader('📋 Tasks');
          
          if (tasks.length === 0) {
            console.log('  No tasks found.');
          } else if (cmdOptions.flat) {
            for (const task of tasks) {
              console.log(formatTask(task, tasksMap, { indent: 1, showParent: true }));
            }
          } else {
            const lines = formatTaskTree(tasks, tasksMap, { showCompleted: cmdOptions.all });
            for (const line of lines) {
              console.log(line);
            }
          }
          
          console.log();
          printCount('Total tasks', tasks.length);
        }
      } catch (error) {
        outputError(error instanceof Error ? error.message : String(error), options);
      }
    });

  // Show a specific task
  tasks
    .command('show <taskId>')
    .description('Show details of a specific task')
    .action(async (taskId: string) => {
      const options = getOptions();
      try {
        const db = await getDb();
        const task = await db.getTask(taskId);
        const tasksMap = await db.getTasksMap();

        if (!task) {
          outputError(`Task not found: ${taskId}`, options, 2);
        }

        if (options.json) {
          output({ success: true, data: task }, options);
        } else {
          printHeader(`Task: ${task.title}`);
          console.log(`  ID:          ${task.id}`);
          console.log(`  Status:      ${task.status}`);
          console.log(`  Contexts:    ${task.contexts.length > 0 ? task.contexts.join(', ') : '(none)'}`);
          console.log(`  Tags:        ${task.tags?.length ? task.tags.join(', ') : '(none)'}`);
          
          if (task.parentId) {
            const parent = tasksMap.get(task.parentId);
            console.log(`  Parent:      ${parent?.title ?? task.parentId}`);
          }
          
          if (task.description) {
            console.log();
            console.log('  Description:');
            console.log(`    ${task.description}`);
          }

          // Show children if any
          const children = Array.from(tasksMap.values()).filter(t => t.parentId === task.id);
          if (children.length > 0) {
            console.log();
            console.log('  Subtasks:');
            for (const child of children) {
              console.log(`    ${formatTask(child, tasksMap)}`);
            }
          }
        }
      } catch (error) {
        outputError(error instanceof Error ? error.message : String(error), options);
      }
    });

  // Create a new task
  tasks
    .command('create <title>')
    .description('Create a new task')
    .option('-d, --description <text>', 'Task description')
    .option('-p, --parent <taskId>', 'Parent task ID')
    .option('-c, --context <contexts...>', 'Context(s) for the task')
    .option('-t, --tag <tags...>', 'Tag(s) for the task')
    .action(async (title: string, cmdOptions: {
      description?: string;
      parent?: string;
      context?: string[];
      tag?: string[];
    }) => {
      const options = getOptions();
      try {
        const db = await getDb();
        const task = await db.createTask(title, {
          description: cmdOptions.description,
          parentId: cmdOptions.parent,
          contexts: cmdOptions.context,
          tags: cmdOptions.tag,
        });

        output(
          {
            success: true,
            data: task,
            message: `Created task: "${title}" (${task.id})`,
          },
          options
        );
      } catch (error) {
        outputError(error instanceof Error ? error.message : String(error), options);
      }
    });

  // Complete a task
  tasks
    .command('complete <taskId>')
    .alias('done')
    .description('Mark a task as completed')
    .action(async (taskId: string) => {
      const options = getOptions();
      try {
        const db = await getDb();
        const task = await db.completeTask(taskId);

        output(
          {
            success: true,
            data: task,
            message: `Completed: "${task.title}"`,
          },
          options
        );
      } catch (error) {
        outputError(error instanceof Error ? error.message : String(error), options);
      }
    });

  // Delete a task
  tasks
    .command('delete <taskId>')
    .alias('rm')
    .description('Delete a task')
    .action(async (taskId: string) => {
      const options = getOptions();
      try {
        const db = await getDb();
        const task = await db.getTask(taskId);
        
        if (!task) {
          outputError(`Task not found: ${taskId}`, options, 2);
        }

        await db.deleteTask(taskId);

        output(
          {
            success: true,
            message: `Deleted: "${task.title}"`,
          },
          options
        );
      } catch (error) {
        outputError(error instanceof Error ? error.message : String(error), options);
      }
    });

  // Update a task
  tasks
    .command('update <taskId>')
    .description('Update a task')
    .option('-t, --title <title>', 'New title')
    .option('-d, --description <text>', 'New description')
    .option('-p, --parent <taskId>', 'New parent task ID')
    .option('-s, --status <status>', 'New status (active, completed, on_hold, cancelled)')
    .option('-c, --context <contexts...>', 'New context(s)')
    .option('--add-context <contexts...>', 'Add context(s)')
    .option('--remove-context <contexts...>', 'Remove context(s)')
    .action(async (taskId: string, cmdOptions: {
      title?: string;
      description?: string;
      parent?: string;
      status?: string;
      context?: string[];
      addContext?: string[];
      removeContext?: string[];
    }) => {
      const options = getOptions();
      try {
        const db = await getDb();
        const task = await db.getTask(taskId);
        
        if (!task) {
          outputError(`Task not found: ${taskId}`, options, 2);
        }

        const updatedTask = { ...task };

        if (cmdOptions.title) updatedTask.title = cmdOptions.title;
        if (cmdOptions.description) updatedTask.description = cmdOptions.description;
        if (cmdOptions.parent) updatedTask.parentId = cmdOptions.parent;
        if (cmdOptions.status) {
          const statusMap: Record<string, TaskStatus> = {
            active: TaskStatus.ACTIVE,
            completed: TaskStatus.COMPLETED,
            on_hold: TaskStatus.ON_HOLD,
            cancelled: TaskStatus.CANCELLED,
          };
          const newStatus = statusMap[cmdOptions.status];
          if (!newStatus) {
            outputError(`Invalid status: ${cmdOptions.status}`, options);
          }
          updatedTask.status = newStatus;
        }
        if (cmdOptions.context) {
          updatedTask.contexts = cmdOptions.context;
        }
        if (cmdOptions.addContext) {
          updatedTask.contexts = [...new Set([...updatedTask.contexts, ...cmdOptions.addContext])];
        }
        if (cmdOptions.removeContext) {
          updatedTask.contexts = updatedTask.contexts.filter(
            c => !cmdOptions.removeContext!.includes(c)
          );
        }

        await db.updateTask(updatedTask);

        output(
          {
            success: true,
            data: updatedTask,
            message: `Updated: "${updatedTask.title}"`,
          },
          options
        );
      } catch (error) {
        outputError(error instanceof Error ? error.message : String(error), options);
      }
    });
}
