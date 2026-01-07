# GTD CLI Specification

## Overview

A command-line interface for the Getting Things Done (GTD) task management system. Designed for both humans (with colorful output) and AI agents (with JSON output). Provides comprehensive task management capabilities through a clean, discoverable command structure.

## Technology Stack

- **Runtime**: Node.js 20+ (ESM modules)
- **Language**: TypeScript 5.9 (strict mode)
- **CLI Framework**: Commander.js 13.0 (command parsing and routing)
- **Output Styling**: Chalk 5.4 (terminal colors for human output)
- **Testing**: Vitest 4.0
- **Dependencies**:
  - `@gtd/shared` - Shared type definitions and utilities
  - `@gtd/store` - CRDT-enabled data store

## Architecture

```
cli/
├── src/
│   ├── index.ts              # Entry point with Commander setup
│   ├── commands/             # Command implementations
│   │   ├── inbox.ts          # Inbox capture and processing
│   │   ├── tasks.ts          # Task management (CRUD + list)
│   │   ├── contexts.ts       # Context management
│   │   ├── status.ts         # System overview
│   │   └── init.ts           # Database initialization
│   ├── storage/              # Data access layer
│   │   ├── GTDDatabase.ts    # Main database operations
│   │   └── NodeStorageBackend.ts  # File system backend
│   ├── types/
│   │   └── gtd.ts            # CLI-specific type extensions
│   └── utils/
│       ├── db-discovery.ts   # Auto-locate gtd.jsonl
│       └── output.ts         # Format human/JSON output
└── dist/                     # Compiled JavaScript (published)
```

## Database Discovery

The CLI automatically locates the `gtd.jsonl` database using a three-tier strategy:

### 1. Explicit Path (Highest Priority)
```bash
gtd --db /path/to/gtd.jsonl tasks list
```

### 2. Environment Variable
```bash
export GTD_DATABASE=/path/to/gtd.jsonl
gtd tasks list
```

### 3. Auto-Discovery
Walks up the directory tree from `process.cwd()` looking for `gtd.jsonl`:
```typescript
async function findDatabaseInTree(): Promise<string | null> {
  let currentDir = process.cwd();
  const root = path.parse(currentDir).root;

  while (currentDir !== root) {
    const candidate = path.join(currentDir, 'gtd.jsonl');
    if (await fs.access(candidate).then(() => true, () => false)) {
      return candidate;
    }
    currentDir = path.dirname(currentDir);
  }

  return null;
}
```

This enables workflows like:
```bash
cd ~/projects/my-project
gtd add "Fix bug in authentication"  # Uses ~/projects/my-project/gtd.jsonl
cd ~/projects/my-project/src
gtd tasks list                        # Finds ../gtd.jsonl automatically
```

## Commands

### Global Options

All commands support:
- `--json` - Output structured JSON for scripting/AI agents
- `--db <path>` - Explicit database path
- `-v, --verbose` - Verbose logging

### init

Initialize a new GTD database in the current directory.

```bash
gtd init                    # Create gtd.jsonl with default contexts
gtd init --no-contexts      # Create empty database
```

**Implementation**:
- Creates `gtd.jsonl` in current directory
- Optionally adds default contexts: @home, @work, @computer, @phone, @errands, @anywhere
- Each context written as separate JSONL line
- Exits with error if file already exists

### add (Quick Capture)

Add item directly to inbox (shorthand for `inbox add`).

```bash
gtd add "Buy milk"
gtd add "Call dentist" -d "Schedule 6-month cleaning"
```

### inbox

Manage inbox items (GTD capture step).

```bash
gtd inbox list              # List all inbox items
gtd inbox list --json       # JSON output
```

**Output Format** (Human):
```
📥 Inbox (3 items)

  • Buy milk
  • Call dentist
    Schedule 6-month cleaning
  • Review project proposal
```

**Output Format** (JSON):
```json
{
  "success": true,
  "data": [
    {
      "id": "task-1",
      "title": "Buy milk",
      "parentId": "__INBOX__",
      "contexts": [],
      "tags": [],
      "status": "active"
    }
  ],
  "message": "Found 3 inbox items"
}
```

### tasks

Comprehensive task management.

#### List Tasks

