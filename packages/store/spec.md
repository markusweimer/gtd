# @gtd/store Package Specification

## Overview

A local-first, sync-enabled data store for GTD applications using Conflict-free Replicated Data Types (CRDTs). Provides offline-first operation with eventual consistency across multiple devices through pluggable sync providers (file-based, WebSocket server, or no-op).

## Package Information

- **Name**: `@gtd/store`
- **Version**: 1.0.0
- **Type**: ESM module
- **Main**: `./dist/index.js`
- **Types**: `./dist/index.d.ts`
- **Keywords**: gtd, crdt, sync, local-first

## Technology Stack

- **Language**: TypeScript 5.9 (strict mode)
- **Dependencies**:
  - `@gtd/shared` - GTD type definitions
  - `chokidar` 4.0 - File watching for file-based sync
- **Testing**: Vitest 4.0
- **Build**: TypeScript compiler (tsc)

## Architecture

```
packages/store/
├── src/
│   ├── GTDStore.ts           # Main store API
│   ├── GTDStore.test.ts      # Store integration tests
│   ├── index.ts              # Package exports
│   ├── crdt/                 # CRDT implementation
│   │   ├── types.ts          # Vector clocks, entry merging
│   │   ├── types.test.ts     # CRDT algorithm tests
│   │   └── index.ts          # CRDT exports
│   ├── storage/              # Storage backends
│   │   ├── IStorage.ts       # Storage interface
│   │   ├── FileStorage.ts    # JSONL file storage
│   │   ├── FileStorage.test.ts
│   │   └── index.ts
│   └── sync/                 # Sync providers
│       ├── ISyncProvider.ts  # Sync interface
│       ├── NoOpSync.ts       # Local-only (no sync)
│       ├── FileSync.ts       # File-based sync (Dropbox/iCloud)
│       ├── WebSocketSync.ts  # Server sync via WebSocket
│       └── index.ts
├── dist/                     # Compiled output
└── package.json
```

## Core Concepts

### Local-First Architecture

The store is designed for offline-first operation:
1. **Immediate writes** - All operations complete locally without waiting for network
2. **Eventual consistency** - Changes propagate to other devices when online
3. **Conflict resolution** - Automatic merge using CRDT algorithms
4. **Offline resilience** - Full functionality without connectivity

### CRDT (Conflict-free Replicated Data Type)

Uses **Last-Writer-Wins (LWW)** strategy with vector clocks for conflict resolution.

#### Vector Clocks

Track causal ordering across devices:
```typescript
type VectorClock = Record<string, number>;

// Example: Three devices making changes
{
  "device-a": 5,  // Device A has made 5 changes
  "device-b": 3,  // Device B has made 3 changes
  "device-c": 2   // Device C has made 2 changes
}
```

**Clock Operations**:
- `createClock(deviceId)` - Initialize clock: `{ [deviceId]: 1 }`
- `incrementClock(clock, deviceId)` - Bump device counter
- `mergeClocks(a, b)` - Take max of each device counter
- `compareClocks(a, b)` - Determine causal relationship

**Clock Comparison Results**:
- `'before'` - Clock A happened before B (causally)
- `'after'` - Clock A happened after B
- `'concurrent'` - A and B are concurrent (conflict)
- `'equal'` - Same state

#### CRDT Entry Structure

Every entity (task, context, view) is wrapped in a CRDT entry:

```typescript
interface CRDTEntry<T> {
  id: string;              // Entity ID
  type: EntityType;        // 'task' | 'context' | 'view'
  value: T;                // The actual entity (GTDTask, etc.)
  clock: VectorClock;      // Causal ordering
  modified: number;        // Unix timestamp
  device: string;          // Device that made this change
  deleted: boolean;        // Tombstone flag
}
```

