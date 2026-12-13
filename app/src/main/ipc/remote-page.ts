// The page the phone opens: served as three small files from memory, so it needs no build step and no file is read for a request.

export const PAGE = `<!doctype html>
<html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="apple-mobile-web-app-capable" content="yes"><title>HTN Remote</title><link rel="stylesheet" href="/app.css"></head>
<body>
<form id="login" hidden><h1>HTN Tone Studio</h1><p>Digite o PIN que aparece no computador.</p>
<input id="pin" inputmode="numeric" autocomplete="one-time-code" maxlength="8" aria-label="PIN"><button>Entrar</button><p id="err" role="alert"></p></form>
<main id="app" hidden>
<header><span id="pos"></span><span id="state"></span></header>
<h2 id="name"></h2>
<div id="scenes"></div>
<div class="nav"><button id="prev">‹ Anterior</button><button id="next">Próxima ›</button></div>
<ol id="list"></ol>
</main>
<script src="/app.js"></script></body></html>`;

export const STYLE = `
*{box-sizing:border-box;margin:0;padding:0}
body{background:#0d0d0f;color:#f4f4f6;font:16px/1.4 system-ui,sans-serif;padding:16px;padding-bottom:calc(16px + env(safe-area-inset-bottom))}
[hidden]{display:none!important}
#login{max-width:320px;margin:18vh auto 0;text-align:center;display:flex;flex-direction:column;gap:14px}
input{font-size:34px;text-align:center;letter-spacing:8px;background:#1c1c20;color:#fff;border:1px solid #333;border-radius:14px;padding:12px;width:100%}
button{font:700 18px system-ui,sans-serif;border:0;border-radius:16px;padding:18px;background:#232328;color:#fff;touch-action:manipulation}
button:active{transform:scale(.97)}
#login button{background:#f2a93b;color:#000}
#err{color:#fbbf24;min-height:22px}
header{display:flex;justify-content:space-between;color:#8b8d94;font-size:13px}
h2{font-size:clamp(34px,11vw,64px);line-height:1.05;text-align:center;margin:18px 0;overflow-wrap:anywhere}
#scenes{display:grid;gap:12px}
#scenes button{font-size:30px;padding:30px}
#scenes button[aria-pressed=true]{background:#f2a93b;color:#000}
.nav{display:grid;grid-template-columns:1fr 1fr;gap:12px;margin:16px 0}
ol{list-style:none;display:grid;gap:8px}
ol button{width:100%;text-align:left;font-weight:500;padding:14px}
ol button[aria-current=true]{background:#fff;color:#000;font-weight:800}
`;

export const SCRIPT = `
"use strict";
const $ = (id) => document.getElementById(id);
let token = sessionStorage.getItem("t") || "";
const show = (signed) => { $("login").hidden = signed; $("app").hidden = !signed; };
const call = (path, body) => fetch(path, { method: body ? "POST" : "GET", headers: Object.assign({ Authorization: "Bearer " + token }, body ? { "Content-Type": "application/json" } : {}), body: body ? JSON.stringify(body) : undefined });
$("login").addEventListener("submit", async (e) => {
  e.preventDefault();
  const r = await call("/api/login", { pin: $("pin").value.trim() });
  const j = await r.json().catch(() => ({}));
  if (r.ok) { token = j.token; sessionStorage.setItem("t", token); $("err").textContent = ""; show(true); refresh(); }
  else $("err").textContent = j.reason === "locked" ? "Muitas tentativas. Espere " + j.retryAfter + " s." : "PIN errado.";
});
const act = async (a) => { await call("/api/action", a); setTimeout(refresh, 250); };
$("prev").onclick = () => act({ type: "step", dir: -1 });
$("next").onclick = () => act({ type: "step", dir: 1 });
let drawn = "";
function draw(s) {
  $("state").textContent = s.connected ? "" : "Pedaleira desconectada";
  $("pos").textContent = s.list ? s.list.name + " · " + (s.list.index >= 0 ? s.list.index + 1 : "-") + "/" + s.list.items.length : "Patch " + String(s.slot + 1).padStart(3, "0");
  $("name").textContent = s.name || "—";
  const key = JSON.stringify([s.scene, s.sceneNames, s.list]);
  if (key === drawn) return;
  drawn = key;
  $("scenes").replaceChildren(...[0, 1, 2].map((n) => { const b = document.createElement("button"); b.textContent = s.sceneNames[n] || "Cena " + (n + 1); b.setAttribute("aria-pressed", String(s.scene === n)); b.onclick = () => act({ type: "scene", scene: n }); return b; }));
  $("list").replaceChildren(...(s.list ? s.list.items : []).map((name, i) => { const li = document.createElement("li"); const b = document.createElement("button"); b.textContent = (i + 1) + ". " + name; b.setAttribute("aria-current", String(i === s.list.index)); b.onclick = () => act({ type: "item", index: i }); li.append(b); return li; }));
}
let busy = false;
async function refresh() {
  if (!token || busy) return;
  busy = true;
  try {
    const r = await call("/api/state");
    if (r.status === 401) { token = ""; sessionStorage.removeItem("t"); show(false); }
    else if (r.ok) draw(await r.json());
  } catch { $("state").textContent = "Sem conexão com o computador"; }
  busy = false;
}
show(!!token);
// Opened from the QR code: the PIN comes in the address, is used once and is taken out of it
const scanned = /^#pin=(\\d{4,8})$/.exec(location.hash);
if (scanned) {
  history.replaceState(null, "", "/");
  $("pin").value = scanned[1];
  $("login").requestSubmit();
} else refresh();
setInterval(() => { if (!document.hidden) refresh(); }, 800);
`;
