/**
 * APDU building, sending, and secure channel wrapping.
 *
 * - buildAPDU / parseAPDUResponse: serialization
 * - sendAPDU: raw NFC transceive
 * - sendSecureAPDU: transparent encryption/decryption when SC is active
 */
import { SecureChannel } from 'tapioca-card-sdk';
import { transceive } from '../nfc';
import { CLA, INS, SECURE_CHANNEL_REQUIRED_INS } from './constants';
import { checkResponse } from './errors';
import { APDUCommand, APDUResponse } from './types';

/** Serialize an APDUCommand to a byte array for transceive. */
export function buildAPDU(command: APDUCommand): number[] {
  const { cla, ins, p1, p2, data, le } = command;
  const bytes: number[] = [cla, ins, p1, p2];

  if (data && data.length > 0) {
    bytes.push(data.length);
    bytes.push(...data);
  } else {
    bytes.push(0x00);
  }

  if (le !== undefined) {
    bytes.push(le);
  } else if (data && data.length > 0) {
    bytes.push(0x00); // Le = max
  }

  return bytes;
}

/** Parse a raw NFC response into an APDUResponse. */
export function parseAPDUResponse(responseBytes: number[]): APDUResponse {
  if (responseBytes.length < 2) {
    throw new Error('Response too short');
  }
  const sw1 = responseBytes[responseBytes.length - 2];
  const sw2 = responseBytes[responseBytes.length - 1];
  const data = responseBytes.slice(0, responseBytes.length - 2);
  return new APDUResponse(data, sw1, sw2);
}

/** Send a raw APDU over NFC and return the parsed response. */
export async function sendAPDU(
  command: APDUCommand,
  check = true
): Promise<APDUResponse> {
  const bytes = buildAPDU(command);
  const responseBytes = await transceive(bytes);
  const response = parseAPDUResponse(responseBytes);
  if (check) {
    checkResponse(response.sw1, response.sw2);
  }
  return response;
}

/**
 * Check if a given INS code should use the secure channel when available.
 */
export function requiresSecureChannel(ins: number): boolean {
  return SECURE_CHANNEL_REQUIRED_INS.includes(ins);
}

/**
 * Send an APDU, transparently wrapping it in the secure channel if:
 * 1. A SecureChannel instance is provided and active
 * 2. The INS code is in the SECURE_CHANNEL_REQUIRED_INS list
 *
 */
export async function sendSecureAPDU(
  command: APDUCommand,
  secureChannel: SecureChannel | null,
  check = true
): Promise<APDUResponse> {
  // If no secure channel or not established, or command doesn't need it, send plain
  if (
    !secureChannel ||
    !secureChannel.isActive ||
    !requiresSecureChannel(command.ins)
  ) {
    return sendAPDU(command, check);
  }

  // Build the inner APDU as raw bytes
  const innerBytes = buildAPDU(command);

  // Use the SDK's SecureChannel to wrap the command.
  // We need a CardTransport adapter that uses our NFC transceive.
  const nfcTransport = {
    async transmit(cmd: Uint8Array): Promise<Uint8Array> {
      const nums = Array.from(cmd);
      const resp = await transceive(nums);
      return new Uint8Array(resp);
    },
  };

  // Send the inner command through the secure channel
  const resp = await secureChannel.send(
    nfcTransport,
    command.ins,
    command.p1,
    command.p2,
    command.data ? new Uint8Array(command.data) : undefined
  );

  // Convert SDK ApduResponse back to our APDUResponse
  const sw1 = (resp.sw >>> 8) & 0xff;
  const sw2 = resp.sw & 0xff;
  const apduResp = new APDUResponse(Array.from(resp.data), sw1, sw2);

  if (check) {
    checkResponse(sw1, sw2);
  }

  return apduResp;
}
