/**
 * Error types.
 */

/** Base error for Tapioca card operations. */
export class TapiocaCardError extends Error {
  /** Raw 2-byte status word from the card. */
  readonly statusWord: number;
  /** Human-readable error code name. */
  readonly code: string;
  /** Remaining PIN/PUK attempts (only for 0x63Cx responses). */
  readonly remainingAttempts?: number;

  constructor(
    statusWord: number,
    code: string,
    message: string,
    remainingAttempts?: number
  ) {
    super(message);
    this.name = 'TapiocaCardError';
    this.statusWord = statusWord;
    this.code = code;
    this.remainingAttempts = remainingAttempts;
  }
}

/** Thrown when a secure channel operation is attempted without a handshake. */
export class UninitializedSecureChannelError extends Error {
  constructor() {
    super('Secure channel not initialized — call initSecureChannel() first');
    this.name = 'UninitializedSecureChannelError';
  }
}

/** Map a status word to a named TapiocaCardError. */
export function mapErrorCode(sw1: number, sw2: number): TapiocaCardError {
  const sw = (sw1 << 8) | sw2;

  // PIN/PUK failure: 0x63Cx where x = remaining tries
  if (sw1 === 0x63 && (sw2 & 0xf0) === 0xc0) {
    const remaining = sw2 & 0x0f;
    return new TapiocaCardError(
      sw,
      'SW_PIN_FAILED',
      `PIN/PUK verification failed — ${remaining} attempts remaining`,
      remaining
    );
  }

  const map: Record<number, [string, string]> = {
    0x6d00: ['SW_INS_NOT_SUPPORTED', 'Instruction not supported'],
    0x6e00: ['SW_CLA_NOT_SUPPORTED', 'Class not supported (expected 0xB0)'],
    0x9c03: ['SW_SETUP_ALREADY_DONE', 'Card setup has already been completed'],
    0x9c04: ['SW_SETUP_NOT_DONE', 'Card setup required before this command'],
    0x9c05: ['SW_UNSUPPORTED_FEATURE', 'Feature not supported'],
    0x9c06: ['SW_UNAUTHORIZED', 'PIN not verified in this session'],
    0x9c0c: [
      'SW_IDENTITY_BLOCKED',
      'PIN/PUK retry counter exhausted — identity blocked',
    ],
    0x9c0f: ['SW_INVALID_PARAMETER', 'Invalid parameter or data format'],
    0x9c14: [
      'SW_SEED_NOT_IMPORTED',
      'No seed imported — call importSeed() first',
    ],
    0x9c20: ['SW_NOT_IMPLEMENTED', 'Feature not yet implemented'],
    0x9c21: ['SW_SC_UNINITIALIZED', 'Secure channel not initialized'],
    0x9c22: ['SW_SC_REQUIRED', 'Secure channel required for this command'],
    0x9c23: ['SW_SC_WRONG_MAC', 'Secure channel MAC verification failed'],
    0x9c24: ['SW_SC_WRONG_IV', 'Secure channel IV invalid or replayed'],
    0xff00: ['SW_RESET_TO_FACTORY', 'Factory reset completed'],
  };

  const entry = map[sw];
  if (entry) return new TapiocaCardError(sw, entry[0], entry[1]);

  // Diagnostic codes from the on-card try/catch handlers
  if (sw >= 0x9c50 && sw <= 0x9c5f) {
    return new TapiocaCardError(
      sw,
      'SW_CRYPTO_EXCEPTION_DECRYPT',
      `CryptoException during SC decrypt (reason=${sw & 0x0f})`
    );
  }
  if (sw >= 0x9c70 && sw <= 0x9c7f) {
    return new TapiocaCardError(
      sw,
      'SW_CRYPTO_EXCEPTION_DISPATCH',
      `CryptoException during command dispatch (reason=${sw & 0x0f})`
    );
  }
  if (sw === 0x9c60)
    return new TapiocaCardError(
      sw,
      'SW_ARRAY_OOB_DECRYPT',
      'ArrayIndexOutOfBounds in SC decrypt'
    );
  if (sw === 0x9c61)
    return new TapiocaCardError(
      sw,
      'SW_NULL_PTR_DECRYPT',
      'NullPointerException in SC decrypt'
    );
  if (sw === 0x9c80)
    return new TapiocaCardError(
      sw,
      'SW_ARRAY_OOB_DISPATCH',
      'ArrayIndexOutOfBounds in command dispatch'
    );
  if (sw === 0x9c81)
    return new TapiocaCardError(
      sw,
      'SW_NULL_PTR_DISPATCH',
      'NullPointerException in command dispatch'
    );
  if (sw === 0x9c6f)
    return new TapiocaCardError(
      sw,
      'SW_UNKNOWN_DECRYPT',
      'Unknown exception in SC decrypt'
    );
  if (sw === 0x9c8f)
    return new TapiocaCardError(
      sw,
      'SW_UNKNOWN_DISPATCH',
      'Unknown exception in command dispatch'
    );

  return new TapiocaCardError(
    sw,
    'SW_UNKNOWN',
    `Unknown error: 0x${sw.toString(16).toUpperCase().padStart(4, '0')}`
  );
}

/** Throw a TapiocaCardError if SW !== 0x9000 (and not an expected special SW). */
export function checkResponse(
  sw1: number,
  sw2: number,
  allowedSw?: number
): void {
  const sw = (sw1 << 8) | sw2;
  if (sw === 0x9000) return;
  if (allowedSw !== undefined && sw === allowedSw) return;
  throw mapErrorCode(sw1, sw2);
}
