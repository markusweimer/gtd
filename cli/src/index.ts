#!/usr/bin/env node
/**
 * GTD CLI - Command Line Interface for Getting Things Done
 * 
 * A CLI tool for managing GTD tasks, designed for both humans and AI agents.
 * 
 * Usage:
 *   gtd add "Buy milk"              # Quick add to inbox
 *   gtd inbox list                  # List inbox items
 *   gtd tasks list                  # List all tasks
 *   gtd tasks list --json           # JSON output for AI agents
 *   gtd status                      # Overview of GTD system
 * 
 * Database Discovery:
 *   1. --db <path> flag (explicit)
 *   2. GTD_DATABASE environment variable
 *   3. Auto-discover gtd.jsonl walking up from current directory
 */

import { Command } from 'commander';
import chalk from 'chalk';
import { resolveDatabasePath, describeSource } from './utils/db-discovery.js';
import { NodeStorageBackend } from './storage/NodeStorageBackend.js';
import { GTDDatabase } from './storage/GTDDatabase.js';
import type { OutputOptions } from './utils/output.js';
import { outputError } from './utils/output.js';

// Import command modules
import { registerInboxCommands } from './commands/inbox.js';
import { registerTaskCommands } from './commands/tasks.js';
import { registerContextCommands } from './commands/contexts.js';
import { registerStatusCommand } from './commands/status.js';
import { registerInitCommand } from './commands/init.js';

const VERSION = '1.0.0';

// Global options (set by command parsing)
let globalOptions: OutputOptions = { json: false };
let dbPath: string | undefined;

/**
 * Create the main CLI program
 */
function createProgram(): Command {
  const program = new Command();

  program
    .name('gtd')
    .description('GTD (Getting Things Done) CLI - for humans and AI agents')
    .version(VERSION)
    .option('--json', 'Output in JSON format (for AI agents and scripting)')
    .option('--db <path>', 'Path to gtd.jsonl database file')
    .option('-v, --verbose', 'Verbose output')
    .hook('preAction', (thisCommand) => {
      const opts = thisCommand.opts();
      globalOptions = {
        json: opts['json'] ?? false,
        verbose: opts['verbose'] ?? false,
      };
      dbPath = opts['db'];
    });

  return program;
}

/**
 * Get database instance (resolves path and creates connection)
 */
async function getDatabase(): Promise<GTDDatabase> {
  const resolved = await resolveDatabasePath(dbPath);

  if (!resolved) {
    if (globalOptions.json) {
      console.log(JSON.stringify({
        success: false,
        error: 'No GTD database found. Run "gtd init" to create one, or specify --db <path>',
      }));
    } else {
      console.error(chalk.red('✗'), 'No GTD database found.');
      console.error();
      console.error('  To create a new database:');
      console.error('    gtd init');
      console.error();
      console.error('  Or specify a database path:');
      console.error('    gtd --db /path/to/gtd.jsonl <command>');
      console.error();
      console.error('  Or set GTD_DATABASE environment variable:');
      console.error('    export GTD_DATABASE=/path/to/gtd.jsonl');
    }
    process.exit(1);
  }

  if (globalOptions.verbose && !globalOptions.json) {
    console.log(chalk.dim(`Using database: ${resolved.path} (${describeSource(resolved.source)})`));
  }

  const storage = new NodeStorageBackend(resolved.path);
  return new GTDDatabase(storage);
}

/**
 * Get current output options
 */
function getOptions(): OutputOptions {
  return globalOptions;
}

/**
 * Main entry point
 */
async function main(): Promise<void> {
  const program = createProgram();

  // Register all commands
  registerInitCommand(program, getOptions);
  registerInboxCommands(program, getDatabase, getOptions);
  registerTaskCommands(program, getDatabase, getOptions);
  registerContextCommands(program, getDatabase, getOptions);
  registerStatusCommand(program, getDatabase, getOptions);

  // Parse and execute
  try {
    await program.parseAsync(process.argv);
  } catch (error) {
    outputError(
      error instanceof Error ? error.message : String(error),
      globalOptions
    );
  }
}

// Run
main().catch((error) => {
  console.error('Fatal error:', error);
  process.exit(1);
});
