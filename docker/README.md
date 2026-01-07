# Docker

Docker configuration files for GTD services.

## Files

- **docker-compose.yml** - Orchestrates all services
- **Dockerfile.sync-server** - Multi-stage build for @gtd/sync-server

## Usage

From the repository root:

```bash
# Start all services
docker compose -f docker/docker-compose.yml up --build

# Run in background
docker compose -f docker/docker-compose.yml up -d

# View logs
docker compose -f docker/docker-compose.yml logs -f

# Stop services
docker compose -f docker/docker-compose.yml down
```

## Services

### sync-server

WebSocket sync server for real-time synchronization.

- **Port**: 8080
- **WebSocket**: `ws://localhost:8080/sync`
- **Health**: `http://localhost:8080/health`

Environment variables:
- `SYNC_AUTH_TOKEN` - Optional authentication token
- `PORT` - Server port (default: 8080)

See [packages/sync-server/README.md](../packages/sync-server/README.md) for full documentation.
