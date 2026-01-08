/**
 * Terminal Component
 *
 * Renders terminal output using xterm.js.
 * Handles input, resize, and streaming data.
 */

import { useEffect, useRef, useCallback } from 'react';
import { Terminal as XTerm } from '@xterm/xterm';
import { FitAddon } from '@xterm/addon-fit';
import { getConnectionManager } from '../../api/connection-manager';
import { useTerminalStore } from '../../store/terminal';
import '@xterm/xterm/css/xterm.css';
import './Terminal.css';

interface TerminalProps {
  sessionId: string;
  readOnly?: boolean;
}

export function Terminal({ sessionId, readOnly = false }: TerminalProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const terminalRef = useRef<XTerm | null>(null);
  const fitAddonRef = useRef<FitAddon | null>(null);
  const lastOutputLengthRef = useRef<number>(0);

  const output = useTerminalStore((state) => state.outputs[sessionId] || '');

  // Initialize terminal
  useEffect(() => {
    if (!containerRef.current) return;

    const terminal = new XTerm({
      cursorBlink: !readOnly,
      cursorStyle: 'block',
      fontSize: 14,
      fontFamily: '"JetBrains Mono", "Fira Code", "Cascadia Code", Menlo, Monaco, "Courier New", monospace',
      lineHeight: 1.2,
      theme: {
        background: '#1e1e1e',
        foreground: '#d4d4d4',
        cursor: '#d4d4d4',
        cursorAccent: '#1e1e1e',
        selectionBackground: '#264f78',
        black: '#1e1e1e',
        red: '#f44747',
        green: '#6a9955',
        yellow: '#dcdcaa',
        blue: '#569cd6',
        magenta: '#c586c0',
        cyan: '#4ec9b0',
        white: '#d4d4d4',
        brightBlack: '#808080',
        brightRed: '#f44747',
        brightGreen: '#6a9955',
        brightYellow: '#dcdcaa',
        brightBlue: '#569cd6',
        brightMagenta: '#c586c0',
        brightCyan: '#4ec9b0',
        brightWhite: '#ffffff',
      },
      allowProposedApi: true,
      scrollback: 10000,
      convertEol: true,
    });

    const fitAddon = new FitAddon();
    terminal.loadAddon(fitAddon);

    terminal.open(containerRef.current);
    fitAddon.fit();

    terminalRef.current = terminal;
    fitAddonRef.current = fitAddon;

    // Handle input
    if (!readOnly) {
      terminal.onData((data) => {
        getConnectionManager().sendTerminalInput(sessionId, data);
      });
    }

    // Subscribe to terminal output
    getConnectionManager().subscribeToTerminal(sessionId);

    // Handle resize
    const resizeObserver = new ResizeObserver(() => {
      fitAddon.fit();
      const { cols, rows } = terminal;
      getConnectionManager().resizeTerminal(sessionId, cols, rows);
    });
    resizeObserver.observe(containerRef.current);

    return () => {
      resizeObserver.disconnect();
      getConnectionManager().unsubscribeFromTerminal(sessionId);
      terminal.dispose();
      terminalRef.current = null;
      fitAddonRef.current = null;
    };
  }, [sessionId, readOnly]);

  // Write new output to terminal
  useEffect(() => {
    if (!terminalRef.current) return;

    // Only write new data since last update
    const newData = output.slice(lastOutputLengthRef.current);
    if (newData) {
      terminalRef.current.write(newData);
      lastOutputLengthRef.current = output.length;
    }
  }, [output]);

  // Handle window resize
  const handleResize = useCallback(() => {
    if (fitAddonRef.current && terminalRef.current) {
      fitAddonRef.current.fit();
      const { cols, rows } = terminalRef.current;
      getConnectionManager().resizeTerminal(sessionId, cols, rows);
    }
  }, [sessionId]);

  useEffect(() => {
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, [handleResize]);

  return (
    <div className="terminal-container" ref={containerRef} />
  );
}