```bash
gtd tasks list                    # Tree view, active only
gtd tasks list --flat             # Flat list with parent info
gtd tasks list --projects         # Only projects (tasks with children)
gtd tasks list --actions          # Only leaf tasks (actionable items)
gtd tasks list -c @computer       # Filter by context
gtd tasks list -a                 # Include all statuses
gtd tasks list --json             # JSON output
```

**Tree View Output**:
```
📋 Tasks (12 active)

Launch Website
├─ Design homepage @computer
├─ Write content @computer
│  └─ Review copy @anywhere
└─ Deploy to server @computer

Buy groceries @errands
```

**Flat View Output**:
```
📋 Tasks (12 active)

  • Launch Website
  • Design homepage @computer (parent: Launch Website)
  • Write content @computer (parent: Launch Website)
  • Review copy @anywhere (parent: Write content)
  • Deploy to server @computer (parent: Launch Website)
  • Buy groceries @errands
```

#### Create Tasks

```bash
gtd tasks create "New task"                           # Top-level task
gtd tasks create "Subtask" -p <parentId>              # Create subtask
gtd tasks create "Task" -c @home @computer            # With contexts
gtd tasks create "Task" -t urgent important           # With tags
gtd tasks create "Task" -d "Detailed description"     # With description
gtd tasks create "Task" -s on_hold                    # With status
```

**Returns**: Task ID of created task (for scripting).

#### Show Task Details

```bash
gtd tasks show <taskId>
```

**Output**:
```
📄 Task Details

Title:       Design homepage
Description: Create responsive design with modern layout
Status:      ACTIVE
Parent:      Launch Website (project-123)
Contexts:    @computer, @work
Tags:        urgent, design
Created:     2024-01-07 10:30
```

#### Update Tasks

```bash
gtd tasks update <taskId> -t "New title"              # Update title
gtd tasks update <taskId> -d "New description"        # Update description
gtd tasks update <taskId> -s completed                # Change status
gtd tasks update <taskId> -p <newParentId>            # Reparent
gtd tasks update <taskId> -p ""                       # Clear parent (make top-level)
gtd tasks update <taskId> --add-context @phone        # Add context
gtd tasks update <taskId> --remove-context @computer  # Remove context
gtd tasks update <taskId> --add-tag urgent            # Add tag
```

#### Complete / Delete Tasks

```bash
gtd tasks complete <taskId>        # Mark as completed
gtd tasks delete <taskId>          # Delete task
```

### contexts

Manage GTD contexts.

```bash
gtd contexts list                              # List all contexts
gtd contexts create @meeting "Meetings" -i 📅  # Create with icon
```

**Output**:
```
🏷️  Contexts (7)

  @home      🏠 Home
  @work      🏢 Work
  @computer  💻 Computer
  @phone     📱 Phone
  @errands   🚗 Errands
  @anywhere  🌍 Anywhere
  @meeting   📅 Meetings
```

### status

System overview (dashboard).

```bash
gtd status
gtd status --json
```

**Output**:
```
📊 GTD Status

Database: /Users/user/projects/gtd.jsonl

Inbox:     3 items to process
Tasks:     12 active, 8 completed, 2 on hold
Contexts:  7 defined
Projects:  3 active
Actions:   9 next actions

Next Actions by Context:
  @computer  • Design homepage
             • Write content
  @errands   • Buy groceries
  @phone     • Call dentist
```

## Output Formatting

### Human Output

Uses chalk for colored, emoji-rich output:
- ✓ Success messages (green)
- ✗ Error messages (red)
- • List bullets
- Context-appropriate emojis (📥 inbox, 📋 tasks, 🏷️ contexts, etc.)
- Indentation for hierarchy
- Dim text for metadata

### JSON Output

Consistent structure across all commands:

**Success**:
```json
{
  "success": true,
  "data": [...],
  "message": "Optional human-readable summary"
}
```

**Error**:
```json
{
  "success": false,
  "error": "Detailed error message",
  "code": "ERROR_CODE"
}
```

**Implementation** (`utils/output.ts`):
```typescript
export function outputSuccess<T>(data: T, message?: string, options: OutputOptions = {}) {
  if (options.json) {
    console.log(JSON.stringify({ success: true, data, message }, null, 2));
  } else {
    // Human-friendly output
  }
}

export function outputError(error: string, options: OutputOptions = {}) {
  if (options.json) {
    console.log(JSON.stringify({ success: false, error }, null, 2));
  } else {
    console.error(chalk.red('✗'), error);
  }
}
```

