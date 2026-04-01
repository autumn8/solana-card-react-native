/** Minimal mock for react-native-nfc-manager in unit tests. */

export enum NfcTech {
  IsoDep = 'IsoDep',
  Ndef = 'Ndef',
}

export enum NfcEvents {
  DiscoverTag = 'DiscoverTag',
  SessionClosed = 'SessionClosed',
}

const NfcManager = {
  isSupported: async () => true,
  start: async () => {},
  requestTechnology: async (_techs: NfcTech[]) => {},
  cancelTechnologyRequest: async () => {},
  setAlertMessageIOS: async (_msg: string) => {},
  invalidateSessionWithErrorIOS: async (_msg: string) => {},
  isoDepHandler: {
    transceive: async (_cmd: number[]) => [0x90, 0x00] as number[],
  },
};

export default NfcManager;
