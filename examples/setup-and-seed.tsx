/**
 * Example: First-time card setup, seed import, and public key retrieval.
 *
 * Demonstrates the full onboarding flow:
 * 1. Check card status
 * 2. Run first-time setup (set PIN + PUK) if needed
 * 3. Establish secure channel
 * 4. Verify PIN
 * 5. Import a BIP-39 seed
 * 6. Retrieve the Ed25519 public key (Solana address)
 */
import React, { useState, useCallback } from 'react';
import { View, Text, TextInput, Button, StyleSheet, Alert, ScrollView } from 'react-native';
import { TapiocaCard, TapiocaCardError } from 'tapioca-card-react-native';

const card = new TapiocaCard();

export default function SetupAndSeedScreen() {
  const [pin, setPin] = useState('1234');
  const [puk, setPuk] = useState('123456');
  const [mnemonic, setMnemonic] = useState('');
  const [publicKey, setPublicKey] = useState<string | null>(null);
  const [log, setLog] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);

  const addLog = (msg: string) => setLog((prev) => [...prev, msg]);

  const runSetup = useCallback(async () => {
    setLoading(true);
    setLog([]);

    try {
      await card.nfcWrapper(async () => {
        // 1. Read card status
        addLog('Reading card status...');
        const status = await card.getStatus();
        addLog(`  Setup done: ${status.setup_done}, Seeded: ${status.is_seeded}`);

        // 2. First-time setup if needed
        if (!status.setup_done) {
          addLog(`Setting up card with PIN="${pin}" PUK="${puk}"...`);
          await card.setup(pin, puk);
          addLog('  Setup complete!');
        } else {
          addLog('  Card already set up, skipping setup.');
        }

        // 3. Establish secure channel
        addLog('Initializing secure channel...');
        await card.initSecureChannel();
        addLog('  Secure channel established.');

        // 4. Verify PIN
        addLog('Verifying PIN...');
        try {
          await card.verifyPIN(pin);
          addLog('  PIN verified.');
        } catch (err) {
          if (err instanceof SolanaCardError && err.remainingAttempts !== undefined) {
            addLog(`  Wrong PIN! ${err.remainingAttempts} attempts remaining.`);
            throw err;
          }
          throw err;
        }

        // 5. Import seed (if mnemonic provided and card not yet seeded)
        const refreshedStatus = await card.getStatus();
        if (!refreshedStatus.is_seeded && mnemonic.trim()) {
          addLog('Importing seed (this takes ~2.7s on card)...');
          // In a real app, use bip39.mnemonicToSeed(mnemonic) to get the 64-byte seed.
          // For this example, we demonstrate the API shape:
          const seed = await mnemonicToSeed(mnemonic.trim());
          const pubkeyBytes = await card.importSeed(seed);
          const hex = Array.from(pubkeyBytes).map((b) => b.toString(16).padStart(2, '0')).join('');
          setPublicKey(hex);
          addLog(`  Seed imported! Public key: ${hex}`);
        } else if (refreshedStatus.is_seeded) {
          // Already seeded — just get the public key
          addLog('Getting public key (this takes ~2.7s on card)...');
          const pubkeyBytes = await card.getPublicKey();
          const hex = Array.from(pubkeyBytes).map((b) => b.toString(16).padStart(2, '0')).join('');
          setPublicKey(hex);
          addLog(`  Public key: ${hex}`);
        } else {
          addLog('  No mnemonic provided and card has no seed.');
        }

        addLog('Done!');
      });
    } catch (err: any) {
      addLog(`ERROR: ${err.message}`);
      Alert.alert('Error', err.message);
    } finally {
      setLoading(false);
    }
  }, [pin, puk, mnemonic]);

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <Text style={styles.title}>Card Setup & Seed Import</Text>

      <Text style={styles.label}>PIN (4-16 chars)</Text>
      <TextInput style={styles.input} value={pin} onChangeText={setPin} secureTextEntry />

      <Text style={styles.label}>PUK (4-16 chars)</Text>
      <TextInput style={styles.input} value={puk} onChangeText={setPuk} secureTextEntry />

      <Text style={styles.label}>BIP-39 Mnemonic (optional)</Text>
      <TextInput
        style={[styles.input, styles.multiline]}
        value={mnemonic}
        onChangeText={setMnemonic}
        multiline
        placeholder="abandon abandon ... about"
      />

      <Button
        title={loading ? 'Processing...' : 'Tap Card to Setup'}
        onPress={runSetup}
        disabled={loading}
      />

      {publicKey && (
        <View style={styles.result}>
          <Text style={styles.label}>Solana Public Key (hex)</Text>
          <Text selectable style={styles.mono}>{publicKey}</Text>
        </View>
      )}

      {log.length > 0 && (
        <View style={styles.logBox}>
          {log.map((line, i) => (
            <Text key={i} style={styles.logLine}>{line}</Text>
          ))}
        </View>
      )}
    </ScrollView>
  );
}

/**
 * Placeholder for BIP-39 mnemonic→seed conversion.
 * In a real app, use: import { mnemonicToSeed } from 'bip39';
 */
async function mnemonicToSeed(mnemonic: string): Promise<Uint8Array> {
  // This is a placeholder. In production, use the bip39 package:
  //   import { mnemonicToSeed } from 'bip39';
  //   return new Uint8Array(await mnemonicToSeed(mnemonic));
  throw new Error(
    'Replace this with a real bip39.mnemonicToSeed() call. ' +
    'Install bip39: npm install bip39'
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: { padding: 20 },
  title: { fontSize: 22, fontWeight: 'bold', marginBottom: 16, textAlign: 'center' },
  label: { fontSize: 14, fontWeight: '600', marginTop: 12, marginBottom: 4 },
  input: {
    borderWidth: 1, borderColor: '#ccc', borderRadius: 6,
    padding: 10, fontSize: 16, marginBottom: 8,
  },
  multiline: { minHeight: 60, textAlignVertical: 'top' },
  result: { marginTop: 16, padding: 12, backgroundColor: '#e8f5e9', borderRadius: 8 },
  mono: { fontFamily: 'monospace', fontSize: 12 },
  logBox: { marginTop: 16, padding: 12, backgroundColor: '#f5f5f5', borderRadius: 8 },
  logLine: { fontSize: 12, fontFamily: 'monospace', marginBottom: 2 },
});
