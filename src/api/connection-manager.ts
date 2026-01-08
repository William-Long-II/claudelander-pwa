/**
 * Connection Manager
 *
 * Manages connectivity to desktop, automatically switching between
 * P2P (local network) and relay (internet) modes.
 */

import { P2PClient } from './p2p-client';
import { RelayClient } from './relay-client';
import type { DesktopConnection, Session, ConnectionMode } from '../types';
import { useConnectionStore } from '../store/connection';
import { useSessionsStore } from '../store/sessions';
import { useTerminalStore } from '../store/terminal';

export interface ConnectionManagerEvents {
  onConnected: (mode: ConnectionMode) => void;
  onDisconnected: (reason: string) => void;
  onError: (error: Error) => void;
  onModeChanged: (mode: ConnectionMode) => void;
}

export class ConnectionManager {
  private p2pClient: P2PClient | null = null;
  private relayClient: RelayClient | null = null;
  private activeMode: ConnectionMode = null;
  private desktop: DesktopConnection | null = null;
  private events: Partial<ConnectionManagerEvents> = {};
  private healthCheckInterval: number | null = null;
  private reconnecting: boolean = false;
  private relayUrl: string;

  constructor(relayUrl: string = 'wss://cl-relay.sytanek.tech') {
    this.relayUrl = relayUrl;
  }

  on<K extends keyof ConnectionManagerEvents>(event: K, handler: ConnectionManagerEvents[K]): void {
    this.events[event] = handler;
  }

  /**
   * Connect to a desktop, trying P2P first, then falling back to relay
   */
  async connect(desktop: DesktopConnection): Promise<void> {
    this.desktop = desktop;

    // Try P2P first
    const p2pSuccess = await this.tryP2P(desktop);
    if (p2pSuccess) {
      this.activeMode = 'p2p';
      this.startHealthCheck();
      this.events.onConnected?.('p2p');
      useConnectionStore.getState().setConnected(desktop, 'p2p');
      return;
    }

    // Fall back to relay
    const relaySuccess = await this.tryRelay(desktop);
    if (relaySuccess) {
      this.activeMode = 'relay';
      this.startHealthCheck();
      this.events.onConnected?.('relay');
      useConnectionStore.getState().setConnected(desktop, 'relay');
      return;
    }

    throw new Error('Failed to connect via P2P or relay');
  }

  /**
   * Attempt P2P connection to desktop
   */
  private async tryP2P(desktop: DesktopConnection): Promise<boolean> {
    try {
      // First check if desktop is reachable via HTTP
      const reachable = await this.probeDesktop(desktop);
      if (!reachable) {
        console.log('Desktop not reachable on local network');
        return false;
      }

      this.p2pClient = new P2PClient(desktop);
      this.setupP2PEvents();
      await this.p2pClient.connect();

      // Fetch initial data
      await this.fetchInitialData();

      return true;
    } catch (error) {
      console.log('P2P connection failed:', error);
      this.p2pClient?.disconnect();
      this.p2pClient = null;
      return false;
    }
  }

  /**
   * Attempt relay connection to desktop
   */
  private async tryRelay(desktop: DesktopConnection): Promise<boolean> {
    try {
      this.relayClient = new RelayClient(desktop, this.relayUrl);
      this.setupRelayEvents();
      await this.relayClient.connect();

      // Fetch initial data
      await this.fetchInitialData();

      return true;
    } catch (error) {
      console.log('Relay connection failed:', error);
      this.relayClient?.disconnect();
      this.relayClient = null;
      return false;
    }
  }

  /**
   * Probe desktop to check if it's reachable on local network
   */
  private async probeDesktop(desktop: DesktopConnection): Promise<boolean> {
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 3000);

      const response = await fetch(`http://${desktop.host}:${desktop.port}/api/v1/system/info`, {
        headers: { Authorization: `Bearer ${desktop.token}` },
        signal: controller.signal,
      });

