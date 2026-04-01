# solana-card-react-native

React Native NFC client for the **SolanaApplet** JavaCard hardware wallet.

Wraps [`solana-card-sdk`](../solana-card-sdk) with React Native NFC plumbing (via [`react-native-nfc-manager`](https://github.com/revtel/react-native-nfc-manager)) and mirrors the API conventions of [`satochip-react-native`](https://github.com/Toporin/satochip-react-native).

---

## Why a separate package?

`solana-card-sdk` is transport-agnostic — it has no knowledge of NFC, PC/SC, or any platform API. This package wires it to `react-native-nfc-manager`'s IsoDep handler and adds:

- Platform-aware session lifecycle (`nfcWrapper`)
- iOS NFC alert message helpers
- String-based PIN API
- Automatic secure channel wrapping for sensitive commands

No Node.js polyfills needed. All cryptography is pure JavaScript via `@noble/curves`, `@noble/hashes`, `@noble/ciphers`.

---

## Installation

```bash
npm install
```

## Usage

```bash
npm install solana-card-react-native react-native-nfc-manager
```

### Android

In `AndroidManifest.xml`:

```xml
<uses-permission android:name="android.permission.NFC" />
<uses-feature android:name="android.hardware.nfc" android:required="true" />
```

### iOS

In `Info.plist`:

```xml
<key>NFCReaderUsageDescription</key>
<string>Used to communicate with your Solana hardware wallet.</string>
<key>com.apple.developer.nfc.readersession.iso7816.select-identifiers</key>
<array>
  <string>536F6C616E6100</string>
</array>
```

Enable the **Near Field Communication Tag Reading** capability in Xcode (Signing & Capabilities tab).

---

## Quick Start

```ts
import { SolanaCard } from 'solana-card-react-native';

const card = new SolanaCard();

// Wrap all card operations — handles NFC session lifecycle automatically
const pubkey = await card.nfcWrapper(async () => {
  await card.initSecureChannel();
  await card.verifyPIN('1234');
  return card.getPublicKey();
});
```

---

## API Reference

### `SolanaCard`

```ts
const card = new SolanaCard();
```

One instance per app is sufficient. State (secure channel, PIN verification, cached status) is reset on each `selectApplet()` / `nfcWrapper()` call.

---

#### NFC Session Management

##### `nfcWrapper<T>(callback: () => Promise<T>): Promise<T>`

The recommended way to interact with the card. Handles the full session lifecycle:

1. Checks NFC hardware is available
2. Starts NFC session and selects the applet
3. Executes your callback
4. Closes the NFC session in a `finally` block

On iOS, NFC errors are reported to the system sheet via `invalidateSessionWithErrorIOS`.

```ts
const status = await card.nfcWrapper(() => card.getStatus());
```

##### `startNfcSession() / endNfcSession()`

Lower-level control if you need to manage the session manually:

```ts
await card.startNfcSession(); // start + selectApplet
try {
  await card.verifyPIN('1234');
  await card.signTransaction(message);
} finally {
  await card.endNfcSession();
}
```

##### `setiOSMessage(message: string): Promise<void>`

Update the iOS NFC scanning sheet message mid-session:

```ts
await card.nfcWrapper(async () => {
  await card.setiOSMessage('Verifying PIN...');
  await card.verifyPIN(pin);
  await card.setiOSMessage('Signing transaction (~4s)...');
  return card.signTransaction(message);
});
```

---

#### Card Management

##### `selectApplet(): Promise<void>`

SELECT the SolanaApplet by AID. Resets the secure channel, PIN state, and cached status. Called automatically by `nfcWrapper` and `startNfcSession`.

##### `getStatus(): Promise<SolanaCardStatus>`

Read card state. No authentication required.

```ts
interface SolanaCardStatus {
  protocol_version: number; // (major << 8) | minor
  applet_version: number; // (major << 8) | minor
  pin_tries_left: number;
  pin_tries_max: number;
  puk_tries_left: number;
  puk_tries_max: number;
  is_seeded: boolean;
  secure_channel_active: boolean;
  setup_done: boolean;
}
```

##### `getCachedStatus(): Promise<SolanaCardStatus>`

Returns cached status from the last `getStatus()` call; fetches fresh if not yet cached.

##### `getCardInfo()`

Convenience wrapper that returns a formatted summary:

```ts
const info = await card.getCardInfo();
// { appletVersion: '0.1', protocolVersion: '0.1', setupDone: true,
//   isSeeded: true, pinTriesLeft: 5, pukTriesLeft: 5 }
```

##### `isSeeded(): Promise<boolean>`

True if a seed has been imported. Uses cached status.

---

#### Setup (first-time)

```ts
await card.setup(pin: string, puk: string): Promise<void>
```

Sets PIN and PUK (4–16 character strings). Can only be called once. Throws `SolanaCardError` with code `SW_SETUP_ALREADY_DONE` if already run.

---

#### Secure Channel

##### `initSecureChannel(): Promise<SecureChannelInitResponse>`

Performs the ECDH handshake. After this call, all sensitive commands are automatically encrypted when sent via `sendSecureAPDU`. The handshake takes ~300ms.

Returns `SecureChannelInitResponse`:

```ts
{
  ephemeralCoordX: Uint8Array; // 32-byte X of card's ephemeral SECP256K1 key
  sig1: Uint8Array; // DER ECDSA self-signature
  sig2: Uint8Array; // DER ECDSA authentikey cross-signature
}
```

##### `isSecureChannelEstablished(): boolean`

True if a handshake has been completed and the session key is active.

##### `getAuthentikey(): Promise<Uint8Array>`

Fetch and cache the card's 65-byte persistent SECP256K1 identity public key. Used to verify card authenticity across sessions.

```ts
const key = await card.getAuthentikey();
// key[0] === 0x04 (uncompressed point prefix)
```

---

#### PIN Management

Commands that require authentication automatically use the secure channel when established (i.e., PIN bytes are encrypted in transit).

##### `verifyPIN(pin: string): Promise<void>`

Authenticate for the current session. Must be called after every `selectApplet()`.

```ts
try {
  await card.verifyPIN('1234');
} catch (err) {
  if (err instanceof SolanaCardError && err.remainingAttempts !== undefined) {
    console.warn(`Wrong PIN — ${err.remainingAttempts} attempts remaining`);
  }
}
```

##### `changePIN(oldPin: string, newPin: string): Promise<void>`

Change the PIN. Requires PIN verified in the current session.

##### `unblockPIN(puk: string, newPin: string): Promise<void>`

Reset a blocked PIN using the PUK.

##### `isPINVerified(): boolean`

Returns the locally-tracked PIN state. Does not query the card.

##### `withPINVerification<T>(operation: () => Promise<T>): Promise<T>`

Guard: executes `operation` only if PIN has been verified, otherwise throws `SW_UNAUTHORIZED`:

```ts
await card.withPINVerification(() => card.importSeed(seed));
```

---

#### Seed & Keys

##### `importSeed(seed: Uint8Array): Promise<Uint8Array>`

Import a 64-byte BIP-39 seed. Returns the 32-byte Ed25519 public key at `m/44'/501'/0'`. Takes ~2,700ms on J3R180.

```ts
import { mnemonicToSeed } from 'bip39';
const seed = new Uint8Array(await mnemonicToSeed(mnemonic));
const pubkeyBytes = await card.importSeed(seed);
```

##### `resetSeed(): Promise<void>`

Wipe the seed and all derived key material. Card returns to unseeded state.

##### `getPublicKey(path?: readonly number[]): Promise<Uint8Array>`

Derive and return the 32-byte Ed25519 public key at the given SLIP-0010 path. Defaults to `SOLANA_PATH` (`m/44'/501'/0'`). Takes ~2,700ms.

##### `getPublicKeyBytes(path?: readonly number[]): Promise<Uint8Array>`

Alias for `getPublicKey`.

---

#### Transaction Signing

##### `signTransaction(message: Uint8Array, path?: readonly number[]): Promise<Uint8Array>`

Sign a serialized Solana transaction message. Returns a 64-byte Ed25519 signature. Total time ~4,200ms.

```ts
import { Connection, Transaction, SystemProgram } from '@solana/web3.js';

const tx = new Transaction().add(/* ... */);
tx.recentBlockhash = (await connection.getLatestBlockhash()).blockhash;
tx.feePayer = new PublicKey(pubkeyBytes);

const sig = await card.signTransaction(tx.serializeMessage());
tx.addSignature(tx.feePayer, Buffer.from(sig));
await connection.sendRawTransaction(tx.serialize());
```

Automatically splits messages > ~187 bytes into multiple chunks using the `FIRST` / `CONTINUATION` / `LAST` P1 flags. Max message size is 1,200 bytes.

---

#### Card Label

##### `getLabel(): Promise<string>`

Read the UTF-8 label string (up to 64 bytes). No authentication required.

##### `setLabel(label: string): Promise<void>`

Write a label. Requires PIN verified. Pass an empty string to clear.

---

#### Factory Reset

```ts
await card.resetToFactory(): Promise<void>
```

Wipes PIN, PUK, seed, label, and secure channel state. Requires PIN verified. The card is returned to factory-fresh state.

---

### `SolanaCardError`

Thrown when the card returns a non-9000 status word.

```ts
class SolanaCardError extends Error {
  readonly statusWord: number; // e.g. 0x63C3
  readonly code: string; // e.g. 'SW_PIN_FAILED'
  readonly remainingAttempts?: number; // set for wrong-PIN responses
}
```

Common error codes:

| Code                    | SW       | Meaning                      |
| ----------------------- | -------- | ---------------------------- |
| `SW_SETUP_ALREADY_DONE` | `0x9C03` | setup() called twice         |
| `SW_SETUP_NOT_DONE`     | `0x9C04` | Command requires setup       |
| `SW_UNAUTHORIZED`       | `0x9C06` | PIN not verified             |
| `SW_IDENTITY_BLOCKED`   | `0x9C0C` | PIN + PUK both exhausted     |
| `SW_SEED_NOT_IMPORTED`  | `0x9C14` | importSeed() required        |
| `SW_SC_UNINITIALIZED`   | `0x9C21` | initSecureChannel() required |
| `SW_SC_WRONG_MAC`       | `0x9C23` | Tampered or replayed message |
| `SW_SC_WRONG_IV`        | `0x9C24` | IV counter mismatch          |
| `SW_RESET_TO_FACTORY`   | `0xFF00` | Factory reset completed      |

---

### Exported Constants

```ts
import {
  INS,
  SIGN_P1,
  SOLANA_PATH,
  CLA,
  APPLET_AID,
} from 'solana-card-react-native';
```

| Export                        | Value                                                  |
| ----------------------------- | ------------------------------------------------------ |
| `APPLET_AID`                  | `[0x53,0x6f,0x6c,0x61,0x6e,0x61,0x00]` ("Solana\0")    |
| `CLA`                         | `0xB0`                                                 |
| `SOLANA_PATH`                 | `[0x8000002c, 0x800001f5, 0x80000000]` (m/44'/501'/0') |
| `SECURE_CHANNEL_REQUIRED_INS` | INS codes that are auto-encrypted via secure channel   |

---

## Secure Channel: Which Commands Are Encrypted?

Commands in `SECURE_CHANNEL_REQUIRED_INS` are automatically wrapped in `INS_PROCESS_SECURE_CHANNEL` when a session is active:

- `VERIFY_PIN`, `CHANGE_PIN`, `UNBLOCK_PIN`
- `IMPORT_SEED`, `RESET_SEED`, `GET_PUBLIC_KEY`, `SIGN_TX`
- `RESET_TO_FACTORY`

Commands that are always sent plaintext:

- `GET_STATUS`, `CARD_LABEL` (read), `EXPORT_AUTHENTIKEY`, `INIT_SECURE_CHANNEL`

---

## Module Structure

```
index.ts                    package entry
src/
  nfc/
    index.ts                isNfcSupported, startConnection, closeConnection,
                            setiOSMessage, setiOSError, transceive
  solana/
    protocol.ts             SolanaCard class
    apduSecure.ts           buildAPDU, parseAPDUResponse, sendAPDU, sendSecureAPDU
    errors.ts               SolanaCardError, mapErrorCode, checkResponse
    types.ts                APDUCommand, APDUResponse, SolanaCardStatus
    constants.ts            APPLET_AID, CLA, INS, SIGN_P1, SOLANA_PATH, ...
  __mocks__/
    react-native.ts         Test stub (Platform)
    react-native-nfc-manager.ts  Test stub (NfcManager, NfcTech)
  __tests__/
    apduSecure.test.ts
    constants.test.ts
    errors.test.ts
    types.test.ts
examples/
  basic-status.tsx          Minimal: tap → read status
  setup-and-seed.tsx        Full onboarding: setup + import seed + get pubkey
  sign-transaction.tsx      Complete: secure channel + sign + devnet broadcast
```

---

## Testing

```bash
npm test
```

Tests use [Vitest](https://vitest.dev/) with stub modules for `react-native` and `react-native-nfc-manager` (in `src/__mocks__/`). No NFC hardware required.

```bash
npm run check    # TypeScript type-check only
npm run build    # Compile to dist/
```

Test files and what they cover:

| File                 | What it covers                                                    |
| -------------------- | ----------------------------------------------------------------- |
| `errors.test.ts`     | `SolanaCardError`, `mapErrorCode` (all SW codes), `checkResponse` |
| `types.test.ts`      | `APDUResponse` construction and `toString`                        |
| `apduSecure.test.ts` | `buildAPDU`, `parseAPDUResponse`, `requiresSecureChannel`         |
| `constants.test.ts`  | AID encoding, path values, SECURE_CHANNEL_REQUIRED_INS membership |

The `SolanaCard` class itself (`protocol.ts`) depends on `react-native` platform detection and `react-native-nfc-manager` transceive — it is integration-tested in the examples rather than unit-tested.

---

## Examples

See [`examples/`](examples/) for complete React Native screen implementations:

| Example                                                 | What it shows                                     |
| ------------------------------------------------------- | ------------------------------------------------- |
| [`basic-status.tsx`](examples/basic-status.tsx)         | Tap → read card status                            |
| [`setup-and-seed.tsx`](examples/setup-and-seed.tsx)     | First-time setup, PIN, seed import, public key    |
| [`sign-transaction.tsx`](examples/sign-transaction.tsx) | Build + sign + broadcast a SOL transfer on devnet |

---

## Related Packages

| Package                                                         | Description                               |
| --------------------------------------------------------------- | ----------------------------------------- |
| [`solana-card-sdk`](../solana-card-sdk)                         | Transport-agnostic SDK (Node.js, browser) |
| [`SolanaApplet`](../src/org/tapioca/solana/)                    | JavaCard applet source                    |
| [`REACT_NATIVE_INTEGRATION.md`](../REACT_NATIVE_INTEGRATION.md) | Full protocol reference for integrators   |

---

## License

AGPL-3.0

## TODO

- Change `solana-card-sdk` dependency from file to git project.
