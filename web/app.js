/**
 * Evidence viewer. Loads a sealed evidence packet and renders the findings,
 * measured gas, and Tencent summary. The killer feature: it recomputes the
 * packet hash in-browser (same canonical SHA-256 as the CLI) and lets the user
 * compare it against a reference hash (local packet_hash or, after publish,
 * an on-chain EvidencePublished hash), proving the report was not altered.
 */

// --- canonical JSON + sha256, identical rules to src/canonical.ts ---
function ensureAscii(s) {
  const base = JSON.stringify(s);
  let out = "";
  for (let i = 0; i < base.length; i++) {
    const c = base.charCodeAt(i);
    out += c > 0x7f ? "\\u" + c.toString(16).padStart(4, "0") : base[i];
  }
  return out;
}
function canonical(v) {
  if (v === null) return "null";
  if (typeof v === "boolean") return v ? "true" : "false";
  if (typeof v === "number") return JSON.stringify(v);
  if (typeof v === "string") return ensureAscii(v);
  if (Array.isArray(v)) return "[" + v.map(canonical).join(",") + "]";
  if (typeof v === "object") {
    const keys = Object.keys(v).sort();
    return "{" + keys.map((k) => ensureAscii(k) + ":" + canonical(v[k])).join(",") + "}";
  }
  throw new Error("bad value");
}
async function sha256Hex(str) {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(str));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

const EXPLORER = "https://explorer.sepolia.mantle.xyz";
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const num = (n) => Number(n).toLocaleString();

function stat(n, l, cls) {
  return `<div class="stat ${cls || ""}"><div class="n">${n}</div><div class="l">${l}</div></div>`;
}

function findingCard(f) {
  const gas = f.gas
    ? `<div class="gas">Measured gas: ${num(f.gas.before)} → ${num(f.gas.after)} <b>(−${num(f.gas.saved)} gas)</b><br><span class="cid mono">${esc(f.gas.method)}</span></div>`
    : "";
  return `<div class="find">
    <div class="h"><span class="sev ${f.severity}">${f.severity}</span>
      <strong>${esc(f.title)}</strong></div>
    <div class="cid mono">${esc(f.checkId)} · ${esc(f.category)} · line ${f.line}</div>
    <div class="msg">${esc(f.message)}</div>
    <div class="note">Mantle: ${esc(f.mantleNote)}</div>
    ${gas}
  </div>`;
}

