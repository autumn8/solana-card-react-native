# Examples

Complete React Native screen examples for `tapioca-card-react-native`.

Each file is a self-contained screen component you can drop into an Expo or bare React Native app.

---

## Files

| File                                             | What it demonstrates                                                           |
| ------------------------------------------------ | ------------------------------------------------------------------------------ |
| [`basic-status.tsx`](./basic-status.tsx)         | Simplest interaction: tap → read card status                                   |
| [`setup-and-seed.tsx`](./setup-and-seed.tsx)     | Full onboarding: setup, secure channel, PIN, seed import, public key           |
| [`sign-transaction.tsx`](./sign-transaction.tsx) | Complete signing flow: build SOL transfer → sign on card → broadcast to devnet |

---

## Prerequisites

```bash
# Core
npm install tapioca-card-react-native react-native-nfc-manager

# For sign-transaction example
npm install @solana/web3.js bs58

# For setup-and-seed example (mnemonic → 64-byte seed)
npm install bip39
```

---

## NFC Platform Setup

### Android

```xml
<!-- AndroidManifest.xml -->
<uses-permission android:name="android.permission.NFC" />
<uses-feature android:name="android.hardware.nfc" android:required="true" />
```

### iOS

```xml
<!-- Info.plist -->
<key>NFCReaderUsageDescription</key>
<string>Used to communicate with your Solana hardware wallet.</string>
<key>com.apple.developer.nfc.readersession.iso7816.select-identifiers</key>
<array>
  <string>536F6C616E6100</string>
</array>
```

Also enable **Near Field Communication Tag Reading** in Xcode → Signing & Capabilities.

---

## Basic Usage Pattern

All examples follow the same structure using `nfcWrapper`:

```ts
const card = new TapiocaCard();

// nfcWrapper handles: check NFC → start session → select applet → run → close session
const result = await card.nfcWrapper(async () => {
  await card.initSecureChannel(); // ECDH key exchange (~300ms)
  await card.verifyPIN('1234'); // Authenticate
  return card.signTransaction(msg); // Perform operation
});
```

---

## Example Walkthroughs

### basic-status.tsx

The minimal interaction — no PIN, no secure channel.

```ts
const status = await card.nfcWrapper(() => card.getStatus());
// status.setup_done, status.is_seeded, status.pin_tries_left, ...
```

### setup-and-seed.tsx

Full onboarding flow (only needs to run once per card):

1. `getStatus()` — check if setup is needed
2. `setup(pin, puk)` — set PIN and PUK (first-time only)
3. `initSecureChannel()` — establish encrypted session
4. `verifyPIN(pin)` — authenticate
5. `importSeed(seed64)` — write BIP-39 seed to card (~2.7s)
6. `getPublicKey()` — retrieve Ed25519 pubkey at m/44'/501'/0'

After onboarding, only steps 3–4–6 are needed each session (seed persists on card).

### sign-transaction.tsx

Complete signing flow:

1. `initSecureChannel()` + `verifyPIN(pin)` — authenticate
2. `getPublicKey()` — get the card's address
3. Build a `@solana/web3.js` `Transaction`, call `serializeMessage()`
4. `signTransaction(messageBytes)` — sign on card (~4.2s)
5. `tx.addSignature(feePayer, sig)` + `connection.sendRawTransaction(tx.serialize())`

---

## Timing Reference

Operations that involve on-card computation are slow by design (hardware crypto engine):

| Operation             | Typical time |
| --------------------- | ------------ |
| `initSecureChannel()` | ~300ms       |
| `verifyPIN()`         | ~200ms       |
| `importSeed()`        | ~2,700ms     |
| `getPublicKey()`      | ~2,700ms     |
| `signTransaction()`   | ~4,200ms     |

Set iOS NFC sheet messages accordingly so users know the card needs to stay held:

```ts
await card.setiOSMessage('Hold card steady — signing takes ~4 seconds...');
const sig = await card.signTransaction(message);
```

---

## Error Handling

```ts
import { SolanaCardError } from 'solana-card-react-native';

try {
  await card.verifyPIN(pin);
} catch (err) {
  if (err instanceof SolanaCardError) {
    if (err.remainingAttempts !== undefined) {
      // Wrong PIN — remainingAttempts tells how many tries are left
      Alert.alert('Wrong PIN', `${err.remainingAttempts} attempts remaining`);
    } else if (err.code === 'SW_IDENTITY_BLOCKED') {
      Alert.alert('Card Blocked', 'PIN and PUK exhausted. Card must be reset.');
    } else {
      Alert.alert('Card Error', `${err.code}: ${err.message}`);
    }
  } else {
    // NFC transport error (user moved card, NFC disabled, etc.)
    Alert.alert('NFC Error', err.message);
  }
}
```