**Example**:
```typescript
{
  id: "task-123",
  type: "task",
  value: {
    id: "task-123",
    title: "Buy milk",
    status: "active",
    contexts: ["@errands"],
    // ... other GTDTask fields
  },
  clock: { "device-a": 3, "device-b": 1 },
  modified: 1704636000000,
  device: "device-a",
  deleted: false
}
```

#### Conflict Resolution

When two devices edit the same entity concurrently:

```typescript
function mergeEntries<T>(
  local: CRDTEntry<T>,
  remote: CRDTEntry<T>
): CRDTEntry<T> {
  const comparison = compareClocks(local.clock, remote.clock);

  switch (comparison) {
    case 'after':
      return local;  // Local is newer
    case 'before':
      return remote; // Remote is newer
    case 'equal':
      return local;  // Same state
    case 'concurrent':
      // Conflict! Use Last-Writer-Wins
      const winner =
        local.modified > remote.modified ? local :
        remote.modified > local.modified ? remote :
        local.device > remote.device ? local : remote;

      return {
        ...winner,
        clock: mergeClocks(local.clock, remote.clock),
      };
  }
}
```

**Conflict Resolution Strategy**:
1. Vector clocks determine if concurrent
2. If concurrent, use timestamp (Last-Writer-Wins)
3. If timestamps equal, use device ID (deterministic tiebreaker)
4. Always merge clocks to maintain causal history

#### Tombstones

Deletions are marked, not removed:
```typescript
{
  id: "task-123",
  type: "task",
  value: { /* original value preserved */ },
  deleted: true,  // Tombstone flag
  clock: { "device-a": 5 },
  modified: 1704640000000,
  device: "device-a"
}
```

Benefits:
- Deletions propagate correctly
- Prevents resurrection of deleted items
- Supports "undo delete" scenarios

## GTDStore API

The main store class providing high-level GTD operations.

### Initialization

```typescript
interface GTDStoreOptions {
  storage: IStorage;
  sync?: ISyncProvider | undefined;
}

const store = new GTDStore({
  storage: new FileStorage('/path/to/data'),
  sync: new WebSocketSync({ url: 'ws://sync.example.com' })
});

await store.initialize();
```

### Task Operations

#### Create Task
```typescript
interface CreateTaskOptions {
  description?: string;
  parentId?: TaskId;
  contexts?: ContextId[];
  tags?: string[];
  status?: TaskStatus;
}

const task = await store.createTask("Buy milk", {
  parentId: INBOX_PARENT_ID,
  contexts: ["@errands"],
  tags: ["shopping"]
});
```

#### Query Tasks
```typescript
// Get all tasks
const allTasks = await store.getTasks();

// Get inbox items
const inbox = await store.getInboxItems();

// Query with filter
const computerTasks = await store.queryTasks({
  status: [TaskStatus.ACTIVE],
  contexts: ["@computer"]
});

// Get projects (tasks with children)
const projects = await store.queryTasks({
  status: [TaskStatus.ACTIVE],
  hasChildren: true
});
```

#### Update Task
```typescript
await store.updateTask("task-123", {
  title: "Buy groceries",
  contexts: ["@errands", "@saturday"]
});
```

#### Complete / Delete
```typescript
await store.completeTask("task-123");
await store.deleteTask("task-456");
```

### Context Operations

```typescript
// Create context
const context = await store.createContext("@meeting", "Meetings", "📅");

// Get all contexts
const contexts = await store.getContexts();

// Update context
await store.updateContext("@meeting", {
  name: "Team Meetings",
  icon: "👥"
});

// Delete context
await store.deleteContext("@meeting");
```

### View Operations

```typescript
// Create custom view
const view = await store.createView({
  name: "Urgent",
  filter: {
    status: [TaskStatus.ACTIVE],
    tags: ["urgent"]
  },
  icon: "🔥",
  order: 10
});

// Get all views (includes defaults)
const views = await store.getViews();

// Update view
await store.updateView("view-123", {
  name: "Super Urgent",
  filter: { ...existingFilter }
});

// Delete view
await store.deleteView("view-123");
```