## Data Storage

### GTDDatabase Class

High-level database operations wrapping the @gtd/store package.

**Key Methods**:
```typescript
class GTDDatabase {
  constructor(dbPath: string);

  // Initialization
  async initialize(): Promise<void>;
  async createDatabase(includeDefaultContexts: boolean): Promise<void>;

  // Tasks
  async getAllTasks(): Promise<GTDTask[]>;
  async getInboxItems(): Promise<GTDTask[]>;
  async createTask(title: string, options?: CreateTaskOptions): Promise<GTDTask>;
  async updateTask(taskId: TaskId, updates: Partial<GTDTask>): Promise<void>;
  async completeTask(taskId: TaskId): Promise<void>;
  async deleteTask(taskId: TaskId): Promise<void>;

  // Contexts
  async getAllContexts(): Promise<GTDContext[]>;
  async createContext(id: ContextId, name: string, icon?: string): Promise<GTDContext>;

  // Queries
  async getTaskById(taskId: TaskId): Promise<GTDTask | undefined>;
  async getProjects(): Promise<GTDTask[]>;
  async getActions(): Promise<GTDTask[]>;
  async getTasksByContext(contextId: ContextId): Promise<GTDTask[]>;

  // Stats
  async getStats(): Promise<DatabaseStats>;
}
```

### NodeStorageBackend

File system operations for Node.js environment.

**Implementation**:
```typescript
class NodeStorageBackend implements IStorage {
  async initialize(): Promise<void>;
  async readAll(): Promise<CRDTEntry[]>;
  async writeEntry(entry: CRDTEntry): Promise<void>;
  async applyChanges(changes: CRDTEntry[]): Promise<void>;
}
```

Uses:
- `fs/promises` for async file operations
- JSONL append-only writes for crash safety
- Atomic operations via temp files

## Exit Codes

| Code | Meaning | Usage |
|------|---------|-------|
| 0 | Success | Normal completion |
| 1 | General Error | Validation, database errors, unexpected failures |
| 2 | Not Found | Database not found, task not found, etc. |

## AI Agent Integration

### Design Principles

1. **Predictable JSON**: All commands support `--json` with consistent structure
2. **Machine-Readable IDs**: Task/context IDs in all outputs for referencing
3. **Exit Codes**: Proper exit codes for script flow control
4. **Atomic Operations**: Each command is a complete unit of work

### Example AI Workflow

```bash
# Check system status
gtd status --json

# Get inbox items to process
INBOX=$(gtd inbox list --json)

# Create a project
PROJECT_ID=$(gtd tasks create "Launch website" --json | jq -r '.data.id')

# Add subtasks
gtd tasks create "Design homepage" -p $PROJECT_ID -c @computer --json
gtd tasks create "Write content" -p $PROJECT_ID -c @computer --json
gtd tasks create "Deploy" -p $PROJECT_ID -c @computer --json

# List next actions by context
gtd tasks list --actions -c @computer --json
```

## Testing

- Unit tests for command handlers
- Integration tests with temporary databases
- Test fixtures for sample GTD data
- Mock stdin/stdout for CLI testing

## Development

### Build & Run

```bash
npm run build       # Compile TypeScript to dist/
npm run dev         # Watch mode for development
npm run clean       # Remove compiled output
```

### Local Testing

```bash
npm link            # Make 'gtd' available globally
gtd --version       # Test installation
```

### Publishing

The CLI is designed to be published as an npm package:
- Entry point: `dist/index.js` (compiled from TypeScript)
- Binary: `gtd` command
- Dependencies bundled except @gtd/* packages

## Error Handling

1. **Database Not Found**: Clear instructions on init or --db flag
2. **Invalid Task ID**: Specific error with task ID
3. **Validation Errors**: Field-specific error messages
4. **File I/O Errors**: Permission, disk space, corruption detection

## Future Enhancements

- Interactive mode with prompts (`gtd interactive`)
- Fuzzy search for tasks
- Batch operations (`gtd tasks complete --context @computer`)
- Weekly review workflow
- Import/export formats (CSV, JSON, Markdown)
- Sync integration with @gtd/sync-server
