import { create } from 'zustand';
import type { ConnectionStatus, ConnectionMode, DesktopConnection } from '../types';

interface ConnectionState {
  status: ConnectionStatus;
  latency: number | null;
  reconnectAttempts: number;
  activeDesktop: DesktopConnection | null;

  setConnected: (desktop: DesktopConnection, mode: ConnectionMode) => void;
  setDisconnected: () => void;
  setReconnecting: (isReconnecting: boolean, attempts: number) => void;
  updateLatency: (latency: number) => void;
}

export const useConnectionStore = create<ConnectionState>((set) => ({
  status: {
    isConnected: false,
    isReconnecting: false,
    mode: null,
  },
  latency: null,
  reconnectAttempts: 0,
  activeDesktop: null,

  setConnected: (desktop, mode) =>
    set({
      status: {
        isConnected: true,
        isReconnecting: false,
        mode,
        desktopName: desktop.name,
      },
      activeDesktop: desktop,
      reconnectAttempts: 0,
    }),

  setDisconnected: () =>
    set({
      status: {
        isConnected: false,
        isReconnecting: false,
        mode: null,
      },
      latency: null,
      activeDesktop: null,
    }),

  setReconnecting: (isReconnecting, attempts) =>
    set((state) => ({
      status: { ...state.status, isReconnecting },
      reconnectAttempts: attempts,
    })),

  updateLatency: (latency) => set({ latency }),
}));