### Subscriptions

Real-time updates when data changes:

```typescript
// Subscribe to task changes
const unsubscribe = store.onTasksChange((tasks) => {
  console.log('Tasks updated:', tasks);
});

// Subscribe to context changes
store.onContextsChange((contexts) => {
  console.log('Contexts updated:', contexts);
});

// Subscribe to view changes
store.onViewsChange((views) => {
  console.log('Views updated:', views);
});

// Unsubscribe when done
unsubscribe();
```

### Shutdown

```typescript
await store.shutdown();
```

## Storage Backends

### IStorage Interface

```typescript
interface IStorage {
  getDeviceId(): string;
  get<T>(type: EntityType, id: string): Promise<CRDTEntry<T> | null>;
  getAll<T>(type: EntityType): Promise<CRDTEntry<T>[]>;
  getAllIncludingDeleted<T>(type: EntityType): Promise<CRDTEntry<T>[]>;
  put<T>(entry: CRDTEntry<T>): Promise<void>;
  getChangesSince(timestamp: number): Promise<CRDTEntry<unknown>[]>;
  applyChanges(changes: CRDTEntry<unknown>[]): Promise<void>;
  getLastSyncTime(): Promise<number>;
  setLastSyncTime(timestamp: number): Promise<void>;
  initialize(): Promise<void>;
  getLocation(): string;
}
```

### FileStorage Implementation

Stores data in JSONL (JSON Lines) format for human readability and crash safety.

**File Structure**:
```
/data/directory/
├── gtd.jsonl           # Main database (append-only)
├── .gtd-device-id      # Device identifier
└── .gtd-sync-state     # Last sync timestamp
```

**JSONL Format**:
```jsonl
{"id":"task-1","type":"task","value":{...},"clock":{...},"modified":1704636000000,"device":"device-a","deleted":false}
{"id":"ctx-1","type":"context","value":{...},"clock":{...},"modified":1704636100000,"device":"device-a","deleted":false}
{"id":"task-1","type":"task","value":{...},"clock":{...},"modified":1704636200000,"device":"device-b","deleted":false}
```

**Key Features**:
- **Append-only writes** - Atomic, crash-safe
- **In-memory index** - Fast reads via Map<id, entry>
- **CRDT merge on load** - Deduplicates and resolves conflicts
- **Compaction** - Removes old versions (keeps latest + tombstones)
- **Human-readable** - Standard JSONL format

**Operations**:
```typescript
const storage = new FileStorage('/path/to/data');
await storage.initialize();  // Creates directory, loads index

// Get single entry
const entry = await storage.get<GTDTask>('task', 'task-123');

// Get all tasks
const tasks = await storage.getAll<GTDTask>('task');

// Put entry (merges with existing via CRDT)
await storage.put(entry);

// Sync operations
const changes = await storage.getChangesSince(lastSyncTime);
await storage.applyChanges(remoteChanges);
```

**Compaction Strategy**:
- Triggered when file exceeds threshold (e.g., 10MB)
- Writes deduplicated entries to new file
- Atomically replaces old file
- Removes intermediate versions (keeps only latest)
- Preserves tombstones for sync

## Sync Providers

### ISyncProvider Interface

```typescript
interface ISyncProvider {
  readonly mode: 'none' | 'file' | 'server' | 'websocket';

  start(): Promise<void>;
  stop(): Promise<void>;

  pushChanges(changes: CRDTEntry<unknown>[]): Promise<void>;
  pullChanges(since: number): Promise<CRDTEntry<unknown>[]>;

  getState(): SyncState;
  onStateChange(callback: SyncStateCallback): () => void;
  onChanges(callback: ChangesCallback): () => void;
}
```

### NoOpSync

Local-only mode (no synchronization).

```typescript
const store = new GTDStore({
  storage: new FileStorage('/path/to/data'),
  sync: new NoOpSync()
});
```

