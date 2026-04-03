/**
 * Example: Sign a Solana transaction with the card.
 *
 * Demonstrates the complete signing flow:
 * 1. Establish secure channel
 * 2. Verify PIN
 * 3. Build a Solana transfer transaction
 * 4. Sign it on-card
 * 5. Assemble and broadcast the signed transaction
 *
 * Prerequisites:
 *   npm install @solana/web3.js bs58
 */
import React, { useState, useCallback } from 'react';
import { View, Text, TextInput, Button, StyleSheet, Alert, ScrollView } from 'react-native';
import {
  Connection,
  PublicKey,
  SystemProgram,
  Transaction,
  LAMPORTS_PER_SOL,
} from '@solana/web3.js';
import bs58 from 'bs58';
import { TapiocaCard, TapiocaCardError } from 'tapioca-card-react-native';

const card = new TapiocaCard();
const RPC_URL = 'https://api.devnet.solana.com';

export default function SignTransactionScreen() {
  const [pin, setPin] = useState('1234');
  const [recipient, setRecipient] = useState('');
  const [amount, setAmount] = useState('0.01');
  const [log, setLog] = useState<string[]>([]);
  const [txSig, setTxSig] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const addLog = (msg: string) => setLog((prev) => [...prev, msg]);

  const signAndSend = useCallback(async () => {
    if (!recipient.trim()) {
      Alert.alert('Error', 'Enter a recipient address');
      return;
    }

    setLoading(true);
    setLog([]);
    setTxSig(null);

    try {
      await card.nfcWrapper(async () => {
        // 1. Establish secure channel
        addLog('Initializing secure channel...');
        await card.initSecureChannel();

        // 2. Verify PIN
        addLog('Verifying PIN...');
        try {
          await card.verifyPIN(pin);
          addLog('  PIN OK.');
        } catch (err) {
          if (err instanceof TapiocaCardError && err.remainingAttempts !== undefined) {
            addLog(`  Wrong PIN! ${err.remainingAttempts} attempts remaining.`);
          }
          throw err;
        }

        // 3. Get the card's public key
        addLog('Getting public key from card (~2.7s)...');
        const pubkeyBytes = await card.getPublicKey();
        const fromPubkey = new PublicKey(pubkeyBytes);
        addLog(`  Address: ${fromPubkey.toBase58()}`);

        // 4. Build a SOL transfer transaction
        addLog('Building transaction...');
        const connection = new Connection(RPC_URL, 'confirmed');
        const { blockhash } = await connection.getLatestBlockhash();

        const tx = new Transaction({
          recentBlockhash: blockhash,
          feePayer: fromPubkey,
        }).add(
          SystemProgram.transfer({
            fromPubkey,
            toPubkey: new PublicKey(recipient.trim()),
            lamports: Math.round(parseFloat(amount) * LAMPORTS_PER_SOL),
          }),
        );

        // 5. Serialize the message for signing
        const messageBytes = tx.serializeMessage();
        addLog(`  Message: ${messageBytes.length} bytes`);

        // 6. Sign on card (~4.2s total: 2.7s derivation + 1.4s signing)
        addLog('Signing on card (~4.2s)...');
        const signature = await card.signTransaction(messageBytes);
        addLog(`  Signature: ${Buffer.from(signature).toString('hex').slice(0, 32)}...`);

        // 7. Attach signature to the transaction
        tx.addSignature(fromPubkey, Buffer.from(signature));

        // 8. Send the signed transaction
        addLog('Broadcasting transaction...');
        const rawTx = tx.serialize();
        const txid = await connection.sendRawTransaction(rawTx);
        addLog(`  TX sent! ${txid}`);
        setTxSig(txid);

        // 9. Confirm
        addLog('Waiting for confirmation...');
        await connection.confirmTransaction(txid, 'confirmed');
        addLog('  Confirmed!');
      });
    } catch (err: any) {
      addLog(`ERROR: ${err.message}`);
      Alert.alert('Error', err.message);
    } finally {
      setLoading(false);
    }
  }, [pin, recipient, amount]);

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <Text style={styles.title}>Sign & Send SOL</Text>

      <Text style={styles.label}>PIN</Text>
      <TextInput style={styles.input} value={pin} onChangeText={setPin} secureTextEntry />

      <Text style={styles.label}>Recipient Address</Text>
      <TextInput
        style={styles.input}
        value={recipient}
        onChangeText={setRecipient}
        placeholder="Base58 Solana address"
        autoCapitalize="none"
      />

      <Text style={styles.label}>Amount (SOL)</Text>
      <TextInput
        style={styles.input}
        value={amount}
        onChangeText={setAmount}
        keyboardType="numeric"
      />

      <Button
        title={loading ? 'Processing...' : 'Tap Card to Sign & Send'}
        onPress={signAndSend}
        disabled={loading}
      />

      {txSig && (
        <View style={styles.result}>
          <Text style={styles.label}>Transaction Signature</Text>
          <Text selectable style={styles.mono}>{txSig}</Text>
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

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: { padding: 20 },
  title: { fontSize: 22, fontWeight: 'bold', marginBottom: 16, textAlign: 'center' },
  label: { fontSize: 14, fontWeight: '600', marginTop: 12, marginBottom: 4 },
  input: {
    borderWidth: 1, borderColor: '#ccc', borderRadius: 6,
    padding: 10, fontSize: 16, marginBottom: 8,
  },
  result: { marginTop: 16, padding: 12, backgroundColor: '#e8f5e9', borderRadius: 8 },
  mono: { fontFamily: 'monospace', fontSize: 11 },
  logBox: { marginTop: 16, padding: 12, backgroundColor: '#f5f5f5', borderRadius: 8 },
  logLine: { fontSize: 12, fontFamily: 'monospace', marginBottom: 2 },
});
