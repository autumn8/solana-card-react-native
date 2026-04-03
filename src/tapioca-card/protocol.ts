/**
 * TapiocaCard — main public API class.
 *
 */
import { Platform } from 'react-native';
import { SecureChannel } from 'tapioca-card-sdk';
import {
  isNfcSupported,
  startConnection,
  closeConnection,
  setiOSMessage,
  setiOSError,
  transceive,
} from '../nfc';
import {
  APPLET_AID,
  CLA,
  INS,
  SIGN_P1,
  SOLANA_PATH,
  PIN_MIN_SIZE,
  PIN_MAX_SIZE,
  LABEL_MAX_SIZE,
  SIGN_CHUNK_SIZE,
} from './constants';
import { TapiocaCardError, checkResponse, mapErrorCode } from './errors';
import {
  sendAPDU,
  sendSecureAPDU,
  parseAPDUResponse,
  buildAPDU,
} from './apduSecure';
import {
  APDUCommand,
  APDUResponse,
  TapiocaCardStatus,
  SecureChannelInitResponse,
} from './types';

export class TapiocaCard {
  private secureChannel: SecureChannel;
  private status: TapiocaCardStatus | null = null;
  private pinVerified = false;
  private _authentikeyBytes: Uint8Array | null = null;

  constructor() {
    this.secureChannel = new SecureChannel();
  }

  // ── NFC session management ─────────────────────────────────────────────

  /**
   * Start NFC session and select the applet.
   */
  async startNfcSession(): Promise<void> {
    await startConnection();
    await this.selectApplet();
  }

  /**
   * End the NFC session.
   */
  async endNfcSession(): Promise<void> {
    await closeConnection();
  }

  /**
   * Platform-aware NFC session wrapper.
   * Handles start/select/execute/close with platform-specific error handling.
   *
   * @example
   * ```ts
   * const status = await card.nfcWrapper(async () => {
   *   return card.getStatus();
   * });
   * ```
   */
  async nfcWrapper<T>(callback: () => Promise<T>): Promise<T> {
    const supported = await isNfcSupported();
    if (!supported) {
      throw new Error('NFC is not supported on this device');
    }

    try {
      if (Platform.OS === 'android') {
        await this.startNfcSession();
        return await callback();
      } else {
        // iOS: start connection first, then select in callback context
        await startConnection();
        await this.selectApplet();
        return await callback();
      }
    } catch (err) {
      if (Platform.OS === 'ios' && err instanceof Error) {
        await setiOSError(err.message).catch(() => {});
      }
      throw err;
    } finally {
      await this.endNfcSession().catch(() => {});
    }
  }

  /** Set the iOS NFC scanning sheet message. */
  async setiOSMessage(message: string): Promise<void> {
    await setiOSMessage(message);
  }

  // ── Card management ────────────────────────────────────────────────────

  /**
   * SELECT the SolanaApplet by AID.
   * Resets secure channel and local PIN state (new session).
   */
  async selectApplet(): Promise<void> {
    this.secureChannel.reset();
    this.pinVerified = false;
    this.status = null;

    const cmd: APDUCommand = {
      cla: 0x00,
      ins: 0xa4,
      p1: 0x04,
      p2: 0x00,
      data: APPLET_AID,
    };
    await sendAPDU(cmd);
  }

  /**
   * Fetch the card status (no authentication required).
   */
  async getStatus(): Promise<TapiocaCardStatus> {
    const resp = await sendAPDU({
      cla: CLA,
      ins: INS.GET_STATUS,
      p1: 0x00,
      p2: 0x00,
    });
    const d = resp.data;
    this.status = {
      protocol_version: (d[0] << 8) | d[1],
      applet_version: (d[2] << 8) | d[3],
      pin_tries_left: d[4],
      pin_tries_max: d[5],
      puk_tries_left: d[6],
      puk_tries_max: d[7],
      is_seeded: d[8] === 0x01,
      secure_channel_active: d[9] === 0x01,
      setup_done: d[10] === 0x01,
    };
    return this.status;
  }

  /**
   * Return cached status, fetching from card if not yet cached.
   */
  async getCachedStatus(): Promise<TapiocaCardStatus> {
    if (this.status) return this.status;
    return this.getStatus();
  }