**Behavior**:
- `pushChanges()` - No-op
- `pullChanges()` - Returns empty array
- `getState()` - Always returns `{ mode: 'none', status: 'idle' }`

**Use Cases**:
- Single-device usage
- Testing
- Offline-only scenarios

### FileSync

File-based synchronization using file watchers (for Dropbox, iCloud, Syncthing, etc.).

```typescript
interface FileSyncOptions {
  watchPath: string;      // Directory to watch
  pollInterval?: number;  // Fallback polling interval (ms)
}

const store = new GTDStore({
  storage: new FileStorage('/local/data'),
  sync: new FileSync({
    watchPath: '/Dropbox/gtd/sync',
    pollInterval: 5000
  })
});
```

**How It Works**:
1. Watches a shared directory for changes
2. When local changes occur, writes to `<deviceId>.jsonl`
3. When remote files change, reads and merges entries
4. Uses chokidar for file system watching
5. Fallback polling for unreliable file systems

**File Structure**:
```
/Dropbox/gtd/sync/
├── device-a-1704636000.jsonl    # Changes from device A
├── device-b-1704640000.jsonl    # Changes from device B
└── device-c-1704644000.jsonl    # Changes from device C
```

**Conflict Resolution**:
- CRDT merge handles concurrent edits
- No "merge conflicts" - automatic resolution
- Last-Writer-Wins for true conflicts

**Limitations**:
- Not real-time (depends on file sync speed)
- Requires shared file system
- Can create many small files (consider cleanup)

### WebSocketSync

Real-time synchronization via WebSocket server.

```typescript
interface WebSocketSyncOptions {
  url: string;              // WebSocket server URL
  roomId: string;           // Sync room identifier
  authToken?: string;       // Optional authentication
  reconnectDelay?: number;  // Reconnect delay (ms)
}

const store = new GTDStore({
  storage: new FileStorage('/local/data'),
  sync: new WebSocketSync({
    url: 'ws://sync.example.com/sync',
    roomId: 'user-gtd-data',
    authToken: process.env.SYNC_TOKEN
  })
});
```

**Protocol**: See @gtd/sync-server spec for details.

**Features**:
- Real-time push/pull
- Automatic reconnection
- Room-based isolation
- Optional authentication
- Ping/pong keepalive

**Message Flow**:
```
Client                          Server
  |                               |
  |---[join: roomId]----------->  | Join room
  |<--[joined: deviceCount]-----|  |
  |                               |
  |---[push: entries]----------->  | Push local changes
  |                               |---[broadcast to room]-->
  |<--[changes: entries]---------|  | Receive remote changes
  |                               |
  |---[pull: since]------------->  | Request catch-up
  |<--[changes: entries]---------|  | Get missed changes
  |                               |
```

**State Management**:
```typescript
interface SyncState {
  mode: 'websocket';
  status: 'idle' | 'syncing' | 'synced' | 'error';
  lastSync: number | null;
  error?: string;
}
```

**Reconnection**:
- Exponential backoff: 1s, 2s, 4s, 8s, ... up to 30s
- Automatic catch-up on reconnect (pull since last sync)
- Persistent queue for pending pushes

## Data Flow

### Write Operation
```
User Action
   ↓
GTDStore.createTask()
   ↓
createEntry() → CRDTEntry
   ↓
storage.put(entry)  ← CRDT merge if exists
   ↓
Append to gtd.jsonl
   ↓
Update in-memory index
   ↓
Notify subscribers
   ↓
syncProvider.pushChanges([entry])
   ↓
Broadcast to other devices
```

### Sync Operation
```
Remote Device                This Device
      |                          |
   Changes                       |
      |                          |
      |--[WebSocket/File]------->|
      |                          |
      |                    Receive changes
      |                          |
      |                    storage.applyChanges()
      |                          ↓
      |                    For each entry:
      |                      - Load existing
      |                      - mergeEntries()
      |                      - Update index
      |                      - Append to file
      |                          ↓
      |                    Notify subscribers
      |                          ↓
      |                    UI updates
```

