/**
 * P2P Client
 *
 * Handles direct connections to the ClaudeLander desktop API server.
 */

import { io, Socket } from 'socket.io-client';
import type { DesktopConnection, Session, Group, PairingData } from '../types';

interface P2PClientEvents {
  onConnected: () => void;
  onDisconnected: (reason: string) => void;
  onError: (error: Error) => void;
  onTerminalData: (sessionId: string, data: string) => void;
  onSessionsUpdated: (sessions: Session[]) => void;
  onSessionStateChanged: (sessionId: string, state: string) => void;
}

export class P2PClient {
  private baseUrl: string;
  private token: string;
  private socket: Socket | null = null;
  private events: Partial<P2PClientEvents> = {};
  private connected: boolean = false;

  constructor(connection: DesktopConnection) {
    this.baseUrl = `http://${connection.host}:${connection.port}`;
    this.token = connection.token;
  }

  on<K extends keyof P2PClientEvents>(event: K, handler: P2PClientEvents[K]): void {
    this.events[event] = handler;
  }

  async connect(): Promise<void> {
    this.socket = io(this.baseUrl, {
      auth: { token: this.token },
      transports: ['websocket'],
      reconnection: true,
      reconnectionAttempts: 5,
      reconnectionDelay: 1000,
    });

    this.socket.on('connect', () => {
      this.connected = true;
      this.events.onConnected?.();
    });

    this.socket.on('disconnect', (reason) => {
      this.connected = false;
      this.events.onDisconnected?.(reason);
    });

    this.socket.on('connect_error', (error) => {
      this.events.onError?.(error);
    });

    // Terminal data
    this.socket.on('terminal:output', (data: { sessionId: string; data: string }) => {
      this.events.onTerminalData?.(data.sessionId, data.data);
    });

    // Session updates
    this.socket.on('sessions:updated', (sessions: Session[]) => {
      this.events.onSessionsUpdated?.(sessions);
    });

    this.socket.on('session:state', (data: { sessionId: string; state: string }) => {
      this.events.onSessionStateChanged?.(data.sessionId, data.state);
    });

    return new Promise((resolve, reject) => {
      const timeout = setTimeout(() => reject(new Error('Connection timeout')), 10000);

      this.socket!.once('connect', () => {
        clearTimeout(timeout);
        resolve();
      });

      this.socket!.once('connect_error', (error) => {
        clearTimeout(timeout);
        reject(error);
      });
    });
  }

  disconnect(): void {
    if (this.socket) {
      this.socket.disconnect();
      this.socket = null;
    }
    this.connected = false;
  }

  isConnected(): boolean {
    return this.connected && this.socket?.connected === true;
  }

  // REST API methods
  private async fetch<T>(endpoint: string, options: RequestInit = {}): Promise<T> {
    const response = await fetch(`${this.baseUrl}${endpoint}`, {
      ...options,
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${this.token}`,
        ...options.headers,
      },
    });

    if (!response.ok) {
      throw new Error(`API error: ${response.status} ${response.statusText}`);
    }

    return response.json();
  }

  async getSessions(): Promise<Session[]> {
    return this.fetch<Session[]>('/api/v1/sessions');
  }

  async getGroups(): Promise<Group[]> {
    return this.fetch<Group[]>('/api/v1/groups');
  }

  async getSystemInfo(): Promise<{ platform: string; version: string }> {
    return this.fetch('/api/v1/system/info');
  }

  async createSession(groupId: string, name: string, cwd: string): Promise<Session> {
    return this.fetch<Session>('/api/v1/sessions', {
      method: 'POST',
      body: JSON.stringify({ groupId, name, cwd }),
    });
  }

  async deleteSession(id: string): Promise<void> {
    await this.fetch(`/api/v1/sessions/${id}`, { method: 'DELETE' });
  }

  // WebSocket methods
  subscribeToTerminal(sessionId: string): void {
    this.socket?.emit('terminal:subscribe', { sessionId });
  }

  unsubscribeFromTerminal(sessionId: string): void {
    this.socket?.emit('terminal:unsubscribe', { sessionId });
  }

  sendTerminalInput(sessionId: string, data: string): void {
    this.socket?.emit('terminal:input', { sessionId, data });
  }

  resizeTerminal(sessionId: string, cols: number, rows: number): void {
    this.socket?.emit('terminal:resize', { sessionId, cols, rows });
  }

  // Static pairing method
  static async pair(pairingData: PairingData, deviceName: string): Promise<DesktopConnection> {
    const response = await fetch(
      `http://${pairingData.host}:${pairingData.port}/api/v1/pairing/confirm`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          code: pairingData.code,
          deviceName,
          platform: 'web',
        }),
      }
    );

    if (!response.ok) {
      const error = await response.json().catch(() => ({}));
      throw new Error(error.message || 'Pairing failed');
    }

    const result = await response.json();

    return {
      id: result.deviceId || crypto.randomUUID(),
      name: result.desktopName || 'Desktop',
      host: pairingData.host,
      port: pairingData.port,
      token: result.token,
      lastConnected: new Date().toISOString(),
    };
  }
}
