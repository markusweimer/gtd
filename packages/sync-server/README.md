# @gtd/sync-server

WebSocket sync server for GTD applications. Enables real-time synchronization between multiple devices using CRDT (Conflict-free Replicated Data Types).

## Features

- **Real-time sync** via WebSocket connections
- **Room-based isolation** - each database syncs independently
- **CRDT conflict resolution** - Last-Writer-Wins with vector clocks
- **Authentication** - optional token-based auth
- **Health checks** - HTTP endpoint for monitoring
- **Docker support** - production-ready container

## Quick Start

### Local Development

```bash
cd packages/sync-server
npm install
npm run dev
```

Server starts at:
- WebSocket: `ws://localhost:8080/sync`
- Health check: `http://localhost:8080/health`

### Docker

```bash
# From repository root
docker compose -f docker/docker-compose.yml up --build
```

Or build manually:

```bash
docker build -t gtd-sync-server -f docker/Dockerfile.sync-server .
docker run -p 8080:8080 gtd-sync-server
```

## Configuration

Environment variables:

| Variable | Default | Description |
|----------|---------|-------------|
| `PORT` | `8080` | Server port |
| `SYNC_AUTH_TOKEN` | (none) | Required auth token (optional) |
| `ROOM_IDLE_TIMEOUT_MS` | `3600000` | Room cleanup after idle (1 hour) |

## Protocol

### Client → Server

#### Join Room
```json
{
  "type": "join",
  "roomId": "user-123",
  "deviceId": "device-abc",
  "token": "optional-auth-token"
}
```

#### Push Changes
```json
{
  "type": "push",
  "roomId": "user-123",
  "entries": [
    {
      "id": "task-1",
      "type": "task",
      "value": { "title": "My Task" },
      "clock": { "device-abc": 1 },
      "modified": 1704672000000,
      "device": "device-abc",
      "deleted": false
    }
  ]
}
```

#### Pull Changes
```json
{
  "type": "pull",
  "roomId": "user-123",
  "since": 1704672000000
}
```

### Server → Client

#### Joined
```json
{
  "type": "joined",
  "roomId": "user-123",
  "deviceCount": 2
}
```

#### Changes (broadcast)
```json
{
  "type": "changes",
  "roomId": "user-123",
  "entries": [...],
  "fromDevice": "device-xyz"
}
```

## Usage with @gtd/store

```typescript
import { GTDStore, FileStorage, WebSocketSync } from '@gtd/store';

const store = new GTDStore({
  storage: new FileStorage('./gtd.jsonl'),
  sync: new WebSocketSync({
    serverUrl: 'ws://localhost:8080/sync',
    roomId: 'my-database',
    deviceId: 'my-device-id',
    token: 'optional-auth-token',
  }),
});

await store.initialize();
// Changes now sync in real-time!
```

## Architecture

```
┌─────────────────────────────────────────────────────────────┐
│                      Sync Server                            │
├─────────────────────────────────────────────────────────────┤
│  ┌───────────┐  ┌───────────┐  ┌───────────┐               │
│  │  Room 1   │  │  Room 2   │  │  Room N   │   ...         │
│  │           │  │           │  │           │               │
│  │ [Device A]│  │ [Device X]│  │ [Device P]│               │
│  │ [Device B]│  │ [Device Y]│  │ [Device Q]│               │
│  │           │  │           │  │           │               │
│  │ CRDT Store│  │ CRDT Store│  │ CRDT Store│               │
│  └───────────┘  └───────────┘  └───────────┘               │
└─────────────────────────────────────────────────────────────┘
```

Each room:
- Maintains its own CRDT state
- Broadcasts changes to all connected devices
- Merges concurrent updates using LWW
- Cleans up after idle timeout

## Testing

```bash
npm test
```

## License

MIT
