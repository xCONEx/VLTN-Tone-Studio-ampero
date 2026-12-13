// The page's own pedalboard: pedals, scenes, chain order, a plucked chord through WebAudio and the wave it makes.
"use strict";
const $ = (s) => document.querySelector(s);
const $$ = (s) => [...document.querySelectorAll(s)];
const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;

const PEDALS = {
  comp: { name: "Comp", color: "#6b7d8a", knobs: ["Sustain", "Level"] },
  drive: { name: "Drive", color: "#3f9467", knobs: ["Gain", "Tone"] },
  chorus: { name: "Chorus", color: "#2f5f86", knobs: ["Rate", "Depth"] },
  delay: { name: "Delay", color: "#a24a6d", knobs: ["Time", "Mix"] },
  reverb: { name: "Reverb", color: "#5a4a94", knobs: ["Decay", "Mix"] },
};
const order = Object.keys(PEDALS);

// on flags follow `order` as first listed; values are 0..100 per knob
const scene = (on, comp, drive, chorus, delay, reverb) => ({ on, v: { comp, drive, chorus, delay, reverb } });
const TONES = {
  slash: [
    scene("comp reverb", [40, 50], [30, 55], [30, 40], [35, 25], [30, 20]),
    scene("drive reverb", [40, 50], [65, 55], [30, 40], [35, 25], [35, 22]),
    scene("drive delay reverb", [40, 50], [85, 70], [30, 40], [45, 38], [45, 30]),
  ],
  worship: [
    scene("comp delay reverb", [55, 55], [20, 45], [25, 35], [60, 40], [85, 55]),
    scene("comp drive delay reverb", [55, 55], [45, 55], [25, 35], [60, 35], [75, 45]),
    scene("comp drive chorus delay reverb", [60, 60], [62, 62], [30, 45], [65, 50], [90, 60]),
  ],
  funk: [
    scene("comp chorus reverb", [75, 60], [20, 70], [55, 55], [20, 20], [25, 20]),
    scene("comp drive chorus", [70, 60], [42, 65], [55, 45], [20, 20], [25, 20]),
    scene("comp drive delay reverb", [65, 60], [60, 60], [40, 40], [40, 35], [40, 28]),
  ],
};
let tone = "slash";
let current = 1;
const state = {};

/* ---------- board ---------- */
const board = $("#board");
for (const id of order) {
  const p = PEDALS[id];
  state[id] = { on: false, v: [50, 50] };
  const el = document.createElement("div");
  el.className = "pedal off";
  el.id = "p-" + id;
  el.style.setProperty("--c", p.color);
  el.innerHTML = `<div class="knobs">${p.knobs.map((k, i) => `<div class="knob" role="slider" tabindex="0" id="k-${id}-${i}" data-i="${i}" aria-label="${p.name} ${k}" aria-valuemin="0" aria-valuemax="100"><i></i>${k}</div>`).join("")}</div>
    <h4>${p.name}</h4><span class="led"></span><button type="button" class="foot" aria-label="Ligar ou desligar ${p.name}"></button>`;
  board.append(el);

  el.querySelector(".foot").addEventListener("click", () => {
    state[id].on = !state[id].on;
    el.classList.remove("stomp");
    void el.offsetWidth;
    el.classList.add("stomp");
    paint();
    wire();
  });
  for (const knob of el.querySelectorAll(".knob")) {
    const i = +knob.dataset.i;
    const set = (v) => {
      state[id].v[i] = Math.max(0, Math.min(100, Math.round(v)));
      paint();
      wire();
    };
    let from = null;
    knob.addEventListener("pointerdown", (e) => {
      from = { y: e.clientY, v: state[id].v[i] };
      knob.setPointerCapture(e.pointerId);
      knob.classList.add("drag");
    });
    knob.addEventListener("pointermove", (e) => from && set(from.v + (from.y - e.clientY) * 0.7));
    for (const end of ["pointerup", "pointercancel"]) knob.addEventListener(end, () => { from = null; knob.classList.remove("drag"); });
    knob.addEventListener("keydown", (e) => {
      const step = { ArrowUp: 5, ArrowRight: 5, ArrowDown: -5, ArrowLeft: -5 }[e.key];
      if (step) { e.preventDefault(); set(state[id].v[i] + step); }
    });
  }
}

