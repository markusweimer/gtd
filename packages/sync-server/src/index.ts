/**
 * GTD Sync Server Entry Point
 * 
 * Starts the WebSocket sync server with HTTP health check endpoint.
 */

import * as http from 'node:http';
import { SyncServer } from './SyncServer.js';

// Configuration from environment
const PORT = parseInt(process.env.PORT ?? '8080', 10);
const AUTH_TOKEN = process.env.SYNC_AUTH_TOKEN;
const ROOM_IDLE_TIMEOUT = parseInt(process.env.ROOM_IDLE_TIMEOUT_MS ?? '3600000', 10);

// Create sync server
const syncServer = new SyncServer({
  port: PORT,
  authToken: AUTH_TOKEN,
  roomIdleTimeoutMs: ROOM_IDLE_TIMEOUT,
});

// Create HTTP server for health checks
const httpServer = http.createServer((req, res) => {
  if (req.url === '/health' && req.method === 'GET') {
    const stats = syncServer.getStats();
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({
      status: 'healthy',
      uptime: process.uptime(),
      ...stats,
    }));
  } else if (req.url === '/' && req.method === 'GET') {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({
      name: '@gtd/sync-server',
      version: '1.0.0',
      websocket: `ws://localhost:${PORT}/sync`,
    }));
  } else {
    res.writeHead(404);
    res.end('Not Found');
  }
});

// Graceful shutdown
async function shutdown(signal: string): Promise<void> {
  console.log(`\n[Server] Received ${signal}, shutting down...`);
  
  await syncServer.stop();
  
  httpServer.close(() => {
    console.log('[Server] HTTP server closed');
    process.exit(0);
  });

  // Force exit after 5 seconds
  setTimeout(() => {
    console.error('[Server] Forced shutdown after timeout');
    process.exit(1);
  }, 5000);
}

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));

// Start servers
async function main(): Promise<void> {
  try {
    // Start WebSocket server
    await syncServer.start();

    // Start HTTP server on same port + 1 for health checks
    // (or use PORT env for both if behind reverse proxy)
    const httpPort = PORT;
    httpServer.listen(httpPort, () => {
      console.log(`[Server] HTTP health check on http://localhost:${httpPort}/health`);
      console.log(`[Server] WebSocket sync at ws://localhost:${PORT}/sync`);
    });
  } catch (error) {
    console.error('[Server] Failed to start:', error);
    process.exit(1);
  }
}

main();
