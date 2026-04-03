import { describe, it, expect, vi, beforeEach } from 'vitest';
import { buildAPDU, parseAPDUResponse, requiresSecureChannel } from '../tapioca-card/apduSecure';
import { INS, SECURE_CHANNEL_REQUIRED_INS } from '../tapioca-card/constants';

describe('buildAPDU', () => {
  it('builds header-only APDU', () => {
    const bytes = buildAPDU({ cla: 0xb0, ins: 0x3c, p1: 0x00, p2: 0x00 });
    expect(bytes).toEqual([0xb0, 0x3c, 0x00, 0x00, 0x00]);
  });

  it('builds APDU with data', () => {
    const bytes = buildAPDU({
      cla: 0xb0, ins: 0x42, p1: 0x00, p2: 0x00,
      data: [0x31, 0x32, 0x33, 0x34],
    });
    expect(bytes).toEqual([
      0xb0, 0x42, 0x00, 0x00,
      0x04,                     // Lc
      0x31, 0x32, 0x33, 0x34,   // data
      0x00,                     // Le
    ]);
  });

  it('appends Le when data is present', () => {
    const bytes = buildAPDU({
      cla: 0xb0, ins: 0x42, p1: 0x00, p2: 0x00,
      data: [0x01],
    });
    expect(bytes[bytes.length - 1]).toBe(0x00);
  });

  it('uses custom Le when specified', () => {
    const bytes = buildAPDU({
      cla: 0xb0, ins: 0x42, p1: 0x00, p2: 0x00,
      data: [0x01],
      le: 0x10,
    });
    expect(bytes[bytes.length - 1]).toBe(0x10);
  });

  it('uses Le from field when no data', () => {
    const bytes = buildAPDU({
      cla: 0xb0, ins: 0x42, p1: 0x00, p2: 0x00,
      le: 0x20,
    });
    expect(bytes).toEqual([0xb0, 0x42, 0x00, 0x00, 0x00, 0x20]);
  });

  it('handles empty data array as no data', () => {
    const bytes = buildAPDU({
      cla: 0xb0, ins: 0x3c, p1: 0x00, p2: 0x00,
      data: [],
    });
    expect(bytes).toEqual([0xb0, 0x3c, 0x00, 0x00, 0x00]);
  });
});

describe('parseAPDUResponse', () => {
  it('parses response with data', () => {
    const resp = parseAPDUResponse([0xaa, 0xbb, 0x90, 0x00]);
    expect(resp.sw1).toBe(0x90);
    expect(resp.sw2).toBe(0x00);
    expect(resp.data).toEqual([0xaa, 0xbb]);
    expect(resp.statusWord).toBe(0x9000);
  });

  it('parses status-only response', () => {
    const resp = parseAPDUResponse([0x6d, 0x00]);
    expect(resp.sw1).toBe(0x6d);
    expect(resp.sw2).toBe(0x00);
    expect(resp.data).toEqual([]);
  });

  it('throws on response shorter than 2 bytes', () => {
    expect(() => parseAPDUResponse([0x90])).toThrow('Response too short');
    expect(() => parseAPDUResponse([])).toThrow('Response too short');
  });
});

describe('requiresSecureChannel', () => {
  it('returns true for sensitive INS codes', () => {
    expect(requiresSecureChannel(INS.VERIFY_PIN)).toBe(true);
    expect(requiresSecureChannel(INS.IMPORT_SEED)).toBe(true);
    expect(requiresSecureChannel(INS.SIGN_TX)).toBe(true);
    expect(requiresSecureChannel(INS.CHANGE_PIN)).toBe(true);
    expect(requiresSecureChannel(INS.UNBLOCK_PIN)).toBe(true);
    expect(requiresSecureChannel(INS.RESET_SEED)).toBe(true);
    expect(requiresSecureChannel(INS.GET_PUBLIC_KEY)).toBe(true);
    expect(requiresSecureChannel(INS.RESET_TO_FACTORY)).toBe(true);
  });

  it('returns false for non-sensitive INS codes', () => {
    expect(requiresSecureChannel(INS.GET_STATUS)).toBe(false);
    expect(requiresSecureChannel(INS.CARD_LABEL)).toBe(false);
    expect(requiresSecureChannel(INS.EXPORT_AUTHENTIKEY)).toBe(false);
    expect(requiresSecureChannel(INS.INIT_SECURE_CHANNEL)).toBe(false);
  });
});
