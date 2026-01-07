# @gtd/shared Package Specification

## Overview

A platform-agnostic TypeScript package containing shared type definitions and helper functions for the GTD (Getting Things Done) task management system. This package serves as the foundation for both the mobile app and CLI, ensuring type consistency across all implementations.

## Package Information

- **Name**: `@gtd/shared`
- **Version**: 1.0.0
- **Type**: ESM module
- **Main**: `./dist/index.js`
- **Types**: `./dist/index.d.ts`

## Technology Stack

- **Language**: TypeScript 5.9 (strict mode)
- **Testing**: Vitest 4.0
- **Build**: TypeScript compiler (tsc)
- **No Runtime Dependencies**: Pure TypeScript definitions and utilities

## Architecture

```
packages/shared/
├── src/
│   ├── index.ts              # Main export barrel
│   └── types/
│       ├── index.ts          # GTD domain types and helpers
│       └── index.test.ts     # Type helper tests
├── dist/                     # Compiled output (published)
├── package.json
└── tsconfig.json
```

## Type Definitions

### Core Domain Types

#### TaskId, ContextId, ViewId
```typescript
export type TaskId = string;
export type ContextId = string;
export type ViewId = string;
```

Simple string aliases for type safety and documentation.

#### TaskStatus Enum
```typescript
export enum TaskStatus {
  ACTIVE = 'active',
  COMPLETED = 'completed',
  ON_HOLD = 'on_hold',
  CANCELLED = 'cancelled',
}
```

Represents the lifecycle state of a task. Maps to GTD methodology:
- `ACTIVE` - Current work
- `COMPLETED` - Done
- `ON_HOLD` - Waiting for external dependency
- `CANCELLED` - Abandoned

#### GTDContext Interface
```typescript
export interface GTDContext {
  id: ContextId;              // e.g., "@home", "@computer"
  name: string;               // Display name: "Home", "Computer"
  icon?: string | undefined;  // Optional emoji: "🏠", "💻"
}
```

Represents a GTD context - a location, tool, or situation where tasks can be done.

**Examples**:
```typescript
{ id: "@home", name: "Home", icon: "🏠" }
{ id: "@computer", name: "Computer", icon: "💻" }
{ id: "@errands", name: "Errands", icon: "🚗" }
{ id: "@anywhere", name: "Anywhere", icon: "🌍" }
```

#### GTDTask Interface
```typescript
export interface GTDTask {
  id: TaskId;
  title: string;
  description?: string | undefined;
  parentId?: TaskId | undefined;
  contexts: ContextId[];
  tags?: string[] | undefined;
  status: TaskStatus;
}
```

The core hierarchical unit of work. Key design decisions:

**Hierarchical Structure**:
- `parentId = undefined` → Top-level task
- `parentId = "__INBOX__"` → Inbox item
- `parentId = <task-id>` → Subtask of another task

**Multiple Contexts**: A task can have multiple contexts, e.g., `["@home", "@phone"]` for "Call plumber".

**Tags vs Contexts**:
- Contexts = where/how to do it (GTD methodology)
- Tags = arbitrary categorization (user-defined)

**Examples**:
```typescript
// Inbox item
{
  id: "task-1",
  title: "Buy milk",
  parentId: "__INBOX__",
  contexts: [],
  status: TaskStatus.ACTIVE
}

// Project with subtasks
{
  id: "project-1",
  title: "Launch website",
  contexts: ["@computer"],
  status: TaskStatus.ACTIVE
}

// Actionable subtask
{
  id: "task-2",
  title: "Design homepage",
  parentId: "project-1",
  contexts: ["@computer"],
  tags: ["design", "urgent"],
  status: TaskStatus.ACTIVE
}
```

#### TaskFilter Interface
```typescript
export interface TaskFilter {
  status?: TaskStatus[] | undefined;
  contexts?: ContextId[] | undefined;
  hasChildren?: boolean | undefined;
  tags?: string[] | undefined;
}
```

Used for querying and filtering tasks. All fields are optional (AND logic).

**Filter Semantics**:
- `status`: Task must match one of the statuses (OR)
- `contexts`: Task must have at least one matching context (OR)
- `tags`: Task must have at least one matching tag (OR)
- `hasChildren`:
  - `true` → Projects (tasks with subtasks)
  - `false` → Actions (leaf tasks)
  - `undefined` → Both

