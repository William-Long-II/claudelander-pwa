// Session state
export type SessionState = 'idle' | 'waiting' | 'working' | 'error' | 'finished' | 'unknown';

// Session
export interface Session {
  id: string;
  name: string;
  cwd: string;
  state: SessionState;
  groupId: string;
  createdAt: string;
  updatedAt?: string;
}

// Group
export interface Group {
  id: string;
  name: string;
  color?: string;
  order: number;
}

// Desktop connection info
export interface DesktopConnection {
  id: string;
  name: string;
  host: string;
  port: number;
  token: string;
  lastConnected?: string;
}

// Pairing data from QR/manual entry
export interface PairingData {
  host: string;
  port: number;
  code: string;
  publicKey?: string;
  expiry: number;
}

// Connection mode
export type ConnectionMode = 'p2p' | 'relay' | null;

// Connection status
export interface ConnectionStatus {
  isConnected: boolean;
  isReconnecting: boolean;
  mode: ConnectionMode;
  desktopName?: string;
}
