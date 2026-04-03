/** SolanaApplet AID: "Solana" + 0x00 */
export const APPLET_AID = [0x53, 0x6f, 0x6c, 0x61, 0x6e, 0x61, 0x00];

/** Command class byte for all SolanaApplet commands. */
export const CLA = 0xb0;

/** Instruction codes. */
export const INS = {
  SETUP:                  0x2a,
  GET_STATUS:             0x3c,
  CARD_LABEL:             0x3d,
  VERIFY_PIN:             0x42,
  CHANGE_PIN:             0x44,
  UNBLOCK_PIN:            0x46,
  IMPORT_SEED:            0x6c,
  GET_PUBLIC_KEY:         0x6d,
  SIGN_TX:                0x6f,
  EXPORT_AUTHENTIKEY:     0x73,
  RESET_SEED:             0x77,
  INIT_SECURE_CHANNEL:    0x81,
  PROCESS_SECURE_CHANNEL: 0x82,
  RESET_TO_FACTORY:       0xff,
} as const;

/** P1 flags for INS_SIGN_TX. */
export const SIGN_P1 = {
  FIRST:        0x01,
  CONTINUATION: 0x00,
  LAST:         0x80,
  FIRST_LAST:   0x81,
} as const;

/** Default Solana BIP-44 path: m/44'/501'/0' (all hardened). */
export const SOLANA_PATH = [0x8000002c, 0x800001f5, 0x80000000] as const;

/** INS codes that should be sent through the secure channel when available. */
export const SECURE_CHANNEL_REQUIRED_INS: readonly number[] = [
  INS.IMPORT_SEED,
  INS.RESET_SEED,
  INS.GET_PUBLIC_KEY,
  INS.SIGN_TX,
  INS.VERIFY_PIN,
  INS.CHANGE_PIN,
  INS.UNBLOCK_PIN,
  INS.RESET_TO_FACTORY,
];

export const PIN_MIN_SIZE = 4;
export const PIN_MAX_SIZE = 16;
export const LABEL_MAX_SIZE = 64;
export const SIGN_CHUNK_SIZE = 200;
