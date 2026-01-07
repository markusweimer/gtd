# @gtd/sync-server Package Specification

## Overview

A WebSocket-based synchronization server for GTD applications. Enables real-time, multi-device sync using CRDT (Conflict-free Replicated Data Type) for automatic conflict resolution. Designed to be lightweight, stateless, and easily deployable via Docker.

## Package Information

- **Name**: `@gtd/sync-server`
- **Version**: 1.0.0
- **Type**: ESM module
- **Main**: `dist/index.js`
- **Keywords**: gtd, sync, websocket, crdt

## Technology Stack

- **Runtime**: Node.js 20+
- **Language**: TypeScript 5.9 (strict mode)
- **WebSocket**: ws 8.18
- **Dependencies**:
  - `@gtd/shared` - GTD type definitions
  - `ws` - WebSocket server implementation
- **DevDependencies**:
  - `tsx` - TypeScript execution for development
  - `vitest` - Testing framework
- **Deployment**: Docker + Docker Compose

## Architecture

```
packages/sync-server/
├── src/
│   ├── index.ts              # Entry point, HTTP + WS servers
│   ├── SyncServer.ts         # Main WebSocket server logic
│   ├── SyncServer.test.ts    # Server tests
│   ├── SyncRoom.ts           # Room management + CRDT merge
│   ├── SyncRoom.test.ts      # Room tests
│   └── protocol.ts           # WebSocket message types
├── dist/                     # Compiled output
├── package.json
└── tsconfig.json
```

## Core Concepts

### Room-Based Architecture

Clients connect to named "rooms" representing shared databases:

```
Server
├── Room: "user-123-gtd"
│   ├── Device A (WebSocket)
│   ├── Device B (WebSocket)
│   └── CRDT Entries (tasks, contexts, views)
├── Room: "user-456-gtd"
│   ├── Device C (WebSocket)
│   └── CRDT Entries
└── Room: "team-project"
    ├── Device D, E, F (WebSockets)
    └── CRDT Entries
```

**Room Isolation**:
- Each room has independent data
- Clients can only see/modify their room's data
- Rooms created on-demand (first join)
- Rooms cleaned up after idle timeout

### CRDT Conflict Resolution

Server implements **Last-Writer-Wins (LWW)** with vector clocks:

```typescript
function mergeEntries(local: CRDTEntry, remote: CRDTEntry): CRDTEntry {
  const comparison = compareClocks(local.clock, remote.clock);

  switch (comparison) {
    case 'after':
      return local;   // Local is newer
    case 'before':
      return remote;  // Remote is newer
    case 'equal':
      return local;   // Same state
    case 'concurrent':
      // Conflict: Use timestamp, then device ID
      const winner =
        remote.modified > local.modified ? remote :
        local.modified > remote.modified ? local :
        remote.device > local.device ? remote : local;

      return {
        ...winner,
        clock: mergeClocks(local.clock, remote.clock),
      };
  }
}
```

**Conflict Resolution Flow**:
1. Client A and B edit same task concurrently
2. Both push changes to server
3. Server merges using CRDT algorithm
4. Server broadcasts winner to all clients
5. All clients converge to same state

### Stateless Design

The server is intentionally stateless:
- No database (all data in memory per room)
- No persistence (clients are source of truth)
- Room state rebuilt from client pushes
- Easy horizontal scaling (future)

**Trade-offs**:
- ✅ Simple deployment
- ✅ No data loss (clients persist locally)
- ✅ Fast (no disk I/O)
- ❌ Rooms reset on server restart
- ❌ Late-joining clients must push full state

## WebSocket Protocol

### Connection

```
Client                              Server
  |                                   |
  |-----[WebSocket Upgrade]--------->|
  |<----[101 Switching Protocols]----|
  |                                   |
  Connected                           |
```

**Endpoint**: `ws://server:port/sync`

### Message Types

All messages are JSON-encoded.

#### Client → Server

##### Join Message
```typescript
{
  type: 'join',
  roomId: string,
  deviceId: string,
  token?: string     // Optional authentication
}
```

**Purpose**: Join a sync room.

**Response**: `JoinedMessage` or `ErrorMessage`

##### Leave Message
```typescript
{
  type: 'leave',
  roomId: string
}
```

**Purpose**: Leave a sync room (optional, connection close also works).

