/**
 * ClaudeLander Mobile PWA
 *
 * Main application component with simple screen routing.
 */

import { useState, useEffect } from 'react';
import { useAuthStore } from './store/auth';
import { useConnectionStore } from './store/connection';
import { getConnectionManager } from './api/connection-manager';
import { PairingScreen } from './screens/PairingScreen';
import { SessionsScreen } from './screens/SessionsScreen';
import { SettingsScreen } from './screens/SettingsScreen';
import './App.css';

type Screen = 'pairing' | 'sessions' | 'settings';

function App() {
  const { pairedDesktops, activeConnection, setActiveConnection } = useAuthStore();
  const { status } = useConnectionStore();
  const [currentScreen, setCurrentScreen] = useState<Screen>('pairing');

  // Determine initial screen
  useEffect(() => {
    if (pairedDesktops.length === 0) {
      setCurrentScreen('pairing');
    } else if (!status.isConnected) {
      // Try to auto-connect to last active desktop
      const desktop = activeConnection || pairedDesktops[0];
      if (desktop) {
        getConnectionManager()
          .connect(desktop)
          .then(() => {
            setActiveConnection(desktop);
            setCurrentScreen('sessions');
          })
          .catch(() => {
            // Failed to connect, show sessions screen anyway
            setCurrentScreen('sessions');
          });
      }
    } else {
      setCurrentScreen('sessions');
    }
  }, []);

  // Update screen when connection changes
  useEffect(() => {
    if (status.isConnected && currentScreen === 'pairing') {
      setCurrentScreen('sessions');
    }
  }, [status.isConnected, currentScreen]);

  const handlePaired = () => {
    // After pairing, try to connect
    const desktop = useAuthStore.getState().pairedDesktops[0];
    if (desktop) {
      getConnectionManager()
        .connect(desktop)
        .then(() => {
          setActiveConnection(desktop);
          setCurrentScreen('sessions');
        })
        .catch(() => {
          setCurrentScreen('sessions');
        });
    }
  };

  const handleOpenSettings = () => {
    setCurrentScreen('settings');
  };

  const handleCloseSettings = () => {
    setCurrentScreen('sessions');
  };

  const handleAddDesktop = () => {
    setCurrentScreen('pairing');
  };

  switch (currentScreen) {
    case 'pairing':
      return <PairingScreen onPaired={handlePaired} />;
    case 'settings':
      return (
        <SettingsScreen
          onClose={handleCloseSettings}
          onAddDesktop={handleAddDesktop}
        />
      );
    case 'sessions':
    default:
      return <SessionsScreen onOpenSettings={handleOpenSettings} />;
  }
}

export default App;
