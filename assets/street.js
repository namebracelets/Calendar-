// The picture in the floating Traffic & Weather box: a street in the Quarter, where traffic starts, rolls and stops again, under the
// real weather (Adam, 2026-12-30: "please add it to the test page", of picture "6B" and its moving version). The numbers are live: the
// temperature now, and the next rain. Day, rain and night each have their own light.
//  - It's drawn here, so there are no picture files. Everything that moves is a layer of its own, moved by the browser's own animations
//    (transform and opacity only), so the page itself does no work while it runs, and it rests while nobody can see it.
//  - It holds still for people who ask for less motion.
//  - It's the same upright picture on every calendar (Adam, 2026-12-30: "Can we please use the square version on every calendar layout"). Where
//    the calendar's squares are low, it gives up some road and sky: the numbers, the houses and the cars move closer together.
// Drawn on 160 x 164 points. Cars head right: the ground is y = 0 and the back bumper x = 0.
const Street = (() => {
  const CSS = `
    .st { position: relative; display: block; overflow: hidden; }
    .st svg, .st .st-car { position: absolute; display: block; overflow: visible; }
    .st .st-move { will-change: transform; }
    .st .st-spin { transform-origin: 50% 50%; will-change: transform; }
    .st b, .st i { position: absolute; font-style: normal; color: #fff; line-height: 1; white-space: nowrap; text-shadow: 0 1px 2px rgba(8,18,46,.45); }
    .st b { font-weight: 800; letter-spacing: -.045em; }
    .st i { font-weight: 700; letter-spacing: -.012em; }`;
  const n = (v) => +v.toFixed(2);
  const TONES = { purple: ["#b98cff", "#7c3aed", "#4c1d95"], gold: ["#ffe27a", "#f6b40e", "#a86a00"], green: ["#5fe0a0", "#0f9f63", "#075c3a"] };
  let uid = 0;
  const id = () => `st${++uid}`;

  // ---------------------------------------------------------------- the cars
  const tire = (x, r) => `<circle cx="${x}" cy="${-r}" r="${r}" fill="#15181e"/><circle cx="${x}" cy="${-r}" r="${n(r * 0.86)}" fill="none" stroke="#3b424d" stroke-width="${n(r * 0.09)}"/>`;
  const rim = (r) => `<circle r="${n(r * 0.64)}" fill="#cfd6de"/>${[36, 108, 180, 252, 324].map((a) => `<path d="M${n(-r * 0.12)} ${n(-r * 0.2)}L${n(-r * 0.2)} ${n(-r * 0.56)}H${n(r * 0.2)}L${n(r * 0.12)} ${n(-r * 0.2)}z" fill="#6b7683" transform="rotate(${a})"/>`).join("")}<circle r="${n(r * 0.2)}" fill="#f8fafc" stroke="#6b7683" stroke-width=".6"/>`;
  const head = (x, y, skin, hair, shirt) => `<g transform="translate(${x} ${y})"><path d="M-5 9c0-5 2-7 5-7s5 2 5 7z" fill="${shirt}"/><circle cy="-1" r="3.3" fill="${skin}"/><path d="M-3.5-.6c-.6-3.6 1.2-4.900 3.5-4.900s3.900 1.300 3.300 3.200c-2 .3-4-.2-5-.8-.3 1.200-.9 2-1.800 2.500z" fill="${hair}"/></g>`;
  const shadow = (l) => `<ellipse cx="${l / 2}" cy=".6" rx="${n(l * 0.5)}" ry="2.900" fill="#0b0f17" opacity=".42"/>`;
  const glass = "#cfe9f8", seam = 'fill="none" stroke="#0b0f17" stroke-opacity=".34" stroke-width=".9"';
  const seated = (win, heads) => { const c = id(); return `<clipPath id="${c}"><path d="${win}"/></clipPath><g clip-path="url(#${c})">${heads}</g>`; };
  const glow = (x, y, r, c, o) => { const g = id(); return `<radialGradient id="${g}"><stop offset="0" stop-color="${c}" stop-opacity="${o}"/><stop offset="1" stop-color="${c}" stop-opacity="0"/></radialGradient><circle cx="${x}" cy="${y}" r="${r}" fill="url(#${g})"/>`; };
  const front = (x, y, on) => `<path d="M${x} ${y - 2}c3 .5 5.200 2 6 4.900l-4.900-.1c-1.200-1.200-1.600-3-1.100-4.800z" fill="#fffbe0" stroke="#d9b63d" stroke-width=".7"/>${on ? glow(x + 4, y + 0.5, 9, "#fff6c2", 0.95) : ""}`;
  const rear = (x, y, h) => `<rect x="${x}" y="${y}" width="3.900" height="${h}" rx="1.300" fill="#d3201d"/><rect x="${n(x + 0.7)}" y="${n(y + h * 0.62)}" width="2.500" height="${n(h * 0.24)}" rx=".6" fill="#ffd3cf"/>`;
  const paint = (tone) => { const g = id(), [a, b, c] = TONES[tone]; return { g, dark: c, mid: b, def: `<linearGradient id="${g}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${a}"/><stop offset=".42" stop-color="${b}"/><stop offset=".78" stop-color="${b}"/><stop offset="1" stop-color="${c}"/></linearGradient>` }; };

  const SEDAN = "M4-9.400C2.400-9.400 1.600-10.400 1.600-12L2.200-21c.2-3.400 1.800-5 5-5.400L15-27.400C20-36 25.400-40.600 33-41l10.600-.2C52-41 57-37 63-27.800c7 .8 12 2.800 14.400 5.800 2 2.600 2.400 6.800 1.800 10.600-.2 1.400-1 2-2.400 2h-3A10.800 10.800 0 0 0 52.200-9.400H27.800A10.800 10.800 0 0 0 6.200-9.400z";
  const SEDAN_W = "M19.200-27.800C23-34.400 27-37.800 33.400-38.100l5-.1v10.600zM41.400-38.300h2.200c6.200.2 10 3.300 14.600 10.800l-16.800-.1z";
  function sedan(tone, lights) {
    const p = paint(tone);
    return { l: 80, r: 8.9, at: [17, 63], stop: [2, -24, 6], svg: `<defs>${p.def}</defs>${shadow(80)}<path d="${SEDAN}" fill="url(#${p.g})" stroke="${p.dark}"/><path d="${SEDAN_W}" fill="${glass}"/>
      ${seated(SEDAN_W, `${head(31, -31, "#c98d63", "#5b3a1e", "#f9a8d4")}${head(48.5, -31, "#7c4a2d", "#1f1510", "#e2e8f0")}<path d="M23-29l6.500-8 3.200-.7-7.500 9.500zM44-28l6.300-10 2.600 1-5.600 9z" fill="#fff" opacity=".5"/>`)}<path d="${SEDAN_W}" fill="none" stroke="${p.dark}" stroke-width=".9"/><path d="M19-27.700h39.500" stroke="${p.dark}" stroke-width="1.300"/>
      <path d="M6-23.800C25-25.600 52-25.600 74-21.800" fill="none" stroke="#fff" stroke-opacity=".55" stroke-width="1.400" stroke-linecap="round"/><path d="M39.900-40.500v29M59.800-27c.6 5-1 9-3.200 12M24.400-27c-.5 4 0 7.500 2.500 12" ${seam}/>
      <rect x="32.400" y="-24.300" width="5" height="1.600" rx=".7" fill="${p.dark}"/><rect x="51" y="-24.300" width="5" height="1.600" rx=".7" fill="${p.dark}"/><path d="M55-31c2.700-.8 4.500.2 4.600 2.900l-3.800.6c-1.200-.7-1.500-2-.8-3.500z" fill="${p.mid}" stroke="${p.dark}" stroke-width=".7"/>
      <path d="M28.300-12.800h23.500l.5 3.300H27.800z" fill="${p.dark}" opacity=".55"/><rect x=".8" y="-15" width="6.600" height="3.500" rx="1.700" fill="#e5e9ee" stroke="#7b8794" stroke-width=".6"/><rect x="73.200" y="-15" width="6.900" height="3.500" rx="1.700" fill="#e5e9ee" stroke="#7b8794" stroke-width=".6"/>
      ${front(73, -21.5, lights)}${rear(2, -24, 6)}${tire(17, 8.9)}${tire(63, 8.9)}` };
  }
  const SUV = "M3.600-10C2-10 1.400-11 1.400-12.600L2-29c.2-3 1-5 2.600-7L9-43c1.400-2 3.400-3 6-3h27c6 0 10 2 13.400 6.400l6.600 9c7 .8 13 2.400 15.800 5.200 2.200 2.200 2.600 6.800 2.200 12.400-.2 2-1 3-2.600 3h-2.200A11.200 11.200 0 0 0 52.800-10H28.700A11.200 11.200 0 0 0 6.300-10z";
  const SUV_W = "M7-32l4.200-8.600c.6-1.400 1.600-2.200 3.200-2.200h5.400v11.200zM22.400-42.800H37v11.400H22.400zM39.600-42.800H42c4.400 0 7.600 1.600 10.400 5.200L57-31.200H39.600z";
  function suv(tone, lights) {
    const p = paint(tone);
    return { l: 81, r: 9.5, at: [17.5, 64], stop: [1.8, -31, 9], svg: `<defs>${p.def}</defs>${shadow(81)}<path d="M15-48.500h26M18-48.500v2.700M38-48.500v2.700" stroke="#4b5563" stroke-width="1.500" fill="none" stroke-linecap="round"/><path d="${SUV}" fill="url(#${p.g})" stroke="${p.dark}"/><path d="${SUV_W}" fill="${glass}"/>
      ${seated(SUV_W, `${head(30, -34.5, "#8d5a3a", "#1f1510", "#fde68a")}${head(46.5, -34.5, "#f0c39a", "#7c2d12", "#bbf7d0")}<path d="M24-32l7-11h3l-7 11zM42.500-32l6.500-10 2.600.8-5.600 9.200z" fill="#fff" opacity=".5"/>`)}<path d="${SUV_W}" fill="none" stroke="${p.dark}" stroke-width=".9"/><path d="M6.500-31.500H57.500" stroke="${p.dark}" stroke-width="1.300"/>
      <path d="M6-27.300C28-29.200 54-29.200 75-25.200" fill="none" stroke="#fff" stroke-opacity=".5" stroke-width="1.400" stroke-linecap="round"/><path d="M38.300-45.500v33M21.100-45v14M58.500-31c.8 5.500-1 10-3.200 14M25.500-31c-.6 5-.2 9 2.600 14" ${seam}/><rect x="30" y="-28" width="5.400" height="1.700" rx=".8" fill="${p.dark}"/><rect x="49" y="-28" width="5.400" height="1.700" rx=".8" fill="${p.dark}"/>
      <path d="M54-35c2.700-.8 4.600.2 4.700 3l-3.900.6c-1.200-.8-1.600-2-.8-3.600z" fill="${p.mid}" stroke="${p.dark}" stroke-width=".7"/><path d="M7-15h68" stroke="#1f2937" stroke-width="3" opacity=".5"/><rect x=".6" y="-17" width="6.400" height="4.200" rx="1.700" fill="#4b5563"/><rect x="74" y="-17" width="7" height="4.200" rx="1.700" fill="#4b5563"/>
      ${front(73.8, -24.3, lights)}${rear(1.8, -31, 9)}${tire(17.5, 9.5)}${tire(64, 9.5)}` };
  }

  // ---------------------------------------------------------------- the sky and the street
  const cloud = (x, y, s, fill) => `<g transform="translate(${x} ${y}) scale(${s})"><path d="M14 40c-8 0-14-6-14-13.500S6 13 13.500 13C16 5 23 0 31 0c10 0 18 7 19.500 16.500C59 16.500 66 22 66 29s-6 11-13 11z" fill="${fill}"/></g>`;
  const house = (x, w, h, wall, trim, lit) => { const y = 112 - h, k = Math.max(2, Math.round(w / 15)), g = w / k, win = lit ? "#ffd77a" : "#4b6a7c"; return `<g transform="translate(${x} ${y})"><rect width="${w}" height="${h}" fill="${wall}"/><rect x="-1.500" width="${w + 3}" height="3" fill="${trim}"/>${Array.from({ length: k }, (_, i) => `<rect x="${n(i * g + g / 2 - 2.6)}" y="6" width="5.200" height="${n(h * 0.3)}" fill="${win}" stroke="${trim}"/><path d="M${n(i * g + g / 2 - 3)} ${n(h * 0.62)}h6v${n(h * 0.38)}h-6z" fill="${win}" stroke="${trim}"/>`).join("")}<path d="M-1.500 ${n(h * 0.5)}h${w + 3}" stroke="#1f2937" stroke-width="${n(h * 0.13)}" stroke-dasharray=".7 2"/><path d="M-1.500 ${n(h * 0.44 + 0.7)}h${w + 3}M-1.500 ${n(h * 0.55 + 0.9)}h${w + 3}" stroke="#1f2937" stroke-width="1.600"/></g>`; };
  function town(lit) {
    const c = lit ? ["#3b2f4d", "#4a3140", "#2e3d52", "#46402c"] : ["#e9a08b", "#f2cf86", "#9ec7b8", "#c9b0dd"], t = lit ? "#1d1828" : "#fff4e6";
    const row = [[-4, 34, 36, 0], [33, 29, 31, 1], [65, 37, 38, 2], [105, 27, 30, 3], [135, 32, 35, 0]].map(([x, w, h, k]) => house(x, w, h, c[k], t, lit)).join("");
    return `${row}<g transform="translate(174 0)">${row}</g>`;
  }
  const SKY = { day: ["#1d5fe0", "#8fd3ff"], cloudy: ["#3f6fae", "#b9d2e6"], rain: ["#3d4f66", "#94a8bd"], night: ["#0a1030", "#31407c"], wetnight: ["#0b1020", "#2f3a55"] };
  const ROAD = { day: ["#474f5b", "#59626f", "#b7bfc9"], rain: ["#39434f", "#4a5663", "#8b97a5"], night: ["#1b2130", "#333b4d", "#4a5266"] };
  const DROPS = [[92, 60], [104, 66], [117, 62], [131, 67], [146, 63], [97, 82], [114, 86], [139, 86], [20, 76], [44, 82], [70, 76], [6, 90], [58, 96], [28, 98], [84, 94], [126, 100], [152, 92]];
  const S = 0.94, MID = 42.5; // the cars' size; where the middle one stands: the front half of a car, a whole one, the back half of another

  // One loop of the traffic, 6 seconds: u from 0 to 1. far: how far the street has gone by; v: how fast
  const T = 6000, TURN = 2 * Math.PI, STEPS = 30, U = Array.from({ length: STEPS + 1 }, (_, i) => i / STEPS);
  const far = (u) => 348 * (u - Math.sin(TURN * u) / TURN), fast = (u) => (1 - Math.cos(TURN * u)) / 2;

  // w, h: its size on screen; temp, line: "64°" and "Rain 2 PM"; night, rain, cloudy: the light it's in
  function make({ w, h, temp = "", line = "", night = false, rain = false, cloudy = false }) {
    if (!document.getElementById("street-css")) { const st = document.createElement("style"); st.id = "street-css"; st.textContent = CSS; document.head.appendChild(st); }
    const k = Math.max(w / 160, h / 164), X0 = (160 - w / k) / 2, vw = w / k, vh = h / k, low = vh < 146; // k: points on screen for one here; vw and vh: how much of the picture shows
    const G = low ? 142 : 143, LANE = low ? 149.5 : 153, Y0 = low ? 152.5 - vh : (164 - vh) / 2;
    // The numbers, top left: as they are in the tall picture, or as large as fits above the cars' roofs
    const side = low ? Math.max(4, 5 * k) : Math.max(6, (8 - X0) * k), top = low ? 2 : (13 - Y0) * k, air = (G - 39.5 - Y0) * k - top, size = low ? Math.min(43 * k, air * 0.62) : 43 * k; // side also keeps them clear of the frame
    // Where the picture is low, what's in the sky comes down with its top edge, and stays above the second line
    const q = low ? Math.max(0.5, Math.min(1, (top + size * 0.95) / k / 57)) : 1, hang = (inner) => (low ? `<g transform="translate(${n(154 * (1 - q))} ${n(Y0 + 1)}) scale(${n(q)})">${inner}</g>` : inner);
    const layer = (x, y, lw, lh, inner, cls = "", more = "") => `<svg class="${cls}" viewBox="${n(x)} ${n(y)} ${n(lw)} ${n(lh)}" style="left:${n((x - X0) * k)}px;top:${n((y - Y0) * k)}px;width:${n(lw * k)}px;height:${n(lh * k)}px;${more}" aria-hidden="true">${inner}</svg>`;
    const whole = (inner, cls) => layer(X0, Y0, vw, vh, inner, cls);
    const sky = SKY[night ? (rain ? "wetnight" : "night") : rain ? "rain" : cloudy ? "cloudy" : "day"], c = ROAD[night ? "night" : rain ? "rain" : "day"], g = id();
    const el = document.createElement("span");
    el.className = "st";
    el.style.cssText = `width:${w}px;height:${h}px`;
    const parts = [];
    parts.push(whole(`<defs><linearGradient id="${g}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${sky[0]}"/><stop offset="1" stop-color="${sky[1]}"/></linearGradient></defs><rect x="${n(X0)}" y="${n(Y0)}" width="${n(vw)}" height="${n(Math.min(vh, 118 - Y0))}" fill="url(#${g})"/>`));
    {
      if (night && !rain) parts.push(whole(hang(`<g fill="#fff">${[[104, 58], [148, 64], [96, 12], [152, 10], [92, 74], [122, 70], [60, 80], [18, 82]].map(([x, y], i) => `<circle cx="${x}" cy="${y}" r="${i % 2 ? 0.9 : 1.2}" opacity=".85"/>`).join("")}</g><path d="M128 14a20 20 0 1 0 14 32 17 17 0 0 1-14-32z" fill="#ffe9a8"/>${cloudy ? cloud(98, 34, 0.7, "#6b7bb0") : ""}`)));
      else if (rain) parts.push(whole(hang(night ? cloud(88, 6, 1.12, "#56637f") + cloud(120, 26, 0.8, "#6e7c99") : cloud(88, 6, 1.12, "#c3cedb") + cloud(120, 26, 0.8, "#e3e9f0"))));
      else if (cloudy) parts.push(whole(hang(cloud(84, 6, 0.95, "#dfe8f1") + cloud(108, 24, 0.82, "#fff"))));
      else {
        const [sx, sy, ss] = low ? [154 * (1 - q) + 98 * q, Y0 + 1, 50 * q] : [98, 0, 50];
        parts.push(layer(sx, sy, ss, ss, hang(Array.from({ length: 10 }, (_, i) => `<rect x="121.600" y="2.300" width="2.800" height="5.900" rx="1.400" fill="#ffc72c" transform="rotate(${36 * i} 123 25)"/>`).join("")), "st-spin st-rays"));
        parts.push(whole(hang(`<circle cx="123" cy="25" r="14" fill="#ffc72c"/><circle cx="123" cy="25" r="10.900" fill="#ffd95e"/>${cloud(92, 17, 0.87, "#fff")}`)));
      }
    }
    parts.push(layer(-8, 72, 360, 41, town(night), "st-move st-town", low ? `opacity:${n(Math.max(0.4, (rain ? 0.6 : 1) - (146 - vh) / 60))}` : rain ? "opacity:.6" : ""));
    if (rain) for (let i = 0; i < 3; i++) parts.push(whole(DROPS.filter((_, j) => j % 3 === i).map(([x, y]) => `<rect x="${x}" y="${y}" width="2.400" height="11" rx="1.200" fill="#e3effc" transform="rotate(14 ${x} ${y})"/>`).join(""), "st-move st-rain"));
    parts.push(whole(`<rect x="${n(X0)}" y="112" width="${n(vw)}" height="60" fill="${c[0]}"/><rect x="${n(X0)}" y="112" width="${n(vw)}" height="5" fill="${c[2]}"/><rect x="${n(X0)}" y="117" width="${n(vw)}" height="2" fill="#0b0f17" opacity=".35"/><rect x="${n(X0)}" y="119" width="${n(vw)}" height="14" fill="${c[1]}" opacity=".5"/>`));
    parts.push(layer(-20, LANE - 1.7, 560, 3.4, `<path d="M-20 ${LANE}h560" stroke="#ffc72c" stroke-width="3.400" stroke-dasharray="18 11" stroke-dashoffset="-3"/>`, "st-move st-lane"));
    const lights = night || rain, A = sedan("purple", lights), B = sedan("gold", lights), C = suv("green", lights);
    for (const [car, x, cls, braking] of [[A, MID - 5 - A.l * S, "c1", false], [C, MID + B.l * S + 5, "c3", true], [B, MID, "c2", true]]) {
      const wheels = car.at.map((at) => { const cx = x + at * S, r = car.r * S; return cx + r < X0 || cx - r > X0 + vw ? "" : layer(cx - r, G - 2 * r, 2 * r, 2 * r, `<g transform="translate(${n(cx)} ${n(G - r)}) scale(${S})">${rim(car.r)}</g>`, "st-spin st-wheel"); }).join("");
      const [sx, sy, sh] = car.stop;
      parts.push(`<span class="st-car st-move ${cls}" style="left:0;top:0;width:100%;height:100%">${whole(`${rain ? `<g opacity=".2" transform="translate(${n(x)} ${G + 2}) scale(${S} ${n(-S * 0.42)})">${car.svg}</g>` : ""}<g transform="translate(${n(x)} ${G}) scale(${S})">${car.svg}</g>`)}${wheels}${braking ? whole(`<g transform="translate(${n(x)} ${G}) scale(${S})"><rect x="${sx}" y="${sy}" width="3.900" height="${sh}" rx="1.300" fill="#ff3b30"/>${glow(sx + 0.8, sy + sh / 2, 8, "#ff2d2d", 0.7)}</g>`, "st-stop") : ""}</span>`);
    }
    parts.push(`<b style="left:${n(side)}px;top:${n(top)}px;font-size:${n(size)}px">${temp}</b><i></i>`);
    el.innerHTML = parts.join("");
    const big = el.querySelector("b"), small = el.querySelector("i");
    function say(t, l) {
      big.textContent = t;
      small.textContent = l;
      const fits = (w - 2 * side) / (Math.max(6, l.length) * 0.54), px = Math.min(fits, low ? Math.max(7.6, Math.min(20 * k, air - size)) : 20 * k);
      small.style.cssText = `left:${n(side + 0.8)}px;top:${n(low ? top + size * 0.95 : (54 - Y0) * k)}px;font-size:${n(px)}px`;
    }
    say(temp, line);

    // ---- the motion
    let runs = [];
    const all = (sel) => [...el.querySelectorAll(sel)], px = (v) => `${n(v * k)}px`;
    const run = (e, frames, o = {}) => { try { const r = e.animate(frames, { duration: T, iterations: Infinity, easing: "linear", ...o }); r.pause(); runs.push(r); } catch { /* no such animations here: it holds still */ } };
    function start() {
      if (runs.length) return;
      for (const e of all(".st-town")) run(e, U.map((u) => ({ transform: `translate3d(${px(-far(u) / 2)},0,0)` })));
      for (const e of all(".st-lane")) run(e, U.map((u) => ({ transform: `translate3d(${px(-far(u))},0,0)` })));
      for (const e of all(".st-wheel")) run(e, U.map((u) => ({ transform: `rotate(${n((2376 * far(u)) / 348)}deg)` })));
      for (const e of all(".st-rays")) run(e, [{ transform: "rotate(0deg)" }, { transform: "rotate(36deg)" }]);
      const FINE = Array.from({ length: 73 }, (_, i) => i / 72), wave = (u, f, a) => Math.sin(TURN * (u * f + a));
      for (const [cls, far1, a, b] of [["c1", 1.6, 0.05, 0], ["c2", 1.2, 0.35, 0.3], ["c3", 1.8, 0.7, 0.6]]) for (const e of all(`.${cls}`)) run(e, FINE.map((u) => ({ transform: `translate3d(${px(far1 * wave(u, 1, a))},${px(0.5 * fast(u) * wave(u, 9, b))},0)` })));
      for (const e of all(".st-stop")) run(e, [[0, 1], [0.05, 1], [0.07, 0], [0.49, 0], [0.51, 1], [1, 1]].map(([offset, opacity]) => ({ offset, opacity })));
      all(".st-rain").forEach((e, i) => run(e, [[0, 0], [0.31, 1], [0.69, 1], [1, 0]].map(([o, opacity]) => ({ offset: o, opacity, transform: `translate3d(${px(-5 * (o - 0.5))},${px(26 * (o - 0.5))},0)` })), { duration: T / 9, delay: (-T / 27) * i }));
    }
    const calm = !!(window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches);
    let on = false;
    return { el, say, low, moving: () => on, play() { if (calm || on) return; start(); on = true; runs.forEach((r) => r.play()); }, pause() { if (!on) return; on = false; runs.forEach((r) => r.pause()); }, end() { runs.forEach((r) => r.cancel()); runs = []; on = false; }, _at: (u) => { start(); runs.forEach((r) => { r.pause(); r.currentTime = u * T; }); } };
  }
  return { make };
})();