  /**
   * First-time card setup — sets PIN and PUK.
   * Automatically establishes secure channel.
   *
   * @param pin PIN string (4-16 characters)
   * @param puk PUK string (4-16 characters)
   */
  async setup(pin: string, puk: string): Promise<void> {
    const pinBytes = this.encodePin(pin);
    const pukBytes = this.encodePin(puk);
    const data = [pinBytes.length, ...pinBytes, pukBytes.length, ...pukBytes];
    await sendSecureAPDU(
      { cla: CLA, ins: INS.SETUP, p1: 0x00, p2: 0x00, data },
      this.secureChannel
    );
  }

  // ── Card info helpers ──────────────────────────────────────────────────

  /**
   * Get a structured summary of card state.
   */
  async getCardInfo(): Promise<{
    appletVersion: string;
    protocolVersion: string;
    setupDone: boolean;
    isSeeded: boolean;
    pinTriesLeft: number;
    pukTriesLeft: number;
  }> {
    const s = await this.getStatus();
    return {
      appletVersion: `${(s.applet_version >> 8) & 0xff}.${s.applet_version & 0xff}`,
      protocolVersion: `${(s.protocol_version >> 8) & 0xff}.${s.protocol_version & 0xff}`,
      setupDone: s.setup_done,
      isSeeded: s.is_seeded,
      pinTriesLeft: s.pin_tries_left,
      pukTriesLeft: s.puk_tries_left,
    };
  }

  /** Check if a seed has been imported. */
  async isSeeded(): Promise<boolean> {
    const s = await this.getCachedStatus();
    return s.is_seeded;
  }

  // ── Secure channel ─────────────────────────────────────────────────────

  /**
   * Perform the ECDH secure channel handshake.
   * Establishes the secure channel.
   * After this call, sensitive commands are automatically encrypted.
   */
  async initSecureChannel(): Promise<SecureChannelInitResponse> {
    // Build an NFC-backed CardTransport for the SDK's SecureChannel
    const nfcTransport = {
      async transmit(cmd: Uint8Array): Promise<Uint8Array> {
        const resp = await transceive(Array.from(cmd));
        return new Uint8Array(resp);
      },
    };

    const result = await this.secureChannel.handshake(nfcTransport);
    return {
      ephemeralCoordX: result.ephemeralCoordX,
      sig1: result.sig1,
      sig2: result.sig2,
    };
  }

  /** Whether the secure channel is currently active. */
  isSecureChannelEstablished(): boolean {
    return this.secureChannel.isActive;
  }

  // ── Authentikey ────────────────────────────────────────────────────────

  /**
   * Export the card's persistent SECP256K1 identity public key (65 bytes).
   */
  async getAuthentikey(): Promise<Uint8Array> {
    const nfcTransport = {
      async transmit(cmd: Uint8Array): Promise<Uint8Array> {
        const resp = await transceive(Array.from(cmd));
        return new Uint8Array(resp);
      },
    };
    this._authentikeyBytes =
      await this.secureChannel.exportAuthentikey(nfcTransport);
    return this._authentikeyBytes;
  }

  /** Return the cached authentikey bytes, or null if not yet fetched. */
  get authentikeyBytes(): Uint8Array | null {
    return this._authentikeyBytes;
  }

  // ── PIN management ─────────────────────────────────────────────────────

  /**
   * Verify PIN for the current NFC session.
   * Automatically uses secure channel if established.
   *
   * @param pin PIN string
   * @throws TapiocaCardError with remainingAttempts on wrong PIN
   */
  async verifyPIN(pin: string): Promise<void> {
    const pinBytes = this.encodePin(pin);
    try {
      await sendSecureAPDU(
        { cla: CLA, ins: INS.VERIFY_PIN, p1: 0x00, p2: 0x00, data: pinBytes },
        this.secureChannel
      );
      this.pinVerified = true;
    } catch (err) {
      this.pinVerified = false;
      throw err;
    }
  }

  /**
   * Change the PIN (requires PIN verified in current session).
   */
  async changePIN(oldPin: string, newPin: string): Promise<void> {
    const oldBytes = this.encodePin(oldPin);
    const newBytes = this.encodePin(newPin);
    const data = [oldBytes.length, ...oldBytes, newBytes.length, ...newBytes];
    await sendSecureAPDU(
      { cla: CLA, ins: INS.CHANGE_PIN, p1: 0x00, p2: 0x00, data },
      this.secureChannel
    );
  }

