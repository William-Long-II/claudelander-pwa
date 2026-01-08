import { create } from 'zustand';

interface TerminalState {
  outputs: Record<string, string>;

  appendOutput: (sessionId: string, data: string) => void;
  clearOutput: (sessionId: string) => void;
  clearAll: () => void;
}

export const useTerminalStore = create<TerminalState>((set) => ({
  outputs: {},

  appendOutput: (sessionId, data) =>
    set((state) => ({
      outputs: {
        ...state.outputs,
        [sessionId]: (state.outputs[sessionId] || '') + data,
      },
    })),

  clearOutput: (sessionId) =>
    set((state) => {
      const { [sessionId]: _, ...rest } = state.outputs;
      return { outputs: rest };
    }),

  clearAll: () => set({ outputs: {} }),
}));