function paint() {
  for (const id of order) {
    const el = $("#p-" + id);
    el.classList.toggle("off", !state[id].on);
    el.querySelectorAll(".knob").forEach((knob, i) => {
      knob.firstElementChild.style.setProperty("--a", -135 + state[id].v[i] * 2.7 + "deg");
      knob.setAttribute("aria-valuenow", state[id].v[i]);
    });
  }
}

function load(n) {
  current = n;
  const s = TONES[tone][n];
  const on = s.on.split(" ");
  for (const id of order) state[id] = { on: on.includes(id), v: [...s.v[id]] };
  $$("[data-scene]").forEach((b) => b.setAttribute("aria-pressed", String(+b.dataset.scene === n)));
  $("#phone-now").textContent = ["Clean", "Drive", "Solo"][n];
  paint();
  wire();
}
$$("[data-scene]").forEach((b) => b.addEventListener("click", () => load(+b.dataset.scene)));
$$("[data-tone]").forEach((b) => b.addEventListener("click", () => {
  tone = b.dataset.tone;
  load(current);
  $("#pedais").scrollIntoView({ behavior: calm ? "auto" : "smooth" });
}));

/* ---------- chain order ---------- */
const list = $("#chain");
for (const id of order) {
  const li = document.createElement("li");
  li.dataset.id = id;
  li.innerHTML = `<button type="button" class="block" style="--c:${PEDALS[id].color}" title="Arraste, ou use as setas do teclado">${PEDALS[id].name}</button>`;
  list.append(li);
  const block = li.firstElementChild;
  let dragging = false;
  block.addEventListener("pointerdown", (e) => { dragging = true; block.setPointerCapture(e.pointerId); block.classList.add("drag"); });
  block.addEventListener("pointermove", (e) => {
    if (!dragging) return;
    const over = document.elementFromPoint(e.clientX, e.clientY)?.closest("#chain li");
    if (over && over !== li) move(li, [...list.children].indexOf(over));
  });
  for (const end of ["pointerup", "pointercancel"]) block.addEventListener(end, () => { dragging = false; block.classList.remove("drag"); });
  block.addEventListener("keydown", (e) => {
    const step = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
    if (!step) return;
    e.preventDefault();
    move(li, [...list.children].indexOf(li) + step);
    block.focus();
  });
}
function move(li, to) {
  const all = [...list.children];
  const from = all.indexOf(li);
  if (to < 0 || to >= all.length || to === from) return;
  // moving the neighbours instead of the dragged item keeps its pointer capture alive
  if (to > from) for (const other of all.slice(from + 1, to + 1)) list.insertBefore(other, li);
  else for (const other of all.slice(to, from).reverse()) list.insertBefore(other, li.nextSibling);
  order.splice(0, order.length, ...[...list.children].map((x) => x.dataset.id));
  for (const id of order) board.append($("#p-" + id));
  wire();
}

/* ---------- sound ---------- */
let ctx, input, out, analyser, nodes = [], source = null;

function chord() {
  const rate = ctx.sampleRate;
  const buf = ctx.createBuffer(1, rate * 3, rate);
  const data = buf.getChannelData(0);
  // E5 add9 strummed: Karplus-Strong strings, each a little later than the one below
  [82.41, 123.47, 164.81, 246.94, 369.99].forEach((f, s) => {
    const n = Math.round(rate / f);
    const string = Float32Array.from({ length: n }, () => Math.random() * 2 - 1);
    const start = Math.round(rate * 0.028 * s);
    for (let i = start; i < data.length; i++) {
      const k = (i - start) % n;
      const v = string[k];
      string[k] = (v + string[(k + 1) % n]) * 0.4985;
      data[i] += v * 0.2;
    }
  });
  return buf;
}