**Example Filters**:
```typescript
// All active tasks
{ status: [TaskStatus.ACTIVE] }

// Active projects
{ status: [TaskStatus.ACTIVE], hasChildren: true }

// Next actions at computer
{ status: [TaskStatus.ACTIVE], hasChildren: false, contexts: ["@computer"] }

// Tasks tagged urgent
{ tags: ["urgent"] }
```

#### GTDView Interface
```typescript
export interface GTDView {
  id: ViewId;
  name: string;
  filter: TaskFilter;
  icon?: string | undefined;
  order: number;
}
```

A saved filter configuration for custom task perspectives.

**Examples**:
```typescript
{
  id: "__VIEW_ALL__",
  name: "All",
  filter: { status: [TaskStatus.ACTIVE] },
  order: 0
}

{
  id: "__VIEW_PROJECTS__",
  name: "Projects",
  filter: { status: [TaskStatus.ACTIVE], hasChildren: true },
  order: 1
}

{
  id: "view-urgent",
  name: "Urgent",
  filter: { status: [TaskStatus.ACTIVE], tags: ["urgent"] },
  icon: "🔥",
  order: 10
}
```

## Constants

### INBOX_PARENT_ID
```typescript
export const INBOX_PARENT_ID: TaskId = '__INBOX__';
```

Special parent ID for inbox items. Tasks with this parent are awaiting GTD processing.

### Default View IDs
```typescript
export const DEFAULT_VIEW_ALL: ViewId = '__VIEW_ALL__';
export const DEFAULT_VIEW_PROJECTS: ViewId = '__VIEW_PROJECTS__';
export const DEFAULT_VIEW_ACTIONS: ViewId = '__VIEW_ACTIONS__';
```

System-provided views that cannot be deleted or modified.

### DEFAULT_VIEWS
```typescript
export const DEFAULT_VIEWS: GTDView[] = [
  {
    id: DEFAULT_VIEW_ALL,
    name: 'All',
    filter: { status: [TaskStatus.ACTIVE] },
    order: 0,
  },
  {
    id: DEFAULT_VIEW_PROJECTS,
    name: 'Projects',
    filter: { status: [TaskStatus.ACTIVE], hasChildren: true },
    order: 1,
  },
  {
    id: DEFAULT_VIEW_ACTIONS,
    name: 'Actions',
    filter: { status: [TaskStatus.ACTIVE], hasChildren: false },
    order: 2,
  },
];
```

Default views provided by the system.

## Helper Functions

### isInboxItem()
```typescript
export function isInboxItem(task: GTDTask): boolean
```

Check if a task is in the inbox (awaiting processing).

**Implementation**:
```typescript
return task.parentId === INBOX_PARENT_ID;
```

### isProject()
```typescript
export function isProject(
  task: GTDTask,
  allTasks: Map<TaskId, GTDTask>
): boolean
```

Check if a task is a project (has children). Requires the full task map to check for children.

**Implementation**:
```typescript
for (const t of allTasks.values()) {
  if (t.parentId === task.id) {
    return true;
  }
}
return false;
```

### isActionable()
```typescript
export function isActionable(
  task: GTDTask,
  allTasks: Map<TaskId, GTDTask>
): boolean
```

Check if a task is actionable (active leaf task, i.e., not a project).

**Implementation**:
```typescript
return !isProject(task, allTasks) && task.status === TaskStatus.ACTIVE;
```

### isNextAction()
```typescript
export function isNextAction(
  task: GTDTask,
  allTasks: Map<TaskId, GTDTask>
): boolean
```

Check if a task is a next action (actionable with at least one context assigned).

**Implementation**:
```typescript
return isActionable(task, allTasks) && task.contexts.length > 0;
```

### getChildIds()
```typescript
export function getChildIds(
  task: GTDTask,
  allTasks: Map<TaskId, GTDTask>
): TaskId[]
```

Get direct children of a task.

**Returns**: Array of task IDs that have this task as their parent.

### getAncestorIds()
```typescript
export function getAncestorIds(
  task: GTDTask,
  allTasks: Map<TaskId, GTDTask>
): TaskId[]
```

Get all ancestor IDs (parent, grandparent, etc.) in order from immediate parent to root.

**Circular Reference Protection**: Detects and breaks circular parent chains.

**Example**:
```typescript
// Given: A → B → C → D
getAncestorIds(D) // Returns: [C, B, A]
```

