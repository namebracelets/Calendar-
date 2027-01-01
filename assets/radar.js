// The radar and its forecast, for Traffic & Weather (Adam, 2026-12-30: "Is it possible to also get a 24-hour radar forecast? Please check the
// current and past radar images, and compare them to the forecasted images. The[y] almost seem like two completely different days"). Both come
// straight from the government, free and without an account, and are drawn in the same colors:
//  - What the radar saw, up to two hours back: the Weather Service's own picture, the one on radar.weather.gov, out every two minutes. NOAA has
//    taken the birds, insects and echoes from the ground out of it. (The raw radar, used until then, painted those all over dry weather, so next to
//    the forecast it looked like another day.)
//  - What it's expected to see, hour by hour for a whole day: NOAA's HRRR model, in squares of 3 km. NOAA puts its numbers in public files, one
//    for each hour; this reads the part of one that holds the radar (about a third of a megabyte), unpacks it and draws it. For the next six hours
//    there's also a picture every 15 minutes, from the same forecast, drawn sharper (Adam, 2026-12-30: "Could there be a toggle between the more
//    hi-res 6-hour forecast and the current 24-hour one").
// Checked against real radar (2026-12-30), over the two wettest stretches of December 2026: rain over the city or not was right 24 times of 27 an hour
// ahead, 21 of 27 six and twelve hours ahead, and 19 of 27 seventeen hours ahead.
const Radar = (() => {
  const MIN = 60 * 1000, QUARTER = 15 * MIN, HOUR = 60 * MIN, SIZE = 256, RAD = Math.PI / 180;

  // ---------------------------------------------------------------- what it saw
  const SEEN = "https://opengeo.ncep.noaa.gov/geoserver/conus/conus_bref_qcd/ows?service=WMS&version=1.1.1&request=GetMap&layers=conus_bref_qcd&styles=&srs=EPSG:3857&width=256&height=256&format=image/png&transparent=true";
  const EDGE = 20037508.342789244; // half the way around the earth on a web map, in meters
  // The address of one square of the map at a moment; the server takes the picture nearest to it
  const seen = (at) => (z, x, y) => {
    const s = (2 * EDGE) / 2 ** z, n = (v) => v.toFixed(2);
    return `${SEEN}&time=${new Date(at).toISOString().slice(0, 19)}Z&bbox=${n(x * s - EDGE)},${n(EDGE - (y + 1) * s)},${n((x + 1) * s - EDGE)},${n(EDGE - y * s)}`;
  };

  // ---------------------------------------------------------------- the forecast's files
  const FILES = "https://noaa-hrrr-bdp-pds.s3.amazonaws.com/";
  // h: hours into the forecast; m: minutes, for a quarter hour (each of those files holds the four up to its hour)
  const file = (run, h, m) => { const d = new Date(run).toISOString(); return `${FILES}hrrr.${d.slice(0, 10).replace(/-/g, "")}/conus/hrrr.t${d.slice(11, 13)}z.wrf${m ? "subh" : "sfc"}f${String(m ? Math.ceil(m / 60) : h).padStart(2, "0")}.grib2`; };
  // One request, given up after 20 seconds and made once more after a hiccup; null: that file isn't there (yet)
  async function ask(url, from, to) {
    for (let i = 0; ; i++) {
      const stop = new AbortController(), late = setTimeout(() => stop.abort(), 20000);
      try {
        const r = await fetch(url, { signal: stop.signal, ...(to ? { headers: { Range: `bytes=${from}-${to}` } } : {}) });
        if (r.status === 404 || r.status === 403) return null;
        if (r.status !== (to ? 206 : 200)) { stop.abort(); throw new Error(`the radar's forecast: ${r.status}`); } // the part asked for, never the whole file (140 MB)
        return to ? new Uint8Array(await r.arrayBuffer()) : await r.text();
      } catch (e) {
        if (i) throw e;
        await new Promise((ok) => setTimeout(ok, 1200));
      } finally { clearTimeout(late); }
    }
  }
  // Where the radar is in a file, by the list NOAA puts beside it: [first byte, last byte]
  const spots = new Map(), lists = new Map();
  async function spot(run, h, m) {
    const key = `${run}/${h}/${m || ""}`;
    if (spots.has(key)) return spots.get(key);
    const url = `${file(run, h, m)}.idx`;
    if (!lists.has(url)) lists.set(url, ask(url).catch((e) => { lists.delete(url); throw e; })); // four quarter hours share one
    const list = await lists.get(url);
    lists.delete(url);
    if (!list) return null;
    const rows = list.split("\n");
    rows.forEach((l, i) => {
      const at = /^\d+:(\d+):.*:REFD:1000 m above ground:(?:(\d+) min fcst:)?/.exec(l), to = Number((rows[i + 1] || "").split(":")[1]) - 1;
      if (at && !m === !at[2] && to > at[1] && to - at[1] < 3e6) spots.set(m ? `${run}/${h}/${at[2]}` : key, [Number(at[1]), to]);
    });
    if (!spots.has(key)) throw new Error("the radar's forecast: its list has changed");
    return spots.get(key);
  }
  // The newest forecasts there are: one is worked out every hour and reaches 18 hours; those of midnight, 6 AM, noon and 6 PM universal time reach 48
  let newest = null;
  async function runs(now) {
    if (newest && now - newest.t < 10 * MIN && now >= newest.t) return newest;
    const there = (run, h) => spot(run, h).catch(() => null), found = { t: now, short: 0, long: 0 };
    for (let run = Math.floor((now - 80 * MIN) / (6 * HOUR)) * 6 * HOUR, i = 0; i < 3 && !found.long; i++, run -= 6 * HOUR) if (await there(run, Math.min(48, Math.ceil((now + 24 * HOUR - run) / HOUR)))) found.long = run;
    for (let run = Math.floor((now - 70 * MIN) / HOUR) * HOUR, i = 0; i < 4 && !found.short && run > found.long; i++, run -= HOUR) if (await there(run, 18)) found.short = run;
    if (!found.short && !found.long) throw new Error("the radar's forecast isn't there just now");
    return (newest = found);
  }
  // The hours to come, each from the newest forecast that reaches it: [{ at, run, h }]
  async function hours(now = Date.now(), ahead = 24) {
    const { short, long } = await runs(now), out = [];
    for (let at = Math.ceil((now + 5 * MIN) / HOUR) * HOUR; at <= now + ahead * HOUR; at += HOUR) {
      const run = short && at <= short + 18 * HOUR ? short : long, h = Math.round((at - run) / HOUR);
      if (!run || h > 48) break;
      out.push({ at, run, h });
    }
    return out;
  }

  // The same by quarter hours, for the next six hours: [{ at, run, h, m }], all from the newest forecast that reaches them
  let quick = null;
  async function quarters(now = Date.now(), ahead = 6) {
    const end = Math.floor((now + ahead * HOUR) / QUARTER) * QUARTER, part = (run, at) => { const m = Math.round((at - run) / MIN); return { at, run, h: Math.ceil(m / 60), m }; };
    if (!quick || now - quick.t >= 10 * MIN || now < quick.t) {
      let run = Math.floor((now - 62 * MIN) / HOUR) * HOUR, i = 0;
      for (; i < 5; i++, run -= HOUR) { const p = part(run, end); if (await spot(p.run, p.h, p.m).catch(() => null)) break; }
      if (i === 5) throw new Error("the radar's forecast isn't there just now");
      quick = { t: now, run };
    }
    const out = [];
    for (let at = Math.ceil((now + 3 * MIN) / QUARTER) * QUARTER; at <= end; at += QUARTER) out.push(part(quick.run, at));
    return out;
  }

  // ---------------------------------------------------------------- one hour, unpacked
  // Kept of the model's map: 900 by 480 squares, from Texas to Georgia and from the Gulf up to Tennessee. NONE: nothing there
  const BOX = { i: 690, w: 900, h: 480 }, NONE = -128;
  // The numbers are packed the way weather services do it (GRIB2, packing 5.3): in groups, each with its smallest number and the size of the rest, and
  // each number as the change in the change from the one before. They run from the south up, so two thirds of them reach far enough.
  async function unpack(b) {
    const v = new DataView(b.buffer, b.byteOffset, b.byteLength), u2 = (o) => v.getUint16(o), u4 = (o) => v.getUint32(o), s2 = (o) => { const x = u2(o); return x & 0x8000 ? -(x & 0x7fff) : x; }, deg = (o) => { const x = u4(o); return (x & 0x80000000 ? -(x & 0x7fffffff) : x) / 1e6; };
    const odd = () => new Error("the radar's forecast: its files have changed");
    if (b.length < 300 || u4(0) !== 0x47524942 || b[7] !== 2) throw odd(); // "GRIB", second edition
    let g = null, p = null, at = 0;
    for (let o = 16; o + 5 < b.length && !at; o += u4(o)) {
      const s = b[o + 4];
      if (u4(o) < 5) throw odd();
      if (s === 3) g = { kind: u2(o + 12), nx: u4(o + 30), ny: u4(o + 34), la: deg(o + 38), lo: deg(o + 42), mid: deg(o + 51), d: u4(o + 55) / 1000, up: b[o + 64], la1: deg(o + 65), la2: deg(o + 69) };
      else if (s === 5) p = { kind: u2(o + 9), low: v.getFloat32(o + 11), two: s2(o + 15), ten: s2(o + 17), bits: b[o + 19], gaps: b[o + 22], groups: u4(o + 31), w0: b[o + 35], wBits: b[o + 36], l0: u4(o + 37), lBy: b[o + 41], last: u4(o + 42), lBits: b[o + 46], order: b[o + 47], bytes: b[o + 48] };
      else if (s === 7) at = o + 5;
    }
    if (!g || !p || !at || g.kind !== 30 || g.up !== 64 || g.la1 !== g.la2 || g.nx < BOX.i + BOX.w || g.nx > 5000 || g.ny < BOX.h || p.kind !== 3 || p.gaps || (p.order !== 1 && p.order !== 2) || p.groups > 1e6 || p.bits > 24 || p.wBits > 8 || p.lBits > 24) throw odd();
    const peek = (bit, n) => { const o = bit >> 3; return n ? (((b[o] << 24) | (b[o + 1] << 16) | (b[o + 2] << 8) | b[o + 3]) << (bit & 7)) >>> (32 - n) : 0; }, whole = (bit) => (bit + 7) & ~7;
    let bit = at * 8;
    const n8 = p.bytes * 8, one = peek(bit, n8), two = p.order === 2 ? peek(bit + n8, n8) : 0;
    bit += n8 * p.order;
    const least = (peek(bit, 1) ? -1 : 1) * peek(bit + 1, n8 - 1);
    const R = bit + n8, W = whole(R + p.groups * p.bits), L = whole(W + p.groups * p.wBits), end = b.length * 8;
    bit = whole(L + p.groups * p.lBits);
    if (bit >= end) throw odd();
    const out = new Int8Array(BOX.w * BOX.h).fill(NONE), step = 2 ** p.two / 10 ** p.ten, low = p.low / 10 ** p.ten;
    const nx = g.nx, A = BOX.i, BW = BOX.w, B = A + BW, rows = BOX.h, twice = p.order === 2;
    let k = 0, col = 0, row = 0, was = 0, now = 0, t = performance.now();
    for (let i = 0; i < p.groups && row < BOX.h; i++) {
      const r = peek(R + i * p.bits, p.bits), w = peek(W + i * p.wBits, p.wBits) + p.w0, len = i === p.groups - 1 ? p.last : peek(L + i * p.lBits, p.lBits) * p.lBy + p.l0;
      if (w > 24 || bit + w * len > end) break; // as far as the part that was asked for goes
      const more = 32 - w;
      for (let j = 0; j < len; j++, k++, bit += w) {
        const o = bit >> 3, x = w ? r + ((((b[o] << 24) | (b[o + 1] << 16) | (b[o + 2] << 8) | b[o + 3]) << (bit & 7)) >>> more) : r;
        if (twice) { const next = k > 1 ? x + least + 2 * now - was : k ? two : one; was = now; now = next; } else now = k ? x + least + now : one;
        if (col >= A && col < B && row < rows) { const dbz = low + now * step; out[row * BW + col - A] = dbz > 127 ? 127 : dbz < -127 ? -127 : dbz < 0 ? dbz - 0.5 : dbz + 0.5; } // (kept as whole numbers: the half rounds them)
        if (++col === nx) { col = 0; row++; }
      }
      if (!(i & 511) && performance.now() - t > 9) { await new Promise((ok) => setTimeout(ok)); t = performance.now(); } // in small bites, so nothing on the screen stutters
    }
    if (row < 300) throw odd(); // not even up to the Louisiana line
    return { box: out, map: lambert(g) };
  }
  // Where a place is on the model's map (a cone, laid flat): what's needed to find it
  function lambert(g) {
    const n = Math.sin(g.la1 * RAD), F = (((6371229 * Math.cos(g.la1 * RAD)) / n) * Math.tan(Math.PI / 4 + (g.la1 * RAD) / 2) ** n), far = (la) => F / Math.tan(Math.PI / 4 + (la * RAD) / 2) ** n, turn = (lo) => n * ((((lo - g.mid) % 360) + 540) % 360 - 180) * RAD;
    return { far, turn, d: g.d, x0: far(g.la) * Math.sin(turn(g.lo)), y0: -far(g.la) * Math.cos(turn(g.lo)) };
  }
  const grids = new Map(), name = (p) => `${p.run}/${p.h}/${p.m || ""}`; // each one that was read: { p: a promise, g: what's in it }
  function read(p) {
    const key = name(p);
    let e = grids.get(key);
    if (!e) {
      e = { g: null };
      e.p = (async () => {
        const s = await spot(p.run, p.h, p.m), b = s && (await ask(file(p.run, p.h, p.m), s[0], s[0] + Math.ceil((s[1] - s[0]) * 0.68)));
        if (!b) throw new Error("the radar's forecast: that hour isn't there");
        return (e.g = await unpack(b));
      })();
      e.p.catch(() => grids.delete(key)); // another try when it's asked for again
      grids.set(key, e);
      if (grids.size > 60) grids.delete(grids.keys().next().value);
    }
    return e.p;
  }
  const got = (p) => (grids.get(name(p)) || {}).g || null;
  // All of them, three at a time, in the order given; each: told whenever another one is there (or didn't come)
  async function readAll(list, each = () => {}, go = () => true) {
    const left = list.filter((p) => !got(p));
    await Promise.all([0, 1, 2].map(async () => { while (left.length && go()) { await read(left.shift()).catch(() => {}); each(); } }));
  }

  // ---------------------------------------------------------------- drawing it
  // The Weather Service's colors by the strength of the echo (dBZ): gray-blue is too light to feel, blue and green light to steady rain, yellow heavy, red storms
  const RAMP = [[5, 99, 118, 168], [10, 67, 94, 159], [15, 94, 173, 207], [20, 82, 214, 162], [25, 14, 214, 20], [30, 11, 136, 15], [35, 9, 94, 9], [40, 255, 226, 0], [50, 255, 128, 0], [50.1, 255, 0, 0], [60, 113, 0, 0], [60.1, 255, 255, 255], [65, 255, 117, 255], [70, 225, 11, 227], [75, 178, 0, 255], [85, 99, 0, 214]];
  const LOW = RAMP[0][0], COLORS = new Uint8Array(161 * 3); // every half dBZ
  for (let i = 0; i < 161; i++) { const v = LOW + i / 2, k = Math.max(1, RAMP.findIndex((r) => r[0] >= v)), a = RAMP[k - 1], b = RAMP[k], u = Math.min(1, (v - a[0]) / (b[0] - a[0])); for (let c = 0; c < 3; c++) COLORS[i * 3 + c] = Math.round(a[c + 1] + (b[c + 1] - a[c + 1]) * u); }
  // One square of the map, 256 by 256 points; g: an hour that was read, or null for an empty square; sharp: clean-cut steps of 5 dBZ, not blended
  function paint(ctx, g, z, x, y, sharp) {
    ctx.clearRect(0, 0, SIZE, SIZE);
    if (!g) return;
    const { box, map: m } = g, n = 2 ** z * SIZE, W = BOX.w, right = W - 1, top = BOX.h - 1, ox = m.x0 / m.d + BOX.i, oy = m.y0 / m.d, S = new Float64Array(SIZE), C = new Float64Array(SIZE), img = ctx.createImageData(SIZE, SIZE), d = img.data;
    for (let i = 0; i < SIZE; i++) { const t = m.turn(((x * SIZE + i + 0.5) / n) * 360 - 180); S[i] = Math.sin(t) / m.d; C[i] = Math.cos(t) / m.d; }
    let any = false;
    for (let j = 0; j < SIZE; j++) {
      const r = m.far(Math.atan(Math.sinh(Math.PI * (1 - (2 * (y * SIZE + j + 0.5)) / n))) / RAD);
      for (let i = 0; i < SIZE; i++) {
        const a = r * S[i] - ox, b = -r * C[i] - oy;
        if (!(a >= 0 && b >= 0 && a < right && b < top)) continue;
        const ia = a | 0, ib = b | 0, k = ib * W + ia;
        let p = box[k], q = box[k + 1], s = box[k + W], t = box[k + W + 1]; // the four squares around the point, blended
        if (p < LOW && q < LOW && s < LOW && t < LOW) continue;
        if (p < -10) p = -10; if (q < -10) q = -10; if (s < -10) s = -10; if (t < -10) t = -10;
        const fa = a - ia, fb = b - ib, v = (p + (q - p) * fa) * (1 - fb) + (s + (t - s) * fa) * fb;
        if (v < LOW) continue;
        const o = (j * SIZE + i) * 4, c = Math.min(160, sharp ? ((v - LOW) / 5 | 0) * 10 + 1 : ((v - LOW) * 2) | 0) * 3;
        d[o] = COLORS[c]; d[o + 1] = COLORS[c + 1]; d[o + 2] = COLORS[c + 2]; d[o + 3] = 255;
        any = true;
      }
    }
    if (any) ctx.putImageData(img, 0, 0);
  }

  return { seen, hours, quarters, read, got, readAll, paint, _unpack: unpack, _file: file, _COLORS: COLORS };
})();