/** Rebuilds the effect chain from the pedals that are on, in the order of the board. */
function wire() {
  if (!ctx) return;
  input.disconnect();
  for (const n of nodes) { n.disconnect(); n.stop?.(); }
  nodes = [];
  const make = (node) => (nodes.push(node), node);
  const chain = (...all) => all.reduce((from, to) => (from.connect(to), to));
  const gain = (v) => { const g = make(ctx.createGain()); g.gain.value = v; return g; };
  let last = input;
  for (const id of order) {
    if (!state[id].on) continue;
    const [a, b] = state[id].v.map((v) => v / 100);
    const sum = gain(1);
    if (id === "comp") {
      const c = make(ctx.createDynamicsCompressor());
      c.threshold.value = -12 - a * 30;
      c.ratio.value = 2 + a * 10;
      const level = gain(0.6 + b);
      chain(last, c, level, sum);
    } else if (id === "drive") {
      const shape = make(ctx.createWaveShaper());
      const k = 1 + a * a * 60;
      shape.curve = Float32Array.from({ length: 1024 }, (_, i) => Math.tanh(k * (i / 511.5 - 1)));
      shape.oversample = "4x";
      const filter = make(ctx.createBiquadFilter());
      filter.frequency.value = 1200 + b * 6000;
      chain(last, shape, filter, gain(0.5 - a * 0.25), sum);
    } else if (id === "chorus") {
      const d = make(ctx.createDelay(0.1));
      d.delayTime.value = 0.018;
      const lfo = make(ctx.createOscillator());
      lfo.frequency.value = 0.3 + a * 3;
      chain(lfo, gain(0.001 + b * 0.006), d.delayTime);
      lfo.start();
      last.connect(sum);
      chain(last, d, gain(0.8), sum);
    } else if (id === "delay") {
      const d = make(ctx.createDelay(1));
      d.delayTime.value = 0.1 + a * 0.6;
      const back = gain(0.45);
      last.connect(sum);
      last.connect(d);
      chain(d, back, d);
      chain(d, gain(b), sum);
    } else {
      const room = make(ctx.createConvolver());
      const len = Math.round(ctx.sampleRate * (0.4 + a * 3.6));
      const ir = ctx.createBuffer(2, len, ctx.sampleRate);
      for (let ch = 0; ch < 2; ch++) ir.getChannelData(ch).set(Float32Array.from({ length: len }, (_, i) => (Math.random() * 2 - 1) * (1 - i / len) ** 3));
      room.buffer = ir;
      last.connect(sum);
      chain(last, room, gain(b * 0.9), sum);
    }
    last = sum;
  }
  last.connect(out);
}

let quiet;
// Everything here runs inside the tap itself: phones only let sound start from there, so nothing is awaited before start().
$("#play").addEventListener("click", () => {
  try {
    // iPhone: without this, the side switch on silent also mutes the page's sound (Safari 16.4 on)
    if (navigator.audioSession) navigator.audioSession.type = "playback";
    if (!ctx) {
      ctx = new (window.AudioContext || window.webkitAudioContext)();
      input = ctx.createGain();
      out = ctx.createGain();
      out.gain.value = 0.7;
      analyser = ctx.createAnalyser();
      analyser.fftSize = 2048;
      const limit = ctx.createDynamicsCompressor();
      limit.threshold.value = -6;
      limit.ratio.value = 20;
      out.connect(limit);
      limit.connect(analyser);
      analyser.connect(ctx.destination);
      wire();
    }
    if (ctx.state !== "running") ctx.resume().catch(() => {});
    source?.stop();
    source = ctx.createBufferSource();
    source.buffer = chord();
    source.connect(input);
    source.start(0);
    $("#play").textContent = "Tocar de novo";
    dispatchEvent(new CustomEvent("htn-play", { detail: true }));
    clearTimeout(quiet);
    quiet = setTimeout(() => { quiet = 0; dispatchEvent(new CustomEvent("htn-play", { detail: false })); }, 4500);
  } catch {
    $("#play").textContent = "Som indisponível neste navegador";
  }
});