  /**
   * Unblock a locked PIN using the PUK.
   */
  async unblockPIN(puk: string, newPin: string): Promise<void> {
    const pukBytes = this.encodePin(puk);
    const newBytes = this.encodePin(newPin);
    const data = [pukBytes.length, ...pukBytes, newBytes.length, ...newBytes];
    await sendSecureAPDU(
      { cla: CLA, ins: INS.UNBLOCK_PIN, p1: 0x00, p2: 0x00, data },
      this.secureChannel
    );
  }

  /** Check if PIN has been verified in the current session (local state). */
  isPINVerified(): boolean {
    return this.pinVerified;
  }

  /**
   * Guard: run an operation only if PIN is verified, else throw.
   */
  async withPINVerification<T>(operation: () => Promise<T>): Promise<T> {
    if (!this.pinVerified) {
      throw new TapiocaCardError(
        0x9c06,
        'SW_UNAUTHORIZED',
        'PIN not verified — call verifyPIN() first'
      );
    }
    return operation();
  }

  // ── Seed & key management ──────────────────────────────────────────────

  /**
   * Import a 64-byte BIP-39 seed.
   * Returns the 32-byte Ed25519 public key at m/44'/501'/0'.
   *
   * Takes ~2,700 ms on J3R180.
   */
  async importSeed(seed: Uint8Array): Promise<Uint8Array> {
    if (seed.length !== 64) {
      throw new Error('Seed must be exactly 64 bytes');
    }
    const resp = await sendSecureAPDU(
      {
        cla: CLA,
        ins: INS.IMPORT_SEED,
        p1: 0x00,
        p2: 0x00,
        data: Array.from(seed),
      },
      this.secureChannel
    );
    this.status = null; // invalidate cache (is_seeded changed)
    return new Uint8Array(resp.data);
  }

  /**
   * Wipe the seed and master key material.
   */
  async resetSeed(): Promise<void> {
    await sendSecureAPDU(
      { cla: CLA, ins: INS.RESET_SEED, p1: 0x00, p2: 0x00 },
      this.secureChannel
    );
    this.status = null;
  }

  /**
   * Derive and return the 32-byte Ed25519 public key at the given path.
   * Returns a raw 32-byte pubkey
   * (Ed25519 has no chain code at the public level).
   *
   * @param path Array of hardened BIP-44 indexes (defaults to m/44'/501'/0')
   *
   * Takes ~2,700 ms on J3R180.
   */
  async getPublicKey(
    path: readonly number[] = SOLANA_PATH
  ): Promise<Uint8Array> {
    const data: number[] = [path.length];
    for (const idx of path) {
      data.push(
        (idx >>> 24) & 0xff,
        (idx >>> 16) & 0xff,
        (idx >>> 8) & 0xff,
        idx & 0xff
      );
    }
    const resp = await sendSecureAPDU(
      { cla: CLA, ins: INS.GET_PUBLIC_KEY, p1: 0x00, p2: 0x00, data },
      this.secureChannel
    );
    return new Uint8Array(resp.data);
  }

  /**
   * Get the Solana address (Base58-encoded 32-byte Ed25519 pubkey) at the
   * default path m/44'/501'/0'.
   *
   * Convenience wrapper — requires a Base58 encoder (not included).
   */
  async getPublicKeyBytes(path?: readonly number[]): Promise<Uint8Array> {
    return this.getPublicKey(path);
  }

  // ── Transaction signing ────────────────────────────────────────────────

