/**
 * Session Card Component
 *
 * Displays a single session with state indicator.
 */

import type { Session, SessionState } from '../../types';
import './SessionCard.css';

interface SessionCardProps {
  session: Session;
  selected?: boolean;
  onClick?: () => void;
}

const stateColors: Record<SessionState, string> = {
  idle: '#808080',
  waiting: '#f39c12',
  working: '#27ae60',
  error: '#e74c3c',
  finished: '#3498db',
  unknown: '#808080',
};

const stateLabels: Record<SessionState, string> = {
  idle: 'Idle',
  waiting: 'Waiting',
  working: 'Working',
  error: 'Error',
  finished: 'Finished',
  unknown: 'Unknown',
};

export function SessionCard({ session, selected, onClick }: SessionCardProps) {
  const stateColor = stateColors[session.state] || stateColors.unknown;
  const stateLabel = stateLabels[session.state] || 'Unknown';

  return (
    <div
      className={`session-card ${selected ? 'session-card-selected' : ''}`}
      onClick={onClick}
    >
      <div className="session-card-header">
        <span
          className="session-state-dot"
          style={{ backgroundColor: stateColor }}
          title={stateLabel}
        />
        <span className="session-name">{session.name}</span>
      </div>
      <div className="session-cwd" title={session.cwd}>
        {session.cwd}
      </div>
      <div className="session-state-label" style={{ color: stateColor }}>
        {stateLabel}
      </div>
    </div>
  );
}
