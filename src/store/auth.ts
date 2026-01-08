import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { DesktopConnection } from '../types';

interface AuthState {
  pairedDesktops: DesktopConnection[];
  activeConnection: DesktopConnection | null;

  addDesktop: (desktop: DesktopConnection) => void;
  removeDesktop: (id: string) => void;
  setActiveConnection: (desktop: DesktopConnection | null) => void;
  getDesktop: (id: string) => DesktopConnection | undefined;
}

export const useAuthStore = create<AuthState>()(
  persist(
    (set, get) => ({
      pairedDesktops: [],
      activeConnection: null,

      addDesktop: (desktop) =>
        set((state) => ({
          pairedDesktops: [
            ...state.pairedDesktops.filter((d) => d.id !== desktop.id),
            desktop,
          ],
        })),

      removeDesktop: (id) =>
        set((state) => ({
          pairedDesktops: state.pairedDesktops.filter((d) => d.id !== id),
          activeConnection:
            state.activeConnection?.id === id ? null : state.activeConnection,
        })),

      setActiveConnection: (desktop) => set({ activeConnection: desktop }),

      getDesktop: (id) => get().pairedDesktops.find((d) => d.id === id),
    }),
    {
      name: 'claudelander-auth',
    }
  )
);
