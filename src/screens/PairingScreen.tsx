/**
 * Pairing Screen
 *
 * Allows user to pair with desktop via QR code scan or manual entry.
 */

import { useState, useEffect, useRef } from 'react';
import { Html5Qrcode } from 'html5-qrcode';
import { P2PClient } from '../api/p2p-client';
import { useAuthStore } from '../store/auth';
import { Button } from '../components/common/Button';
import type { PairingData } from '../types';
import './PairingScreen.css';

interface PairingScreenProps {
  onPaired: () => void;
}

type PairingMode = 'scan' | 'manual';

export function PairingScreen({ onPaired }: PairingScreenProps) {
  const [mode, setMode] = useState<PairingMode>('scan');
  const [pairingCode, setPairingCode] = useState('');
  const [deviceName, setDeviceName] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [scannerReady, setScannerReady] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);

  const scannerRef = useRef<Html5Qrcode | null>(null);
  const scannerContainerId = 'qr-scanner';

  const addDesktop = useAuthStore((state) => state.addDesktop);

  // Initialize QR scanner
  useEffect(() => {
    if (mode !== 'scan') return;

    let mounted = true;

    const initScanner = async () => {
      try {
        // Small delay to ensure DOM is ready
        await new Promise((resolve) => setTimeout(resolve, 100));

        if (!mounted) return;

        const scanner = new Html5Qrcode(scannerContainerId);
        scannerRef.current = scanner;

        await scanner.start(
          { facingMode: 'environment' },
          {
            fps: 10,
            qrbox: { width: 250, height: 250 },
            aspectRatio: 1,
          },
          (decodedText) => {
            // QR code scanned successfully
            handleQrScanned(decodedText);
          },
          () => {
            // Ignore scan failures (no QR in frame)
          }
        );

        if (mounted) {
          setScannerReady(true);
          setCameraError(null);
        }
      } catch (err) {
        if (mounted) {
          const message = err instanceof Error ? err.message : 'Camera access denied';
          setCameraError(message);
          setScannerReady(false);
        }
      }
    };

    initScanner();

    return () => {
      mounted = false;
      if (scannerRef.current) {
        scannerRef.current.stop().catch(() => {});
        scannerRef.current = null;
      }
    };
  }, [mode]);

  const handleQrScanned = async (data: string) => {
    // Stop scanner
    if (scannerRef.current) {
      await scannerRef.current.stop().catch(() => {});
    }

    // Process the scanned data
    await processPairingData(data);
  };

  const processPairingData = async (data: string) => {
    setLoading(true);
    setError(null);

    try {
      // Parse pairing code (JSON or base64 encoded)
      let pairingData: PairingData;
      try {
        pairingData = JSON.parse(data);
      } catch {
        try {
          const decoded = atob(data);
          pairingData = JSON.parse(decoded);
        } catch {
          throw new Error('Invalid pairing code format');
        }
      }

      // Validate pairing data
      if (!pairingData.host || !pairingData.port || !pairingData.code) {
        throw new Error('Invalid pairing data - missing required fields');
      }

      // Check if pairing code has expired
      if (pairingData.expiry && new Date(pairingData.expiry) < new Date()) {
        throw new Error('Pairing code has expired');
      }

      // Attempt pairing
      const name = deviceName.trim() || `Mobile ${navigator.platform || 'Device'}`;
      const connection = await P2PClient.pair(pairingData, name);

      // Save connection
      addDesktop(connection);
      onPaired();
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Pairing failed';
      setError(message);
      setLoading(false);

      // Restart scanner if in scan mode
      if (mode === 'scan' && scannerRef.current) {
        try {
          await scannerRef.current.start(
            { facingMode: 'environment' },
            { fps: 10, qrbox: { width: 250, height: 250 } },
            (decodedText) => handleQrScanned(decodedText),
            () => {}
          );
        } catch {
          // Scanner restart failed
        }
      }
    }
  };

  const handleManualPair = () => {
    if (!pairingCode.trim()) {
      setError('Please enter a pairing code');
      return;
    }
    processPairingData(pairingCode.trim());
  };

  const switchMode = (newMode: PairingMode) => {
    setError(null);
    setMode(newMode);
  };

  return (
    <div className="pairing-screen">
      <div className="pairing-card">
        <h1 className="pairing-title">ClaudeLander</h1>
        <p className="pairing-subtitle">Connect to your desktop</p>

        {/* Mode toggle */}
        <div className="pairing-mode-toggle">
          <button
            className={`mode-button ${mode === 'scan' ? 'active' : ''}`}
            onClick={() => switchMode('scan')}
          >
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M23 19a2 2 0 0 1-2 2h-5v-2h5V5h-5V3h5a2 2 0 0 1 2 2z" />
              <path d="M1 19a2 2 0 0 0 2 2h5v-2H3V5h5V3H3a2 2 0 0 0-2 2z" />
              <rect x="7" y="7" width="10" height="10" rx="1" />
            </svg>
            Scan QR
          </button>
          <button
            className={`mode-button ${mode === 'manual' ? 'active' : ''}`}
            onClick={() => switchMode('manual')}
          >
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M17 3a2.85 2.83 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z" />
            </svg>
            Manual
          </button>
        </div>

        {/* Device name input */}
        <div className="form-group">
          <label htmlFor="deviceName">Device Name (optional)</label>
          <input
            id="deviceName"
            type="text"
            placeholder="My Phone"
            value={deviceName}
            onChange={(e) => setDeviceName(e.target.value)}
            className="form-input"
          />
        </div>

        {/* QR Scanner mode */}
        {mode === 'scan' && (
          <div className="scanner-section">
            {cameraError ? (
              <div className="scanner-error">
                <p>Camera unavailable</p>
                <p className="scanner-error-detail">{cameraError}</p>
                <Button variant="secondary" onClick={() => switchMode('manual')}>
                  Enter code manually
                </Button>
              </div>
            ) : (
              <>
                <div id={scannerContainerId} className="scanner-container" />
                {!scannerReady && (
                  <div className="scanner-loading">
                    <span className="spinner" />
                    <p>Starting camera...</p>
                  </div>
                )}
                <p className="scanner-hint">Point camera at QR code on desktop</p>
              </>
            )}
          </div>
        )}

        {/* Manual entry mode */}
        {mode === 'manual' && (
          <div className="pairing-form">
            <div className="form-group">
              <label htmlFor="pairingCode">Pairing Code</label>
              <textarea
                id="pairingCode"
                placeholder="Paste pairing code from desktop..."
                value={pairingCode}
                onChange={(e) => setPairingCode(e.target.value)}
                className="form-textarea"
                rows={4}
              />
            </div>

            <Button
              variant="primary"
              size="lg"
              onClick={handleManualPair}
              loading={loading}
              disabled={!pairingCode.trim()}
              className="pairing-button"
            >
              Connect
            </Button>
          </div>
        )}

        {/* Error display */}
        {error && <div className="pairing-error">{error}</div>}

        {/* Loading overlay for scan mode */}
        {mode === 'scan' && loading && (
          <div className="pairing-loading">
            <span className="spinner" />
            <p>Connecting...</p>
          </div>
        )}

        <div className="pairing-help">
          <p>To pair:</p>
          <ol>
            <li>Open ClaudeLander on your desktop</li>
            <li>Go to Settings → API Server</li>
            <li>Click "Generate Pairing Code"</li>
            <li>{mode === 'scan' ? 'Scan the QR code' : 'Paste the code above'}</li>
          </ol>
        </div>
      </div>
    </div>
  );
}
