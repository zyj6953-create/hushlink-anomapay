// Tip-link payload codec. The payload lives in the URL fragment (#/tip?d=...),
// so it is never sent to any server: the link itself is the whole backend.

export interface TipLinkPayload {
  v: 1;
  /** AnomaPay Pay Address (135-byte Base64URL, validated by the SDK). */
  addr: string;
  /** Display name of the creator / recipient. */
  name: string;
  /** Short note shown to supporters. */
  note: string;
  /** Suggested tip amounts, as decimal strings. */
  amounts: string[];
  /** Token label, e.g. "USDT". */
  token: string;
  /** Target network label, e.g. "BNB Smart Chain". */
  network: string;
}

function toBase64Url(bytes: Uint8Array): string {
  let bin = "";
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function fromBase64Url(s: string): Uint8Array {
  const b64 = s.replace(/-/g, "+").replace(/_/g, "/");
  const padded = b64 + "=".repeat((4 - (b64.length % 4)) % 4);
  const bin = atob(padded);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return bytes;
}

export function encodeTipLink(payload: TipLinkPayload): string {
  const json = JSON.stringify(payload);
  return toBase64Url(new TextEncoder().encode(json));
}

export function decodeTipLink(encoded: string): TipLinkPayload {
  const json = new TextDecoder().decode(fromBase64Url(encoded));
  const obj = JSON.parse(json) as Partial<TipLinkPayload>;
  if (
    obj.v !== 1 ||
    typeof obj.addr !== "string" ||
    typeof obj.name !== "string" ||
    !Array.isArray(obj.amounts)
  ) {
    throw new Error("Malformed tip link");
  }
  return {
    v: 1,
    addr: obj.addr,
    name: obj.name.slice(0, 60),
    note: typeof obj.note === "string" ? obj.note.slice(0, 200) : "",
    amounts: obj.amounts.filter((a) => typeof a === "string").slice(0, 6),
    token: typeof obj.token === "string" ? obj.token.slice(0, 12) : "USDT",
    network:
      typeof obj.network === "string" ? obj.network.slice(0, 40) : "BNB Smart Chain",
  };
}

export function buildTipUrl(baseUrl: string, payload: TipLinkPayload): string {
  const base = baseUrl.split("#")[0];
  return `${base}#/tip?d=${encodeTipLink(payload)}`;
}

export function parseTipHash(hash: string): TipLinkPayload | null {
  const m = hash.match(/^#\/tip\?d=([A-Za-z0-9\-_]+)$/);
  if (!m) return null;
  return decodeTipLink(m[1]);
}

/** Short human-checkable fingerprint of a Pay Address's authority key. */
export async function payAddressFingerprint(authorityKey: Uint8Array): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", authorityKey as BufferSource);
  const hex = [...new Uint8Array(digest)]
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
  return `${hex.slice(0, 4)}·${hex.slice(4, 8)}·${hex.slice(8, 12)}·${hex.slice(12, 16)}`;
}