##### Push Message
```typescript
{
  type: 'push',
  roomId: string,
  entries: CRDTEntry[]
}
```

**Purpose**: Send local changes to the room.

**Server Action**:
1. Merge entries using CRDT algorithm
2. Broadcast merged entries to other clients in room

##### Pull Message
```typescript
{
  type: 'pull',
  roomId: string,
  since: number      // Unix timestamp
}
```

**Purpose**: Request all changes since a timestamp (catch-up).

**Response**: `ChangesMessage` with matching entries

##### Ping Message
```typescript
{
  type: 'ping'
}
```

**Purpose**: Keepalive check.

**Response**: `PongMessage`

#### Server → Client

##### Joined Message
```typescript
{
  type: 'joined',
  roomId: string,
  deviceCount: number
}
```

**Purpose**: Confirm successful room join.

##### Left Message
```typescript
{
  type: 'left',
  roomId: string
}
```

**Purpose**: Confirm room leave.

##### Changes Message
```typescript
{
  type: 'changes',
  roomId: string,
  entries: CRDTEntry[],
  fromDevice: string
}
```

**Purpose**: Deliver changes from another device (push) or respond to pull.

**Client Action**: Apply changes using local CRDT merge.

##### Error Message
```typescript
{
  type: 'error',
  code: string,
  message: string
}
```

**Error Codes**:
- `AUTH_FAILED` - Invalid authentication token
- `INVALID_MESSAGE` - Malformed JSON or missing fields
- `ROOM_NOT_FOUND` - Room doesn't exist (shouldn't happen)
- `INTERNAL_ERROR` - Server-side error

##### Pong Message
```typescript
{
  type: 'pong',
  timestamp: number
}
```

**Purpose**: Response to ping.

### Message Flow Examples

#### Initial Sync

```
Device A                      Server                    Device B
   |                             |                           |
   |--[join: room-1]------------>|                           |
   |<-[joined: deviceCount=1]----|                           |
   |                             |<--[join: room-1]----------|
   |                             |---[joined: deviceCount=2]->|
   |                             |                           |
   |--[push: entries A]--------->|                           |
   |                             |---[changes: entries A]--->|
   |                             |                           |
   |                             |<--[push: entries B]-------|
   |<--[changes: entries B]------|                           |
```

#### Concurrent Edit (Conflict)

```
Device A                      Server                    Device B
   |                             |                           |
   | Edit task-1                 |                 Edit task-1 |
   | (concurrent)                |                 (concurrent)|
   |                             |                           |
   |--[push: task-1 v1]--------->|                           |
   |                             |<--[push: task-1 v2]-------|
   |                             |                           |
   |                     [CRDT Merge: v2 wins]               |
   |                             |                           |
   |<--[changes: task-1 v2]------|                           |
   |                             |---[changes: task-1 v2]--->|
   |                             |                           |
   | Both devices converge to v2                             |
```

#### Reconnection / Catch-up

```
Device A                      Server
   |                             |
   | [Disconnected]              |
   |                             |
   | [Reconnected]               |
   |--[join: room-1]------------>|
   |<-[joined]-------------------|
   |                             |
   |--[pull: since=timestamp]--->|
   |<-[changes: missed entries]--|
   |                             |
   | Apply missed changes        |
```

## SyncServer Class

Main server implementation.

### Constructor

```typescript
interface SyncServerOptions {
  port: number;
  authToken?: string;
  roomIdleTimeoutMs?: number;  // Default: 1 hour
}

const server = new SyncServer({
  port: 8080,
  authToken: process.env.SYNC_AUTH_TOKEN,
  roomIdleTimeoutMs: 3600000
});
```

### Methods

#### start()
```typescript
async start(): Promise<void>
```

Start the WebSocket server.

**Actions**:
- Creates WebSocketServer on specified port
- Listens at path `/sync`
- Sets up connection handler
- Returns when ready to accept connections

#### stop()
```typescript
async stop(): Promise<void>
```

Gracefully shut down the server.

**Actions**:
- Clears room cleanup timers
- Closes all client connections
- Stops accepting new connections

#### getStats()
```typescript
getStats(): {
  rooms: number;
  totalClients: number;
  roomDetails: Array<{ roomId: string; clients: number }>;
}
```

Get server statistics (for monitoring).

### Internal Methods

#### handleConnection()

Called for each new WebSocket connection.

