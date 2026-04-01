/**
 * solana-card-react-native — React Native NFC client for the SolanaApplet.
 *
 */
export { SolanaCard, SolanaCardError, APDUResponse } from './src/solana';
export type {
  APDUCommand,
  SolanaCardStatus,
  SecureChannelInitResponse,
} from './src/solana';
export {
  isNfcSupported,
  startConnection,
  closeConnection,
  setiOSMessage,
  setiOSError,
} from './src/nfc';
export {
  INS,
  SOLANA_PATH,
  SIGN_P1,
  CLA,
  APPLET_AID,
} from './src/solana/constants';
