# GTD CLI

A command-line interface for the GTD (Getting Things Done) task management system. Designed for both **humans** and **AI agents**.

## Installation

```bash
cd cli
npm install
npm run build
```

To make `gtd` available globally:

```bash
npm link
```

## Usage

### Database Discovery

The CLI automatically finds your `gtd.jsonl` database by:
1. **`--db <path>`** - Explicit path (highest priority)
2. **`GTD_DATABASE`** - Environment variable
3. **Auto-discovery** - Walks up from current directory looking for `gtd.jsonl`

### Commands

#### Initialize a New Database

```bash
gtd init                    # Create gtd.jsonl with default contexts
gtd init --no-contexts      # Create without default contexts
```

#### Quick Capture (Inbox)

```bash
gtd add "Buy milk"                           # Add to inbox
gtd add "Call dentist" -d "Schedule cleaning" # With description
gtd inbox list                               # List inbox items
```

#### Task Management

```bash
gtd tasks list                    # List all tasks (tree view)
gtd tasks list --flat             # Flat list with parent info
gtd tasks list --projects         # Only projects (tasks with subtasks)
gtd tasks list --actions          # Only actionable items (leaf tasks)
gtd tasks list -c @computer       # Filter by context
gtd tasks list -a                 # Include completed tasks

gtd tasks create "New task"                     # Create task
gtd tasks create "Subtask" -p <parentId>        # Create subtask
gtd tasks create "Task" -c @home @computer      # With contexts
gtd tasks create "Task" -t urgent important     # With tags

gtd tasks show <taskId>           # Show task details
gtd tasks complete <taskId>       # Mark completed
gtd tasks delete <taskId>         # Delete task

gtd tasks update <taskId> -t "New title"        # Update title
gtd tasks update <taskId> -s on_hold            # Change status
gtd tasks update <taskId> --add-context @phone  # Add context
```

#### Context Management

```bash
gtd contexts list                           # List all contexts
gtd contexts create @meeting "Meetings" -i 📅  # Create with icon
```

#### System Status

```bash
gtd status                  # Overview of GTD system
```

### AI Agent Integration

All commands support `--json` for structured output:

```bash
gtd inbox list --json
gtd tasks list --json
gtd status --json
```

JSON output always follows this structure:

```json
{
  "success": true,
  "data": [...],
  "message": "Optional human-readable message"
}
```

Or on error:

```json
{
  "success": false,
  "error": "Error description"
}
```

### Exit Codes

| Code | Meaning |
|------|---------|
| 0 | Success |
| 1 | General error |
| 2 | Resource not found |

## Examples

### Processing Inbox Items

```bash
# List inbox items
gtd inbox list

# Move item from inbox to a project
gtd tasks update <taskId> -p <projectId>

# Or convert to a standalone task
gtd tasks update <taskId> -p ""  # Clear parent
```

### Creating a Project with Subtasks

```bash
# Create project
gtd tasks create "Launch website" -c @computer

# Note the ID from output, then add subtasks
gtd tasks create "Design homepage" -p <projectId> -c @computer
gtd tasks create "Write content" -p <projectId> -c @computer
gtd tasks create "Deploy to server" -p <projectId> -c @computer
```

### Weekly Review Script

```bash
#!/bin/bash
# weekly-review.sh

echo "=== GTD Weekly Review ==="
echo ""
echo "Inbox items to process:"
gtd inbox list
echo ""
echo "Active projects:"
gtd tasks list --projects
echo ""
echo "All actionable items:"
gtd tasks list --actions
```

## Development

```bash
npm run build       # Compile TypeScript
npm run dev         # Watch mode
npm run clean       # Remove dist/
```

## Architecture

```
cli/
├── src/
│   ├── index.ts              # Entry point with commander
│   ├── commands/             # Command implementations
│   │   ├── inbox.ts
│   │   ├── tasks.ts
│   │   ├── contexts.ts
│   │   ├── status.ts
│   │   └── init.ts
│   ├── storage/              # Database operations
│   │   ├── NodeStorageBackend.ts  # File system I/O
│   │   └── GTDDatabase.ts         # CRUD operations
│   ├── types/
│   │   └── gtd.ts            # Domain types
│   └── utils/
│       ├── db-discovery.ts   # Database auto-discovery
│       └── output.ts         # Formatting (human + JSON)
└── dist/                     # Compiled output
```
