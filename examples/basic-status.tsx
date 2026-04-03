/**
 * Example: Read card status via NFC.
 *
 * Demonstrates the simplest interaction: tap the card, read its status,
 * and display the result. No PIN or secure channel needed.
 */
import React, { useState, useCallback } from 'react';
import { View, Text, Button, StyleSheet, Alert } from 'react-native';
import { TapiocaCard, TapiocaCardStatus } from 'tapioca-card-react-native';

const card = new TapiocaCard();

export default function BasicStatusScreen() {
  const [status, setStatus] = useState<TapiocaCardStatus | null>(null);
  const [loading, setLoading] = useState(false);

  const readStatus = useCallback(async () => {
    setLoading(true);
    try {
      const result = await card.nfcWrapper(async () => {
        return card.getStatus();
      });
      setStatus(result);
    } catch (err: any) {
      Alert.alert('Error', err.message);
    } finally {
      setLoading(false);
    }
  }, []);

  return (
    <View style={styles.container}>
      <Text style={styles.title}>Tapioca Card Status</Text>

      <Button
        title={loading ? 'Scanning...' : 'Tap Card to Read Status'}
        onPress={readStatus}
        disabled={loading}
      />

      {status && (
        <View style={styles.info}>
          <Text>Setup done: {status.setup_done ? 'Yes' : 'No'}</Text>
          <Text>Seed imported: {status.is_seeded ? 'Yes' : 'No'}</Text>
          <Text>PIN tries left: {status.pin_tries_left}/{status.pin_tries_max}</Text>
          <Text>PUK tries left: {status.puk_tries_left}/{status.puk_tries_max}</Text>
          <Text>
            Protocol: {(status.protocol_version >> 8) & 0xff}.
            {status.protocol_version & 0xff}
          </Text>
          <Text>
            Applet: {(status.applet_version >> 8) & 0xff}.
            {status.applet_version & 0xff}
          </Text>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, padding: 20, justifyContent: 'center' },
  title: { fontSize: 24, fontWeight: 'bold', marginBottom: 20, textAlign: 'center' },
  info: { marginTop: 20, padding: 16, backgroundColor: '#f0f0f0', borderRadius: 8, gap: 8 },
});
