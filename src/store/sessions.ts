import { create } from 'zustand';
import type { Session, Group } from '../types';

interface SessionsState {
  sessions: Session[];
  groups: Group[];
  selectedSessionId: string | null;

  setSessions: (sessions: Session[]) => void;
  setGroups: (groups: Group[]) => void;
  updateSession: (id: string, updates: Partial<Session>) => void;
  selectSession: (id: string | null) => void;
  getSessionsByGroup: (groupId: string) => Session[];
}

export const useSessionsStore = create<SessionsState>((set, get) => ({
  sessions: [],
  groups: [],
  selectedSessionId: null,

  setSessions: (sessions) => set({ sessions }),
  setGroups: (groups) => set({ groups }),

  updateSession: (id, updates) =>
    set((state) => ({
      sessions: state.sessions.map((s) =>
        s.id === id ? { ...s, ...updates } : s
      ),
    })),

  selectSession: (id) => set({ selectedSessionId: id }),

  getSessionsByGroup: (groupId) => {
    return get().sessions.filter((s) => s.groupId === groupId);
  },
}));
