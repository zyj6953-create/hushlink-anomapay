# HushLink — Private Tip Links for AnomaPay

**BNB Chain Privacy Hackathon · AnomaPay track** ("Onchain Privacy Made Easy")

A normal crypto tip is a public receipt: anyone with a block explorer can see who
tipped whom, and how much. HushLink turns an [AnomaPay](https://pay.anoma.net)
Pay Address into a shareable **private tip link** (and QR code) for creators,
streamers and communities — supporters tip into the shielded pool, and no public
trail links them to the receiver.

## How it works

1. **Create** — Generate a fresh AnomaPay keyring in the browser with the official
   [`@anomaorg/anoma-app-sdk`](https://www.npmjs.com/package/@anomaorg/anoma-app-sdk)
   (`createUserKeyring` → `getPayAddressFromKeyring`), or paste an existing Pay
   Address from the AnomaPay app. Keys never leave the tab; a generated keyring is
   kept only in `sessionStorage`.
2. **Share** — The tip link carries its payload (Pay Address, display name, note,
   suggested amounts, token, network) in the **URL fragment** (`#/tip?d=…`), so it
   is never sent to any server. There is no account, database or backend to leak.
3. **Tip** — The tip page validates the Pay Address with the SDK's checksum
   (`isValidPayAddress`), shows a short fingerprint of the authority key for
   out-of-band confirmation, lets the supporter pick an amount, and prepares a
   private-transfer intent locally (receiver public keys decoded via
   `decodePayAddress`).

## Honest prototype status

- ✅ Real SDK integration for keyring creation, Pay Address encoding/validation and
  receiver-key decoding — verified locally (`npm test`).
- ✅ Fully static site; deployable to GitHub Pages as-is.
- ⏳ **Transfer submission is gated.** The SDK docs state that Anoma Pay backend /
  indexer / Envio access is issued by Heliax on request
  ([docs.anoma.net/build-simple-app](https://docs.anoma.net/build-simple-app),
  Prerequisites). Until that access is granted — and a shielded balance exists —
  the app prepares the transfer intent and hands off to
  [pay.anoma.net](https://pay.anoma.net) instead of pretending a transaction was
  sent. No fake transaction hashes, ever.
- 🔜 With backend access, submission follows the documented flow:
  `TransferBuilder` + `ParametersDraftResolver` (receiver type `AnomaAddress`) →
  `PayloadBuilder.withAuthorization(...)` → backend `transfer` → poll status.
  `allSupportedChains` in the docs includes **BNB Smart Chain**, which is the
  default network in the link builder.

## Run locally

```bash
npm install
npm run dev     # http://localhost:5173
npm test        # SDK + link-codec verification
npm run build   # static output in dist/
```

## Privacy notes

- Link payloads live in the URL fragment; static hosting never sees them.
- Generated keyrings exist only in tab session storage — for real funds, creators
  should use the AnomaPay app's passkey-backed keyring and paste its Pay Address.
- The fingerprint is the first 8 bytes of SHA-256 over the authority public key,
  for human confirmation only; it is not a security proof by itself.