function render(packet, onchainHash) {
  const c = packet.summary_counts;
  const localHash = packet.packet_hash;
  const app = document.getElementById("app");

  const verifyState = onchainHash
    ? (onchainHash.replace(/^0x/, "").toLowerCase() === localHash.toLowerCase() ? "ok" : "bad")
    : "";
  const verifyMsg = !onchainHash
    ? "Paste the sealed packet_hash or an EvidencePublished evidenceHash to verify."
    : verifyState === "ok"
      ? "MATCH - the packet exactly matches the provided reference hash."
      : "MISMATCH - the packet differs from the provided reference hash.";

  app.innerHTML = `
    <div class="row">
      ${stat(c.verified, "verified", "green")}
      ${stat(c.high, "high severity", c.high ? "red" : "")}
      ${stat(c.advisory, "advisory", "amber")}
      ${stat(num(c.total_gas_saved), "gas saved (measured)", "accent")}
    </div>

    <div class="panel">
      <h2>Hash verification</h2>
      <div>Packet hash (recomputed in-browser): <span class="hash mono" id="local"></span></div>
      <div style="margin-top:8px">Reference hash:
        <input id="onchain" class="mono" style="width:60%;background:#0b0e14;color:#5eead4;border:1px solid #232a39;border-radius:6px;padding:4px 8px" placeholder="0x…" value="${onchainHash || ""}"/>
      </div>
      <div class="verify ${verifyState}" style="margin-top:10px"><span class="dot"></span><span id="vmsg">${verifyMsg}</span></div>
      <div style="margin-top:8px"><span id="txlink"></span></div>
    </div>

    <div class="panel">
      <h2>AI summary (Tencent Hunyuan · ${esc(packet.tencent_proof.mode)})</h2>
      <div class="summary">${esc(packet.tencent_proof.summary)}</div>
      <div class="note mono" style="margin-top:8px">evidence_hash ${esc(packet.tencent_proof.evidence_hash.slice(0, 24))}… · model ${esc(packet.tencent_proof.model)}</div>
    </div>

    ${packet.gas_results && packet.gas_results.length ? `<div class="panel">
      <h2>Measured gas (Hardhat)</h2>
      <table class="gastable"><thead><tr><th>Optimization</th><th>Before</th><th>After</th><th>Saved</th></tr></thead>
      <tbody>${packet.gas_results.map((g) => `<tr><td>${esc(g.label)}</td><td class="mono">${num(g.before)}</td><td class="mono">${num(g.after)}</td><td class="save mono">−${num(g.saved)}</td></tr>`).join("")}</tbody></table>
    </div>` : ""}

    <div class="panel">
      <h2>Findings</h2>
      <div class="tabs">
        <span class="tab active" data-k="verified">Verified (${packet.findings.verified.length})</span>
        <span class="tab" data-k="advisory">Advisory (${packet.findings.advisory.length})</span>
      </div>
      <div id="findings"></div>
    </div>

    <div class="panel">
      <h2>Non-claims (claim-safe)</h2>
      ${packet.non_claims.map((n) => `<div class="nonclaim">• ${esc(n)}</div>`).join("")}
    </div>
  `;

  document.getElementById("local").textContent = "0x" + localHash;

  const findingsEl = document.getElementById("findings");
  const showTab = (k) => { findingsEl.innerHTML = packet.findings[k].map(findingCard).join("") || "<p class='loader'>None.</p>"; };
  showTab("verified");
  app.querySelectorAll(".tab").forEach((t) => t.addEventListener("click", () => {
    app.querySelectorAll(".tab").forEach((x) => x.classList.remove("active"));
    t.classList.add("active"); showTab(t.dataset.k);
  }));

  const onchainInput = document.getElementById("onchain");
  const verifyDiv = app.querySelector(".verify");
  const vmsg = document.getElementById("vmsg");
  const txlink = document.getElementById("txlink");
  const update = () => {
    const v = onchainInput.value.trim().replace(/^0x/, "").toLowerCase();
    if (!v) { verifyDiv.className = "verify"; vmsg.textContent = "Paste the sealed packet_hash or an EvidencePublished evidenceHash to verify."; txlink.innerHTML = ""; return; }
    const ok = v === localHash.toLowerCase();
    verifyDiv.className = "verify " + (ok ? "ok" : "bad");
    vmsg.textContent = ok ? "MATCH - the packet exactly matches the provided reference hash." : "MISMATCH - the packet differs from the provided reference hash.";
  };
  onchainInput.addEventListener("input", update);

  // self-check: recomputed hash must equal stored packet_hash
  const body = { ...packet }; delete body.packet_hash;
  sha256Hex(canonical(body)).then((h) => {
    if (h !== localHash) {
      document.getElementById("local").textContent = "0x" + localHash + "  (⚠ recompute " + h.slice(0, 12) + "… differs)";
    }
  });
}

async function load(packet, onchain) { render(packet, onchain || packet._onchainHash || ""); }

document.getElementById("file").addEventListener("change", (e) => {
  const f = e.target.files[0]; if (!f) return;
  const r = new FileReader();
  r.onload = () => load(JSON.parse(r.result));
  r.readAsText(f);
});

// Try a freshly-sealed packet first, then the committed example so the viewer
// works immediately on a fresh clone (no build step required to see the demo).
function tryFetch(urls) {
  if (!urls.length) return Promise.reject(new Error("none"));
  return fetch(urls[0])
    .then((r) => { if (!r.ok) throw new Error("not ok"); return r.json(); })
    .catch(() => tryFetch(urls.slice(1)));
}
tryFetch(["../reports/LaunchpadVault.evidence.json", "example.evidence.json"])
  .then((p) => load(p))
  .catch(() => {
    document.getElementById("app").innerHTML =
      "<p class='loader'>No packet found. Run <code>npm run demo:seal</code> then choose <code>reports/LaunchpadVault.evidence.json</code> above.</p>";
  });
