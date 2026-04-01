import { defineConfig } from 'vitest/config';
import { resolve } from 'path';

export default defineConfig({
  test: {
    environment: 'node',
    alias: {
      'react-native-nfc-manager': resolve(__dirname, 'src/__mocks__/react-native-nfc-manager.ts'),
      'react-native': resolve(__dirname, 'src/__mocks__/react-native.ts'),
    },
  },
});