**Actions**:
- Initialize client state
- Set up message handlers
- Handle disconnection cleanup

#### handleMessage()

Route incoming messages to appropriate handlers.

#### handleJoin()

Process join requests:
1. Validate authentication (if enabled)
2. Get or create room
3. Add client to room
4. Cancel room cleanup timer (if exists)
5. Send `JoinedMessage`

#### handlePush()

Process push requests:
1. Get room
2. Apply changes (CRDT merge)
3. Broadcast merged entries to other clients

#### handlePull()

Process pull requests:
1. Get room
2. Filter entries by timestamp
3. Send `ChangesMessage`

#### scheduleRoomCleanup()

Schedule room deletion after idle timeout.

**Logic**:
- Started when last client leaves room
- Cancelled if new client joins before timeout
- Prevents memory leaks from abandoned rooms

## SyncRoom Class

Manages state for a single sync room.

### Constructor

```typescript
const room = new SyncRoom('user-123-gtd');
```

### Methods

#### join()
```typescript
join(ws: WebSocket, deviceId: string): number
```

Add client to room. Returns new device count.

#### leave()
```typescript
leave(ws: WebSocket): number
```

Remove client from room. Returns new device count.

#### isEmpty()
```typescript
isEmpty(): boolean
```

Check if room has no connected clients.

#### applyChanges()
```typescript
applyChanges(entries: CRDTEntry[], fromDevice: string): CRDTEntry[]
```

Merge incoming entries with room state.

**Returns**: Merged entries (result of CRDT merge)

**Algorithm**:
1. For each incoming entry:
   - Look up existing entry by (type, id)
   - If exists: CRDT merge
   - If new: Add to room
2. Return merged results

#### getChangesSince()
```typescript
getChangesSince(since: number): CRDTEntry[]
```

Get all entries modified after timestamp.

Used for pull requests (catch-up).

#### broadcast()
```typescript
broadcast(entries: CRDTEntry[], fromDevice: string, excludeWs?: WebSocket): void
```

Send changes to all clients in room (except sender).

#### getAllEntries() / loadEntries()

Methods for potential persistence (currently unused).

## Entry Point (index.ts)

Sets up both HTTP and WebSocket servers.

### HTTP Server

Runs on same port as WebSocket for health checks:

```typescript
GET /health → {
  status: 'healthy',
  uptime: number,
  rooms: number,
  totalClients: number,
  ...
}

GET / → {
  name: '@gtd/sync-server',
  version: '1.0.0',
  websocket: 'ws://localhost:8080/sync'
}
```

### Environment Variables

| Variable | Default | Description |
|----------|---------|-------------|
| `PORT` | 8080 | Server port |
| `SYNC_AUTH_TOKEN` | undefined | Optional authentication token |
| `ROOM_IDLE_TIMEOUT_MS` | 3600000 | Room cleanup delay (1 hour) |

### Graceful Shutdown

Handles SIGTERM and SIGINT:
```typescript
process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));

async function shutdown(signal: string) {
  console.log(`Received ${signal}, shutting down...`);
  await syncServer.stop();
  httpServer.close();
  process.exit(0);
}
```

## Docker Deployment

### Multi-Stage Dockerfile

**Build Stage**:
```dockerfile
FROM node:20-alpine AS builder
WORKDIR /app
# Copy package files
# Install dependencies
# Build @gtd/shared
# Build @gtd/sync-server
```

**Production Stage**:
```dockerfile
FROM node:20-alpine
# Copy built files
# Install production dependencies only
ENV NODE_ENV=production
ENV PORT=8080
EXPOSE 8080
CMD ["node", "dist/index.js"]
```

**Health Check**:
```dockerfile
HEALTHCHECK --interval=30s --timeout=3s --start-period=5s --retries=3 \
  CMD wget --no-verbose --tries=1 --spider http://localhost:8080/health || exit 1
```

### Docker Compose

```yaml
services:
  sync-server:
    build:
      context: ..
      dockerfile: docker/Dockerfile.sync-server
    ports:
      - "8080:8080"
    environment:
      - NODE_ENV=production
      - PORT=8080
      # - SYNC_AUTH_TOKEN=your-secret-token
    volumes:
      - sync-data:/app/data
    restart: unless-stopped
    healthcheck:
      test: ["CMD", "wget", "--no-verbose", "--tries=1", "--spider", "http://localhost:8080/health"]
      interval: 30s
      timeout: 3s
      retries: 3
      start_period: 5s

volumes:
  sync-data:
```

