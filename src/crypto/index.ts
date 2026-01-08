/**
 * Crypto Service
 *
 * Handles E2E encryption using tweetnacl (pure JS, works in browsers).
 * Uses X25519 for key exchange and XSalsa20-Poly1305 for encryption.
 */

import nacl from 'tweetnacl';
import { encodeBase64, decodeBase64 } from 'tweetnacl-util';

export interface EncryptedMessage {
  ciphertext: string; // Base64 encoded
  nonce: string; // Base64 encoded
}

export class CryptoService {
  private keyPair: nacl.BoxKeyPair | null = null;
  private sharedSecret: Uint8Array | null = null;

  /**
   * Generate a new X25519 keypair for key exchange
   */
  async generateKeyPair(): Promise<void> {
    this.keyPair = nacl.box.keyPair();
  }

  /**
   * Get our public key in base64 format
   */
  getPublicKey(): string | null {
    if (!this.keyPair) return null;
    return encodeBase64(this.keyPair.publicKey);
  }

  /**
   * Compute shared secret from peer's public key using X25519
   */
  async computeSharedSecret(peerPublicKeyBase64: string): Promise<void> {
    if (!this.keyPair) {
      throw new Error('Key pair not generated');
    }

    const peerPublicKey = decodeBase64(peerPublicKeyBase64);
    // Compute shared secret using nacl.box.before (X25519)
    this.sharedSecret = nacl.box.before(peerPublicKey, this.keyPair.secretKey);
  }

  /**
   * Check if we have a shared secret for encryption
   */
  hasSharedSecret(): boolean {
    return this.sharedSecret !== null;
  }

  /**
   * Encrypt a message using the shared secret
   */
  async encrypt(plaintext: string): Promise<EncryptedMessage | null> {
    if (!this.sharedSecret) {
      console.error('No shared secret - cannot encrypt');
      return null;
    }

    const nonce = nacl.randomBytes(nacl.secretbox.nonceLength);
    const messageBytes = new TextEncoder().encode(plaintext);

    // Use secretbox with the shared secret (XSalsa20-Poly1305)
    const ciphertext = nacl.secretbox(messageBytes, nonce, this.sharedSecret);

    return {
      ciphertext: encodeBase64(ciphertext),
      nonce: encodeBase64(nonce),
    };
  }

  /**
   * Decrypt a message using the shared secret
   */
  async decrypt(ciphertextBase64: string, nonceBase64: string): Promise<string | null> {
    if (!this.sharedSecret) {
      console.error('No shared secret - cannot decrypt');
      return null;
    }

    try {
      const ciphertext = decodeBase64(ciphertextBase64);
      const nonce = decodeBase64(nonceBase64);

      const decrypted = nacl.secretbox.open(ciphertext, nonce, this.sharedSecret);
      if (!decrypted) {
        console.error('Decryption failed - authentication failed');
        return null;
      }

      return new TextDecoder().decode(decrypted);
    } catch (error) {
      console.error('Decryption error:', error);
      return null;
    }
  }

  /**
   * Generate a random token (for pairing codes, etc.)
   */
  static generateRandomToken(length: number = 32): string {
    const bytes = nacl.randomBytes(length);
    return encodeBase64(bytes);
  }

  /**
   * Hash a string using SHA-256 (via Web Crypto API)
   */
  static async hash(data: string): Promise<string> {
    const encoder = new TextEncoder();
    const dataBuffer = encoder.encode(data);
    const hashBuffer = await crypto.subtle.digest('SHA-256', dataBuffer);
    const hashArray = new Uint8Array(hashBuffer);
    return encodeBase64(hashArray);
  }

  /**
   * Clear all cryptographic material
   */
  clear(): void {
    if (this.keyPair) {
      // Zero out the secret key
      this.keyPair.secretKey.fill(0);
    }
    if (this.sharedSecret) {
      this.sharedSecret.fill(0);
    }
    this.keyPair = null;
    this.sharedSecret = null;
  }
}

// Singleton instance for the app
let cryptoInstance: CryptoService | null = null;

export function getCryptoService(): CryptoService {
  if (!cryptoInstance) {
    cryptoInstance = new CryptoService();
  }
  return cryptoInstance;
}

export function resetCryptoService(): void {
  if (cryptoInstance) {
    cryptoInstance.clear();
  }
  cryptoInstance = null;
}
