import { describe, it, expect } from 'vitest';
import { APDUResponse } from '../tapioca-card/types';

describe('APDUResponse', () => {
  it('computes statusWord from sw1 and sw2', () => {
    const resp = new APDUResponse([0xaa, 0xbb], 0x90, 0x00);
    expect(resp.statusWord).toBe(0x9000);
    expect(resp.sw1).toBe(0x90);
    expect(resp.sw2).toBe(0x00);
    expect(resp.data).toEqual([0xaa, 0xbb]);
  });

  it('computes statusWord for error responses', () => {
    const resp = new APDUResponse([], 0x63, 0xc2);
    expect(resp.statusWord).toBe(0x63c2);
  });

  it('toString includes hex data and status word', () => {
    const resp = new APDUResponse([0xde, 0xad], 0x90, 0x00);
    const str = resp.toString();
    expect(str).toContain('9000');
    expect(str).toContain('dead');
  });

  it('handles empty data', () => {
    const resp = new APDUResponse([], 0x6d, 0x00);
    expect(resp.data).toEqual([]);
    expect(resp.statusWord).toBe(0x6d00);
  });
});
