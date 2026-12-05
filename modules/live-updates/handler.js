/**
 * WebSocket Live Updates Handler
 * Real-time communication for live data updates
 */

const WebSocket = require('ws');
const { validateToken } = require('../auth/middleware');

class LiveUpdatesHandler {
  constructor(server) {
    this.wss = new WebSocket.Server({ noServer: true });
    this.clients = new Map();
    this.rooms = new Map();
    this.setupRouting(server);
  }

  /**
   * Setup WebSocket routing
   */
  setupRouting(server) {
    server.on('upgrade', (request, socket, head) => {
      if (request.url === '/api/live') {
        // Extract token from query params or headers
        const token = this.extractToken(request);

        // Verify token
        validateToken(token)
          .then((user) => {
            this.wss.handleUpgrade(request, socket, head, (ws) => {
              this.handleConnection(ws, user);
            });
          })
          .catch(() => {
            socket.destroy();
          });
      }
    });
  }

  /**
   * Extract token from request
   */
  extractToken(request) {
    const authHeader = request.headers.authorization;
    if (authHeader && authHeader.startsWith('Bearer ')) {
      return authHeader.substring(7);
    }

    const url = new URL(request.url, `http://${request.headers.host}`);
    return url.searchParams.get('token');
  }

  /**
   * Handle new connection
   */
  handleConnection(ws, user) {
    const clientId = user.id;

    this.clients.set(clientId, {
      ws,
      user,
      rooms: new Set(),
      connectedAt: new Date()
    });

    console.log(`User ${user.email} connected to live updates`);

    // Send welcome message
    this.send(ws, 'connected', {
      message: 'Connected to live updates',
      clientId,
      timestamp: new Date()
    });

    // Handle incoming messages
    ws.on('message', (data) => this.handleMessage(clientId, data));

    // Handle disconnection
    ws.on('close', () => this.handleDisconnection(clientId));

    // Handle errors
    ws.on('error', (error) => {
      console.error(`WebSocket error for user ${user.email}:`, error);
    });
  }

  /**
   * Handle incoming message
   */
  handleMessage(clientId, data) {
    try {
      const message = JSON.parse(data);
      const { type, payload } = message;

      switch (type) {
        case 'subscribe':
          this.subscribe(clientId, payload.room);
          break;
        case 'unsubscribe':
          this.unsubscribe(clientId, payload.room);
          break;
        case 'notify':
          this.broadcastNotification(payload);
          break;
        case 'ping':
          this.send(this.clients.get(clientId).ws, 'pong', {
            timestamp: new Date()
          });
          break;
        default:
          console.warn(`Unknown message type: ${type}`);
      }
    } catch (error) {
      console.error('Error handling message:', error);
    }
  }

  /**
   * Handle disconnection
   */
  handleDisconnection(clientId) {
    const client = this.clients.get(clientId);
    if (client) {
      console.log(`User ${client.user.email} disconnected from live updates`);
      
      // Remove from all rooms
      client.rooms.forEach((room) => {
        this.unsubscribe(clientId, room);
      });

      this.clients.delete(clientId);
    }
  }

  /**
   * Subscribe to room
   */
  subscribe(clientId, room) {
    const client = this.clients.get(clientId);
    if (!client) return;

    client.rooms.add(room);

    if (!this.rooms.has(room)) {
      this.rooms.set(room, new Set());
    }

    this.rooms.get(room).add(clientId);

    this.send(client.ws, 'subscribed', {
      room,
      message: `Subscribed to room: ${room}`,
      timestamp: new Date()
    });

    console.log(`User ${client.user.id} subscribed to room: ${room}`);
  }

  /**
   * Unsubscribe from room
   */
  unsubscribe(clientId, room) {
    const client = this.clients.get(clientId);
    if (!client) return;

    client.rooms.delete(room);

    const roomClients = this.rooms.get(room);
    if (roomClients) {
      roomClients.delete(clientId);
      if (roomClients.size === 0) {
        this.rooms.delete(room);
      }
    }

    this.send(client.ws, 'unsubscribed', {
      room,
      timestamp: new Date()
    });

    console.log(`User ${client.user.id} unsubscribed from room: ${room}`);
  }

  /**
   * Send message to specific client
   */
  send(ws, type, payload) {
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify({ type, payload, timestamp: new Date() }));
    }
  }

  /**
   * Broadcast to room
   */
  broadcastToRoom(room, type, payload, excludeClientId = null) {
    const roomClients = this.rooms.get(room);
    if (!roomClients) return;

    roomClients.forEach((clientId) => {
      if (clientId !== excludeClientId) {
        const client = this.clients.get(clientId);
        if (client) {
          this.send(client.ws, type, payload);
        }
      }
    });
  }

  /**
   * Broadcast to all users
   */
  broadcastToAll(type, payload, excludeClientId = null) {
    this.clients.forEach((client, clientId) => {
      if (clientId !== excludeClientId) {
        this.send(client.ws, type, payload);
      }
    });
  }

  /**
   * Broadcast notification
   */
  broadcastNotification(payload) {
    const { targetRoom, title, message, type = 'info' } = payload;

    if (targetRoom) {
      this.broadcastToRoom(targetRoom, 'notification', {
        title,
        message,
        type,
        timestamp: new Date()
      });
    } else {
      this.broadcastToAll('notification', {
        title,
        message,
        type,
        timestamp: new Date()
      });
    }
  }

  /**
   * Emit event (for server-side use)
   */
  emit(type, payload, targetRoom = null) {
    if (targetRoom) {
      this.broadcastToRoom(targetRoom, type, payload);
    } else {
      this.broadcastToAll(type, payload);
    }
  }

  /**
   * Get connected clients count
   */
  getClientCount() {
    return this.clients.size;
  }

  /**
   * Get room details
   */
  getRoomDetails(room) {
    const clientIds = this.rooms.get(room);
    const clients = [];

    if (clientIds) {
      clientIds.forEach((clientId) => {
        const client = this.clients.get(clientId);
        if (client) {
          clients.push({
            id: clientId,
            email: client.user.email,
            connectedAt: client.connectedAt
          });
        }
      });
    }

    return {
      room,
      clientCount: clients.length,
      clients
    };
  }

  /**
   * Get all rooms
   */
  getAllRooms() {
    const rooms = [];
    this.rooms.forEach((clientIds, room) => {
      rooms.push({
        name: room,
        clientCount: clientIds.size
      });
    });
    return rooms;
  }

  /**
   * Get client stats
   */
  getStats() {
    return {
      totalClients: this.clients.size,
      totalRooms: this.rooms.size,
      uptime: process.uptime(),
      timestamp: new Date()
    };
  }
}

module.exports = LiveUpdatesHandler;
