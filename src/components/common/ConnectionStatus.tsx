/**
 * Connection Status Indicator
 *
 * Shows current connection state and mode.
 */

import { useConnectionStore } from '../../store/connection';
import './ConnectionStatus.css';

export function ConnectionStatus() {
  const { status, latency, reconnectAttempts } = useConnectionStore();

  const getStatusColor = () => {
    if (status.isReconnecting) return '#f39c12';
    if (status.isConnected) return '#27ae60';
    return '#e74c3c';
  };

  const getStatusText = () => {
    if (status.isReconnecting) {
      return `Reconnecting (${reconnectAttempts})...`;
    }
    if (status.isConnected) {
      const modeLabel = status.mode === 'p2p' ? 'Local' : 'Relay';
      const latencyLabel = latency ? `${latency}ms` : '';
      return `${modeLabel}${latencyLabel ? ` · ${latencyLabel}` : ''}`;
    }
    return 'Disconnected';
  };

  return (
    <div className="connection-status">
      <span
        className="connection-status-dot"
        style={{ backgroundColor: getStatusColor() }}
      />
      <span className="connection-status-text">{getStatusText()}</span>
      {status.desktopName && status.isConnected && (
        <span className="connection-status-desktop">{status.desktopName}</span>
      )}
    </div>
  );
}
