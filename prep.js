/* Work done in the background while the opening screen shows, so the page stays smooth:
   the 3D noise and the mountains are worked out in two workers, and the first models start downloading.
   Also decides whether this device gets the lighter version of the 3D scene. */
{
  /* the graphics card: its name, and whether it can do this kind of 3D. Asking takes a moment, so it is done once. */
  const card = { name: "", two: false };
  try {
    const c = document.createElement("canvas"), g2 = c.getContext("webgl2"), gl = g2 || c.getContext("webgl");
    if (gl) { const x = gl.getExtension("WEBGL_debug_renderer_info"); card.name = String(gl.getParameter(x ? x.UNMASKED_RENDERER_WEBGL : gl.RENDERER)); card.two = !!g2 && !!(gl.getExtension("EXT_color_buffer_float") || gl.getExtension("EXT_color_buffer_half_float")); const l = gl.getExtension("WEBGL_lose_context"); if (l) l.loseContext(); }
  } catch (e) { /* not supported */ }
  /* phones, tablets, and computers whose graphics are built into the processor or are many years old */
  const weak = () => {
    const ask = /[?&]3d=(lite|full)\b/.exec(location.search); if (ask) return ask[1] === "lite"; /* for testing: add ?3d=lite or ?3d=full to the address */
    if (Math.min(innerWidth, innerHeight) < 620 || matchMedia("(pointer: coarse)").matches) return true;
    try { const s = sessionStorage.getItem("ia-3d"); if (s === "lite") return true; } catch (e) { /* storage is blocked */ }
    const name = card.name;
    window.NOCARD = /SwiftShader|Basic Render|llvmpipe/i.test(name);
    if (/RTX|GTX (9[678]|1[06]|TITAN)|Radeon (RX|Pro)|Arc\W+A\d|Apple M\d/i.test(name)) return false;
    if (/Intel|SwiftShader|Basic Render|llvmpipe|Vega|Radeon\W*(\(TM\))?\W*(Graphics|R\d|HD|\d{3}M)|GeForce|Quadro|Mali|Adreno|PowerVR/i.test(name)) return true;
    return (navigator.hardwareConcurrency || 4) <= 4;
  };
  /* graphics chips of budget and older phones: they need a quarter of a minute to prepare the live scene and then stutter, while the film runs perfectly */
  const slowCard = /PowerVR (Rogue|SGX)|Mali-(4\d\d|T\d+|G31|G51)\b|Adreno[^\d]*([345]\d\d|60\d|61[0-2])\b/i;
  /* the live scene was too slow here within the last month */
  const tooSlow = () => { try { return Date.now() - localStorage.getItem("ia-3d-slow") < 2.6e9; } catch (e) { return false; } };
  window.LITE = weak();
  /* These devices get a film of the same ride instead of live 3D: no graphics card, no support for this kind of 3D, very little memory,
     or a browser that crashed on the 3D scene in the last week. main.js also changes over to it when the live scene cannot keep up. */
  const film = () => {
    const ask = /[?&]3d=(\w+)/.exec(location.search); if (ask) return ask[1] === "film";
    try { const t = +localStorage.getItem("ia-3d-try"); if (t && Date.now() - t < 6e8) return true; } catch (e) { /* storage is blocked */ }
    const two = card.two;
    return !two || !!window.NOCARD || slowCard.test(card.name) || tooSlow() || navigator.deviceMemory <= 2 || (!!navigator.deviceMemory && navigator.hardwareConcurrency <= 2); /* Safari does not give the memory, and may report fewer cores than it has */
  };
  window.FILMONLY = !!window.FILM && film();

  /* tileable 3D noise: R billowy (clouds), G cellular, B smooth fractal, A fine grain */
  const noise = () => {
    const N = 64, data = new Uint8Array(N * N * N * 4);
    let s = 1234567; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
    const grid = n => { const a = new Float32Array(n * n * n); for (let i = 0; i < a.length; i++) a[i] = rnd(); return { n, a }; };
    const cells = n => { const a = new Float32Array(n * n * n * 3); for (let i = 0; i < a.length; i++) a[i] = rnd(); return { n, a }; };
    const value = (g, x, y, z) => {
      const n = g.n; x *= n; y *= n; z *= n; const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z);
      let u = x - i, v = y - j, w = z - k; u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v); w = w * w * (3 - 2 * w);
      const i0 = i % n, i1 = (i + 1) % n, j0 = (j % n) * n, j1 = ((j + 1) % n) * n, k0 = (k % n) * n * n, k1 = ((k + 1) % n) * n * n, a = g.a;
      const p = (a[i0 + j0 + k0] * (1 - u) + a[i1 + j0 + k0] * u) * (1 - v) + (a[i0 + j1 + k0] * (1 - u) + a[i1 + j1 + k0] * u) * v;
      const q = (a[i0 + j0 + k1] * (1 - u) + a[i1 + j0 + k1] * u) * (1 - v) + (a[i0 + j1 + k1] * (1 - u) + a[i1 + j1 + k1] * u) * v;
      return p + (q - p) * w;
    };
    const worley = (g, x, y, z) => {
      const n = g.n; x *= n; y *= n; z *= n; const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z); let m = 9;
      for (let c = -1; c < 2; c++) for (let b = -1; b < 2; b++) for (let a = -1; a < 2; a++) {
        const o = (((i + a + n) % n) + ((j + b + n) % n) * n + ((k + c + n) % n) * n * n) * 3;
        const dx = i + a + g.a[o] - x, dy = j + b + g.a[o + 1] - y, dz = k + c + g.a[o + 2] - z, d = dx * dx + dy * dy + dz * dz;
        if (d < m) m = d;
      }
      return 1 - Math.min(1, Math.sqrt(m));
    };
    const v4 = grid(4), v8 = grid(8), v16 = grid(16), v32 = grid(32), w4 = cells(4), w9 = cells(9);
    for (let z = 0, o = 0; z < N; z++) for (let y = 0; y < N; y++) for (let x = 0; x < N; x++, o += 4) {
      const X = x / N, Y = y / N, Z = z / N;
      const a = value(v4, X, Y, Z), b = value(v8, X, Y, Z), c = value(v16, X, Y, Z), d = value(v32, X, Y, Z), w = worley(w4, X, Y, Z), q = worley(w9, X, Y, Z);
      const f = a * 0.5 + b * 0.27 + c * 0.15 + d * 0.08;
      data[o] = 255 * Math.min(1, Math.max(0, f * 0.5 + (w * 0.65 + q * 0.35) * 0.62));
      data[o + 1] = 255 * q; data[o + 2] = 255 * f; data[o + 3] = 255 * (c * 0.5 + d * 0.5);
    }
    return data;
  };

  const land = small => {
    const PI = Math.PI, END = 1395, clamp = (v, a, b) => Math.min(b, Math.max(a, v)), lerp = (a, b, k) => a + (b - a) * k, smooth = (a, b, v) => { v = clamp((v - a) / (b - a), 0, 1); return v * v * (3 - 2 * v); }, bell = (x, c, w) => Math.exp(-(((x - c) / w) ** 2)), railZ = x => 11 * Math.sin(x / 95) + 4 * Math.sin(x / 43);
  /* ---------- land: fractal mountains carved with erosion noise ---------- */
    const HASH = new Float32Array(131072); { let s = 99; for (let i = 0; i < HASH.length; i++) HASH[i] = (s = (s * 16807) % 2147483647) / 2147483647; }
    const h2 = (i, j) => HASH[((i * 374761 + j * 668265) & 65535)];
    const vnoise = (x, z) => { /* value and slope */
      const i = Math.floor(x), j = Math.floor(z), f = x - i, g = z - j, u = f * f * f * (f * (f * 6 - 15) + 10), v = g * g * g * (g * (g * 6 - 15) + 10), du = 30 * f * f * (f * (f - 2) + 1), dv = 30 * g * g * (g * (g - 2) + 1);
      const a = h2(i, j), b = h2(i + 1, j), c = h2(i, j + 1), d = h2(i + 1, j + 1), k = a - b - c + d;
      return [a + (b - a) * u + (c - a) * v + k * u * v, du * (b - a + k * v), dv * (c - a + k * u)];
    };
    /* water runs downhill, so gullies are waves laid across the slope, blended over random cells */
    const gully = (x, z, dx, dz) => {
      const i = Math.floor(x), j = Math.floor(z); let v = 0, sx = 0, sz = 0, wt = 0;
      for (let a = -1; a < 3; a++) for (let b = -1; b < 3; b++) {
        const px = x - i - a + 0.5 + (h2(i + a, j + b) - 0.5) * 0.9, pz = z - j - b + 0.5 + (h2(i + a + 911, j + b + 37) - 0.5) * 0.9, w = Math.exp(-(px * px + pz * pz) * 2.2), m = (px * dx + pz * dz) * 2 * PI;
        v += Math.cos(m) * w; const s = -Math.sin(m) * w; sx += s * dx; sz += s * dz; wt += w;
      }
      return [v / wt, sx / wt, sz / wt];
    };
    const mountain = (x, z) => {
      let h = 0, dx = 0, dz = 0, a = 0.55, f = 1 / 165;
      for (let o = 0; o < 4; o++) { const n = vnoise(x * f + o * 17, z * f + o * 9); h += a * n[0]; dx += a * n[1] * f * 165; dz += a * n[2] * f * 165; a *= 0.42; f *= 2.05; }
      let e = 0, ex = 0, ez = 0, amp = 1, q = 1 / 44; const mask = smooth(0.25, 1.1, Math.hypot(dx, dz));
      for (let o = 0; o < 3; o++) { const g = gully(x * q, z * q, (dz + ez * 0.55) * 0.75, -(dx + ex * 0.55) * 0.75); e += g[0] * amp; ex += g[1] * amp; ez += g[2] * amp; amp *= 0.46; q *= 2.1; }
      return [h, e * mask];
    };
    const flatland = x => Math.max(bell(x, 40, 45), bell(x, 345, 55), 0.75 * bell(x, 495, 50), bell(x, 705, 105), 0.86 * bell(x, 915, 55), bell(x, 1070, 55), smooth(1140, 1200, x));
    const gorge = (x, z) => bell(x + 14 * Math.sin(z / 50), 190, 36);
    const rawGround = (x, z) => {
      const off = z - railZ(x), d = Math.abs(off), near = off > 0 ? 0.2 : 1, fl = flatland(x), start = 10 + 58 * fl + 95 * bell(x, 705, 105), rise = smooth(start, start + 80, d) * near, g = gorge(x, z);
      const [h, e] = mountain(x, z), pk = smooth(start + 14, start + 250, -off);
      return -0.55 + (rise * (h * 24 - 2 + e * 1.6) + pk * (12 + 150 * Math.max(0, h - 0.18) ** 1.25 + e * 11 * (0.4 + h))) * (1 - 0.72 * g) - 17 * g * (1 + 0.12 * (h - 0.5)) + g * (1 - g) * e * 5 * smooth(5, 20, d);
    };
    const X0 = -360, Z0 = -600, CELL = small ? 5 : 3.2, NX = Math.ceil((END + 270 - X0) / CELL), NZ = Math.ceil((130 - Z0) / CELL), HM = new Float32Array((NX + 1) * (NZ + 1));
    for (let j = 0, o = 0; j <= NZ; j++) for (let i = 0; i <= NX; i++, o++) { const x = X0 + i * CELL, z = Z0 + j * CELL, e = smooth(0, 60, Math.min(x - X0, X0 + NX * CELL - x)) * smooth(0, 45, Z0 + NZ * CELL - z); HM[o] = lerp(-3, rawGround(x, z), e); }
    return HM;
  };

  const away = (fn, arg) => new Promise(ok => {
    const here = () => ok(fn(arg));
    try {
      const url = URL.createObjectURL(new Blob(["const r=(" + fn + ")(" + arg + ");postMessage(r,[r.buffer]);"], { type: "text/javascript" })), w = new Worker(url);
      w.onmessage = e => { ok(e.data); w.terminate(); URL.revokeObjectURL(url); }; w.onerror = e => { e.preventDefault(); here(); };
    } catch (e) { here(); }
  });
  window.PREP = FILMONLY ? Promise.resolve(null) : Promise.all([away(noise), away(land, window.LITE)]).then(([n, h]) => ({ noise: n, land: h }));

  /* models are packed: unpack() turns a file into its description and lists of numbers, in a worker where possible */
  const inflate = s => {
    let out = new Uint8Array(s.length * 5), n = 0, p = 0, hold = 0, have = 0;
    const bits = k => { while (have < k) { hold |= s[p++] << have; have += 8; } const v = hold & ((1 << k) - 1); hold >>>= k; have -= k; return v; };
    const room = k => { if (n + k > out.length) { const o = new Uint8Array(Math.max(out.length * 2, n + k)); o.set(out); out = o; } };
    const tree = l => { const c = new Uint16Array(16), f = new Uint16Array(16), v = new Uint16Array(l.length); for (const q of l) c[q]++; c[0] = 0; for (let i = 1; i < 15; i++) f[i + 1] = f[i] + c[i]; l.forEach((q, i) => { if (q) v[f[q]++] = i; }); return [c, v]; };
    const read = ([c, v]) => { let code = 0, first = 0, at = 0; for (let l = 1; l < 16; l++) { code |= bits(1); const k = c[l]; if (code - k < first) return v[at + code - first]; at += k; first = (first + k) << 1; code <<= 1; } throw new Error("Damaged file"); };
    const LB = [3, 4, 5, 6, 7, 8, 9, 10, 11, 13, 15, 17, 19, 23, 27, 31, 35, 43, 51, 59, 67, 83, 99, 115, 131, 163, 195, 227, 258], LX = [0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 2, 2, 2, 2, 3, 3, 3, 3, 4, 4, 4, 4, 5, 5, 5, 5, 0], DB = [1, 2, 3, 4, 5, 7, 9, 13, 17, 25, 33, 49, 65, 97, 129, 193, 257, 385, 513, 769, 1025, 1537, 2049, 3073, 4097, 6145, 8193, 12289, 16385, 24577];
    for (let end = 0; !end;) {
      end = bits(1); const type = bits(2); let L, D;
      if (type === 0) { hold = have = 0; const k = s[p] | s[p + 1] << 8; p += 4; room(k); out.set(s.subarray(p, p + k), n); n += k; p += k; continue; }
      if (type === 1) { L = tree(Array.from({ length: 288 }, (_, i) => i < 144 ? 8 : i < 256 ? 9 : i < 280 ? 7 : 8)); D = tree(Array(30).fill(5)); }
      else {
        const a = bits(5) + 257, b = bits(5) + 1, c = bits(4) + 4, q = Array(19).fill(0); for (let i = 0; i < c; i++) q[[16, 17, 18, 0, 8, 7, 9, 6, 10, 5, 11, 4, 12, 3, 13, 2, 14, 1, 15][i]] = bits(3);
        const t = tree(q), l = []; while (l.length < a + b) { const y = read(t); if (y < 16) l.push(y); else { const v = y === 16 ? l[l.length - 1] : 0; for (let k = y === 16 ? 3 + bits(2) : y === 17 ? 3 + bits(3) : 11 + bits(7); k--;) l.push(v); } }
        L = tree(l.slice(0, a)); D = tree(l.slice(a));
      }
      for (;;) { const y = read(L); if (y === 256) break; if (y < 256) { room(1); out[n++] = y; continue; } const k = LB[y - 257] + bits(LX[y - 257]), z = read(D), d = DB[z] + bits(z < 2 ? 0 : (z >> 1) - 1); room(k); for (let i = 0; i < k; i++, n++) out[n] = out[n - d]; }
    }
    return out.slice(0, n);
  };
  const decode = async (buf, inflate) => {
    let raw; try { raw = await new Response(new Blob([buf]).stream().pipeThrough(new DecompressionStream("deflate-raw"))).arrayBuffer(); } catch (e) { raw = inflate(new Uint8Array(buf)).buffer; /* an older browser */ }
    const n = new DataView(raw).getUint32(0, true), head = JSON.parse(new TextDecoder().decode(new Uint8Array(raw, 4, n))), base = 4 + n;
    /* numbers are stored as differences to the row before, low bytes first */
    const rows = (at, n, w, Type) => {
      const c = n * w, s = Type.BYTES_PER_ELEMENT, b = new Uint8Array(raw, base + at, c * s), o = new Type(c);
      for (let k = 0; k < w; k++) for (let i = 0, p = 0, q = k * n; i < n; i++, q++) { let z = b[q]; if (s > 1) z += b[q + c] * 256; if (s > 2) z += b[q + 2 * c] * 65536 + b[q + 3 * c] * 16777216; p += z & 1 ? -(z + 1) / 2 : z / 2; o[i * w + k] = p; }
      return o;
    };
    const spread = (q, w, lo, sz) => { const o = new Float32Array(q.length); for (let i = 0; i < q.length; i++) o[i] = lo[i % w] + q[i] / 65535 * sz[i % w]; return o; };
    for (const p of head.parts) for (const m of p.mesh) {
      m.pos = spread(rows(m.pos, m.n, 3, Uint16Array), 3, m.lo, m.sz); m.nor = new Int8Array(rows(m.nor, m.n, 3, Uint8Array).buffer);
      if (m.map) m.uv = spread(rows(m.uv, m.n, 2, Uint16Array), 2, m.uvlo, m.uvsz);
      if (m.mi !== undefined) m.mi = rows(m.mi, m.n, 1, Uint8Array);
      m.idx = rows(m.idx, m.i / 3, 3, m.w === 2 ? Uint16Array : Uint32Array);
    }
    return head;
  };
  let packer = null, job = 0; const jobs = {};
  try {
    packer = new Worker(URL.createObjectURL(new Blob(["const inflate=" + inflate + ",decode=" + decode + ";onmessage=async e=>{const[i,b]=e.data;try{const h=await decode(b,inflate),l=[];for(const p of h.parts)for(const m of p.mesh)for(const k of['pos','nor','uv','mi','idx'])if(m[k]&&m[k].buffer)l.push(m[k].buffer);postMessage([i,h],l)}catch(x){postMessage([i,null,String(x)])}}"], { type: "text/javascript" })));
    packer.onmessage = ({ data: [i, h, err] }) => { h ? jobs[i][0](h) : jobs[i][1](new Error(err)); delete jobs[i]; };
    packer.onerror = e => { e.preventDefault(); packer = null; for (const i in jobs) { decode(jobs[i][2], inflate).then(jobs[i][0], jobs[i][1]); delete jobs[i]; } };
  } catch (e) { packer = null; }
  window.unpack = buf => packer ? new Promise((ok, no) => { jobs[++job] = [ok, no, buf]; packer.postMessage([job, buf]); }) : decode(buf, inflate);
  window.PREPTEST = { decode, inflate };

  /* Pictures take 8 times less graphics memory when packed in the form computers' graphics cards read directly (S3TC).
     Done in a worker: each block of 4 by 4 dots becomes two colours and the steps between them. Returns every size down to 4 dots. */
  const paint = async (blob, most) => {
    const img = await createImageBitmap(blob, { premultiplyAlpha: "none", colorSpaceConversion: "none" }), k = Math.min(1, most / Math.max(img.width, img.height)); let w = img.width * k, h = img.height * k;
    const c = new OffscreenCanvas(w, h), q = c.getContext("2d", { willReadFrequently: true }); q.imageSmoothingQuality = "high"; q.translate(0, h); q.scale(1, -1); q.drawImage(img, 0, 0, w, h); img.close();
    let d = q.getImageData(0, 0, w, h).data; const out = [], P = new Float32Array(48);
    const c565 = (r, g, b) => (Math.max(0, Math.min(31, Math.round(r * 31 / 255))) << 11) | (Math.max(0, Math.min(63, Math.round(g * 63 / 255))) << 5) | Math.max(0, Math.min(31, Math.round(b * 31 / 255)));
    for (;;) {
      const o = new Uint8Array(w * h / 2); let at = 0;
      for (let y = 0; y < h; y += 4) for (let x = 0; x < w; x += 4) {
        let mr = 0, mg = 0, mb = 0;
        for (let j = 0, n = 0; j < 4; j++) for (let i = 0; i < 4; i++, n += 3) { const s = ((y + j) * w + x + i) * 4; mr += P[n] = d[s]; mg += P[n + 1] = d[s + 1]; mb += P[n + 2] = d[s + 2]; }
        mr /= 16; mg /= 16; mb /= 16; let rr = 0, rg = 0, rb = 0, gg = 0, gb = 0, bb = 0;
        for (let n = 0; n < 48; n += 3) { const r = P[n] - mr, g = P[n + 1] - mg, b = P[n + 2] - mb; rr += r * r; rg += r * g; rb += r * b; gg += g * g; gb += g * b; bb += b * b; }
        let ax = 0.6, ay = 1, az = 0.5; for (let i = 0; i < 4; i++) { const X = rr * ax + rg * ay + rb * az, Y = rg * ax + gg * ay + gb * az, Z = rb * ax + gb * ay + bb * az, l = Math.hypot(X, Y, Z) || 1; ax = X / l; ay = Y / l; az = Z / l; }
        let lo = 1e9, hi = -1e9; for (let n = 0; n < 48; n += 3) { const t = (P[n] - mr) * ax + (P[n + 1] - mg) * ay + (P[n + 2] - mb) * az; if (t < lo) lo = t; if (t > hi) hi = t; }
        const pad = (hi - lo) / 24; lo += pad; hi -= pad;
        let A = c565(mr + ax * hi, mg + ay * hi, mb + az * hi), B = c565(mr + ax * lo, mg + ay * lo, mb + az * lo), bits = 0;
        if (A < B) { const t = A; A = B; B = t; }
        if (A !== B) {
          const r0 = (A >> 11) * 255 / 31, g0 = (A >> 5 & 63) * 255 / 63, b0 = (A & 31) * 255 / 31, dr = (B >> 11) * 255 / 31 - r0, dg = (B >> 5 & 63) * 255 / 63 - g0, db = (B & 31) * 255 / 31 - b0, m = 3 / (dr * dr + dg * dg + db * db);
          for (let n = 45; n >= 0; n -= 3) { const s = Math.max(0, Math.min(3, Math.round(((P[n] - r0) * dr + (P[n + 1] - g0) * dg + (P[n + 2] - b0) * db) * m))); bits = (bits << 2) | (s === 0 ? 0 : s === 3 ? 1 : s + 1); }
        }
        o[at++] = A; o[at++] = A >> 8; o[at++] = B; o[at++] = B >> 8; o[at++] = bits; o[at++] = bits >> 8; o[at++] = bits >> 16; o[at++] = bits >> 24;
      }
      out.push({ data: o, width: w, height: h }); if (w <= 4 || h <= 4) break;
      const W = w / 2, H = h / 2, e = new Uint8ClampedArray(W * H * 4); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const s = (y * 2 * w + x * 2) * 4, t = (y * W + x) * 4, u = s + w * 4; for (let i = 0; i < 3; i++) e[t + i] = (d[s + i] + d[s + 4 + i] + d[u + i] + d[u + 4 + i]) / 4; }
      d = e; w = W; h = H;
    }
    return out;
  };
  /* the smallest sizes, 2 and 1 dots, are the average colour of the last one */
  let painter = null, sheet = 0; const sheets = {};
  if (!FILMONLY && window.OffscreenCanvas && window.createImageBitmap) try {
    painter = new Worker(URL.createObjectURL(new Blob(["const paint=" + paint + ";onmessage=async e=>{const[i,b,m]=e.data;try{const l=await paint(b,m);postMessage([i,l],l.map(x=>x.data.buffer))}catch(x){postMessage([i,null,String(x)])}}"], { type: "text/javascript" })));
    painter.onmessage = ({ data: [i, l, err] }) => { l ? sheets[i][0](l) : sheets[i][1](new Error(err)); delete sheets[i]; };
    painter.onerror = e => { e.preventDefault(); painter = null; for (const i in sheets) { sheets[i][1](new Error("No worker")); delete sheets[i]; } };
  } catch (e) { painter = null; }
  window.pressPicture = (blob, most) => painter ? new Promise((ok, no) => { sheets[++sheet] = [ok, no]; painter.postMessage([sheet, blob, most]); }).then(l => {
    const z = l[l.length - 1]; for (let w = z.width, h = z.height; w > 1 || h > 1;) { w = Math.max(1, w >> 1); h = Math.max(1, h >> 1); l.push({ data: z.data.slice(0, 8), width: w, height: h }); } return l;
  }) : Promise.reject(new Error("No worker"));

  /* start downloading what the first stops need straight away */
  const PACK = window.PACK || {}; window.FIRST = {};
  if (!FILMONLY) for (const n of ["loco", "coach", "person1", "person2", "person3", "person4", "person5"]) { const p = FIRST[n] = fetch(PACK[n + ".bin"] || "models/" + n + ".bin"); p.catch(() => 0); }
}