### Deployment Commands

```bash
# Build image
docker-compose -f docker/docker-compose.yml build

# Start server
docker-compose -f docker/docker-compose.yml up -d

# View logs
docker-compose -f docker/docker-compose.yml logs -f sync-server

# Check health
curl http://localhost:8080/health

# Stop server
docker-compose -f docker/docker-compose.yml down
```

## Authentication

Optional token-based authentication:

### Server Setup
```bash
export SYNC_AUTH_TOKEN="your-secret-token"
npm start
```

### Client Connection
```typescript
const sync = new WebSocketSync({
  url: 'ws://server:8080/sync',
  roomId: 'my-room',
  authToken: 'your-secret-token'
});
```

**Protocol**:
- Client sends token in `JoinMessage`
- Server validates against `SYNC_AUTH_TOKEN` env var
- If invalid, server responds with `ErrorMessage` and closes connection

**Security Notes**:
- Use WSS (wss://) in production for TLS encryption
- Rotate tokens periodically
- Consider JWT or OAuth for multi-user scenarios
- Current implementation is single-token (suitable for personal use)

## Testing

### Unit Tests

**SyncRoom Tests** ([SyncRoom.test.ts](SyncRoom.test.ts)):
- Client join/leave
- CRDT merge logic
- Conflict resolution scenarios
- Broadcast functionality
- Change queries

**SyncServer Tests** ([SyncServer.test.ts](SyncServer.test.ts)):
- Server start/stop
- Message routing
- Room management
- Authentication
- Error handling

### Integration Tests

Mock WebSocket clients to test full protocol:
```typescript
const server = new SyncServer({ port: 8081 });
await server.start();

const ws1 = new WebSocket('ws://localhost:8081/sync');
const ws2 = new WebSocket('ws://localhost:8081/sync');

// Join room
ws1.send(JSON.stringify({ type: 'join', roomId: 'test', deviceId: 'a' }));

// Push changes
ws1.send(JSON.stringify({ type: 'push', roomId: 'test', entries: [...] }));

// Verify ws2 receives changes
ws2.on('message', (data) => {
  const msg = JSON.parse(data);
  assert(msg.type === 'changes');
});
```

## Performance Characteristics

### Scalability

**Current Implementation**:
- Single-threaded (Node.js event loop)
- In-memory storage per room
- Suitable for hundreds of clients
- Suitable for thousands of entries per room

**Bottlenecks**:
- Memory grows with number of rooms and entries
- CPU for CRDT merges on large pushes
- Network I/O for broadcasting

**Scaling Strategies** (future):
- Horizontal: Multiple server instances with room sharding
- Vertical: Cluster mode for multi-core
- Persistence: Optional database for room snapshots
- Caching: LRU cache for inactive rooms

### Bandwidth

**Typical Sizes**:
- Join message: ~100 bytes
- Task entry: ~500-1000 bytes
- Push (10 tasks): ~5-10 KB
- Changes broadcast: ~5-10 KB per client

**Optimizations**:
- Compression (gzip) at WebSocket level
- Delta encoding (send only changed fields)
- Batch messages (debounce rapid changes)

## Monitoring & Operations

### Health Check

```bash
curl http://localhost:8080/health
```

**Response**:
```json
{
  "status": "healthy",
  "uptime": 3600.5,
  "rooms": 3,
  "totalClients": 7,
  "roomDetails": [
    { "roomId": "user-123", "clients": 2 },
    { "roomId": "user-456", "clients": 3 },
    { "roomId": "team-abc", "clients": 2 }
  ]
}
```

### Logging

Logs go to stdout (Docker best practice):
- `[SyncServer] Listening on port 8080` - Server start
- `[SyncServer] Client connected` - New connection
- `[SyncServer] Room created: user-123` - Room creation
- `[SyncServer] Room cleanup scheduled: user-123` - Last client left
- `[SyncServer] WebSocket server error: ...` - Errors

### Metrics (Future)

Potential metrics to track:
- Connections per second
- Messages per second
- Average message size
- Room count over time
- Client count per room
- CRDT merge conflicts (concurrent edits)
- Reconnection rate

## Security Considerations

### Transport Security

**Development**:
- `ws://` (unencrypted WebSocket)
- Suitable for localhost/LAN

**Production**:
- `wss://` (WebSocket over TLS)
- Use reverse proxy (nginx, Caddy) for SSL termination

### Authentication

**Current**:
- Single shared token via `SYNC_AUTH_TOKEN`
- Suitable for personal/small team use

**Future Enhancements**:
- Per-user tokens (JWT)
- OAuth integration
- Rate limiting per client
- IP whitelisting

### Data Privacy

**Current**:
- No encryption at rest (all in memory)
- No encryption in transit (unless using wss://)
- Server can read all data

**Future Enhancements**:
- End-to-end encryption (clients encrypt `CRDTEntry.value`)
- Zero-knowledge sync (server can't read data)

### DoS Protection

**Current**:
- Room idle timeout (prevents memory leaks)
- Client limit per room (configurable, future)

**Future**:
- Rate limiting (messages per second)
- Max message size
- Max entries per push
- Connection limits per IP

## Error Handling

### Client Errors

**Invalid JSON**:
- Server logs error
- Sends `ErrorMessage`
- Keeps connection open

**Invalid Message**:
- Missing required fields
- Unknown message type
- Server sends `ErrorMessage`

### Server Errors

**Room Not Found**:
- Shouldn't happen (rooms auto-created)
- Send `ErrorMessage`

**CRDT Merge Failure**:
- Log error
- Skip problematic entry
- Continue with other entries

**WebSocket Error**:
- Log error
- Close connection
- Clean up client state

### Network Errors

**Client Disconnect**:
- Automatic cleanup
- Remove from rooms
- Schedule room cleanup if empty

**Server Crash**:
- Clients detect disconnect
- Automatic reconnection (client responsibility)
- Re-join room
- Pull missed changes

## Development

### Local Development

```bash
cd packages/sync-server
npm install
npm run dev     # Watch mode (tsx)
```

### Testing

```bash
npm test        # Run tests in watch mode
npm run test:run  # Run tests once (CI)
```

### Building

```bash
npm run build   # Compile TypeScript to dist/
```

### Running

```bash
npm start       # Run compiled JavaScript
# or
npm run dev     # Run TypeScript directly (tsx)
```

## Future Enhancements

### Features

- **Persistence**: Optional PostgreSQL/SQLite for room snapshots
- **Presence**: Track which devices are online
- **Typing Indicators**: Real-time awareness of concurrent edits
- **Undo/Redo**: Preserve full CRDT history
- **Room Permissions**: Read-only, write-only, admin
- **Team Sync**: Multi-user rooms with access control

### Performance

- **Compression**: gzip WebSocket messages
- **Delta Sync**: Send only changed fields
- **Pagination**: Limit pull responses
- **Caching**: LRU cache for inactive rooms
- **Clustering**: Multi-instance deployment with shared state

### Operations

- **Metrics**: Prometheus/Grafana integration
- **Tracing**: OpenTelemetry for request tracing
- **Admin API**: REST API for room management
- **Backup**: Periodic room snapshots to S3

## Design Principles

1. **Stateless**: No persistent storage, clients are source of truth
2. **Automatic Conflict Resolution**: No user intervention required
3. **Real-Time**: Instant propagation of changes
4. **Simple Deployment**: Single Docker container
5. **Room Isolation**: Independent databases per room
6. **Eventual Consistency**: All clients converge to same state
7. **Crash Safe**: Server restart doesn't lose client data

## Comparison to Alternatives

### vs. Centralized Database

**This Design**:
- ✅ Offline-first (clients work offline)
- ✅ No migration needed (clients handle schema)
- ❌ No server-side queries
- ❌ Clients must persist data

**Centralized**:
- ❌ Requires connectivity
- ✅ Server-side filtering/search
- ✅ Authoritative data store

### vs. File Sync (Dropbox)

**This Design**:
- ✅ Real-time (sub-second)
- ✅ Automatic merge
- ❌ Requires server

**File Sync**:
- ❌ Slower (seconds to minutes)
- ❌ Manual merge conflicts
- ✅ No server needed

### vs. CouchDB/PouchDB

**This Design**:
- ✅ Simpler (no database to manage)
- ✅ Lightweight
- ❌ Less mature

**CouchDB**:
- ✅ Full-featured database
- ✅ Proven at scale
- ❌ Complex setup
