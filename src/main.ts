import "./style.css";
import QRCode from "qrcode";
import {
  initSdk,
  createUserKeyring,
  getPayAddressFromKeyring,
  isValidPayAddress,
  decodePayAddress,
  toUserKeyringJson,
  fromUserKeyringJson,
  type UserKeyring,
} from "@anomaorg/anoma-app-sdk";
import {
  buildTipUrl,
  parseTipHash,
  payAddressFingerprint,
  type TipLinkPayload,
} from "./link";

const app = document.getElementById("app")!;
const KEYRING_KEY = "hushlink:keyring";

function esc(s: string): string {
  return s.replace(/[&<>"']/g, (c) =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!,
  );
}

function shell(inner: string): string {
  return `<div class="wrap">
    <header>
      <div class="logo">Hush<span>Link</span></div>
      <div class="tag">AnomaPay · BNB Privacy Hackathon</div>
    </header>
    ${inner}
    <footer>
      Built with the official <span class="mono">@anomaorg/anoma-app-sdk</span>.
      Tip links carry their payload in the URL fragment — nothing is sent to a server.
      Private transfers settle through the AnomaPay shielded pool
      (<a href="https://pay.anoma.net" target="_blank" rel="noreferrer">pay.anoma.net</a>).
    </footer>
  </div>`;
}

// ---------------------------------------------------------------- create view
async function renderCreate(): Promise<void> {
  app.innerHTML = shell(`
    <h1>Tip links that keep<br/>both sides <em>private</em>.</h1>
    <p class="sub">A normal crypto tip exposes the sender, the receiver and the amount to
    anyone with a block explorer. HushLink puts your AnomaPay Pay Address behind a
    shareable link, so supporters can tip into the shielded pool — no public trail
    linking them to you.</p>

    <div class="card">
      <h2>1 · Your private receiving identity</h2>
      <p class="hint">Generate a fresh AnomaPay keyring right in this browser, or paste an
      existing Pay Address from the AnomaPay app. Keys never leave this tab; the keyring
      is kept only in session storage and is gone when the tab closes.</p>
      <button id="gen">Generate my Pay Address</button>
      <div id="gen-out"></div>
      <label for="addr">…or paste an existing Pay Address</label>
      <input id="addr" class="mono" placeholder="Pay Address (184 characters)" autocomplete="off" />
      <div id="addr-status" class="status muted"></div>
    </div>

    <div class="card">
      <h2>2 · Make it yours</h2>
      <div class="row">
        <div><label for="name">Display name</label><input id="name" placeholder="e.g. Wanzi" maxlength="60" /></div>
        <div><label for="amounts">Suggested amounts (comma separated)</label>
        <input id="amounts" value="1, 5, 10, 25" /></div>
      </div>
      <label for="note">Note for supporters</label>
      <textarea id="note" maxlength="200" placeholder="Thanks for supporting my work — every tip stays between us."></textarea>
      <div class="row">
        <div><label for="token">Token</label>
          <select id="token"><option>USDT</option><option>USDC</option><option>BNB</option><option>ETH</option></select></div>
        <div><label for="network">Network</label>
          <select id="network"><option>BNB Smart Chain</option><option>Base</option><option>Ethereum</option><option>Ethereum Sepolia</option></select></div>
      </div>
      <button id="make" disabled>Create my tip link</button>
      <div id="make-out"></div>
    </div>

    <div class="grid3">
      <div class="feat"><h3>Nothing to leak</h3><p>The link payload lives in the URL
      fragment. No account, no database, no server ever sees who tipped whom.</p></div>
      <div class="feat"><h3>Shielded by design</h3><p>Tips land as encrypted resources in
      the AnomaPay pool. Sender, receiver and amount stay hidden on-chain.</p></div>
      <div class="feat"><h3>Verifiable address</h3><p>Every Pay Address is checksum-validated
      by the official SDK before a tip can be prepared, with a fingerprint supporters
      can eyeball.</p></div>
    </div>
  `);

  await initSdk();
  const $ = (id: string) => document.getElementById(id)!;
  const addrInput = $("addr") as HTMLInputElement;
  const makeBtn = $("make") as HTMLButtonElement;

  function refreshAddrStatus(): void {
    const v = addrInput.value.trim();
    const st = $("addr-status");
    if (!v) {
      st.textContent = "";
      makeBtn.disabled = true;
      return;
    }
    if (isValidPayAddress(v)) {
      st.className = "status ok";
      st.textContent = "✓ Valid AnomaPay Pay Address (SDK checksum verified).";
      makeBtn.disabled = false;
    } else {
      st.className = "status err";
      st.textContent = "✗ Not a valid Pay Address — check for missing characters.";
      makeBtn.disabled = true;
    }
  }
  addrInput.addEventListener("input", refreshAddrStatus);

  // Restore a keyring generated earlier in this tab session.
  const stored = sessionStorage.getItem(KEYRING_KEY);
  if (stored) {
    try {
      const keyring = fromUserKeyringJson(JSON.parse(stored));
      addrInput.value = getPayAddressFromKeyring(keyring);
      refreshAddrStatus();
    } catch { /* ignore stale storage */ }
  }

  $("gen").addEventListener("click", async () => {
    const keyring: UserKeyring = createUserKeyring();
    sessionStorage.setItem(KEYRING_KEY, JSON.stringify(toUserKeyringJson(keyring)));
    const addr = getPayAddressFromKeyring(keyring);
    addrInput.value = addr;
    refreshAddrStatus();
    const fp = await payAddressFingerprint(decodePayAddress(addr).authorityPublicKey);
    $("gen-out").innerHTML = `<div class="addrbox">
      <div class="mono">${esc(addr)}</div>
      <div class="status muted">Fingerprint <span class="mono">${fp}</span> ·
      This keyring exists only in this tab. For real funds, use the AnomaPay app's
      passkey-backed keyring and paste its Pay Address instead.</div></div>`;
  });

  makeBtn.addEventListener("click", async () => {
    const amounts = ($("amounts") as HTMLInputElement).value
      .split(",").map((s) => s.trim()).filter((s) => /^\d+(\.\d+)?$/.test(s)).slice(0, 6);
    const payload: TipLinkPayload = {
      v: 1,
      addr: addrInput.value.trim(),
      name: ($("name") as HTMLInputElement).value.trim() || "Anonymous creator",
      note: ($("note") as HTMLTextAreaElement).value.trim(),
      amounts: amounts.length ? amounts : ["5"],
      token: ($("token") as HTMLSelectElement).value,
      network: ($("network") as HTMLSelectElement).value,
    };
    const url = buildTipUrl(location.href, payload);
    $("make-out").innerHTML = `
      <div class="addrbox"><div class="mono" id="tip-url">${esc(url)}</div></div>
      <div class="qr"><canvas id="qr"></canvas>
        <div>
          <button id="copy">Copy link</button>
          <button id="open" class="secondary">Preview tip page</button>
          <div class="status muted">Share it anywhere — bio, stream overlay, video
          description. The QR code works for in-person tips too.</div>
        </div>
      </div>`;
    await QRCode.toCanvas(document.getElementById("qr"), url, { width: 180, margin: 1 });
    $("copy").addEventListener("click", async () => {
      await navigator.clipboard.writeText(url);
      $("copy").textContent = "Copied ✓";
    });
    $("open").addEventListener("click", () => { location.hash = new URL(url).hash; });
  });
}

// ------------------------------------------------------------------- tip view
async function renderTip(payload: TipLinkPayload): Promise<void> {
  app.innerHTML = shell(`<div class="card"><p class="hint">Loading…</p></div>`);
  await initSdk();
  const valid = isValidPayAddress(payload.addr);
  const fp = valid
    ? await payAddressFingerprint(decodePayAddress(payload.addr).authorityPublicKey)
    : "—";
  let selected = payload.amounts[0] ?? "5";

  app.innerHTML = shell(`
    <div class="card" style="margin-top:34px">
      <div class="tag" style="display:inline-block">Private tip · ${esc(payload.network)}</div>
      <div class="big-name">${esc(payload.name)}</div>
      <p class="hint">${esc(payload.note || "Support this creator with a private tip.")}</p>
      <div class="status ${valid ? "ok" : "err"}">
        ${valid
          ? `✓ Pay Address verified by the AnomaPay SDK · fingerprint <span class="mono">${fp}</span>`
          : "✗ This link carries an invalid Pay Address. Do not send funds."}
      </div>
      <label>Choose an amount (${esc(payload.token)})</label>
      <div class="amounts" id="amounts">
        ${payload.amounts.map((a) =>
          `<button data-amt="${esc(a)}" class="${a === selected ? "sel" : ""}">${esc(a)}</button>`).join("")}
      </div>
      <label for="custom">…or enter your own</label>
      <input id="custom" inputmode="decimal" placeholder="Custom amount" />
      <button id="prepare" ${valid ? "" : "disabled"}>Prepare private tip</button>
      <div id="prep-out"></div>
    </div>

    <div class="grid3">
      <div class="feat"><h3>Who sees what?</h3><p>On a public chain, everyone. In the
      AnomaPay shielded pool, the transfer is an encrypted resource — sender, receiver
      and amount are not publicly linkable.</p></div>
      <div class="feat"><h3>No account needed</h3><p>This page runs entirely in your
      browser. The link you opened never touched a server.</p></div>
      <div class="feat"><h3>Check the fingerprint</h3><p>Ask the creator to confirm the
      fingerprint above matches theirs before tipping larger amounts.</p></div>
    </div>
    <p style="margin-top:26px"><a href="#/" style="color:var(--accent)">← Create your own tip link</a></p>
  `);

  const $ = (id: string) => document.getElementById(id)!;
  $("amounts").addEventListener("click", (e) => {
    const btn = (e.target as HTMLElement).closest("button[data-amt]") as HTMLButtonElement | null;
    if (!btn) return;
    selected = btn.dataset.amt!;
    ($("custom") as HTMLInputElement).value = "";
    document.querySelectorAll("#amounts button").forEach((b) =>
      b.classList.toggle("sel", b === btn));
  });

  $("prepare").addEventListener("click", () => {
    const custom = ($("custom") as HTMLInputElement).value.trim();
    const amount = /^\d+(\.\d+)?$/.test(custom) ? custom : selected;
    const keys = decodePayAddress(payload.addr);
    const toHex = (b: Uint8Array) =>
      "0x" + [...b].map((x) => x.toString(16).padStart(2, "0")).join("");
    const intent = {
      type: "anomapay.private-transfer.intent",
      version: 1,
      network: payload.network,
      token: payload.token,
      amount,
      receiver: {
        payAddress: payload.addr,
        authorityPublicKey: toHex(keys.authorityPublicKey),
        discoveryPublicKey: toHex(keys.discoveryPublicKey),
        encryptionPublicKey: toHex(keys.encryptionPublicKey),
        nullifierKeyCommitment: toHex(keys.nullifierKeyCommitment),
      },
      note: "Prepared locally by HushLink. Submission requires a funded AnomaPay shielded balance and backend access (see below).",
    };
    $("prep-out").innerHTML = `
      <div class="banner"><strong>Prototype gate — read before sending:</strong>
      this build prepares and validates the private-transfer intent locally with the
      official SDK. Actually submitting it needs (1) a shielded AnomaPay balance and
      (2) Anoma Pay backend/indexer access, which the SDK docs say is issued by Heliax
      on request. No transaction has been sent and no funds have moved. Until backend
      access is granted, complete the tip in the
      <a href="https://pay.anoma.net" target="_blank" rel="noreferrer">AnomaPay app</a>
      by pasting the Pay Address below.</div>
      <div class="addrbox"><div class="mono">${esc(payload.addr)}</div></div>
      <button id="copy-addr" class="secondary">Copy Pay Address</button>
      <button id="copy-intent" class="secondary">Copy transfer intent (JSON)</button>
      <pre>${esc(JSON.stringify(intent, null, 2))}</pre>`;
    $("copy-addr").addEventListener("click", async (e) => {
      await navigator.clipboard.writeText(payload.addr);
      (e.target as HTMLButtonElement).textContent = "Copied ✓";
    });
    $("copy-intent").addEventListener("click", async (e) => {
      await navigator.clipboard.writeText(JSON.stringify(intent, null, 2));
      (e.target as HTMLButtonElement).textContent = "Copied ✓";
    });
  });
}

// --------------------------------------------------------------------- router
async function route(): Promise<void> {
  try {
    const payload = parseTipHash(location.hash);
    if (payload) await renderTip(payload);
    else await renderCreate();
  } catch (err) {
    app.innerHTML = shell(`<div class="card" style="margin-top:34px">
      <h2>Broken link</h2><p class="hint">This tip link could not be decoded
      (${esc(String(err))}). Ask the creator for a fresh link.</p>
      <p><a href="#/">← Create your own tip link</a></p></div>`);
  }
  window.scrollTo(0, 0);
}

window.addEventListener("hashchange", route);
route();
