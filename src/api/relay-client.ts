/**
 * Relay Client
 *
 * Handles connections through the relay server for remote access.
 * Uses E2E encryption so the relay server never sees terminal content.
 */

import { io, Socket } from 'socket.io-client';
import type { DesktopConnection, Session } from '../types';
import { CryptoService } from '../crypto';

interface RelayClientEvents {
  onConnected: () => void;
  onDisconnected: (reason: string) => void;
  onError: (error: Error) => void;
  onTerminalData: (sessionId: string, data: string) => void;
  onSessionsUpdated: (sessions: Session[]) => void;
  onSessionStateChanged: (sessionId: string, state: string) => void;
}

interface RelayMessage {
  type: string;
  payload: string; // Base64 encrypted
  nonce: string;
}

export class RelayClient {
  private relayUrl: string;
  private desktopId: string;
  private token: string;
  private socket: Socket | null = null;
  private events: Partial<RelayClientEvents> = {};
  private connected: boolean = false;
  private crypto: CryptoService;

  constructor(
    connection: DesktopConnection,
    relayUrl: string = 'wss://cl-relay.sytanek.tech'
  ) {
    this.relayUrl = relayUrl;
    this.desktopId = connection.id;
    this.token = connection.token;
    this.crypto = new CryptoService();
  }

  on<K extends keyof RelayClientEvents>(event: K, handler: RelayClientEvents[K]): void {
    this.events[event] = handler;
  }

  async connect(): Promise<void> {
    // Generate keypair for E2E encryption
    await this.crypto.generateKeyPair();

    this.socket = io(this.relayUrl, {
      auth: {
        token: this.token,
        desktopId: this.desktopId,
        publicKey: this.crypto.getPublicKey(),
      },
      transports: ['websocket'],
      reconnection: true,
      reconnectionAttempts: 10,
      reconnectionDelay: 1000,
      reconnectionDelayMax: 30000,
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

    // Key exchange - receive desktop's public key
    this.socket.on('relay:key_exchange', async (data: { publicKey: string }) => {
      await this.crypto.computeSharedSecret(data.publicKey);
    });

    // Encrypted terminal data
    this.socket.on('relay:message', async (message: RelayMessage) => {
      try {
        const decrypted = await this.crypto.decrypt(message.payload, message.nonce);
        if (!decrypted) return;

        const data = JSON.parse(decrypted);

        switch (message.type) {
          case 'terminal:output':
            this.events.onTerminalData?.(data.sessionId, data.data);
            break;
          case 'sessions:updated':
            this.events.onSessionsUpdated?.(data.sessions);
            break;
          case 'session:state':
            this.events.onSessionStateChanged?.(data.sessionId, data.state);
            break;
        }
      } catch (error) {
        console.error('Failed to decrypt relay message:', error);
      }
    });

    return new Promise((resolve, reject) => {
      const timeout = setTimeout(() => reject(new Error('Connection timeout')), 15000);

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

  private async sendEncrypted(type: string, payload: object): Promise<void> {
    const encrypted = await this.crypto.encrypt(JSON.stringify(payload));
    if (!encrypted) {
      throw new Error('Encryption failed - no shared secret');
    }

    this.socket?.emit('relay:message', {
      type,
      payload: encrypted.ciphertext,
      nonce: encrypted.nonce,
    });
  }

  // API methods (all encrypted through relay)
  async getSessions(): Promise<Session[]> {
    return new Promise((resolve, reject) => {
      const timeout = setTimeout(() => reject(new Error('Request timeout')), 10000);

      this.socket?.once('relay:response:sessions', async (message: RelayMessage) => {
        clearTimeout(timeout);
        try {
          const decrypted = await this.crypto.decrypt(message.payload, message.nonce);
          if (decrypted) {
            resolve(JSON.parse(decrypted));
          } else {
            reject(new Error('Decryption failed'));
          }
        } catch (error) {
          reject(error);
        }
      });

      this.sendEncrypted('get_sessions', {});
    });
  }

  async getSystemInfo(): Promise<{ platform: string; version: string }> {
    return new Promise((resolve, reject) => {
      const timeout = setTimeout(() => reject(new Error('Request timeout')), 10000);

      this.socket?.once('relay:response:system_info', async (message: RelayMessage) => {
        clearTimeout(timeout);
        try {
          const decrypted = await this.crypto.decrypt(message.payload, message.nonce);
          if (decrypted) {
            resolve(JSON.parse(decrypted));
          } else {
            reject(new Error('Decryption failed'));
          }
        } catch (error) {
          reject(error);
        }
      });

      this.sendEncrypted('get_system_info', {});
    });
  }

  // Terminal methods
  subscribeToTerminal(sessionId: string): void {
    this.sendEncrypted('terminal:subscribe', { sessionId });
  }

  unsubscribeFromTerminal(sessionId: string): void {
    this.sendEncrypted('terminal:unsubscribe', { sessionId });
  }

  sendTerminalInput(sessionId: string, data: string): void {
    this.sendEncrypted('terminal:input', { sessionId, data });
  }

  resizeTerminal(sessionId: string, cols: number, rows: number): void {
    this.sendEncrypted('terminal:resize', { sessionId, cols, rows });
  }
}
