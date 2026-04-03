import { describe, it, expect } from 'vitest';
import { APPLET_AID, CLA, INS, SIGN_P1, SOLANA_PATH, SECURE_CHANNEL_REQUIRED_INS } from '../tapioca-card/constants';

describe('constants', () => {
  it('APPLET_AID is number[] spelling "Solana\\0"', () => {
    expect(APPLET_AID).toEqual([0x53, 0x6f, 0x6c, 0x61, 0x6e, 0x61, 0x00]);
    const decoded = String.fromCharCode(...APPLET_AID.slice(0, 6));
    expect(decoded).toBe('Solana');
  });

  it('CLA is 0xB0', () => {
    expect(CLA).toBe(0xb0);
  });

  it('all INS codes are unique', () => {
    const values = Object.values(INS);
    expect(new Set(values).size).toBe(values.length);
  });

  it('SIGN_P1 FIRST_LAST = FIRST | LAST', () => {
    expect(SIGN_P1.FIRST_LAST).toBe(SIGN_P1.FIRST | SIGN_P1.LAST);
  });

  it('SOLANA_PATH is m/44\'/501\'/0\'', () => {
    expect(SOLANA_PATH[0]).toBe(0x8000002c); // 44'
    expect(SOLANA_PATH[1]).toBe(0x800001f5); // 501'
    expect(SOLANA_PATH[2]).toBe(0x80000000); // 0'
  });

  it('SECURE_CHANNEL_REQUIRED_INS includes all sensitive operations', () => {
    expect(SECURE_CHANNEL_REQUIRED_INS).toContain(INS.VERIFY_PIN);
    expect(SECURE_CHANNEL_REQUIRED_INS).toContain(INS.IMPORT_SEED);
    expect(SECURE_CHANNEL_REQUIRED_INS).toContain(INS.SIGN_TX);
    expect(SECURE_CHANNEL_REQUIRED_INS).not.toContain(INS.GET_STATUS);
    expect(SECURE_CHANNEL_REQUIRED_INS).not.toContain(INS.CARD_LABEL);
  });
});
