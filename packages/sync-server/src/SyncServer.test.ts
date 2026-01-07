/**
 * Tests for SyncServer
 */

import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import WebSocket from 'ws';
import { SyncServer } from './SyncServer.js';
import type { CRDTEntry } from './protocol.js';

describe('SyncServer', () => {
  let server: SyncServer;
  const TEST_PORT = 18080;

  beforeEach(async () => {
    server = new SyncServer({ port: TEST_PORT });
    await server.start();
  });

  afterEach(async () => {
    await server.stop();
  });

  /**
   * Helper to create a WebSocket client
   */
  function createClient(): Promise<WebSocket> {
    return new Promise((resolve, reject) => {
      const ws = new WebSocket(`ws://localhost:${TEST_PORT}/sync`);
      ws.on('open', () => resolve(ws));
      ws.on('error', reject);
    });
  }

  /**
   * Helper to wait for a message
   */
  function waitForMessage(ws: WebSocket): Promise<any> {
    return new Promise((resolve) => {
      ws.once('message', (data) => {
        resolve(JSON.parse(data.toString()));
      });
    });
  }

  describe('connection', () => {
    it('should accept WebSocket connections', async () => {
      const client = await createClient();
      expect(client.readyState).toBe(WebSocket.OPEN);
      client.close();
    });
  });

  describe('join/leave', () => {
    it('should allow joining a room', async () => {
      const client = await createClient();

      client.send(JSON.stringify({
        type: 'join',
        roomId: 'test-room',
        deviceId: 'device-1',
      }));

      const response = await waitForMessage(client);
      expect(response.type).toBe('joined');
      expect(response.roomId).toBe('test-room');
      expect(response.deviceCount).toBe(1);

      client.close();
    });

    it('should track multiple devices in a room', async () => {
      const client1 = await createClient();
      const client2 = await createClient();

      // Client 1 joins
      client1.send(JSON.stringify({
        type: 'join',
        roomId: 'shared-room',
        deviceId: 'device-1',
      }));
      await waitForMessage(client1);

      // Client 2 joins
      client2.send(JSON.stringify({
        type: 'join',
        roomId: 'shared-room',
        deviceId: 'device-2',
      }));
      const response = await waitForMessage(client2);

      expect(response.deviceCount).toBe(2);

      client1.close();
      client2.close();
    });
  });

  describe('push/pull', () => {
    it('should broadcast changes to other clients', async () => {
      const client1 = await createClient();
      const client2 = await createClient();

      // Both join the same room
      client1.send(JSON.stringify({
        type: 'join',
        roomId: 'sync-room',
        deviceId: 'device-1',
      }));
      await waitForMessage(client1);

      client2.send(JSON.stringify({
        type: 'join',
        roomId: 'sync-room',
        deviceId: 'device-2',
      }));
      await waitForMessage(client2);

      // Set up listener for client2 before client1 pushes
      const client2MessagePromise = waitForMessage(client2);

      // Client 1 pushes changes
      const entry: CRDTEntry = {
        id: 'task-1',
        type: 'task',
        value: { title: 'Synced Task' },
        clock: { 'device-1': 1 },
        modified: Date.now(),
        device: 'device-1',
        deleted: false,
      };

      client1.send(JSON.stringify({
        type: 'push',
        roomId: 'sync-room',
        entries: [entry],
      }));

      // Client 2 should receive the changes
      const changes = await client2MessagePromise;
      expect(changes.type).toBe('changes');
      expect(changes.entries).toHaveLength(1);
      expect(changes.entries[0].value.title).toBe('Synced Task');
      expect(changes.fromDevice).toBe('device-1');

      client1.close();
      client2.close();
    });

    it('should return changes since timestamp on pull', async () => {
      const client = await createClient();

      // Join room
      client.send(JSON.stringify({
        type: 'join',
        roomId: 'pull-room',
        deviceId: 'device-1',
      }));
      await waitForMessage(client);

      // Push an entry
      const entry: CRDTEntry = {
        id: 'task-1',
        type: 'task',
        value: { title: 'Existing Task' },
        clock: { 'device-1': 1 },
        modified: Date.now(),
        device: 'device-1',
        deleted: false,
      };

      client.send(JSON.stringify({
        type: 'push',
        roomId: 'pull-room',
        entries: [entry],
      }));

      // Small delay to ensure push is processed
      await new Promise(resolve => setTimeout(resolve, 50));

      // Pull since epoch
      client.send(JSON.stringify({
        type: 'pull',
        roomId: 'pull-room',
        since: 0,
      }));

      const response = await waitForMessage(client);
      expect(response.type).toBe('changes');
      expect(response.entries).toHaveLength(1);

      client.close();
    });
  });

  describe('ping/pong', () => {
    it('should respond to ping with pong', async () => {
      const client = await createClient();

      client.send(JSON.stringify({ type: 'ping' }));

      const response = await waitForMessage(client);
      expect(response.type).toBe('pong');
      expect(response.timestamp).toBeGreaterThan(0);

      client.close();
    });
  });

  describe('authentication', () => {
    it('should reject invalid token when auth is required', async () => {
      // Stop unauthenticated server
      await server.stop();

      // Start authenticated server
      server = new SyncServer({
        port: TEST_PORT,
        authToken: 'secret-token',
      });
      await server.start();

      const client = await createClient();

      client.send(JSON.stringify({
        type: 'join',
        roomId: 'auth-room',
        deviceId: 'device-1',
        token: 'wrong-token',
      }));

      const response = await waitForMessage(client);
      expect(response.type).toBe('error');
      expect(response.code).toBe('AUTH_FAILED');

      client.close();
    });

    it('should accept valid token', async () => {
      // Stop unauthenticated server
      await server.stop();

      // Start authenticated server
      server = new SyncServer({
        port: TEST_PORT,
        authToken: 'secret-token',
      });
      await server.start();

      const client = await createClient();

      client.send(JSON.stringify({
        type: 'join',
        roomId: 'auth-room',
        deviceId: 'device-1',
        token: 'secret-token',
      }));

      const response = await waitForMessage(client);
      expect(response.type).toBe('joined');

      client.close();
    });
  });

  describe('stats', () => {
    it('should track room and client count', async () => {
      expect(server.getStats()).toEqual({ rooms: 0, clients: 0 });

      const client1 = await createClient();
      const client2 = await createClient();

      // Join different rooms
      client1.send(JSON.stringify({
        type: 'join',
        roomId: 'room-1',
        deviceId: 'device-1',
      }));
      await waitForMessage(client1);

      client2.send(JSON.stringify({
        type: 'join',
        roomId: 'room-2',
        deviceId: 'device-2',
      }));
      await waitForMessage(client2);

      expect(server.getStats()).toEqual({ rooms: 2, clients: 2 });

      client1.close();
      client2.close();
    });
  });
});
