// Claudia's voice. Text goes in; sound, lip movement and the time of every word come out.
// Runs in a worker so her face never freezes while it thinks.
// Speech: Kyutai Pocket TTS (CC BY 4.0), a voice that learned how people talk, speaking from a recording of the original Claudia
// (moods13, with anabology's permission, 2026-12-27). If that can't be had, the voice she had before steps in (moods12). She decides
// the melody and the stress herself. What is done here: her pauses, her tone, checking that every word was said, and her lips.
import { phonemize } from '/claudia/voice/phonemizer.js';
import { mind, throat, book, samples, splitter, dice as chance } from '/claudia/voice/engine12.js';
import { hear, lips, timing, openness, openNet } from '/claudia/voice/ear12.js';

let info = null, M = null, T = null, B = null, split = null, net = null, clock = null, skip = 0, quick = false, last = 0, now = '';
const SR = 24000, VOWEL = /[aɑɒæɛeʌɪəɐᵻiuʊɔoɚɜ]/, dice = s => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return h >>> 0; }; // the same words always fall the same way
const bytes = s => { const b = Uint8Array.from(atob(s), c => c.charCodeAt(0)); return b.slice(0, b.length & ~1); }, pause = (() => { const c = new MessageChannel(); let go = null; c.port1.onmessage = () => go?.(); return () => new Promise(r => { go = r; c.port2.postMessage(0); }); })();

/* ---- getting ready. The voice is kept on this device after the first visit, so it is fetched only once ---- */
const HERE = new URL('./', import.meta.url).href, HOME = location.origin + '/claudia/voice/'; // where the voice files are
async function load() {
  info = await (await fetch('voice15.json')).json(); const { files, keep } = info, total = files.reduce((a, f) => a + f[1], 0) * 1.12; let got = 0, shown = -1;
  const tick = n => { got += n; const p = Math.min(99, Math.round(100 * got / total)); if (p !== shown) postMessage({ t: 'load', p: shown = p }); };
  const shelf = await (async () => { for (const k of await caches.keys()) if (k.startsWith('claudia-voice') && k !== keep) await caches.delete(k); return caches.open(keep); })().catch(() => null);
  const fast = await fits(files), want = files.filter(([f]) => !/pocket/.test(f) || f === fast), F = {};
  const get = async url => {
    const from = (url === 'moods13.wasm' ? HERE : HOME) + url, old = await shelf?.match(from).catch(() => null), r = old || await fetch(from); if (!r.ok) throw Error(`${url} ${r.status}`);
    const parts = [], reader = r.body.getReader(); let n = 0; for (;;) { const { done, value } = await reader.read(); if (done) break; parts.push(value); n += value.length; tick(value.length); }
    const out = new Uint8Array(n); let at = 0; for (const p of parts) { out.set(p, at); at += p.length; } F[url] = out; if (!old) shelf?.put(from, new Response(out)).catch(() => { });
  };
  await Promise.all(want.map(([url]) => url === info.moods.file && info.backup ? get(url).catch(() => { info.moods = { ...info.backup, use: info.moods.use }; return get(info.moods.file); }) : get(url)));
  const L = JSON.parse(new TextDecoder().decode(F['lips.json'])), C = JSON.parse(new TextDecoder().decode(F['timing9.json'])); 
  split = splitter(JSON.parse(new TextDecoder().decode(F['pieces9.json']))); B = await book(info.book, F['bookv9.wasm']); const { mind: a, throat: b } = info.parts;
  T = await helper(F[fast], b, b.files.map(f => F[f])); M = await mind(F[fast], a, a.files.map(f => F[f])); net = openNet(L, bytes(L.data).buffer, M); clock = openNet({ ...C, bands: L.bands, mean: L.mean, dev: L.dev }, bytes(C.data).buffer, M); quick = /pocketr/.test(fast); const S = info.moods, voice = await samples(F[S.file], S.raw), first = S.set[0], sample = voice(first.at, first.looks);
  await M.learn(sample, async p => { tick(total * .1 / Math.ceil(sample.length / 32768)); await pause(); }); voices[first.name] = Object.assign(M.store(), first); others(S.set.slice(1), voice);
}
/* her other moods are learned in quiet moments. Until then, her everyday voice does the talking */
const voices = {}, moodOf = moods => { let best = info.moods.set[0].name, most = 0; const long = {}; moods.forEach((m, i) => { const n = info.moods.use[m.name]; if (n) long[n] = (long[n] || 0) + (moods[i + 1]?.at ?? 1) - m.at; }); for (const n in long) if (long[n] > most) { most = long[n]; best = n; } return best; };
async function others(set, voice) {
  for (const m of set) for (let tries = 0; !voices[m.name] && tries < 60; tries++) {
    await new Promise(r => setTimeout(r, tries ? 700 : 150)); if (busy) continue; await mind_(false); now = '';
    try { await M.learn(voice(m.at, m.looks), async () => { await pause(); if (later.length || soon.length) throw Error('later'); }); voices[m.name] = Object.assign(M.store(), m); } catch { } finally { free(); }
  }
  postMessage({ t: 'moods', names: Object.keys(voices) });
}
/* a newer processor has quicker sums for this; use them where they exist */
async function fits(files) { const quick = files.find(f => /pocketr/.test(f[0]))?.[0]; if (quick) try { if (WebAssembly.validate(new Uint8Array([0, 97, 115, 109, 1, 0, 0, 0, 1, 5, 1, 96, 0, 1, 123, 3, 2, 1, 0, 10, 15, 1, 13, 0, 65, 1, 253, 15, 65, 2, 253, 15, 253, 128, 2, 11]))) return quick; } catch { } return files.find(f => /^pocket\d*\.wasm$/.test(f[0]))[0]; }
/* the sound is made by a second worker when there can be one, so both halves run at once. With enough processor cores the work is
   shared by two helpers, if that proves quicker on this device (on many phones it doesn't): she tries both ways, then keeps the better one */
async function helper(wasm, part, files) {
  try {
    const wait = new Map(); let n = 0, pair = false, two = false, lines = 0; const pace = [0, 0], seen = [0, 0], fail = m => { wait.forEach(q => q.no(Error(m))); wait.clear(); };
    const hand = (which, port) => new Promise((ok, no) => {
      const w = new Worker(HOME + 'throat12.js', { type: 'module' }), bad = m => { no(Error(m)); fail(m); }; w.onerror = e => { e.preventDefault?.(); bad(e.message || 'helper'); }; setTimeout(() => no(Error('helper is slow')), 25000);
      w.onmessage = ({ data: d }) => { if (d.t === 'ready') ok(w); else if (d.t === 'front') { const q = wait.get(d.id); if (q) q.front = d.ms; } else if (d.t === 'pcm') { const q = wait.get(d.id); wait.delete(d.id); d.y.ms = Math.max(d.ms, q?.front || 0); q?.ok(d.y); } else bad(d.m); }; w.postMessage({ t: 'load', wasm, part, files, which, port }, port ? [port] : []); });
    const c = (info.helpers || ((navigator.hardwareConcurrency || 4) > 4 ? 2 : 1)) > 1 ? new MessageChannel() : null; if (c) hand(2, c.port2).then(() => { pair = true; }, () => { }); const w = await hand(3, c?.port1);
    return { get two() { return two; }, play: l => new Promise((ok, no) => { const id = ++n; wait.set(id, { ok, no }); w.postMessage({ t: 'play', id, l, two }, [l.buffer]); }),
      hush() { lines++; two = pair && (!seen[0] ? false : !seen[1] ? true : lines % 40 ? pace[1] < pace[0] * .92 : !two); w.postMessage({ t: 'hush' }); },
      tell(ms, both) { const k = both ? 1 : 0; pace[k] = seen[k]++ ? pace[k] * .6 + ms * .4 : ms; } };
  } catch { const t = await throat(wasm, part, files); return { two: false, tell() { }, hush: t.hush, play: async l => { const t0 = performance.now(), y = t.play(l); y.ms = performance.now() - t0; return y; } }; }
}

