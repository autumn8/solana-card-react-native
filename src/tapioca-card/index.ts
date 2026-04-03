export { TapiocaCard } from './protocol';
export { TapiocaCardError, UninitializedSecureChannelError, mapErrorCode, checkResponse } from './errors';
export { sendAPDU, sendSecureAPDU, buildAPDU, parseAPDUResponse, requiresSecureChannel } from './apduSecure';
export { APPLET_AID, CLA, INS, SIGN_P1, SOLANA_PATH, SECURE_CHANNEL_REQUIRED_INS } from './constants';
export type { APDUCommand, TapiocaCardStatus, SecureChannelInitResponse } from './types';
export { APDUResponse } from './types';
