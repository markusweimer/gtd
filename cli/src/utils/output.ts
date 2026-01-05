/**
 * Output Formatting Utilities
 * 
 * Provides consistent output formatting for both human and AI agent consumption.
 * All commands support --json flag for structured output.
 */

import chalk from 'chalk';
import type { GTDTask, GTDContext, TaskId } from '../types/gtd.js';
import { TaskStatus, isProject, isInboxItem } from '../types/gtd.js';

/**
 * Global output options
 */
export interface OutputOptions {
  json: boolean;
  verbose?: boolean;
}

/**
 * Standard CLI result structure for JSON output
 */
export interface CLIResult<T = unknown> {
  success: boolean;
  data?: T;
  error?: string;
  message?: string;
}

/**
 * Output a result (handles both JSON and human-readable formats)
 */
export function output<T>(result: CLIResult<T>, options: OutputOptions): void {
  if (options.json) {
    console.log(JSON.stringify(result, null, 2));
  } else if (result.success) {
    if (result.message) {
      console.log(chalk.green('✓'), result.message);
    }
  } else {
    console.error(chalk.red('✗'), result.error ?? 'Unknown error');
  }
}

/**
 * Output an error and exit
 */
export function outputError(error: string, options: OutputOptions, exitCode = 1): never {
  output({ success: false, error }, options);
  process.exit(exitCode);
}

/**
 * Format a task for human-readable display
 */
export function formatTask(
  task: GTDTask,
  tasksMap: Map<TaskId, GTDTask>,
  options: { indent?: number; showParent?: boolean } = {}
): string {
  const indent = '  '.repeat(options.indent ?? 0);
  const statusIcon = getStatusIcon(task.status);
  const projectIcon = isProject(task, tasksMap) ? '📁 ' : '';
  const inboxIcon = isInboxItem(task) ? '📥 ' : '';
  
  let line = `${indent}${statusIcon} ${inboxIcon}${projectIcon}${task.title}`;
  
  // Add contexts if present
  if (task.contexts.length > 0) {
    line += chalk.dim(` [${task.contexts.join(', ')}]`);
  }
  
  // Add ID for reference
  line += chalk.dim(` (${task.id})`);
  
  // Show parent if requested
  if (options.showParent && task.parentId && task.parentId !== '__INBOX__') {
    const parent = tasksMap.get(task.parentId);
    if (parent) {
      line += chalk.dim(` ← ${parent.title}`);
    }
  }
  
  return line;
}

/**
 * Get status icon for a task
 */
function getStatusIcon(status: TaskStatus): string {
  switch (status) {
    case TaskStatus.ACTIVE:
      return chalk.blue('○');
    case TaskStatus.COMPLETED:
      return chalk.green('✓');
    case TaskStatus.ON_HOLD:
      return chalk.yellow('⏸');
    case TaskStatus.CANCELLED:
      return chalk.red('✗');
    default:
      return '?';
  }
}

/**
 * Format a context for display
 */
export function formatContext(context: GTDContext): string {
  const icon = context.icon ?? '🏷️';
  return `${icon} ${context.name} (${context.id})`;
}

/**
 * Format a task tree for hierarchical display
 */
export function formatTaskTree(
  tasks: GTDTask[],
  tasksMap: Map<TaskId, GTDTask>,
  options: { showCompleted?: boolean | undefined } = {}
): string[] {
  const lines: string[] = [];
  
  // Filter tasks
  let filteredTasks = tasks;
  if (!options.showCompleted) {
    filteredTasks = tasks.filter(t => t.status !== TaskStatus.COMPLETED);
  }
  
  // Find root tasks (no parent or parent not in list)
  const rootTasks = filteredTasks.filter(
    task => !task.parentId || task.parentId === '__INBOX__' || !tasksMap.has(task.parentId)
  );
  
  // Build tree recursively
  const printTree = (task: GTDTask, level: number) => {
    lines.push(formatTask(task, tasksMap, { indent: level }));
    
    // Find and print children
    const children = filteredTasks.filter(t => t.parentId === task.id);
    for (const child of children) {
      printTree(child, level + 1);
    }
  };
  
  for (const task of rootTasks) {
    printTree(task, 0);
  }
  
  return lines;
}

/**
 * Print a section header
 */
export function printHeader(title: string): void {
  console.log();
  console.log(chalk.bold.underline(title));
  console.log();
}

/**
 * Print a count summary
 */
export function printCount(label: string, count: number): void {
  console.log(chalk.dim(`${label}: ${count}`));
}