## Testing

Comprehensive test suite covering:

### CRDT Tests (`crdt/types.test.ts`)
- Vector clock operations
- Clock comparison (before/after/concurrent/equal)
- Clock merging
- Entry creation/update/deletion
- Conflict resolution scenarios
- Deterministic tiebreaking

### Storage Tests (`storage/FileStorage.test.ts`)
- JSONL read/write
- In-memory index building
- CRDT merge on load
- Compaction logic
- Device ID persistence
- Sync timestamp tracking

### Integration Tests (`GTDStore.test.ts`)
- Task CRUD operations
- Context management
- View management
- Query filtering
- Subscription notifications
- Multi-device scenarios

## Performance Considerations

### In-Memory Index
- All entries loaded into `Map<id, CRDTEntry>` on startup
- O(1) lookups by ID
- Trade-off: Memory usage for speed
- Suitable for thousands of tasks (GTD typical usage)

### Lazy Sync
- Sync doesn't block user operations
- Changes queued and pushed asynchronously
- Pull happens on startup and periodically

### Compaction
- Triggered by file size threshold
- Runs in background
- Atomic replacement (no downtime)

### Subscription Efficiency
- Subscribers notified in batch after sync
- Debouncing prevents notification spam
- Only changed entity types trigger callbacks

## Security & Privacy

### Device IDs
- Randomly generated on first run
- Stored in `.gtd-device-id`
- Used for CRDT conflict resolution
- Not personally identifiable

### Data Encryption
- Storage layer is plaintext (for simplicity)
- Sync providers can add encryption:
  - File sync: Rely on OS encryption (FileVault, BitLocker)
  - WebSocket: TLS transport encryption
  - End-to-end: Could encrypt `CRDTEntry.value` (future)

### Authentication
- WebSocketSync supports optional auth tokens
- FileSync relies on file system permissions
- No built-in user management (application responsibility)

## Usage Examples

### Local-Only Store
```typescript
import { GTDStore, FileStorage, NoOpSync } from '@gtd/store';

const store = new GTDStore({
  storage: new FileStorage(process.env.HOME + '/.gtd'),
  sync: new NoOpSync()
});

await store.initialize();
const task = await store.createTask("Buy milk");
```

### Dropbox Sync
```typescript
import { GTDStore, FileStorage, FileSync } from '@gtd/store';

const store = new GTDStore({
  storage: new FileStorage(process.env.HOME + '/.gtd'),
  sync: new FileSync({
    watchPath: process.env.HOME + '/Dropbox/GTD/sync'
  })
});

await store.initialize();
```

### Server Sync
```typescript
import { GTDStore, FileStorage, WebSocketSync } from '@gtd/store';

const store = new GTDStore({
  storage: new FileStorage(process.env.HOME + '/.gtd'),
  sync: new WebSocketSync({
    url: 'wss://sync.gtd.app/sync',
    roomId: userId,
    authToken: sessionToken
  })
});

await store.initialize();

// Subscribe to sync state
store.onSyncStateChange((state) => {
  console.log(`Sync: ${state.status}`);
});
```

## Design Principles

1. **Offline First**: Full functionality without network
2. **Eventual Consistency**: Changes propagate when online
3. **Automatic Conflict Resolution**: No "merge conflicts" presented to user
4. **Pluggable Sync**: Easy to add new sync mechanisms
5. **Human-Readable Storage**: JSONL for debugging and portability
6. **Type Safety**: Comprehensive TypeScript types
7. **Minimal Dependencies**: Only essential packages

## Future Enhancements

- IndexedDB storage backend for web apps
- SQLite storage for better scalability
- Encryption layer for value fields
- Compression for network efficiency
- Partial sync (delta encoding)
- Conflict detection UI (optional user resolution)
- Multi-room support for team collaboration
- Backup/restore utilities
