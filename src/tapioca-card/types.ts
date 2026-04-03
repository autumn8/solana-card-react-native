/**
 * Types for the Solana card React Native client.
 */

/** Raw APDU command structure. */
export interface APDUCommand {
  cla: number;
  ins: number;
  p1: number;
  p2: number;
  data?: number[];
  le?: number;
}

/** Parsed APDU response. */
export class APDUResponse {
  data: number[];
  sw1: number;
  sw2: number;
  statusWord: number;

  constructor(data: number[], sw1: number, sw2: number) {
    this.data = data;
    this.sw1 = sw1;
    this.sw2 = sw2;
    this.statusWord = (sw1 << 8) | sw2;
  }

  toString(): string {
    const hex = this.data.map((b) => b.toString(16).padStart(2, '0')).join('');
    return `APDUResponse(sw=${this.statusWord.toString(16).padStart(4, '0')}, data=${hex})`;
  }
}

/** Card status returned by INS_GET_STATUS. */
export interface TapiocaCardStatus {
  protocol_version: number;
  applet_version: number;
  pin_tries_left: number;
  pin_tries_max: number;
  puk_tries_left: number;
  puk_tries_max: number;
  is_seeded: boolean;
  secure_channel_active: boolean;
  setup_done: boolean;
}

/** Result from the secure channel handshake. */
export interface SecureChannelInitResponse {
  /** 32-byte X-coordinate of the card's ephemeral SECP256K1 public key. */
  ephemeralCoordX: Uint8Array;
  /** DER-encoded self-signature (ephemeral key signs coordX). */
  sig1: Uint8Array;
  /** DER-encoded authentikey cross-signature. */
  sig2: Uint8Array;
}
