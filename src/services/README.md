# Services Layer Architecture

This directory contains the business logic and data access layer for the GTD application.

## Architecture Overview

The services layer follows the **Repository Pattern** with clear separation between:

1. **Domain Models** (`src/types/gtd.ts`) - Pure data structures
2. **Repository Interface** (`IGTDRepository.ts`) - Contract for data operations
3. **Repository Implementation** (`GTDRepository.ts`) - JSONL-based implementation
4. **Storage Backend** (`storage/`) - Platform-specific storage (localStorage, file system)

```
┌─────────────────────────────────────────────────────────────┐
│                      Frontend Layer                          │
│              (React UI, CLI, API Server, etc.)              │
└─────────────────────────┬───────────────────────────────────┘
                          │
                          ▼
┌─────────────────────────────────────────────────────────────┐
│                   IGTDRepository (Interface)                 │
│         - createTask()   - getAllTasks()                    │
│         - updateTask()   - getInboxItems()                  │
│         - deleteTask()   - createContext()                  │
│         - etc.                                              │
└─────────────────────────┬───────────────────────────────────┘
                          │
                          ▼
┌─────────────────────────────────────────────────────────────┐
│              GTDRepository (Implementation)                  │
│         - JSONL serialization/deserialization               │
│         - In-memory caching                                 │
│         - Append-only writes                                │
│         - Compaction logic                                  │
└─────────────────────────┬───────────────────────────────────┘
                          │
                          ▼
┌─────────────────────────────────────────────────────────────┐
│              IStorageBackend (Interface)                     │
│         - read()   - write()   - getSize()                  │
└─────────────────────────┬───────────────────────────────────┘
                          │
              ┌───────────┴───────────┐
              ▼                       ▼
    ┌──────────────────┐    ┌──────────────────┐
    │ WebStorageBackend│    │NativeStorageBackend│
    │  (localStorage)  │    │  (file system)   │
    └──────────────────┘    └──────────────────┘
```

## Files

### Core Repository

- **IGTDRepository.ts** - Repository interface defining all CRUD operations
- **GTDRepository.ts** - Default implementation using JSONL storage
- **jsonlStorage.ts** - Legacy facade (deprecated, use GTDRepository directly)

### Storage Backends

- **storage/IStorageBackend.ts** - Storage interface
- **storage/WebStorageBackend.ts** - Web browser implementation
- **storage/NativeStorageBackend.ts** - iOS/Android implementation
- **storage/StorageBackendFactory.ts** - Factory for platform detection

## Usage Examples

### React Native Frontend (Current)

```typescript
// Using the legacy facade (for backward compatibility)
import { addToInbox, getInboxItems } from './services/jsonlStorage';

const task = await addToInbox('Buy groceries');
const items = await getInboxItems();
```

### Recommended: Using Repository Directly

```typescript
import { GTDRepository } from './services/GTDRepository';

// Create repository instance
const repo = new GTDRepository();
await repo.initialize();

// Add to inbox
const task = await repo.addToInbox('Buy groceries');

// Get all inbox items
const items = await repo.getInboxItems();

// Create a task with options
const project = await repo.createTask('Learn TypeScript', {
  contexts: ['@computer'],
  tags: ['learning'],
  status: TaskStatus.ACTIVE,
});

// Update a task
project.status = TaskStatus.COMPLETED;
await repo.updateTask(project);

// Get all tasks
const allTasks = await repo.getAllTasks();
```

### CLI Frontend Example

```typescript
import { GTDRepository } from './services/GTDRepository';
import { TaskStatus } from './types/gtd';

class GTDCli {
  private repo: GTDRepository;

  constructor() {
    this.repo = new GTDRepository();
  }

  async init() {
    await this.repo.initialize();
    console.log(`Database: ${this.repo.getStorageLocation()}`);
  }

  async addTask(title: string) {
    const task = await this.repo.addToInbox(title);
    console.log(`Added: ${task.title} [${task.id}]`);
  }

  async listInbox() {
    const items = await this.repo.getInboxItems();
    console.log(`\nInbox (${items.length} items):`);
    items.forEach(item => {
      console.log(`  - ${item.title}`);
    });
  }
}

// Usage
const cli = new GTDCli();
await cli.init();
await cli.addTask('Write documentation');
await cli.listInbox();
```

### API Server Frontend Example

```typescript
import express from 'express';
import { GTDRepository } from './services/GTDRepository';

const app = express();
const repo = new GTDRepository();

await repo.initialize();

app.get('/api/tasks', async (req, res) => {
  const tasks = await repo.getAllTasks();
  res.json(tasks);
});

app.post('/api/tasks', async (req, res) => {
  const { title, ...options } = req.body;
  const task = await repo.createTask(title, options);
  res.json(task);
});

app.get('/api/inbox', async (req, res) => {
  const items = await repo.getInboxItems();
  res.json(items);
});

app.listen(3000);
```

### Testing with Mock Repository

```typescript
import { IGTDRepository } from './services/IGTDRepository';
import { GTDTask } from './types/gtd';

class MockGTDRepository implements IGTDRepository {
  private tasks: Map<string, GTDTask> = new Map();

  async initialize() {}
  getStorageLocation() { return 'mock://memory'; }

  async getAllTasks() {
    return Array.from(this.tasks.values());
  }

  async createTask(title: string, options?) {
    const task = { id: 'mock-' + Date.now(), title, ...options };
    this.tasks.set(task.id, task);
    return task;
  }

  // ... implement other methods
}

// Use in tests
const mockRepo = new MockGTDRepository();
```

## Benefits of This Architecture

1. **Multiple Frontends** - React Native, CLI, API server can all use the same repository
2. **Easy Testing** - Mock the IGTDRepository interface for unit tests
3. **Platform Agnostic** - Storage backend is abstracted away
4. **Type Safe** - Full TypeScript support with strict typing
5. **Single Responsibility** - Each layer has one job
6. **Dependency Injection** - Repository can accept custom storage backends

## Migration Path

**Current Code** (using legacy facade):
```typescript
import { addToInbox } from './services/jsonlStorage';
```

**New Code** (using repository):
```typescript
import { GTDRepository } from './services/GTDRepository';
const repo = new GTDRepository();
await repo.initialize();
await repo.addToInbox('...');
```

The legacy facade will continue to work, but new code should use the repository directly.

## Design Patterns Used

- **Repository Pattern** - Abstraction over data access
- **Dependency Injection** - Storage backend injected into repository
- **Factory Pattern** - StorageBackendFactory creates platform-specific backends
- **Strategy Pattern** - Different storage strategies for web/native
- **Singleton Pattern** - Single repository instance in legacy facade
- **Facade Pattern** - jsonlStorage.ts provides simplified interface