/* her mind can only be on one line at a time; a line that has to be said again goes before the next one */
let busy = false; const soon = [], later = [], mind_ = urgent => new Promise(r => { if (busy) (urgent ? soon : later).push(r); else { busy = true; r(); } }), free = () => { const n = soon.shift() || later.shift(); if (n) n(); else busy = false; };

/* ---- text -> phrases. She always pauses at punctuation: a comma, then a little longer for a full stop ---- */
const GAP = { ',': .27, ';': .30, ':': .30, '—': .30, '.': .38, '!': .38, '?': .38 };
export function phrases(text) {
  const out = [], t = text.replace(/[\p{Extended_Pictographic}\u200d\ufe0f\u{1f3fb}-\u{1f3ff}\u{1f1e6}-\u{1f1ff}]+/gu, ' ').replace(/[\u2018\u2019]/g, "'").replace(/[\u201c\u201d"\[\]]/g, ' ').replace(/\u2026|\.{2,}/g, '.').replace(/\s*\u2014\s*|\s+[\u2013-]+\s+/g, ' — ').replace(/\s*\(\s*/g, ', \u2064').replace(/\s*\)\s*(?=[,.;:!?]|$)/g, '\u2064').replace(/\s*\)\s*/g, '\u2064, ').replace(/ ,/g, ',');
  let at = 0, open = false; /* a remark in brackets is said a little more quietly */ for (const bit of t.split(/(?<=[,.;:!?—]['\s])|\n+/)) {
    const i = t.indexOf(bit, at), marks = bit.split('\u2064').length - 1, aside = open || marks > 0, part = bit.replace(/\u2064/g, ''); if (marks % 2) open = !open; at = i + bit.length; const say = part.replace(/[—\s]+$/, '').trim(); if (!/[\p{L}\p{N}]/u.test(say)) continue;
    const m = part.trim().match(/([,.;:!?—])['\s]*$/); const lean = say.match(/\u2063([\p{L}\p{N}'-]+)/u)?.[1]?.toLowerCase(), clean = say.replace(/\u2063/g, ''); out.push({ aside, lean, say: /[,.;:!?]$/.test(clean) ? clean : clean + (m?.[1] === '—' ? ',' : '.'), gap: m ? GAP[m[1]] : .3, at: i / Math.max(1, t.length) });
  }
  // two scraps in a row ("Oh, no,") are said in one breath's worth of time, so shorten the pause between them a little
  out.forEach((p, i) => { const n = out[i + 1]; if (n && p.gap <= .25 && p.say.length < 5 && n.say.length < 5) p.gap = .16; });
  return out;
}

/* small words are often run together ("with the", "that's a") and numbers fall apart into several, so work out which written words each spoken one covers */
const bare = s => s.normalize('NFD').replace(/[ˈˌː\s_]/g, ''), solo = new Map();
const far = (a, b) => { const d = Array.from({ length: b.length + 1 }, (_, j) => j); for (let i = 1; i <= a.length; i++) { let p = d[0]; d[0] = i; for (let j = 1; j <= b.length; j++) { const q = d[j]; d[j] = Math.min(d[j] + 1, d[j - 1] + 1, p + (a[i - 1] === b[j - 1] ? 0 : 1)); p = q; } } return d[b.length] / Math.max(1, a.length, b.length); };
async function match(said, spelt) {
  const own = []; for (const w of spelt) { if (!solo.has(w)) solo.set(w, bare((await phonemize(w, 'en-us')).join(''))); own.push(solo.get(w)); } if (solo.size > 3000) solo.clear();
  const S = said.map(bare), n = S.length, m = own.length, best = Array.from({ length: n + 1 }, () => new Float64Array(m + 1).fill(1e9)), via = Array.from({ length: n + 1 }, () => []); best[0][0] = 0;
  for (let i = 0; i <= n; i++) for (let j = 0; j <= m; j++) { const c = best[i][j]; if (c > 1e8) continue;
    const step = (di, dj, cost) => { if (i + di <= n && j + dj <= m && c + cost < best[i + di][j + dj]) { best[i + di][j + dj] = c + cost; via[i + di][j + dj] = [di, dj]; } };
    for (let k = 1; k <= 4; k++) { if (i < n && j + k <= m) step(1, k, far(S[i], own.slice(j, j + k).join('')) * k + (k > 1 ? .05 : 0)); if (k > 1 && j < m && i + k <= n) step(k, 1, far(S.slice(i, i + k).join(''), own[j]) * k + .05); } }
  const out = said.map(() => [0, 0]); let i = n, j = m; if (!via[n][m]) return said.map((_, q) => { const f = Math.floor(q * m / n); return [f, Math.max(f + 1, Math.floor((q + 1) * m / n))]; });
  while (i > 0) { const [di, dj] = via[i][j]; i -= di; j -= dj; out[i] = [j, j + dj]; for (let k = 1; k < di; k++) out[i + k] = [j + dj, j + dj]; } return out;
}

/* words -> sounds, noting where each word starts */
const NAMES = [[/klˈɔːdiə/g, 'klˈɑːdiə']]; // "Clod-ee-ah"
async function sounds(say) {
  const mark = say.match(/[,.;:!?]+$/)?.[0] || '.', body = say.slice(0, say.length - (say.match(/[,.;:!?]+$/)?.[0].length || 0)), spelt = body.split(/\s+/), words = []; let out = '';
  const said = (await phonemize(body, 'en-us')).join(' ').trim().normalize('NFD').split(/\s+/);
  const span = said.length === spelt.length ? said.map((_, i) => [i, i + 1]) : await match(said, spelt);
  said.forEach((s, i) => { for (const [a, b] of NAMES) s = s.replace(a, b); const [from, to] = span[i]; if (to > from) words.push({ w: spelt.slice(from, to).join(' '), i: out.length }); out += s + ' '; });
  return { ipa: out.trim() + (/\?/.test(mark) ? '?' : mark[0]), words };
}

const SMALL = new Set("a an the to of and in on at it it's its that's there's here's what's let's is are was were be been am as or but for from with that than this these those i i'm i'd i'll i've you you're you'll your we we're we'll our he she his her they they're their them me my us so if then there what who how when which had has have do does did can could would should will just by up into about after before until since because between during against among without within you've we've they've they'll he'll she'll it'll that'll he's she's he'd she'd you'd we'd they'd who's where's how's when's why's who'll it'd that'd".split(' '));

/* ---- saying it ---- */
async function speak(text, id, mood, temp, seed, turn, work) {
  const count = text.split(' ').length, t = (turn === 1 ? '... ' : count < 5 ? '        ' : '') + text[0].toUpperCase() + text.slice(1), few = count <= 4, /* a very short line needs a running start */ out = []; let box = [], got = 0, t0 = performance.now(), two = false;
  try {
    if (now !== mood.name) { M.recall(mood); now = mood.name; } T.hush(); two = work.two = T.two; const flush = () => { if (!box.length) return; const l = new Float32Array(box.length * 32); box.forEach((b, i) => l.set(b, i * 32)); box = []; out.push(T.play(l)); };
    for (const l of M.make(B.mean(split(t)), { temp, steps: info.steps, after: few ? 5 : 3, rnd: chance(seed) })) { box.push(l); got++; if (box.length === 3) { work.mind += performance.now() - t0; flush(); await pause(); if (id <= skip) { Promise.allSettled(out); return null; } t0 = performance.now(); } }
    work.mind += performance.now() - t0; flush();
  } finally { free(); }
  const P = await Promise.all(out), x = new Float32Array(P.reduce((a, p) => a + p.length, 0)); let at = 0; for (const p of P) { x.set(p, at); at += p.length; } work.frames += got; const ms = P.reduce((a, p) => a + p.ms, 0); work.sound += ms; if (got > 11) T.tell(ms / got, two); return id <= skip ? null : x;
}
/* her tone: one gentle filter that gives this voice the colour of the one that was chosen for her */
const tone = (x, mood) => M.fir(x, mood.tone);

/* which sounds should be there, in order, and which letter of which phrase each one is */
const ALIKE = { ɐ: 'ə', ᵻ: 'ɪ', ʔ: 't', r: 'ɹ', ɫ: 'l', y: 'i', ç: 'h', ɬ: 'l', ø: 'ə', œ: 'ɛ', ɲ: 'n', β: 'v', ɣ: 'ɡ', g: 'ɡ' };
function row(P) {
  const R = [[0, 1]], of = [null]; P.forEach((p, i) => [...p.ipa].forEach((c, k) => { if (/[ˈˌː\u0329]/.test(c)) return; if (/[\s,.!?;:]/.test(c)) { if (R[R.length - 1][0]) { R.push([0, 1]); of.push(null); } return; } const n = clock.sounds.indexOf(ALIKE[c] || c); R.push([n > 0 ? n : clock.sounds.indexOf('ə'), 0]); of.push([i, k]); }));
  if (R[R.length - 1][0]) { R.push([0, 1]); of.push(null); } return { R, of };
}
/* when each letter is said, in seconds; and whether a word was swallowed */
function place(x, P) {
  const { R, of } = row(P), { at, sure } = timing(hear(x, SR, clock), clock, R); P.forEach(p => { p.a = Array(p.ipa.length).fill(null); p.b = Array(p.ipa.length).fill(null); }); at.forEach((q, k) => { if (q && of[k]) { const [i, c] = of[k]; P[i].a[c] = q[0] / 100; P[i].b[c] = q[1] / 100; } });
  let lost = 0; for (const p of P) { const n = p.ipa.length; for (let i = n - 1, next = null; i >= 0; i--) { if (p.a[i] !== null) next = p.a[i]; else if (/[ˈˌ]/.test(p.ipa[i])) p.a[i] = p.b[i] = next; } for (let i = 0, last = null; i < n; i++) { if (p.b[i] !== null) last = p.b[i]; else p.a[i] = p.b[i] = last ?? 0; }
    p.words.forEach((w, k) => { const to = p.words[k + 1]?.i ?? n; let long = 0, m = 0; for (let i = w.i; i < to; i++) if (!/[\sˈˌː,.!?;:\u0329]/.test(p.ipa[i])) { m++; long += p.b[i] - p.a[i]; } if (m > 1 && long <= .016 * m + .005) lost += k === 0 && p === P[0] ? 2 : SMALL.has(w.w.toLowerCase()) ? .34 : 1; }); }
  return { sure, lost };
}

/* her pauses: a clear one at every comma, barely longer at a full stop. The quiet she left is trimmed or topped up to fit */
function rests(x, P) {
  const H = 120, n = Math.floor(x.length / H), E = new Float32Array(n); for (let i = 0; i < n; i++) { let s = 1e-12, a = Math.max(0, i * H - H), b = Math.min(x.length, i * H + 2 * H); for (let k = a; k < b; k++) s += x[k] * x[k]; E[i] = Math.sqrt(s / (b - a)); }
  const top = Float32Array.from(E).sort()[Math.floor(n * .95)] || 1e-6, last = p => p.b[p.ipa.length - 1] ?? 0, cuts = [], out = [], step = SR / H;
  for (let k = 0; k + 1 < P.length; k++) {
    const a = last(P[k]), b = P[k + 1].a[0] ?? a, lo = Math.max(0, Math.floor((a - .12) * step)), hi = Math.min(n - 1, Math.ceil((b + .12) * step)); let q = lo; for (let i = lo; i <= hi; i++) if (E[i] < E[q]) q = i;
    const th = Math.max(E[q] * 2.2, top * .018); let i = q, j = q; while (i > 0 && E[i - 1] < th) i--; while (j < n - 1 && E[j + 1] < th) j++;
    cuts.push({ from: i * H, to: j * H, want: Math.round(P[k].gap * SR) });
  }
  let at = 0; const moves = []; for (const c of cuts) { const have = c.to - c.from, m = c.from + c.to >> 1, d = c.want - have; if (c.from < at) { moves.push([m, 0, m]); continue; }
    if (d < 0) { const a = m + (d >> 1); out.push(x.subarray(at, a)); at = a - d; moves.push([a, d, at]); } else { out.push(x.subarray(at, m)); const f = new Float32Array(d); if (have > 400) { const r = Math.min(1200, have >> 1), s = x.subarray(m - r, m + r); for (let i = 0; i < d; i++) { const u = i % (2 * s.length); f[i] = s[u < s.length ? u : 2 * s.length - 1 - u]; } } out.push(f); at = m; moves.push([m, d, m]); } }
  out.push(x.subarray(at)); const y = new Float32Array(out.reduce((a, b) => a + b.length, 0)); let w = 0; for (const o of out) { y.set(o, w); w += o.length; }
  const move = t => { let s = t * SR, d = 0; for (const [a, by, b] of moves) { if (s >= b) d += by; else if (s > a) { s = a; } } return (s + d) / SR; }; for (const p of P) { p.a = p.a.map(move); p.b = p.b.map(move); } return y;
}
/* clean ends, and the same strength every time */
function finish(x, P, loud = 1) {
  let top = 0; for (const v of x) top = Math.max(top, Math.abs(v)); const lim = top * .02; const W = 120, live = i => { let e = 0; for (let k = i * W; k < i * W + W; k++) e += x[k] * x[k]; return Math.sqrt(e / W) > lim * .5; }; let a = 0, b = Math.floor(x.length / W) - 1; while (a < b && !(live(a) && live(a + 1))) a++; while (b > a && !live(b)) b--; const first = P[0].a.find(v => v !== null) ?? 0; a = Math.max(0, a * W - 600, (first - .1) * SR | 0); b = Math.min(x.length, (b + 1) * W + 1500); const y = x.slice(a, b), f = Math.min(480, y.length >> 1); for (let i = 0; i < f; i++) { y[i] *= Math.min(1, i / 240); y[y.length - 1 - i] *= i / f; }
  let s = 0, n = 0; for (const v of y) if (Math.abs(v) > lim) { s += v * v; n++; } let g = info.level * loud / Math.sqrt(s / Math.max(1, n)); g = Math.min(g, .97 / Math.max(1e-6, top)); for (let i = 0; i < y.length; i++) y[i] *= g; const d = a / SR; for (const p of P) { p.a = p.a.map(t => Math.max(0, t - d)); p.b = p.b.map(t => Math.max(0, t - d)); } return y;
}
/* a different speed or pitch, if someone asks for one: overlap little pieces of sound where they match best */
function bend(x, rate, pitch) {
  if (pitch !== 1) { const n = Math.floor(x.length / pitch), y = new Float32Array(n); for (let i = 0; i < n; i++) { const q = i * pitch, k = Math.floor(q), f = q - k; y[i] = x[k] * (1 - f) + (x[k + 1] ?? 0) * f; } x = y; rate /= pitch; }
  if (Math.abs(rate - 1) < .01) return x; const W = 720, S = W >> 1, R = 240, n = Math.floor(x.length / rate), y = new Float32Array(n + W); let prev = 0; for (let o = 0; o < n; o += S) { let at = Math.round(o * rate), best = -1e9, go = at; if (o) { const fit = (p, by) => { if (p < 0 || p + W >= x.length) return; let c = 0, e = 1e-9; for (let i = 0; i < S; i += by) { c += x[p + i] * (x[prev + S + i] ?? 0); e += x[p + i] ** 2; } c /= Math.sqrt(e / by); if (c > best) { best = c; go = p; } }; for (let d = -R; d <= R; d += 4) fit(at + d, 4); const near = go; best = -1e9; for (let d = -4; d <= 4; d++) fit(near + d, 1); } for (let i = 0; i < W; i++) y[o + i] += (x[go + i] ?? 0) * (o || i >= S ? .5 - .5 * Math.cos(2 * Math.PI * i / W) : 1); prev = go; } return y.slice(0, n);
}

/* ---- lips. The sound tells how her mouth moves; the sounds she is saying tell what it must do: open for AH, round for OH and W,
   shut for P B M, lip to teeth for F V. Each sound pulls on its neighbours, as in real speech. [jaw, round, lip up], how hard it insists ---- */
const ASK = { ɑ: [1.1, 0, 0, 1], a: [1.05, 0, 0, 1], æ: [.88, 0, 0, 1], ɛ: [.62, 0, 0, .9], e: [.52, 0, 0, .9], ʌ: [.66, 0, 0, .8], ə: [.3, 0, 0, .4], ɐ: [.35, 0, 0, .4], ɪ: [.34, 0, 0, .7], ᵻ: [.24, 0, 0, .5], i: [.14, 0, 0, .7], ɔ: [.8, .5, 0, 1], o: [.5, .9, 0, 1.1], ʊ: [.15, .85, 0, .9], u: [.08, 1.15, 0, 1.1], ɜ: [.2, .45, 0, .8], ɚ: [.18, .4, 0, .6],
  w: [0, 1.25, 0, 1.4], ɹ: [.06, .45, 0, .7], ʃ: [.05, .6, 0, 1], ʒ: [.05, .6, 0, 1], j: [.05, 0, 0, .5], l: [.2, 0, 0, .4], ɾ: [.15, 0, 0, .3], t: [.03, 0, 0, .5], d: [.05, 0, 0, .5], n: [.08, 0, 0, .5], s: [0, 0, 0, .8], z: [0, 0, 0, .8], θ: [.12, 0, 0, .7], ð: [.1, 0, 0, .5], k: [.15, 0, 0, .3], ɡ: [.15, 0, 0, .3], ŋ: [.12, 0, 0, .4], h: [.2, 0, 0, .1], p: [0, .1, 0, .5], b: [0, .1, 0, .5], m: [0, .1, 0, .5], f: [.05, 0, .85, .7], v: [.05, 0, .75, .6] };
const SHUT = [-.1, -.54, -1.22, .54, .42, -.6], TEETH = [1.05, .58, .42, -.1, .33, -.05], ease = v => (v = Math.min(1, Math.max(0, v)), v * v * (3 - 2 * v));
/* how real mouths say each sound: learned from 32 women, each saying the same twelve sentences plainly and then happily (CREMA-D, an open collection).
   For each sound: how far the lips part, how wide the mouth is, how high its corners sit and how far the jaw drops, each plain and then happy, all against that mouth at rest; then how firmly the sound insists on each.
   In real happy speech the smile lets go on every sound the lips have to make, and comes back on the others */
const REAL = {AA:[.325,.397,1.018,1.225,.053,.125,.167,.17,.2,.18,.18,.62],AE:[.327,.44,1.24,1.346,.071,.136,.171,.192,.22,.18,.27,.62],AX:[.195,.289,1.031,1.208,.033,.103,.131,.106,.27,.18,.18,.22],AH:[.226,.285,1.01,1.145,.021,.087,.152,.117,.35,.31,.57,.47],AO:[.186,.199,.957,1.079,.012,.071,.105,.057,.31,.81,.5,.76],AW1:[.205,.306,1.16,1.272,.038,.126,.126,.112,.47,.76,1,.5],AW2:[.19,.263,1.005,1.205,.022,.111,.121,.072,.38,.41,.47,.5],AY1:[.383,.435,1.102,1.268,.071,.113,.247,.24,.29,.19,.27,.35],AY2:[.218,.366,1.061,1.264,.043,.134,.143,.174,.35,.18,.35,.47],B:[0,0,.987,1.07,-.006,.035,.016,-.059,2.83,1.41,2.3,1.74],D:[.09,.192,.99,1.236,-.002,.107,.015,-.001,1.23,.18,.19,.62],DH:[.106,.199,.998,1.164,-.004,.066,.06,.055,1.62,.38,.62,.76],EH:[.255,.334,1.171,1.28,.048,.101,.157,.169,.47,.19,.35,.47],ER:[0.13,0.176,.962,1.072,.008,.059,.096,.069,.47,.5,.93,.35],EY1:[.2,.296,1.144,1.264,.032,.092,.114,.135,.44,.29,.62,.76],EY2:[.214,.28,1.078,1.196,.029,.082,.133,.128,.44,.25,.38,.76],F:[.043,.081,.99,1.113,-.011,.054,-.003,-.047,1.74,.57,1.07,1],G:[.153,.244,1.057,1.269,.032,.108,.059,.068,1.23,.47,1.23,1.23],HH:[.257,.324,1.077,1.226,.054,.121,.067,.028,1.32,.38,1,.19],IH:[.213,.364,1.122,1.37,.056,.157,.11,.113,.22,.18,.18,.44],IY:[.173,.275,1.053,1.235,.025,.105,.099,.094,.35,.31,.33,.71],K:[.171,.304,1.058,1.378,.03,.157,.072,.079,.35,.18,.18,.33],L:[.116,.232,.972,1.229,-.002,.098,.032,.046,.57,.18,.18,.47],M:[0,0,.989,1.077,-.008,.033,.029,-.021,4,1.15,2.3,1.41],N:[.092,.205,1.033,1.286,.018,.131,.036,.014,.5,.18,.35,.71],NG:[.149,.292,1.058,1.317,.025,.134,.06,.049,1.32,.38,.62,.23],OW1:[.178,.216,.934,1.04,.001,.051,.12,.098,.81,1.52,1.87,.5],OW2:[.101,.119,.945,1.05,-.004,.052,.067,.032,1.41,.76,1.52,1],OY1:[.202,.262,.981,1.124,.026,.093,.119,.103,.23,.76,.38,.35],OY2:[.194,.232,1.015,1.161,.026,.09,.123,.103,.38,.25,.41,.31],P:[0,0,1.001,1.071,0,.041,.026,-.063,2.83,.54,2.3,1.23],R:[0.074,0.152,.966,1.138,.003,.098,.048,.048,1.62,.29,.18,.62],S:[.103,.235,1.031,1.28,.01,.111,.035,.036,.76,.18,.76,1.07],T:[.077,.226,1.031,1.323,.011,.143,.009,0,.57,.18,.18,.57],TH:[.087,.222,1.031,1.243,.005,.097,.04,.043,1.32,.25,1,.62],UH:[.178,.234,.989,1.119,.021,.082,.109,.073,.35,.31,.29,.41],UW:[.141,.204,.962,1.098,.004,.048,.095,.112,.62,.41,.76,.5],V:[.056,.131,1.007,1.167,-.01,.064,.029,-.006,1.74,.5,1.74,1.62],W:[.059,.091,.924,1.059,-.018,.034,.043,.016,3.48,.71,1.87,1.41],Y:[.113,.185,.985,1.203,.006,.075,.039,.038,1.23,.41,.81,.81],Z:[.096,.227,1.027,1.316,.014,.11,-.001,.009,1,.18,2,.44],SH:[.11,.2,.95,1.1,0,.06,.05,.05,1,.8,.9,1]};
const ROW = { ɑ: 'AA', a: 'AA', æ: 'AE', ɛ: 'EH', e: 'EY1', ʌ: 'AH', ə: 'AX', ɐ: 'AX', ɪ: 'IH', ᵻ: 'IH', i: 'IY', ɔ: 'AO', o: 'OW1', ʊ: 'UH', u: 'UW', ɜ: 'ER', ɚ: 'ER', w: 'W', ɹ: 'R', ʃ: 'SH', ʒ: 'SH', j: 'Y', l: 'L', ɾ: 'T', t: 'T', d: 'D', n: 'N', s: 'S', z: 'Z', θ: 'TH', ð: 'DH', k: 'K', ɡ: 'G', ŋ: 'NG', h: 'HH', p: 'P', b: 'B', m: 'M', f: 'F', v: 'V' };
const PAIR = { aɪ: ['AY1', 'AY2'], aʊ: ['AW1', 'AW2'], eɪ: ['EY1', 'EY2'], oʊ: ['OW1', 'OW2'], ɔɪ: ['OY1', 'OY2'] };
/* oh, oo and w: how far the lips purse, and how open the purse is. Real lips draw together into a small dark round, and the smile lets go of them.
   A sound that isn't listed has no opinion, so the purse starts early and lingers, the way it does in "two" or "soon" */
const PURSE = { UW: [1, .12, 1.6], W: [.82, 0, 1.4], OW1: [.72, 1, 1], OW2: [.92, .35, 1.5], UH: [.5, .3, .9], OY1: [.75, 1, 1.1], AW2: [.5, .5, .9], AO: [.5, 1, .7], R: [.34, .2, .5], ER: [.34, .3, .6], SH: [.34, .4, .6], IY: [0, 0, 1], IH: [0, 0, .7], EY1: [0, 0, 1], EY2: [0, 0, .8], EH: [0, 0, 1], AE: [0, 0, 1.2], AA: [0, 0, .8], AY1: [0, 0, 1], AY2: [0, 0, .8], AW1: [.05, .8, .9], AH: [0, 0, .6], AX: [0, 0, .25], OY2: [0, 0, .6], P: [.15, 0, 1], B: [.15, 0, 1], M: [.15, 0, 1], F: [0, 0, 1.2], V: [0, 0, 1], S: [0, 0, .12], Z: [0, 0, .12] };
function purse(seg, n) {
  const x = new Float32Array(n * 2), w = new Float32Array(n).fill(.03); for (let i = 0; i < n; i++) x[i * 2 + 1] = .3;
  seg.forEach((s, k) => { let q = PURSE[s.row], much = 1; const two = /^O[WY]/.test(s.row);
    if (q && q[0] > .6) { const whole = two && seg[k + 1]?.row === s.row.replace('1', '2') ? seg[k + 1].b - s.a : two && seg[k - 1]?.row === s.row.replace('2', '1') ? s.b - seg[k - 1].a : s.b - s.a; much = 1 + .2 * Math.min(1, Math.max(0, (whole - 130) / 130)); } /* a long, clear one, like the letter O, goes all the way */
    else if (!q || q[2] < .2) { const v = PURSE[seg[k + 1]?.row] || PURSE[seg[k + 2]?.row]; if (v && v[0] > .45 && !/^A/.test(seg[k + 1].row)) q = [v[0] * .72, v[1], .55]; else { const u = PURSE[seg[k - 1]?.row] || PURSE[seg[k - 2]?.row]; if (u && u[0] > .6) q = [u[0] * .5, u[1], .3]; } /* and let go a little after it */ } /* lips get ready on the sound before: the t of "two" is already round */
    for (let i = Math.max(0, Math.ceil(s.a / 10)); i < n && i * 10 < s.b; i++) { x[i * 2] = q ? q[0] * much * (.6 + .4 * Math.min(1, s.size)) : 0; x[i * 2 + 1] = q ? q[1] : .3; w[i] = q ? q[2] : .05; } });
  const near = k => Math.max(PURSE[seg[k]?.row]?.[0] || 0, PURSE[seg[k + 1]?.row]?.[0] || 0); for (let k = 1; k < seg.length; k++) if (seg[k].a - seg[k - 1].b > 60 && seg[k].a - seg[k - 1].b < 400 && near(k - 2) > .45 && near(k) > .45) for (let i = Math.ceil(seg[k - 1].b / 10); i * 10 < seg[k].a && i < n; i++) { x[i * 2] = .42; w[i] = .3; } /* a comma between two round words ("soon, too"): they stay half pursed */
  return glide(x, w, 2, info.purse || 160);
}
const REST = [.03, .17, 1, 1.25, 0, .12, 0, .03]; /* between the words: lips together, or a real smile */
function real(seg, n) {
  const out = new Float32Array(n * 10), rnd = purse(seg.filter(s => s.row), n), at = new Int16Array(n).fill(-1), far = new Float32Array(n).fill(999), stiff = info.real || [240, 1300, 1300, 960]; seg = seg.filter(s => s.row);
  seg.forEach((s, k) => { for (let i = Math.max(0, Math.ceil(s.a / 10)); i < n && i * 10 < s.b; i++) at[i] = k; });
  for (let i = 0, d = 999; i < n; i++) { d = at[i] >= 0 ? 0 : d + 10; far[i] = d; } for (let i = n - 1, d = 999; i >= 0; i--) { d = at[i] >= 0 ? 0 : d + 10; far[i] = Math.min(far[i], d); }
  for (let m = 0; m < 4; m++) {
    const x = new Float32Array(n * 2), w = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const s = seg[at[i]], t = i * 10; if (!s) { const e = ease((far[i] - 80) / 190); /* a short comma is no time for a grin */ x[i * 2] = REST[m * 2]; x[i * 2 + 1] = REST[m * 2 + 1]; w[i] = .02 + .9 * e; continue; }
      const r = REAL[s.row], lips = /[pbm]/.test(s.c), size = m ? 1 : s.size * (/^(AA|AE|AW1|EH|AH|HH)$/.test(s.row) ? 1.25 : s.row === 'AY1' ? 1.1 : 1); /* an average of many people opens less than any one of them does */ x[i * 2] = r[m * 2] * size; x[i * 2 + 1] = r[m * 2 + 1] * size; w[i] = r[8 + m];
      if (!m) { if (lips) w[i] = t >= Math.min(s.a + 8, s.b - 25) && t <= s.b + 4 ? 150 : 1; else if (/[fv]/.test(s.c)) { x[i * 2] = .13; x[i * 2 + 1] = .16; w[i] = t >= s.a + 10 && t <= s.b - 4 ? 8 : 1; } } /* her top teeth must show on her lip */
    }
    const y = glide(x, w, 2, stiff[m]); for (let i = 0; i < n; i++) for (let e = 0; e < 2; e++) out[i * 10 + m * 2 + e] = m ? y[i * 2 + e] : Math.max(0, y[i * 2 + e]);
  }
  for (let i = 0; i < n; i++) { out[i * 10 + 8] = Math.max(0, rnd[i * 2]); out[i * 10 + 9] = Math.min(1.1, Math.max(0, rnd[i * 2 + 1])); }
  return out;
}
function mouthing(L, parts, open) {
  const n = L.length / 6, o = new Float32Array(n * 9), G = info.lips, seg = [], quiet = (a, b) => { let v = 0, c = 0; for (let i = Math.max(0, Math.round(a / 10)); i * 10 <= b && i < open.length; i++) { v += open[i]; c++; } return c ? v / c : 0; };
  for (const { said, from, to } of parts) { let last = null, stress = .6, start = null; const first = seg.length + 1; seg.push({ a: from[0] - 200, b: from[0] - 20, v: [0, 0, 0, .6] });
    said.forEach((c, k) => { if (c === 'ˈ' || c === 'ˌ') { stress = c === 'ˈ' ? 1 : .8; start ??= from[k]; return; } if (c === 'ː') { if (last) last.b = to[k]; return; } const q = ASK[c]; if (!q) { stress = .6; start = null; return; } const vowel = VOWEL.test(c), size = vowel ? stress : 1; const pair = PAIR[c + (said[k + 1] || '')], tail = PAIR[(said[k - 1] || '') + c]; last = { a: start ?? from[k], b: to[k], c, row: pair ? pair[0] : tail ? tail[1] : c === 'o' ? 'AO' : ROW[c], size: vowel ? .82 + .27 * stress : 1, v: [q[0] * size, q[1] * (vowel ? .5 + .5 * size : 1), q[2], q[3]] }; seg.push(last); start = null; if (vowel && !VOWEL.test(said[k + 1] || '')) stress = .6; });
    // lips and sound must agree to the hundredth of a second on P B M F V: slide each one to where the voice really dips
    let done = -1e9; for (let k = first; k < seg.length; k++) {
      const s = seg[k]; if (!/[pbmfv]/.test(s.c)) continue; const d = Math.min(110, Math.max(35, s.b - s.a)), hold = /[pb]/.test(s.c) ? d * .62 : d, p = k > first ? seg[k - 1] : null, q = seg[k + 1], voiced = z => z?.c && (VOWEL.test(z.c) || /[lɹwjɾ]/.test(z.c));
      // the edge where a vowel's sound drops away into it, and the edge where the next vowel bursts out
      const edge = (mid, way, from, to) => { let best = 4, at = null; for (let z = -90; z <= (way < 0 ? 10 : 20); z += 10) { const i = Math.round((mid + z) / 10); if (i < 2 || i + 2 >= open.length || i * 10 < from || i * 10 > to) continue; const v = way * (open[i + 1] + open[i + 2] - open[i - 1] - open[i - 2]) / 2 - .04 * Math.abs(z + 10); if (v > best) { best = v; at = i * 10; } } return at; };
      let a = voiced(p) ? edge(s.a, -1, Math.max(p.a - 60, done + 30), 1e9) : null, b = voiced(q) ? edge(s.b, 1, (a ?? s.a - 90) + 30, q.b - 15) : null; if (a !== null && b !== null && b - a > 170) { if (Math.abs(a - s.a) > Math.abs(b - s.b)) a = null; else b = null; }
      if (a !== null || b !== null) {
        // only one edge is clear: follow the hush from there for as long as it lasts
        const low = i => open[i] < floor + 9; let i, floor = 1e9; for (let t = (a ?? b - d); t <= (b ?? a + d); t += 10) floor = Math.min(floor, open[Math.round(t / 10)] ?? 0);
        if (a === null) { i = Math.round(b / 10) - 2; const stop = Math.max(b - 120, p ? p.a + (p.b - p.a) * .4 : b - 120) / 10; while (i > stop && low(i - 1)) i--; a = Math.min(b - d, Math.max(i * 10, b - 120)); }
        if (b === null) { i = Math.round(a / 10) + 2; const stop = Math.min(a + 110, q ? q.b - (q.b - q.a) * .4 : a + 110) / 10; while (i < stop && low(i + 1)) i++; b = Math.max(a + d, Math.min(i * 10, a + 110)); }
        s.a = a; s.b = b;
      }
      else { let best = 1e9, by = 0; for (let z = p ? -80 : -10; z <= (q ? 40 : 10); z += 10) { if (p && s.a + z < p.a + 25) continue; const v = quiet(s.a + z, s.a + z + hold) + .07 * Math.abs(z + 10); if (v < best) { best = v; by = z; } } s.a += by; s.b = s.a + d; }
      if (k === first && s.a < 40 && s.b < 32) s.b = 32; done = s.b; if (p) { p.b = s.a; p.a = Math.min(p.a, s.a - 30); } if (q) q.a = Math.min(s.b, q.b - 10);
    }
    const e = to[to.length - 1]; seg.push({ a: e + 30, b: e + 260, v: [0, 0, 0, .6] }); }
  const firm = new Float32Array(n), push = new Float32Array(n);
  for (let i = 0, lo = 0; i < n; i++) {
    const t = i * 10; let away = 999; while (lo < seg.length && seg[lo].b < t - 320) lo++; let w = 1e-6, J = 0, R = 0, U = 0, shut = 0, bite = 0;
    for (let k = lo; k < seg.length && seg[k].a < t + 320; k++) { const s = seg[k], m = Math.min((s.b - s.a) * .2, 14), d = t < s.a + m ? (s.a + m - t) / 62 : t > s.b - m ? (t - s.b + m) / 44 : 0, g = s.v[3] * Math.exp(-d * d * .5 - d * .6); w += g; J += g * s.v[0]; R += g * s.v[1]; U += g * s.v[2];
      if (s.c === 'p' || s.c === 'b' || s.c === 'm') { const e = s.b - 5, b = Math.min(s.a + 8, e - 20), far = t < b ? b - t : t > e ? t - e : 0; /* shut until the very moment of the pop: the pop is her lips coming apart */ if (!far) shut = 1; else away = Math.min(away, far); } else if (s.c === 'f' || s.c === 'v') { const far = t < s.a + 10 ? s.a + 10 - t : t > s.b - 4 ? t - s.b + 4 : 0; if (!far) bite = 1; else away = Math.min(away, far); } }
    for (let k = 0; k < 6; k++) { let c = L[i * 6 + k]; c += (TEETH[k] - c) * bite * .92; c += (SHUT[k] - c) * shut; o[i * 9 + k] = c; }
    o[i * 9 + 6] = J / w * (1 - shut) * (1 - .8 * bite) * G[0]; o[i * 9 + 7] = R / w * (1 - .5 * shut) * (1 - .6 * bite) * G[1]; o[i * 9 + 8] = .76 * bite * (1 - shut) * G[2]; firm[i] = shut ? 55 : bite ? 22 : .06 + .94 * ease(away / 60); push[i] = shut || bite ? 0 : Math.min(1, Math.max(0, (100 - away) / 40));
  }
  let y = glide(o, firm, 9, info.glide || 70); /* a quick syllable between two closed lips (big box) would hardly open: aim it a little further, the way people do */ for (let i = 0; i < n; i++) if (push[i]) for (let k = i * 9; k < i * 9 + 9; k++) o[k] += .5 * push[i] * (o[k] - y[k]); y = glide(o, firm, 9, info.glide || 70); y.aim = real(seg, n); y.shut = seg.filter(s => /[pbmfv]/.test(s.c || '')).map(s => [s.c, Math.round(s.a), Math.round(s.b)]); return y;
}
/* the gentlest path through all of that: of every way her lips could go, the one with the least jerk that still gets them shut (or onto her teeth) in time.
   People move like this too: they start early and brake early. Nothing arrives late, because the whole sentence is known */
function glide(x, w, C, stiff) {
  const n = w.length, y = new Float32Array(x.length); if (n < 8) return x; const A = [0, 1, 2, 3].map(() => new Float64Array(n)), D = new Float64Array(n), L = [0, 1, 2, 3].map(() => new Float64Array(n)), c = [-1, 3, -3, 1], b = new Float64Array(n);
  for (let i = 0; i < n; i++) A[0][i] = w[i]; for (let r = 0; r < n - 3; r++) for (let p = 0; p < 4; p++) for (let q = p; q < 4; q++) A[q - p][r + p] += stiff * c[p] * c[q];
  for (let i = 0; i < n; i++) { let d = A[0][i]; for (let k = 1; k < 4 && k <= i; k++) d -= L[k][i - k] ** 2 * D[i - k]; D[i] = d; for (let j = 1; j < 4 && i + j < n; j++) { let v = A[j][i]; for (let k = 1; k + j < 4 && k <= i; k++) v -= L[k][i - k] * L[k + j][i - k] * D[i - k]; L[j][i] = v / d; } }
  for (let ch = 0; ch < C; ch++) { for (let i = 0; i < n; i++) { let v = w[i] * x[i * C + ch]; for (let k = 1; k < 4 && k <= i; k++) v -= L[k][i - k] * b[i - k]; b[i] = v; } for (let i = n - 1; i >= 0; i--) { let v = b[i] / D[i]; for (let k = 1; k < 4 && i + k < n; k++) v -= L[k][i] * b[i + k]; b[i] = v; y[i * C + ch] = v; } }
  return y;
}

/* how strong her voice is from moment to moment (50 looks a second, around zero): her head and brows ride on it */
function swell(x) { const h = SR / 50, n = Math.floor(x.length / h), e = new Float32Array(n), o = new Float32Array(n); for (let i = 0; i < n; i++) { let s = 1e-12; for (let k = 0; k < h; k++) s += x[i * h + k] ** 2; e[i] = 10 * Math.log10(s / h); } const top = Float32Array.from(e).sort()[Math.floor(n * .95)] ?? 0; for (let i = 0; i < n; i++) e[i] = Math.min(1.1, Math.max(0, (e[i] - top) / 30 + 1)); const g = Array.from({ length: 25 }, (_, i) => Math.exp(-.5 * ((i - 12) / 3.6) ** 2)), z = g.reduce((a, b) => a + b); let m = 0; for (let i = 0; i < n; i++) { let s = 0; for (let k = 0; k < 25; k++) s += g[k] * e[Math.min(n - 1, Math.max(0, i + k - 12))]; o[i] = s / z; m += o[i] / n; } return o.map(v => v - m); }

/* the tune of what she says: how far her voice is above or below its middle, 50 looks a second, smoothed. Her head follows it a little */
function hum(x) {
  const D = 4, m = Math.floor(x.length / D), y = new Float32Array(m), H = 120, N = 240, A = 14, B = 55, n = Math.floor(m / H), f = new Float32Array(n), e = new Float32Array(n); for (let i = 0; i < m; i++) y[i] = (x[i * D] + x[i * D + 1] + x[i * D + 2] + x[i * D + 3]) / 4;
  let top = 0; for (let t = 0; t < n; t++) { const a = t * H; if (a + N + B >= m) break; let s0 = 1e-9; for (let i = 0; i < N; i++) s0 += y[a + i] * y[a + i]; e[t] = s0; top = Math.max(top, s0); let best = 0, at = 0; for (let L = A; L <= B; L++) { let c = 0, q = 1e-9; for (let i = 0; i < N; i += 2) { c += y[a + i] * y[a + i + L]; q += y[a + i + L] * y[a + i + L]; } const v = c * 2 / Math.sqrt(s0 * q * 2); if (v > best) { best = v; at = L; } } f[t] = best > .55 ? Math.log2(6000 / at) * 12 : 0; }
  return { f, e, top, n };
}
const tune = x => { const { f, e, top, n } = hum(x);
  const v = [...f].filter((q, i) => q && e[i] > top * .006).sort((a, b) => a - b), mid = v[v.length >> 1] || 0; let last = 0; for (let t = 0; t < n; t++) { if (f[t] && e[t] > top * .006) last = Math.max(-5, Math.min(6, f[t] - mid)); else last *= .93; f[t] = last / 3; }
  const g = Array.from({ length: 17 }, (_, i) => Math.exp(-.5 * ((i - 8) / 3.6) ** 2)), z = g.reduce((a, b) => a + b), o = new Float32Array(n); for (let t = 0; t < n; t++) { let q = 0; for (let k = 0; k < 17; k++) q += g[k] * f[Math.min(n - 1, Math.max(0, t + k - 8))]; o[t] = q / z; } return o;
}

/* a question that starts with what, when or how goes down at the end, the way people say it, and so does an offer ("Would you like to..."). Other questions
   go up. This voice turns every question mark into a high, steep rise, so the ones that go down are read with a full stop */
const FALLS = /^(?:(?:and|so|but|or|well|okay|now|then),?\s+)?(?:(?:what|which|who|whom|whose|when|where|why|how)(?:'\w+)?|would you (?:like|want|prefer)|do you want|is there anything|(?:shall|should|can|could|may) (?:i|we))\s+\S+/i;
/* how far a take is from the way she usually talks: too high or low, a steep end, or rushed. Now and then a short line or a question comes out as if somebody else had said it */
function odd(y, home, up, pace) {
  if (!home) return 0; const { f, e, top } = hum(y), v = []; f.forEach((q, i) => { if (q && e[i] > top * .006) v.push([i, q]); }); if (v.length < 12) return 0;
  const mid = a => a.map(q => q[1]).sort((a, b) => a - b)[a.length >> 1], end = v.filter(q => q[0] > v[v.length - 1][0] - 30), k = Math.max(3, end.length >> 2); let low = 1e9; for (let i = 0; i + k <= end.length; i++) low = Math.min(low, mid(end.slice(i, i + k)));
  return .25 * Math.max(0, Math.abs(mid(v) - 12 * Math.log2(home)) - 1.2) + .12 * Math.max(0, Math.min(8, mid(end.slice(-k)) - low) - (up ? 3.2 : .8)) + .05 * Math.max(0, pace - 18);
}
const speed_ = Q => { let n = 0, T = 0; for (const p of Q) { const a = p.a.find(v => v !== null), b = p.b[p.ipa.length - 1]; if (a === undefined || b === undefined || b <= a) continue; T += b - a; n += [...p.ipa].filter(c => ASK[c]).length; } return T > .5 ? n / T : 0; };

const HEAT = { excited: .12, surprised: .12, amused: .06, warm: .03, serious: -.06, concerned: -.04 };
async function say({ id, text, rate = 1, pitch = 1, moods = [], take = 0 }) {
  const mine = mind_(false), t0 = performance.now(), work = { mind: 0, sound: 0, frames: 0 }, P = id <= skip ? [] : phrases(text); if (!P.length) { mine.then(free); return id > skip && postMessage({ t: 'line', id, fail: 'nothing to say' }); }
  // the words as she gets them: a word Claude marked is written in capitals, which is how this voice knows to lean on it
  try { for (const p of P) { Object.assign(p, await sounds(p.say)); if (p.lean) p.say = p.say.replace(new RegExp(`(^|[^\\p{L}\\p{N}'])(${p.lean.replace(/[^\p{L}\p{N}'-]/gu, '')})(?![\\p{L}\\p{N}'])`, 'iu'), (m, a, w) => a + (/'/.test(w) ? w.replace(/^[^']+/, q => q.toUpperCase()) : w.toUpperCase())); } } catch (e) { mine.then(free); throw e; }
  let from = 0; P.forEach((p, i) => { if (i && /[.!?]$/.test(P[i - 1].say)) from = i; if (/\?$/.test(p.say) && FALLS.test(P.slice(from, i + 1).map(q => q.say).join(' ').replace(/^(?:if|after|before|on|in|for|with|since|because|as|at|by|from)\b[^,]*,\s*/i, ''))) p.read = p.say.replace(/\?+$/, '.'); });
  const asked = /\?$/.test(P[P.length - 1].say); // from: where her last sentence starts
  const line = P.map(p => p.read || p.say).join(' '), up = /\?$/.test(line), brief = line.length < 64, check = brief || asked, mood = voices[moodOf(moods)] || voices[info.moods.set[0].name], temp = mood.temp + (HEAT[moods[0]?.name] || 0), seed = dice(line) + take * 104729; let best = null, began = 0;
  for (let k = 0; k < (brief ? 4 : 3); k++) { // she listens to herself: if a word went missing or came out muddled, or a short line doesn't sound like her, she says it again
    await (k ? mind_(true) : mine); began ||= performance.now(); const x = await speak(line, id, mood, temp, seed + k * 7919, k, work); if (!x || id <= skip) return; const Q = P.map(p => ({ ...p })), y = tone(x, mood), { sure, lost } = place(y, Q), off = check ? odd(from && !brief ? y.subarray(Math.max(0, (Q[from].a[0] - .05) * SR | 0)) : y, mood.home, up, speed_(brief ? Q : Q.slice(from))) : 0, v = (check ? Math.min(sure, 1.35) : sure) - lost * .8 - (y.length / SR > 2.5 + line.length * .16 ? 2 : 0) - off; if (!best || v > best.v) best = { y, Q, v, k, off }; if (sure > info.sure && lost < 1 && v > 0 && off < .12) break; if (check && best.v > .6 && performance.now() - began > 3500) break; // a slow phone shouldn't leave a gap for it
  }
  let { y, Q } = best; y = finish(rests(y, Q), Q, 10 ** ((mood.gain || 0) / 20)); for (const p of Q) if (p.aside && Q.length > 1) { const a = Math.max(0, (p.a[0] - .04) * SR | 0), b = Math.min(y.length, ((p.b[p.ipa.length - 1] ?? 0) + .05) * SR | 0); for (let i = a; i < b; i++) y[i] *= 1 - .27 * Math.min(1, (i - a) / 960, (b - i) / 960); } // she keeps an even, unhurried pace: a line that came out rushed is slowed a little
  const pace = speed_(Q), ease_ = info.pace && pace > info.pace ? Math.max(.94, info.pace / pace) : 1; const speed = rate * ease_;
  if (speed !== 1 || pitch !== 1) { const n = y.length; y = bend(y, speed, pitch); const f = y.length / n; for (const p of Q) { p.a = p.a.map(t => t * f); p.b = p.b.map(t => t * f); } }
  const ms = t => Math.round(t * 1000), open = openness(y, SR), L = mouthing(lips(hear(y, SR, net), net), Q.map(p => ({ said: [...p.ipa], from: p.a.map(t => t * 1000 + info.early), to: p.b.map(t => t * 1000 + info.early) })), open), stress = [];
  for (const p of Q) { // the word she leaned on most in each phrase: loud, long, and not a little one
    let top = -1e9, at = null; p.words.forEach((w, k) => { const to = p.words[k + 1]?.i ?? p.ipa.length; let v = w.i + Math.max(0, p.ipa.slice(w.i, to).search('ˈ')); while (v < to && !VOWEL.test(p.ipa[v])) v++; if (v >= to) return; let e = v; while (e + 1 < to && /[ːaɑæɛeʌɪəɐᵻiuʊɔoɚɜ]/.test(p.ipa[e + 1])) e++; const a = p.a[v], b = p.b[e]; let loud = -99; for (let i = Math.floor(a * 100); i <= b * 100 && i < open.length; i++) loud = Math.max(loud, open[i]); const s = loud + 26 * Math.min(.3, b - a) - (SMALL.has(w.w.toLowerCase()) ? 7 : 0) + (p.lean && w.w.toLowerCase() === p.lean ? 40 : 0); if (s > top) { top = s; at = a; } }); if (at !== null) stress.push(ms(at));
  }
  const words = Q.flatMap(p => p.words.map(w => ({ w: w.w.replace(/^[^\p{L}\p{N}']+|[^\p{L}\p{N}']+$/gu, ''), t: ms(p.a[w.i] ?? 0) }))), quiet = Q.slice(1).map((p, i) => [ms(Q[i].b[Q[i].ipa.length - 1] ?? 0), ms(p.a[0] ?? 0)]), k = { len: y.length / SR * 1000, lips: L, aim: L.aim, shut: L.shut, words, stress, rests: quiet, env: swell(y), tune: tune(y) };
  postMessage({ t: 'line', id, sound: y, sr: SR, k, pace, gap: (Q[Q.length - 1].gap - .08) / rate ** .7, took: performance.now() - Math.max(t0, last), odd: best.off, tries: best.k + 1, mood: mood.name, work: { ...work, quick }, sure: best.v }, [y.buffer]); last = performance.now();
}

onmessage = ({ data }) => {
  if (data.t === 'load') load().then(() => postMessage({ t: 'ready' }), e => postMessage({ t: 'fail', m: String(e?.message || e) }));
  else if (data.t === 'drop') skip = data.id;
  else say(data).catch(e => postMessage({ t: 'line', id: data.id, fail: String(e?.message || e) }));
};
