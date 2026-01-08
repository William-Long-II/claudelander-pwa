/**
 * Session List Component
 *
 * Displays all sessions grouped by state.
 */

import { useSessionsStore } from '../../store/sessions';
import { SessionCard } from './SessionCard';
import './SessionList.css';

interface SessionListProps {
  onSelectSession: (sessionId: string) => void;
}

export function SessionList({ onSelectSession }: SessionListProps) {
  const { sessions, selectedSessionId } = useSessionsStore();

  // Sort sessions: working first, then waiting, then others
  const sortedSessions = [...sessions].sort((a, b) => {
    const priority: Record<string, number> = {
      working: 0,
      waiting: 1,
      error: 2,
      idle: 3,
      finished: 4,
      unknown: 5,
    };
    return (priority[a.state] ?? 5) - (priority[b.state] ?? 5);
  });

  if (sessions.length === 0) {
    return (
      <div className="session-list-empty">
        <p>No sessions found</p>
        <p className="session-list-empty-hint">
          Sessions will appear here when connected to your desktop
        </p>
      </div>
    );
  }

  return (
    <div className="session-list">
      {sortedSessions.map((session) => (
        <SessionCard
          key={session.id}
          session={session}
          selected={session.id === selectedSessionId}
          onClick={() => onSelectSession(session.id)}
        />
      ))}
    </div>
  );
}