/* ---------- scope ---------- */
const canvas = $("#scope");
const g = canvas.getContext("2d");
const samples = new Float32Array(2048);
let visible = true;
new IntersectionObserver(([e]) => (visible = e.isIntersecting)).observe(canvas);

/** Without sound playing, a drawn note that shows what each pedal does to it. */
function idle(x, t) {
  let y = 0;
  const taps = state.delay.on ? 3 : 1;
  for (let k = 0; k < taps; k++) {
    const u = x * 3 - k * (0.35 + state.delay.v[0] / 200);
    if (u < 0) continue;
    let v = Math.sin(u * 34 - t * 4) * Math.exp(-u * (state.reverb.on ? 0.5 : 1.6) * (state.comp.on ? 0.55 : 1));
    if (state.chorus.on) v = (v + Math.sin(u * 37 - t * 5.2) * 0.45 * Math.exp(-u)) / 1.3;
    if (state.drive.on) v = Math.tanh(v * (1 + state.drive.v[0] / 9)) * 0.9;
    y += v * (k ? (state.delay.v[1] / 100) ** k : 1);
  }
  return y * 0.75;
}

function draw(ms) {
  requestAnimationFrame(draw);
  if (!visible) return;
  const w = canvas.clientWidth, h = canvas.clientHeight, r = devicePixelRatio || 1;
  if (canvas.width !== Math.round(w * r)) { canvas.width = Math.round(w * r); canvas.height = Math.round(h * r); }
  g.setTransform(r, 0, 0, r, 0, 0);
  g.clearRect(0, 0, w, h);
  const live = quiet && analyser;
  if (live) analyser.getFloatTimeDomainData(samples);
  g.beginPath();
  for (let i = 0; i <= w; i += 2) {
    const y = live ? samples[Math.floor((i / w) * (samples.length - 1))] * 1.6 : idle(i / w, calm ? 0 : ms / 1000);
    g[i ? "lineTo" : "moveTo"](i, h / 2 - Math.max(-1, Math.min(1, y)) * (h / 2 - 8));
  }
  g.strokeStyle = "#f2a93b";
  g.lineWidth = 2;
  g.shadowColor = "#f2a93b";
  g.shadowBlur = 8;
  g.stroke();
}

/* ---------- marquee of little boxes, drawn twice so the loop has no seam ---------- */
const COLORS = ["#3f9467", "#a24a6d", "#2f5f86", "#b98a2e", "#5a4a94", "#a6403f", "#6b7d8a", "#d2702c"];
const mini = (c, i) => `<svg viewBox="0 0 74 90"><rect x="22" y="1" width="10" height="7" rx="2" fill="#999ca4"/><rect x="42" y="1" width="10" height="7" rx="2" fill="#999ca4"/><rect x="8" y="6" width="58" height="82" rx="7" fill="${c}"/><rect x="8" y="6" width="58" height="82" rx="7" fill="#fff" opacity=".07"/>${[23, 51].map((x, k) => `<circle cx="${x}" cy="23" r="8" fill="#e8ddc0"/><path d="M${x} 23V15" stroke="#222" stroke-width="2" transform="rotate(${((i * 53 + k * 90) % 240) - 120} ${x} 23)"/>`).join("")}<rect x="18" y="40" width="38" height="8" rx="2" fill="#fff" opacity=".7"/><circle cx="37" cy="60" r="3" fill="#ff4a4a"/><circle cx="37" cy="74" r="8" fill="#c7cad1"/></svg>`;
const strip = Array.from({ length: 18 }, (_, i) => mini(COLORS[i % COLORS.length], i)).join("");
$("#marquee").innerHTML = strip + strip;

load(1);
requestAnimationFrame(draw);

/* ---------- GitHub numbers: live where the page may ask GitHub and the repository is public; otherwise the ones written in the page stay ---------- */
for (const repo of new Set($$("[data-repo]").map((e) => e.dataset.repo))) {
  fetch("https://api.github.com/repos/" + repo)
    .then((r) => (r.ok ? r.json() : null))
    .then((data) => data && $$(`[data-repo="${repo}"]`).forEach((e) => (e.textContent = data[e.dataset.field])))
    .catch(() => {});
}