      clearTimeout(timeout);
      return response.ok;
    } catch {
      return false;
    }
  }

  /**
   * Fetch initial session/group data
   */
  private async fetchInitialData(): Promise<void> {
    try {
      const sessions = await this.getSessions();
      useSessionsStore.getState().setSessions(sessions);
    } catch (error) {
      console.error('Failed to fetch initial data:', error);
    }
  }

  /**
   * Setup P2P client event handlers
   */
  private setupP2PEvents(): void {
    if (!this.p2pClient) return;

    this.p2pClient.on('onDisconnected', (reason) => {
      if (!this.reconnecting) {
        this.handleDisconnect(reason);
      }
    });

    this.p2pClient.on('onError', (error) => {
      this.events.onError?.(error);
    });

    this.p2pClient.on('onTerminalData', (sessionId, data) => {
      useTerminalStore.getState().appendOutput(sessionId, data);
    });

    this.p2pClient.on('onSessionsUpdated', (sessions) => {
      useSessionsStore.getState().setSessions(sessions);
    });

    this.p2pClient.on('onSessionStateChanged', (sessionId, state) => {
      useSessionsStore.getState().updateSession(sessionId, { state: state as any });
    });
  }

  /**
   * Setup relay client event handlers
   */
  private setupRelayEvents(): void {
    if (!this.relayClient) return;

    this.relayClient.on('onDisconnected', (reason) => {
      if (!this.reconnecting) {
        this.handleDisconnect(reason);
      }
    });

    this.relayClient.on('onError', (error) => {
      this.events.onError?.(error);
    });

    this.relayClient.on('onTerminalData', (sessionId, data) => {
      useTerminalStore.getState().appendOutput(sessionId, data);
    });

    this.relayClient.on('onSessionsUpdated', (sessions) => {
      useSessionsStore.getState().setSessions(sessions);
    });

    this.relayClient.on('onSessionStateChanged', (sessionId, state) => {
      useSessionsStore.getState().updateSession(sessionId, { state: state as any });
    });
  }

  /**
   * Handle disconnection - attempt reconnect
   */
  private async handleDisconnect(reason: string): Promise<void> {
    if (this.reconnecting || !this.desktop) return;

    this.reconnecting = true;
    useConnectionStore.getState().setReconnecting(true, 0);

    let attempts = 0;
    const maxAttempts = 10;
    const baseDelay = 1000;

    while (attempts < maxAttempts) {
      attempts++;
      useConnectionStore.getState().setReconnecting(true, attempts);

      // Exponential backoff
      const delay = Math.min(baseDelay * Math.pow(2, attempts - 1), 30000);
      await new Promise((resolve) => setTimeout(resolve, delay));

      try {
        // Try to reconnect - if we were on P2P, try P2P first
        if (this.activeMode === 'p2p') {
          const p2pSuccess = await this.tryP2P(this.desktop);
          if (p2pSuccess) {
            this.reconnecting = false;
            useConnectionStore.getState().setConnected(this.desktop, 'p2p');
            return;
          }
        }

        // Try relay
        const relaySuccess = await this.tryRelay(this.desktop);
        if (relaySuccess) {
          const oldMode = this.activeMode;
          this.activeMode = 'relay';
          this.reconnecting = false;
          useConnectionStore.getState().setConnected(this.desktop, 'relay');

          if (oldMode !== 'relay') {
            this.events.onModeChanged?.('relay');
          }
          return;
        }
      } catch {
        // Continue trying
      }
    }

    // All reconnection attempts failed
    this.reconnecting = false;
    this.disconnect();
    this.events.onDisconnected?.(reason);
    useConnectionStore.getState().setDisconnected();
  }

  /**
   * Start periodic health check
   */
  private startHealthCheck(): void {
    this.stopHealthCheck();

    this.healthCheckInterval = window.setInterval(async () => {
      if (!this.isConnected()) return;

      // If on relay, periodically check if P2P is available
      if (this.activeMode === 'relay' && this.desktop) {
        const p2pAvailable = await this.probeDesktop(this.desktop);
        if (p2pAvailable) {
          // Switch to P2P
          const p2pSuccess = await this.tryP2P(this.desktop);
          if (p2pSuccess) {
            this.relayClient?.disconnect();
            this.relayClient = null;
            this.activeMode = 'p2p';
            this.events.onModeChanged?.('p2p');
            useConnectionStore.getState().setConnected(this.desktop, 'p2p');
          }
        }
      }
    }, 30000); // Check every 30 seconds
  }

  /**
   * Stop health check
   */
  private stopHealthCheck(): void {
    if (this.healthCheckInterval) {
      clearInterval(this.healthCheckInterval);
      this.healthCheckInterval = null;
    }
  }

  /**
   * Disconnect from desktop
   */
  disconnect(): void {
    this.stopHealthCheck();
    this.p2pClient?.disconnect();
    this.relayClient?.disconnect();
    this.p2pClient = null;
    this.relayClient = null;
    this.activeMode = null;
    this.desktop = null;
    useConnectionStore.getState().setDisconnected();
    useSessionsStore.getState().setSessions([]);
    useTerminalStore.getState().clearAll();
  }

  /**
   * Check if connected
   */
  isConnected(): boolean {
    if (this.activeMode === 'p2p') {
      return this.p2pClient?.isConnected() ?? false;
    }
    if (this.activeMode === 'relay') {
      return this.relayClient?.isConnected() ?? false;
    }
    return false;
  }

  /**
   * Get current connection mode
   */
  getMode(): ConnectionMode {
    return this.activeMode;
  }

  // API methods - delegate to active client
  async getSessions(): Promise<Session[]> {
    if (this.activeMode === 'p2p' && this.p2pClient) {
      return this.p2pClient.getSessions();
    }
    if (this.activeMode === 'relay' && this.relayClient) {
      return this.relayClient.getSessions();
    }
    throw new Error('Not connected');
  }

  async getSystemInfo(): Promise<{ platform: string; version: string }> {
    if (this.activeMode === 'p2p' && this.p2pClient) {
      return this.p2pClient.getSystemInfo();
    }
    if (this.activeMode === 'relay' && this.relayClient) {
      return this.relayClient.getSystemInfo();
    }
    throw new Error('Not connected');
  }

  // Terminal methods
  subscribeToTerminal(sessionId: string): void {
    if (this.activeMode === 'p2p') {
      this.p2pClient?.subscribeToTerminal(sessionId);
    } else if (this.activeMode === 'relay') {
      this.relayClient?.subscribeToTerminal(sessionId);
    }
  }

  unsubscribeFromTerminal(sessionId: string): void {
    if (this.activeMode === 'p2p') {
      this.p2pClient?.unsubscribeFromTerminal(sessionId);
    } else if (this.activeMode === 'relay') {
      this.relayClient?.unsubscribeFromTerminal(sessionId);
    }
  }

  sendTerminalInput(sessionId: string, data: string): void {
    if (this.activeMode === 'p2p') {
      this.p2pClient?.sendTerminalInput(sessionId, data);
    } else if (this.activeMode === 'relay') {
      this.relayClient?.sendTerminalInput(sessionId, data);
    }
  }

  resizeTerminal(sessionId: string, cols: number, rows: number): void {
    if (this.activeMode === 'p2p') {
      this.p2pClient?.resizeTerminal(sessionId, cols, rows);
    } else if (this.activeMode === 'relay') {
      this.relayClient?.resizeTerminal(sessionId, cols, rows);
    }
  }
}

// Singleton instance
let connectionManager: ConnectionManager | null = null;

export function getConnectionManager(): ConnectionManager {
  if (!connectionManager) {
    connectionManager = new ConnectionManager();
  }
  return connectionManager;
}

export function resetConnectionManager(): void {
  connectionManager?.disconnect();
  connectionManager = null;
}
