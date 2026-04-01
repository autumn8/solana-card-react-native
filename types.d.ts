/**
 * Minimal type declarations for react-native-nfc-manager.
 * These cover the subset of the API used by this package.
 */
declare module 'react-native-nfc-manager' {
  export enum NfcTech {
    Ndef = 'Ndef',
    NfcA = 'NfcA',
    NfcB = 'NfcB',
    NfcF = 'NfcF',
    NfcV = 'NfcV',
    IsoDep = 'IsoDep',
    MifareClassic = 'MifareClassic',
    MifareUltralight = 'MifareUltralight',
    MifareIOS = 'mifare',
    Iso15693IOS = 'iso15693',
    FelicaIOS = 'felica',
  }

  export enum NfcEvents {
    DiscoverTag = 'NfcManagerDiscoverTag',
    SessionClosed = 'NfcManagerSessionClosed',
    StateChanged = 'NfcManagerStateChanged',
  }

  interface IsoDepHandler {
    transceive(bytes: number[]): Promise<number[]>;
  }

  interface NfcManagerStatic {
    start(): Promise<void>;
    isSupported(): Promise<boolean>;
    requestTechnology(tech: NfcTech | NfcTech[], options?: object): Promise<void>;
    cancelTechnologyRequest(): Promise<void>;
    setAlertMessageIOS(message: string): Promise<void>;
    invalidateSessionWithErrorIOS(message: string): Promise<void>;
    isoDepHandler: IsoDepHandler;
  }

  const NfcManager: NfcManagerStatic;
  export default NfcManager;
}
