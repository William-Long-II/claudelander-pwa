/**
 * Settings Screen
 *
 * Manage paired desktops and app settings.
 */

import { useAuthStore } from '../store/auth';
import { useConnectionStore } from '../store/connection';
import { getConnectionManager } from '../api/connection-manager';
import { Button } from '../components/common/Button';
import './SettingsScreen.css';

interface SettingsScreenProps {
  onClose: () => void;
  onAddDesktop: () => void;
}

export function SettingsScreen({ onClose, onAddDesktop }: SettingsScreenProps) {
  const { pairedDesktops, removeDesktop, activeConnection, setActiveConnection } = useAuthStore();
  const { status } = useConnectionStore();

  const handleConnect = async (desktopId: string) => {
    const desktop = pairedDesktops.find((d) => d.id === desktopId);
    if (!desktop) return;

    try {
      await getConnectionManager().connect(desktop);
      setActiveConnection(desktop);
    } catch (error) {
      console.error('Connection failed:', error);
    }
  };

  const handleDisconnect = () => {
    getConnectionManager().disconnect();
    setActiveConnection(null);
  };

  const handleRemoveDesktop = (desktopId: string) => {
    if (activeConnection?.id === desktopId) {
      handleDisconnect();
    }
    removeDesktop(desktopId);
  };

  return (
    <div className="settings-screen">
      <header className="settings-header">
        <button className="back-button" onClick={onClose}>
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <path d="M19 12H5M12 19l-7-7 7-7" />
          </svg>
        </button>
        <h1 className="settings-title">Settings</h1>
      </header>

      <div className="settings-content">
        <section className="settings-section">
          <h2 className="settings-section-title">Paired Desktops</h2>

          {pairedDesktops.length === 0 ? (
            <div className="settings-empty">
              <p>No paired desktops</p>
              <Button variant="primary" onClick={onAddDesktop}>
                Add Desktop
              </Button>
            </div>
          ) : (
            <div className="desktop-list">
              {pairedDesktops.map((desktop) => {
                const isActive = activeConnection?.id === desktop.id;
                const isConnected = isActive && status.isConnected;

                return (
                  <div key={desktop.id} className="desktop-item">
                    <div className="desktop-info">
                      <span className="desktop-name">{desktop.name}</span>
                      <span className="desktop-host">
                        {desktop.host}:{desktop.port}
                      </span>
                      {desktop.lastConnected && (
                        <span className="desktop-last-connected">
                          Last: {new Date(desktop.lastConnected).toLocaleDateString()}
                        </span>
                      )}
                    </div>

                    <div className="desktop-actions">
                      {isConnected ? (
                        <Button
                          variant="secondary"
                          size="sm"
                          onClick={handleDisconnect}
                        >
                          Disconnect
                        </Button>
                      ) : (
                        <Button
                          variant="primary"
                          size="sm"
                          onClick={() => handleConnect(desktop.id)}
                        >
                          Connect
                        </Button>
                      )}
                      <Button
                        variant="danger"
                        size="sm"
                        onClick={() => handleRemoveDesktop(desktop.id)}
                      >
                        Remove
                      </Button>
                    </div>
                  </div>
                );
              })}

              <Button
                variant="secondary"
                onClick={onAddDesktop}
                className="add-desktop-button"
              >
                Add Another Desktop
              </Button>
            </div>
          )}
        </section>

        <section className="settings-section">
          <h2 className="settings-section-title">About</h2>
          <div className="about-info">
            <p>ClaudeLander Mobile</p>
            <p className="about-version">Version 1.0.0</p>
            <p className="about-description">
              Monitor and control your Claude Code sessions from anywhere.
            </p>
          </div>
        </section>
      </div>
    </div>
  );
}
