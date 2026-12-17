// Local verification: real SDK keyring + Pay Address validation, and the
// tip-link codec round-trip. Run: npm test
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import assert from "node:assert";

// The SDK loads its WASM via fetch(file://...) which Node rejects; shim it.
const origFetch = globalThis.fetch;
globalThis.fetch = async (url, opts) => {
  const u = String(url?.url ?? url);
  if (u.startsWith("file:")) {
    const buf = await readFile(fileURLToPath(u));
    return new Response(buf, { headers: { "content-type": "application/wasm" } });
  }
  return origFetch(url, opts);
};

const sdk = await import("@anomaorg/anoma-app-sdk");
await sdk.initSdk();

const keyring = sdk.createUserKeyring();
const addr = sdk.getPayAddressFromKeyring(keyring);
assert.equal(addr.length, 184, "pay address length");
assert.equal(sdk.isValidPayAddress(addr), true, "fresh address validates");
assert.equal(sdk.isValidPayAddress(addr.slice(0, -2) + "xx"), false, "tamper detected");
const keys = sdk.decodePayAddress(addr);
assert.equal(keys.authorityPublicKey.length, 33);
console.log("✓ SDK keyring + Pay Address generate/validate/decode");

// Link codec (mirrors src/link.ts) round-trip with unicode + amounts.
const payload = {
  v: 1, addr, name: "丸子 Wanzi", note: "谢谢支持 💛",
  amounts: ["1", "5", "10"], token: "USDT", network: "BNB Smart Chain",
};
const enc = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
const dec = JSON.parse(Buffer.from(enc, "base64url").toString("utf8"));
assert.deepEqual(dec, payload);
assert.equal(sdk.isValidPayAddress(dec.addr), true);
console.log("✓ tip-link payload round-trip (unicode-safe)");
console.log("ALL TESTS PASSED");
