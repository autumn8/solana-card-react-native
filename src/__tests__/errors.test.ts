import { describe, it, expect } from 'vitest';
import { TapiocaCardError, UninitializedSecureChannelError, mapErrorCode, checkResponse } from '../tapioca-card/errors';

describe('TapiocaCardError', () => {
  it('stores statusWord, code, and message', () => {
    const err = new TapiocaCardError(0x9c06, 'SW_UNAUTHORIZED', 'PIN not verified');
    expect(err.statusWord).toBe(0x9c06);
    expect(err.code).toBe('SW_UNAUTHORIZED');
    expect(err.message).toBe('PIN not verified');
    expect(err.name).toBe('TapiocaCardError');
  });

  it('stores remainingAttempts when provided', () => {
    const err = new TapiocaCardError(0x63c3, 'SW_PIN_FAILED', 'failed', 3);
    expect(err.remainingAttempts).toBe(3);
  });

  it('is an instance of Error', () => {
    const err = new TapiocaCardError(0x9000, 'OK', 'ok');
    expect(err).toBeInstanceOf(Error);
  });
});

describe('UninitializedSecureChannelError', () => {
  it('has correct name and message', () => {
    const err = new UninitializedSecureChannelError();
    expect(err.name).toBe('UninitializedSecureChannelError');
    expect(err.message).toContain('Secure channel not initialized');
  });
});

describe('mapErrorCode', () => {
  it('maps PIN failure with remaining tries', () => {
    const err = mapErrorCode(0x63, 0xc4);
    expect(err.code).toBe('SW_PIN_FAILED');
    expect(err.remainingAttempts).toBe(4);
    expect(err.statusWord).toBe(0x63c4);
  });

  it('maps PIN failure with 0 tries', () => {
    const err = mapErrorCode(0x63, 0xc0);
    expect(err.remainingAttempts).toBe(0);
  });

  it('maps known error codes', () => {
    expect(mapErrorCode(0x9c, 0x03).code).toBe('SW_SETUP_ALREADY_DONE');
    expect(mapErrorCode(0x9c, 0x04).code).toBe('SW_SETUP_NOT_DONE');
    expect(mapErrorCode(0x9c, 0x06).code).toBe('SW_UNAUTHORIZED');
    expect(mapErrorCode(0x9c, 0x0c).code).toBe('SW_IDENTITY_BLOCKED');
    expect(mapErrorCode(0x9c, 0x14).code).toBe('SW_SEED_NOT_IMPORTED');
    expect(mapErrorCode(0x9c, 0x21).code).toBe('SW_SC_UNINITIALIZED');
    expect(mapErrorCode(0x9c, 0x22).code).toBe('SW_SC_REQUIRED');
    expect(mapErrorCode(0x9c, 0x23).code).toBe('SW_SC_WRONG_MAC');
    expect(mapErrorCode(0x9c, 0x24).code).toBe('SW_SC_WRONG_IV');
    expect(mapErrorCode(0xff, 0x00).code).toBe('SW_RESET_TO_FACTORY');
    expect(mapErrorCode(0x6d, 0x00).code).toBe('SW_INS_NOT_SUPPORTED');
    expect(mapErrorCode(0x6e, 0x00).code).toBe('SW_CLA_NOT_SUPPORTED');
  });

  it('maps diagnostic crypto exception codes', () => {
    expect(mapErrorCode(0x9c, 0x53).code).toBe('SW_CRYPTO_EXCEPTION_DECRYPT');
    expect(mapErrorCode(0x9c, 0x73).code).toBe('SW_CRYPTO_EXCEPTION_DISPATCH');
  });

  it('maps diagnostic null/oob codes', () => {
    expect(mapErrorCode(0x9c, 0x60).code).toBe('SW_ARRAY_OOB_DECRYPT');
    expect(mapErrorCode(0x9c, 0x61).code).toBe('SW_NULL_PTR_DECRYPT');
    expect(mapErrorCode(0x9c, 0x80).code).toBe('SW_ARRAY_OOB_DISPATCH');
    expect(mapErrorCode(0x9c, 0x81).code).toBe('SW_NULL_PTR_DISPATCH');
    expect(mapErrorCode(0x9c, 0x6f).code).toBe('SW_UNKNOWN_DECRYPT');
    expect(mapErrorCode(0x9c, 0x8f).code).toBe('SW_UNKNOWN_DISPATCH');
  });

  it('returns SW_UNKNOWN for unrecognized codes', () => {
    expect(mapErrorCode(0xaa, 0xbb).code).toBe('SW_UNKNOWN');
  });
});

describe('checkResponse', () => {
  it('does not throw on 0x9000', () => {
    expect(() => checkResponse(0x90, 0x00)).not.toThrow();
  });

  it('does not throw on allowed SW', () => {
    expect(() => checkResponse(0xff, 0x00, 0xff00)).not.toThrow();
  });

  it('throws TapiocaCardError on unexpected SW', () => {
    expect(() => checkResponse(0x9c, 0x06)).toThrow(TapiocaCardError);
  });

  it('throws even if SW matches a known code but is not 9000 or allowed', () => {
    expect(() => checkResponse(0x63, 0xc3)).toThrow(TapiocaCardError);
  });
});
