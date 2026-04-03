/**
 * tapioca-card-react-native — React Native NFC client for the TapiocaApplet.
 *
 */
export {
  TapiocaCard,
  TapiocaCardError,
  APDUResponse,
} from './src/tapioca-card';
export type {
  APDUCommand,
  TapiocaCardStatus,
  SecureChannelInitResponse,
} from './src/tapioca-card';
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
} from './src/tapioca-card/constants';