### getDescendantIds()
```typescript
export function getDescendantIds(
  task: GTDTask,
  allTasks: Map<TaskId, GTDTask>
): TaskId[]
```

Get all descendant IDs (children, grandchildren, etc.) recursively.

**Example**:
```typescript
// Given: A → B → C
//           → D
getDescendantIds(A) // Returns: [B, C, D]
```

### taskMatchesFilter()
```typescript
export function taskMatchesFilter(
  task: GTDTask,
  filter: TaskFilter,
  allTasks: Map<TaskId, GTDTask>
): boolean
```

Check if a task matches a filter. Used for implementing views and queries.

**Filter Logic**:
- All filter fields are combined with AND
- Arrays within each field use OR semantics
- Empty/undefined fields are ignored

**Algorithm**:
1. Check status (must match one of the allowed statuses)
2. Check contexts (must have at least one matching context)
3. Check tags (must have at least one matching tag)
4. Check hasChildren (must match project/action requirement)

## Package Exports

### Main Export (`index.ts`)
```typescript
export * from './types/index.js';
```

Re-exports all types and utilities.

### Dual Export Path
```json
{
  "exports": {
    ".": {
      "types": "./dist/index.d.ts",
      "import": "./dist/index.js"
    },
    "./types": {
      "types": "./dist/types/index.d.ts",
      "import": "./dist/types/index.js"
    }
  }
}
```

Allows both:
```typescript
import { GTDTask } from '@gtd/shared';
import { GTDTask } from '@gtd/shared/types';
```

## Testing

### Test Coverage

Comprehensive tests for all helper functions:
- `isInboxItem()` - Inbox detection
- `isProject()` - Parent detection
- `isActionable()` - Leaf + active check
- `isNextAction()` - Context requirement
- `getChildIds()` - Direct children
- `getAncestorIds()` - Circular reference handling
- `getDescendantIds()` - Recursive traversal
- `taskMatchesFilter()` - All filter combinations

### Test Framework
- Vitest 4.0
- No mocks needed (pure functions)
- Fast execution (<100ms)

## Usage Examples

### In Mobile App
```typescript
import {
  type GTDTask,
  type GTDContext,
  TaskStatus,
  isProject,
  taskMatchesFilter
} from '@gtd/shared';

const tasks = new Map<string, GTDTask>();
const task = tasks.get('task-1')!;

if (isProject(task, tasks)) {
  console.log('This is a project');
}

const activeActions = Array.from(tasks.values()).filter(t =>
  taskMatchesFilter(t, { status: [TaskStatus.ACTIVE], hasChildren: false }, tasks)
);
```

### In CLI
```typescript
import {
  type GTDTask,
  INBOX_PARENT_ID,
  isInboxItem
} from '@gtd/shared';

const inboxItems = allTasks.filter(isInboxItem);
console.log(`You have ${inboxItems.length} items to process`);
```

### In @gtd/store
```typescript
import {
  type GTDTask,
  type TaskFilter,
  TaskStatus,
  taskMatchesFilter
} from '@gtd/shared';

class GTDStore {
  async queryTasks(filter: TaskFilter): Promise<GTDTask[]> {
    const allTasks = await this.getAllTasksMap();
    return Array.from(allTasks.values()).filter(t =>
      taskMatchesFilter(t, filter, allTasks)
    );
  }
}
```

## Design Principles

1. **Zero Dependencies**: Pure TypeScript with no runtime dependencies
2. **Platform Agnostic**: Works in Node.js, React Native, and browsers
3. **Immutable Helpers**: All functions are pure (no side effects)
4. **Type Safety**: Strict TypeScript with `exactOptionalPropertyTypes`
5. **GTD Methodology**: Types align with David Allen's GTD concepts
6. **Extensibility**: Easy to add new fields without breaking changes

## Build & Development

### Scripts
```bash
npm run build        # Compile TypeScript to dist/
npm run dev          # Watch mode
npm run clean        # Remove dist/
npm test             # Run tests
npm run test:run     # Run tests once (CI)
```

### Build Output
```
dist/
├── index.js
├── index.d.ts
└── types/
    ├── index.js
    └── index.d.ts
```

### TypeScript Configuration
- Target: ES2022
- Module: ESNext
- Strict mode enabled
- `exactOptionalPropertyTypes: true`
- Declaration files generated

## Version History

- **1.0.0** - Initial release with core GTD types and helpers
