/**
 * NFC transport layer — thin wrapper around react-native-nfc-manager.
 *
 * Manage the IsoDep session lifecycle. APDU transceive happens in apduSecure.ts.
 */
import NfcManager, { NfcTech } from 'react-native-nfc-manager';

/** Check if NFC hardware is available on this device. */
export async function isNfcSupported(): Promise<boolean> {
  return NfcManager.isSupported();
}

/**
 * Start an NFC IsoDep session.
 * On Android this opens the NFC discovery dialog.
 * On iOS this presents the NFC scanning sheet.
 */
export async function startConnection(): Promise<void> {
  await NfcManager.start();
  await NfcManager.requestTechnology([NfcTech.IsoDep]);
}

/** Close the current NFC session. */
export async function closeConnection(): Promise<void> {
  await NfcManager.cancelTechnologyRequest();
}

/** Set the iOS NFC alert message (no-op on Android). */
export async function setiOSMessage(message: string): Promise<void> {
  await NfcManager.setAlertMessageIOS(message);
}

/** Dismiss the iOS NFC sheet with an error message (no-op on Android). */
export async function setiOSError(message: string): Promise<void> {
  await NfcManager.invalidateSessionWithErrorIOS(message);
}

/**
 * Send raw bytes to the card via IsoDep transceive.
 * Returns the full response bytes (data + SW1 SW2).
 */
export async function transceive(commandBytes: number[]): Promise<number[]> {
  return NfcManager.isoDepHandler.transceive(commandBytes);
}