  /**
   * Sign a Solana transaction message (blind signing).
   *
   * @param message Serialized transaction message bytes (max 1,200 bytes).
   *   Output of `transaction.serializeMessage()` from @solana/web3.js.
   * @param path Derivation path (defaults to m/44'/501'/0')
   * @returns 64-byte Ed25519 signature
   *
   * Total time: ~4,200 ms on J3R180 (2,700 ms derivation + 1,440 ms signing).
   */
  async signTransaction(
    message: Uint8Array,
    path: readonly number[] = SOLANA_PATH
  ): Promise<Uint8Array> {
    // Build path header
    const header: number[] = [path.length];
    for (const idx of path) {
      header.push(
        (idx >>> 24) & 0xff,
        (idx >>> 16) & 0xff,
        (idx >>> 8) & 0xff,
        idx & 0xff
      );
    }

    const firstMsgCap = SIGN_CHUNK_SIZE - header.length;
    const firstMsgLen = Math.min(message.length, firstMsgCap);
    const firstData = [...header, ...Array.from(message.slice(0, firstMsgLen))];
    const remaining = message.slice(firstMsgLen);

    if (remaining.length === 0) {
      // Single chunk
      const resp = await sendSecureAPDU(
        {
          cla: CLA,
          ins: INS.SIGN_TX,
          p1: SIGN_P1.FIRST_LAST,
          p2: 0x00,
          data: firstData,
        },
        this.secureChannel
      );
      return new Uint8Array(resp.data);
    }

    // Multi-chunk: first
    await sendSecureAPDU(
      {
        cla: CLA,
        ins: INS.SIGN_TX,
        p1: SIGN_P1.FIRST,
        p2: 0x00,
        data: firstData,
      },
      this.secureChannel
    );

    // Middle + last
    let offset = 0;
    while (offset < remaining.length) {
      const end = Math.min(offset + SIGN_CHUNK_SIZE, remaining.length);
      const chunk = Array.from(remaining.slice(offset, end));
      const isLast = end >= remaining.length;

      if (isLast) {
        const resp = await sendSecureAPDU(
          {
            cla: CLA,
            ins: INS.SIGN_TX,
            p1: SIGN_P1.LAST,
            p2: 0x00,
            data: chunk,
          },
          this.secureChannel
        );
        return new Uint8Array(resp.data);
      } else {
        await sendSecureAPDU(
          {
            cla: CLA,
            ins: INS.SIGN_TX,
            p1: SIGN_P1.CONTINUATION,
            p2: 0x00,
            data: chunk,
          },
          this.secureChannel
        );
      }
      offset = end;
    }

    throw new Error('signTransaction: unexpected end of chunking');
  }

  // ── Card label ─────────────────────────────────────────────────────────

  /**
   * Read the card label (no authentication required).
   */
  async getLabel(): Promise<string> {
    const resp = await sendAPDU({
      cla: CLA,
      ins: INS.CARD_LABEL,
      p1: 0x00,
      p2: 0x00,
    });
    const d = resp.data;
    const len = d[0];
    if (len === 0) return '';
    const bytes = new Uint8Array(d.slice(1, 1 + len));
    return new TextDecoder().decode(bytes);
  }

  /**
   * Set the card label (requires PIN verified).
   */
  async setLabel(label: string): Promise<void> {
    const encoded = Array.from(new TextEncoder().encode(label));
    if (encoded.length > LABEL_MAX_SIZE) {
      throw new Error(
        `Label too long: ${encoded.length} bytes (max ${LABEL_MAX_SIZE})`
      );
    }
    const data = [encoded.length, ...encoded];
    await sendSecureAPDU(
      { cla: CLA, ins: INS.CARD_LABEL, p1: 0x01, p2: 0x00, data },
      this.secureChannel
    );
  }

  // ── Factory reset ──────────────────────────────────────────────────────

  /**
   * Factory reset — wipes PIN, PUK, seed, label, secure channel.
   * Requires PIN verified. Card returns to uninitialized state.
   */
  async resetToFactory(): Promise<void> {
    await sendSecureAPDU(
      { cla: CLA, ins: INS.RESET_TO_FACTORY, p1: 0x00, p2: 0x00 },
      this.secureChannel,
      false // don't check SW — factory reset returns 0xFF00
    );
    this.status = null;
    this.pinVerified = false;
    this.secureChannel.reset();
  }

  // ── Capabilities / info (convenience) ──────────────────────────────────

  /**
   * Get comprehensive card capabilities and session state.
   */
  async getCapabilities(): Promise<{
    status: TapiocaCardStatus;
    secureChannelActive: boolean;
    pinVerified: boolean;
    authentikeyAvailable: boolean;
  }> {
    const status = await this.getStatus();
    return {
      status,
      secureChannelActive: this.secureChannel.isActive,
      pinVerified: this.pinVerified,
      authentikeyAvailable: this._authentikeyBytes !== null,
    };
  }

  // ── Private helpers ────────────────────────────────────────────────────

  private encodePin(pin: string): number[] {
    const bytes = Array.from(new TextEncoder().encode(pin));
    if (bytes.length < PIN_MIN_SIZE || bytes.length > PIN_MAX_SIZE) {
      throw new Error(
        `PIN must be ${PIN_MIN_SIZE}-${PIN_MAX_SIZE} bytes, got ${bytes.length}`
      );
    }
    return bytes;
  }
}
