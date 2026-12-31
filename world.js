/* The 3D railway behind the page: land, scenery, light and camera.
   Vehicles, planes, people and airport buildings are models loaded by assets.js; simple shapes come from models.js, rendering from gfx.js.
   createWorld(canvas) returns { render(u, time, dt), resize(), setQuality(q), speed }.
   u is the position on the line, counted in camera marks: 0 is the first station; each game then has an introduction shot and a shot of its stop
   (the plane game has a flying shot between them); the last mark is the city. world.marks lists the stop of each mark. */
window.createWorld = async function (canvas, prep) {
  const T = THREE, PI = Math.PI, small = window.LITE, phone = Math.min(innerWidth, innerHeight) < 620 || matchMedia("(pointer: coarse)").matches; /* the lighter version, for phones, tablets and older computers */
  const renderer = new T.WebGLRenderer({ canvas, antialias: false, powerPreference: "high-performance" });
  renderer.outputEncoding = T.LinearEncoding; renderer.shadowMap.enabled = true; renderer.shadowMap.type = small ? T.PCFShadowMap : T.PCFSoftShadowMap; renderer.shadowMap.autoUpdate = false; renderer.debug.checkShaderErrors = /[?&]check\b/.test(location.search); /* checking makes the browser build the programs one at a time */
  if (small) { /* soft shadow edges from 4 samples in place of 17 */
    const c = T.ShaderChunk.shadowmap_pars_fragment, a = c.indexOf("#if defined( SHADOWMAP_TYPE_PCF )"), b = c.indexOf("#elif defined( SHADOWMAP_TYPE_PCF_SOFT )");
    if (a > 0 && b > a) T.ShaderChunk.shadowmap_pars_fragment = c.slice(0, a) + `#if defined( SHADOWMAP_TYPE_PCF )
      vec2 sp = shadowCoord.xy * shadowMapSize - 0.5, sf = fract( sp ), st = 1.0 / shadowMapSize, sb = ( floor( sp ) + 0.5 ) * st;
      shadow = mix( mix( texture2DCompare( shadowMap, sb, shadowCoord.z ), texture2DCompare( shadowMap, sb + vec2( st.x, 0.0 ), shadowCoord.z ), sf.x ), mix( texture2DCompare( shadowMap, sb + vec2( 0.0, st.y ), shadowCoord.z ), texture2DCompare( shadowMap, sb + st, shadowCoord.z ), sf.x ), sf.y );
    ` + c.slice(b);
  }
  window.PHONE = phone; window.PRESS = renderer.extensions.has("WEBGL_compressed_texture_s3tc");
  /* once the graphics card has a shape, the page's own copy is thrown away */
  T.BufferAttribute.prototype.onUploadCallback = function () { this.array = new Uint8Array(0); };
  const gfx = createGfx(renderer, small, prep.noise), M = createModels(gfx.solid), { Kit, label, lin, RED, CREAM, DARK } = M;
  const scene = new T.Scene(), camera = new T.PerspectiveCamera(36, 1, 0.4, 1600), moving = [];
  /* everything that moves belongs to its stop, and rests while that stop is out of sight */
  let owner = null; const group = (parent, ...a) => { const g = M.group(parent, ...a); if (parent === scene) owner = g; return g; };
  /* the scenery is built one stop at a time, so the opening screen keeps moving */
  let ride = 0; /* how far along the ride we are, for scenes that play on arrival */
  let part = 0; const pause = () => new Promise(ok => { const o = owner; owner = null; if (window.introStep) introStep(0.012 * ++part); setTimeout(() => { owner = o; ok(); }, 0); });
  moving.push = f => { f.owner = owner; moving[moving.length] = f; };
  const night = new T.MeshStandardMaterial({ color: lin("#1b262e"), emissive: lin("#ffb35c"), emissiveIntensity: 0, roughness: 0.06, metalness: 0.55 });
  const models = createAssets(gfx.solid, night, M.SURF, lin, gfx.repeated);

  /* start the browser building the graphics programs now, with stand-in objects, while the scenery is put together below */
  gfx.warm();

  let seed = 7;
  const rnd = (a = 1, b) => { seed = (seed * 16807) % 2147483647; const r = seed / 2147483647; return b === undefined ? r * a : a + r * (b - a); };
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v)), lerp = (a, b, k) => a + (b - a) * k;
  const smooth = (a, b, v) => { v = clamp((v - a) / (b - a), 0, 1); return v * v * (3 - 2 * v); };
  const bell = (x, c, w) => Math.exp(-(((x - c) / w) ** 2));

  /* Repeated objects are drawn in sections along the line, each with its own bounds, so only the sections in view cost anything. */
  const SPAN = 95;
  const bounded = (geo, pts, pad) => { const g = new T.BufferGeometry(); for (const k in geo.attributes) g.setAttribute(k, geo.attributes[k]); if (geo.index) g.setIndex(geo.index); g.boundingSphere = new T.Box3().setFromPoints(pts).getBoundingSphere(new T.Sphere()); g.boundingSphere.radius += pad; return g; };
  const reachable = []; /* [mesh, x, distance]: small things are hidden beyond that distance */
  const sections = (geo, mat, items, shadow, depth, reach) => {
    const bins = {}; for (const it of items) (bins[Math.floor(it.x / SPAN) + "," + Math.floor(it.z / 160)] = bins[Math.floor(it.x / SPAN) + "," + Math.floor(it.z / 160)] || []).push(it);
    for (const k in bins) { const b = bins[k], m = new T.InstancedMesh(bounded(geo, b.map(i => new T.Vector3(i.x, i.y, i.z)), 16), gfx.repeated(mat), b.length); b.forEach((it, n) => { m.setMatrixAt(n, it.m); if (it.c) m.setColorAt(n, it.c); }); m.castShadow = shadow; m.receiveShadow = true; if (depth) m.customDepthMaterial = depth; m.frustumCulled = true; /* three.js turns this off for instanced meshes */ if (reach) reachable.push([m, m.geometry.boundingSphere.center.x, small ? reach : reach * 1.35]); scene.add(m); }
  };

  /* ---------- the line ---------- */
  const STOPS = [40, 190, 345, 495, 705, 915, 1070, 1230], END = 1395, CITY = STOPS[7];
  const railZ = x => 11 * Math.sin(x / 95) + 4 * Math.sin(x / 43), slope = x => railZ(x + 0.5) - railZ(x - 0.5);
  /* the police chase road: straight beside the race track, then bending with the railway as far as the arena (x from the stop, z from the stop) */
  const LANE = [-62, 116], laneZ = x => { const a = -8.4, b = railZ(STOPS[5] + x) - railZ(STOPS[5]) - 5; return (a + b - Math.sqrt((a - b) ** 2 + 0.6)) / 2; };
  const onLane = (x, off) => { const q = x - STOPS[5]; return q > LANE[0] - 2 && q < LANE[1] + 2 && Math.abs(off + railZ(x) - railZ(STOPS[5]) - laneZ(q)) < 3.1; };
  const place = (o, x) => { o.position.x = x; o.position.z = railZ(x); o.rotation.y = -Math.atan(slope(x)); };

  await pause();
  /* ---------- land: fractal mountains carved with erosion noise ---------- */
  const HASH = new Float32Array(131072); { let s = 99; for (let i = 0; i < HASH.length; i++) HASH[i] = (s = (s * 16807) % 2147483647) / 2147483647; }
  const h2 = (i, j) => HASH[((i * 374761 + j * 668265) & 65535)];
  const vnoise = (x, z) => { /* value and slope */
    const i = Math.floor(x), j = Math.floor(z), f = x - i, g = z - j, u = f * f * f * (f * (f * 6 - 15) + 10), v = g * g * g * (g * (g * 6 - 15) + 10), du = 30 * f * f * (f * (f - 2) + 1), dv = 30 * g * g * (g * (g - 2) + 1);
    const a = h2(i, j), b = h2(i + 1, j), c = h2(i, j + 1), d = h2(i + 1, j + 1), k = a - b - c + d;
    return [a + (b - a) * u + (c - a) * v + k * u * v, du * (b - a + k * v), dv * (c - a + k * u)];
  };
  /* the heights are worked out in prep.js */
  const flatland = x => Math.max(bell(x, 40, 45), bell(x, 345, 55), 0.75 * bell(x, 495, 50), bell(x, 705, 105), 0.86 * bell(x, 915, 55), bell(x, 1070, 55), smooth(1140, 1200, x));
  const X0 = -360, Z0 = -600, CELL = small ? 5 : 3.2, NX = Math.ceil((END + 270 - X0) / CELL), NZ = Math.ceil((130 - Z0) / CELL), HM = prep.land;
  const at = (i, j) => HM[clamp(j, 0, NZ) * (NX + 1) + clamp(i, 0, NX)];
  const ground = (x, z) => { const u = clamp((x - X0) / CELL, 0, NX - 1e-3), v = clamp((z - Z0) / CELL, 0, NZ - 1e-3), i = Math.floor(u), j = Math.floor(v), f = u - i, g = v - j; return (at(i, j) * (1 - f) + at(i + 1, j) * f) * (1 - g) + (at(i, j + 1) * (1 - f) + at(i + 1, j + 1) * f) * g; };
  {
    const n = HM.length, P = new Float32Array(n * 3), N = new Float32Array(n * 3), Z = new Float32Array(n * 3), v = new T.Vector3();
    for (let j = 0, o = 0; j <= NZ; j++) for (let i = 0; i <= NX; i++, o++) {
      const x = X0 + i * CELL, z = Z0 + j * CELL, d = Math.abs(z - railZ(x)); P[o * 3] = x; P[o * 3 + 1] = HM[o]; P[o * 3 + 2] = z;
      v.set(at(i - 1, j) - at(i + 1, j), 2 * CELL, at(i, j - 1) - at(i, j + 1)).normalize().toArray(N, o * 3);
      Z[o * 3] = clamp(1.6 * bell(x, 495, 50) * smooth(150, 80, d), 0, 1);
      Z[o * 3 + 1] = clamp(1.3 * bell(x, 345, 40) * smooth(72, 44, d) + 1.5 * bell(x, 1070, 38) * smooth(62, 44, d), 0, 1);
      Z[o * 3 + 2] = smooth(1157, 1193, x) * smooth(150, 110, d);
    }
    const blocks = [], step = 48; for (let J = 0; J < NZ; J += step) for (let I = 0; I < NX; I += step) { const id = [], box = new T.Box3(), q = new T.Vector3(); for (let j = J; j < Math.min(NZ, J + step); j++) for (let i = I; i < Math.min(NX, I + step); i++) { const a = j * (NX + 1) + i, b = a + NX + 1; id.push(a, b, a + 1, a + 1, b, b + 1); box.expandByPoint(q.fromArray(P, a * 3)); box.expandByPoint(q.fromArray(P, (b + 1) * 3)); } blocks.push([id, box]); }
    const pa = new T.BufferAttribute(P, 3), na = new T.BufferAttribute(N, 3), za = new T.BufferAttribute(Z, 3);
    for (const [id, box] of blocks) { const g = new T.BufferGeometry(); g.setAttribute("position", pa); g.setAttribute("normal", na); g.setAttribute("zone", za); g.setIndex(new T.BufferAttribute(new Uint32Array(id), 1)); g.boundingSphere = box.getBoundingSphere(new T.Sphere()); g.boundingBox = box; const m = new T.Mesh(g, gfx.land); m.receiveShadow = true; scene.add(m); }
    { const X1 = X0 + NX * CELL, Z1 = Z0 + NZ * CELL, q = []; for (const [a, b, c, d] of [[X0 - 2500, Z1, X1 + 2500, Z1 + 2500], [X0 - 2500, Z0 - 900, X0, Z1], [X1, Z0 - 900, X1 + 2500, Z1]]) q.push(a, -3, b, a, -3, d, c, -3, b, c, -3, b, a, -3, d, c, -3, d); const g = new T.BufferGeometry(), n = q.length; g.setAttribute("position", new T.Float32BufferAttribute(q, 3)); g.setAttribute("normal", new T.Float32BufferAttribute(q.map((v, i) => i % 3 === 1 ? 1 : 0), 3)); g.setAttribute("zone", new T.Float32BufferAttribute(new Float32Array(n), 3)); scene.add(new T.Mesh(g, gfx.land)); }
    const w = new T.Mesh(new T.PlaneGeometry(300, 720), gfx.water); w.rotation.x = -PI / 2; w.position.set(190, -13.6, -230); w.receiveShadow = true; scene.add(w);
  }

  /* track */
  function ribbon(z0, y0, z1, y1, color, surf, a = -160, b = END + 90) {
    const P = [], N = [], C = [], B = [], id = [], c = lin(color), s = { earth: [0.96, 0, 0.3], chrome: [0.16, 1, 0], steel: [0.6, 0.6, 0.1] }[surf], l = Math.hypot(z1 - z0, y1 - y0), n = [0, (z1 - z0) / l, -(y1 - y0) / l];
    for (let x = a, i = 0; x <= b; x += 2, i += 2) { const z = railZ(x); P.push(x, y0, z + z0, x, y1, z + z1); for (let q = 0; q < 2; q++) { N.push(...n); C.push(c.r, c.g, c.b); B.push(...s); } if (x > a) id.push(i - 2, i - 1, i, i, i - 1, i + 1); }
    const g = new T.BufferGeometry(); [["position", P], ["normal", N], ["color", C], ["pbr", B]].forEach(([k, v]) => g.setAttribute(k, new T.Float32BufferAttribute(v, 3))); g.setIndex(id); const m = new T.Mesh(g, gfx.solid); m.receiveShadow = true; m.frustumCulled = false; scene.add(m);
  }
  ribbon(-1.9, -0.3, 1.9, -0.3, "#77706a", "earth"); ribbon(-3.1, -0.75, -1.9, -0.3, "#6b645e", "earth"); ribbon(1.9, -0.3, 3.1, -0.75, "#6b645e", "earth");
  for (const s of [-0.85, 0.85]) { ribbon(s - 0.045, 0, s + 0.045, 0, "#dfe4e8", "chrome"); ribbon(s + 0.045, 0, s + 0.05, -0.17, "#5a3524", "steel"); ribbon(s + 0.03, -0.17, s + 0.13, -0.19, "#4a2c1f", "steel"); }
  const o3 = new T.Object3D(), many = (kit, n, fn, shadow = true, reach = 0) => { const items = []; for (let i = 0; i < n; i++) { fn(o3, i); o3.updateMatrix(); items.push({ x: o3.position.x, y: o3.position.y, z: o3.position.z, m: o3.matrix.clone() }); } sections(kit.geometry(), gfx.solid, items, shadow, null, reach); };
  many((small ? new Kit("concrete").box(0.3, 0.2, 2.6, "#8d8a84") : new Kit("concrete").round(0.3, 0.2, 2.6, "#8d8a84", [0, 0, 0], undefined, 0.04)).use("steel").box(0.24, 0.05, 0.36, "#3b2a20", [0, 0.11, 0.85]).box(0.24, 0.05, 0.36, "#3b2a20", [0, 0.11, -0.85]), Math.floor((END + 180) / 0.85), (o, i) => { place(o, -120 + i * 0.85); o.position.y = -0.29; }, false, 190);
  many(new Kit("steel").box(0.2, 7.6, 0.06, "#6d767c", [0, 3, -3.1]).box(0.06, 7.6, 0.2, "#6d767c", [-0.1, 3, -3.1]).box(0.06, 7.6, 0.2, "#6d767c", [0.1, 3, -3.1]).use("concrete").box(0.7, 0.5, 0.7, "#8d8a84", [0, -0.6, -3.1]).use("steel").rod([0, 6.4, -3.1], [0, 6.5, 0.1], 0.04, "#7d868c").rod([0, 5.3, -3.1], [0, 6.35, -0.5], 0.035, "#7d868c").rod([0, 5.7, -2.6], [0, 5.98, 0.25], 0.025, "#7d868c").use("gloss").cyl(0.09, 0.09, 0.4, "#5a2a1a", [0, 6.42, -2.7], [PI / 2, 0, 0], 10).cyl(0.09, 0.09, 0.4, "#5a2a1a", [0, 5.52, -2.72], [PI / 2, 0, 0], 10), Math.floor((END + 100) / 23), (o, i) => { place(o, -60 + i * 23); o.position.y = 0; });
  for (const [y, sag] of [[5.93, 0], [6.6, 0.55]]) { const w = []; for (let x = -160; x < END + 90; x += 2) { const q = (((x + 60) % 23) + 23) % 23 / 23; w.push(new T.Vector3(x, y - sag * 4 * q * (1 - q), railZ(x))); } const c = new T.CatmullRomCurve3(w); scene.add(new T.Mesh(new T.TubeGeometry(c, w.length * 2, 0.016, 4), new T.MeshStandardMaterial({ color: 0x1a1411, roughness: 0.5, metalness: 0.7 }))); }

  /* viaduct */
  {
    const s = new T.Shape(); s.moveTo(-6.05, -21); s.lineTo(6.05, -21); s.lineTo(6.05, -0.75); s.lineTo(-6.05, -0.75);
    const h = new T.Path(); h.moveTo(-4.4, -20.9); h.lineTo(-4.4, -7); h.absarc(0, -7, 4.4, PI, 0, true); h.lineTo(4.4, -20.9); h.closePath(); s.holes.push(h);
    const arch = new T.ExtrudeGeometry(s, { depth: 6.2, bevelEnabled: false, curveSegments: 24 }); arch.translate(0, 0, -3.1);
    const r2 = new T.Shape(); r2.absarc(0, -7, 5.05, PI, 0, true); r2.absarc(0, -7, 4.32, 0, PI, false); const ring = new T.ExtrudeGeometry(r2, { depth: 6.5, bevelEnabled: false, curveSegments: 24 }); ring.translate(0, 0, -3.25);
    const k = new Kit("stone");
    for (let x = 136; x <= 246; x += 12) {
      const r = [0, -Math.atan(slope(x)), 0], z = railZ(x); k.add(arch, "#b79c78", [x, 0, z], r).add(ring, "#c7ad88", [x, 0, z], r);
      k.box(3.5, 0.5, 7, "#c7ad88", [x + 6, -7.2, z], r).box(3.7, 1.4, 7.4, "#a48a68", [x + 6, -14.2, z], r);
      for (const e of [-3.3, 3.3]) { k.box(12.3, 0.42, 0.7, "#c7ad88", [x, -0.72, z + e], r).box(12.3, 0.62, 0.34, "#b79c78", [x, -0.22, z + e], r).box(12.3, 0.14, 0.5, "#d3bb97", [x, 0.14, z + e], r); for (let i = 0; i < 10; i++) k.box(0.34, 0.26, 0.5, "#b79c78", [x - 5.5 + i * 1.22, -1.02, z + e * 0.985], r); }
    }
    k.mesh(scene);
  }

  /* train */
  const train = [], wheels = [], glow = [], GAP = 25.1, TAIL = 10.2 + GAP * 4, ready = [];
  for (let i = 0; i < 5; i++) { const g = group(scene), c = models.make(i ? "coach" : "loco", { then: m => { for (const w of m.parts.wheel) wheels.push(w); } }); if (i % 2) c.rotation.y = 0; g.add(c); train.push(g); ready.push(c.ready); }
  const soft = (() => { const c = document.createElement("canvas"); c.width = c.height = 128; const q = c.getContext("2d"), g = q.createRadialGradient(64, 64, 0, 64, 64, 64); g.addColorStop(0, "rgba(255,255,255,1)"); g.addColorStop(0.3, "rgba(255,255,255,.4)"); g.addColorStop(1, "rgba(255,255,255,0)"); q.fillStyle = g; q.fillRect(0, 0, 128, 128); return new T.CanvasTexture(c); })();
  for (const z of [-0.587, -0.207, 0.207, 0.587]) { const s = new T.Sprite(new T.SpriteMaterial({ map: soft, color: new T.Color(1.7, 1.45, 1.05), blending: T.AdditiveBlending, transparent: true, depthWrite: false, depthTest: false })); s.position.set(9.02, 2.18, z); train[0].add(s); glow.push(s); }
  const puffTex = (() => { const c = document.createElement("canvas"); c.width = c.height = 128; const q = c.getContext("2d"); for (let i = 0; i < 46; i++) { const a = rnd(6.28), d = rnd(34), r = rnd(12, 27), x = 64 + Math.cos(a) * d, y = 64 + Math.sin(a) * d, g = q.createRadialGradient(x, y, 0, x, y, r), v = Math.round(rnd(190, 255)); g.addColorStop(0, `rgba(${v},${v},${v},.17)`); g.addColorStop(1, `rgba(${v},${v},${v},0)`); q.fillStyle = g; q.fillRect(0, 0, 128, 128); } return new T.CanvasTexture(c); })();
  /* a trail of smoke or dust: each puff is where the vehicle was a moment ago */
  function trail(parent, n, color, life, size, where) {
    const list = []; for (let i = 0; i < n; i++) { const s = new T.Sprite(new T.SpriteMaterial({ map: puffTex, color: lin(color), transparent: true, depthWrite: false, rotation: rnd(6.28) })); parent.add(s); list.push(s); }
    moving.push(t => list.forEach((s, i) => { const age = (t + i * life / n) % life, k = age / life, p = where(t - age); s.position.set(p[0] + Math.sin(i * 7.3) * k * 0.8, p[1] + 0.25 + k * size * 0.45, p[2] + Math.cos(i * 5.1) * k * 0.8); s.scale.setScalar(size * (0.35 + k * 1.1)); s.material.opacity = p[3] * Math.min(1, k * 9) * (1 - k) ** 1.5; s.material.rotation = i * 1.7 + age * 0.4; }));
  }
  /* people stand in the scene as models; the far crowds on the stands stay simple shapes */
  const crew = (parent, list) => { for (let i = 1; i < 6; i++) models.crowd(parent, "person" + i, list.filter(q => q[0] === i).map(q => q.slice(1))); };
  /* tipper: a truck chassis with a steel body on it */
  const tipper = (parent, color, p, ry, s = 1.15, load = "#a8793f") => {
    const g = group(parent, p, ry), k = new Kit("paint"); g.scale.setScalar(s); g.add(models.make("truck"));
    k.plate([[-4.3, 1.5], [1, 1.5], [1.25, 3.1], [1.9, 3.25], [1.9, 3.36], [1, 3.36], [0.9, 3.2], [-4.6, 3.05]], 2.62, color).use("steel"); for (let i = 0; i < 6; i++) for (const z of [-1.36, 1.36]) k.box(0.13, 1.5, 0.12, "#33393f", [-3.9 + i * 0.92, 2.3, z]); for (const z of [-1.36, 1.36]) k.box(5.6, 0.14, 0.14, "#33393f", [-1.8, 3.1, z]).box(5.3, 0.14, 0.14, "#33393f", [-1.65, 1.55, z]); for (const z of [-0.5, 0.5]) k.box(5.2, 0.24, 0.18, "#1d2125", [-1.7, 1.34, z]);
    k.use("earth").loft([[-4.4, 0.2, 2.9, 3.05, 2.4], [-3.2, 1.15, 2.6, 3.55, 2.4], [-1.6, 1.2, 2.6, 3.95, 2.3], [0, 1.15, 2.6, 3.6, 2.4], [0.9, 0.3, 2.9, 3.2, 2.4]], load); k.mesh(g); return g;
  };
  const G = -0.55, stopGroup = i => group(scene, [STOPS[i], G, railZ(STOPS[i])]);

  await pause();
  /* ---------- stations ---------- */
  function station(x0, len, name) {
    const g = group(scene); place(g, x0); g.position.y = 0; const k = new Kit("concrete"), w = new Kit("gloss");
    k.box(len, 1.5, 9, "#9d978d", [0, 0.2, -6.7]).box(len, 0.16, 0.7, "#c9c4ba", [0, 0.95, -2.5]).use("plain").box(len, 0.012, 0.36, "#d8b52a", [0, 1.035, -3.3]); for (let i = 0; i < len / 1.6; i++) k.use("concrete").box(1.56, 0.02, 2.2, i % 2 ? "#a8a297" : "#968f84", [-len / 2 + 0.8 + i * 1.6, 0.955, -5.2]);
    for (let x = -len / 2 + 4; x < len / 2; x += 8) {
      for (const z of [-4.6, -9.6]) k.use("paint").cyl(0.13, 0.13, 4.9, RED, [x, 3.6, z], undefined, 14).cyl(0.26, 0.32, 0.7, "#8f120c", [x, 1.3, z], undefined, 14).cyl(0.24, 0.14, 0.4, "#8f120c", [x, 5.9, z], undefined, 14).add(new T.TorusGeometry(0.17, 0.05, 6, 16), "#c9a24a", [x, 1.72, z], [PI / 2, 0, 0]);
      for (const R of [3.95, 3.45]) k.add(new T.TorusGeometry(R, 0.07, 8, 32, PI), RED, [x, 6.3, -7.1], [0, PI / 2, 0]); for (let i = 1; i < 14; i++) { const a = i / 14 * PI, b = (i + 0.5) / 14 * PI; k.rod([x, 6.3 + Math.sin(a) * 3.45, -7.1 + Math.cos(a) * 3.45], [x, 6.3 + Math.sin(b) * 3.95, -7.1 + Math.cos(b) * 3.95], 0.035, RED, 6); }
      k.rod([x, 6.3, -3.2], [x, 6.3, -11], 0.05, "#8f120c"); for (const m of [-1, 1]) k.add(new T.TorusGeometry(1.1, 0.045, 6, 14, PI / 2), RED, [x + m * 1.1, 5.1, -4.6], [0, m > 0 ? PI : 0, 0]);
      k.use("steel").rod([x, 5.75, -4.3], [x, 6.3, -4.3], 0.025, "#222"); w.ball(0.22, "#fff", [x, 5.55, -4.3], undefined, 3);
    }
    const roof = new T.Mesh(new T.CylinderGeometry(4.02, 4.02, len, 28, 1, true, 0, PI), new T.MeshStandardMaterial({ color: lin("#a9c6cf"), transparent: true, opacity: 0.24, side: T.DoubleSide, roughness: 0.05, metalness: 0.3, depthWrite: false })); roof.rotation.set(0, 0, PI / 2); roof.position.set(0, 6.3, -7.1); g.add(roof);
    k.use("paint"); for (let i = 0; i < 13; i++) k.box(len, 0.06, 0.08, i % 6 ? "#a5160f" : RED, [0, 6.3 + 4.04 * Math.sin(i / 12 * PI), -7.1 + 4.04 * Math.cos(i / 12 * PI)]); for (const z of [-3.05, -11.15]) { k.box(len, 0.34, 0.1, RED, [0, 6.3, z]); for (let i = 0; i < len / 0.8; i++) k.box(0.36, 0.2, 0.05, i % 2 ? CREAM : RED, [-len / 2 + i * 0.8 + 0.4, 6.06, z]); }
    crew(g, Array.from({ length: Math.floor(len / 3.6) }, (_, i) => [1 + i % 4, rnd(-len / 2 + 2, len / 2 - 2), 0.96, rnd(-9.2, -4), rnd(6.28), rnd(0.95, 1.05)]));
    for (let x = -len / 2 + 8; x < len / 2 - 6; x += 16) { for (let i = 0; i < 4; i++) k.use("wood").box(2.4, 0.05, 0.13, "#7a4a28", [x, 1.42, -8.3 - i * 0.16]).box(2.4, 0.13, 0.05, "#7a4a28", [x, 1.62 + i * 0.17, -8.92 - i * 0.03]); for (const m of [-1, 0, 1]) k.use("steel").rod([x + m, 0.96, -8.3], [x + m, 1.42, -8.4], 0.035, "#1d2125").rod([x + m, 0.96, -9], [x + m, 2.2, -9.02], 0.035, "#1d2125"); k.use("paint").cyl(0.26, 0.22, 0.8, "#1e3d2c", [x + 2.4, 1.36, -8.6]).use("wood").box(0.7, 0.42, 0.42, "#5d3218", [x - 2.6, 1.18, -5.6]).box(0.5, 0.36, 0.4, "#33495e", [x - 2.6, 1.57, -5.6]); }
    k.mesh(g); w.mesh(g, night); for (const x of [-len / 4, len / 4]) { const s = label(name, 6.4, 0.96, RED, "#ffffff"); s.position.set(x, 4.8, -4.3); g.add(s); new Kit("steel").box(6.5, 1.06, 0.08, "#22272b", [x, 4.8, -4.36]).rod([x - 2.6, 5.3, -4.36], [x - 2.6, 6.3, -4.36], 0.03, "#22272b").rod([x + 2.6, 5.3, -4.36], [x + 2.6, 6.3, -4.36], 0.03, "#22272b").mesh(g); }
    return g;
  }
  {
    const g = station(20, 76, "IMPERIAL ARTS"), k = new Kit("concrete"), w = new Kit("gloss");
    k.box(34, 9, 9, "#c9ab82", [-12, 4, -17]).use("stone").box(34.4, 1.8, 9.4, "#a08a6c", [-12, 0.6, -17]).use("concrete").box(35, 0.5, 10, "#e0cda9", [-12, 8.7, -17]).box(34.4, 0.3, 9.4, "#e0cda9", [-12, 4.6, -17]);
    k.use("tiles").plate([[-5.6, 0], [5.6, 0], [0, 4]], 35.6, "#8a3b22", [-12, 8.9, -17], [0, PI / 2, 0]);
    for (let i = 0; i < 9; i++) for (const y of [2.6, 6.5]) { const x = -27 + i * 3.75; k.use("concrete").box(2, 0.22, 0.4, "#e6d6b6", [x, y - 1.2, -12.4]).box(2, 0.3, 0.36, "#e6d6b6", [x, y + 1.2, -12.4]).box(0.2, 2.2, 0.3, "#e6d6b6", [x - 0.86, y, -12.4]).box(0.2, 2.2, 0.3, "#e6d6b6", [x + 0.86, y, -12.4]); w.box(1.5, 2.1, 0.1, "#fff", [x, y, -12.47]); k.use("paint").box(0.06, 2.1, 0.08, "#efe9da", [x, y, -12.4]).box(1.5, 0.06, 0.08, "#efe9da", [x, y + 0.35, -12.4]); }
    const X = 21, Z = -18; k.use("concrete").box(5.6, 20.6, 5.6, "#c9ab82", [X, 9.8, Z]).use("stone").box(6.34, 5, 6.34, "#a08a6c", [X, 1.6, Z]); for (const a of [-2.7, 2.7]) for (const b of [-2.7, 2.7]) k.use("concrete").box(0.7, 20.4, 0.7, "#e0cda9", [X + a, 10, Z + b]); for (const y of [12.6, 19.8]) k.box(6.4, 0.5, 6.4, "#e0cda9", [X, y, Z]); k.box(7, 0.4, 7, "#e0cda9", [X, 20.3, Z]);
    k.use("tiles").cyl(0.1, 4.6, 6.4, "#8a3b22", [X, 23.7, Z], [0, PI / 4, 0], 4).use("chrome").rod([X, 26.8, Z], [X, 29, Z], 0.05, "#c9a24a").ball(0.22, "#c9a24a", [X, 27.6, Z]);
    k.use("paint").cyl(2.05, 2.05, 0.3, "#2a2f33", [X, 16.3, Z + 2.85], [PI / 2, 0, 0], 44).use("gloss").cyl(1.85, 1.85, 0.32, "#f5f0e2", [X, 16.3, Z + 2.87], [PI / 2, 0, 0], 44); for (let i = 0; i < 12; i++) { const a = i / 12 * PI * 2; k.use("plain").box(i % 3 ? 0.07 : 0.13, 0.32, 0.06, "#15181a", [X + Math.sin(a) * 1.55, 16.3 + Math.cos(a) * 1.55, Z + 3.04], [0, 0, -a]); } k.box(0.12, 1.4, 0.05, "#15181a", [X + 0.32, 16.88, Z + 3.09], [0, 0, -0.5]).box(0.15, 0.95, 0.05, "#15181a", [X + 0.4, 16.12, Z + 3.09], [0, 0, -2]);
    k.mesh(g); w.mesh(g, night);
    const town = new Kit("concrete"), tw = new Kit("gloss");
    for (let i = 0; i < 30; i++) {
      const x = -72 + i * 6.8 + rnd(-1.5, 1.5) + 20, z = railZ(x) - rnd(36, 72), wd = rnd(5.5, 8), h = rnd(5, 9), y = ground(x, z), dp = rnd(6, 8), q = new Kit("concrete");
      q.box(wd, h + 2, dp, ["#d6c4a0", "#c4906a", "#a9654a", "#cfccc0", "#8fa39c"][i % 5], [0, h / 2 - 1, 0]).use("tiles").plate([[-wd / 2 - 0.5, 0], [wd / 2 + 0.5, 0], [0, wd * 0.42]], dp + 0.9, i % 3 ? "#7d3520" : "#5b4a42", [0, h, 0]).use("stone").box(0.8, 2.4, 0.8, "#7d5a48", [wd * 0.26, h + wd * 0.3, -1]);
      for (let a = 0; a < 3; a++) for (let b = 0; b < h / 3 - 0.6; b++) { const p = [-wd / 3 + a * wd / 3, 1.7 + b * 2.7, dp / 2]; if (!b && a === 1) q.use("wood").box(1, 2.1, 0.12, "#4a2b18", [p[0], 1.05, p[2]]); else { q.use("wood").box(1.15, 1.5, 0.08, "#e9e2d2", p); for (const m of [-0.75, 0.75]) q.box(0.42, 1.4, 0.07, ["#3d5a4a", "#6b2f22", "#3b4a5e"][i % 3], [p[0] + m, p[1], p[2] + 0.02]); tw.box(0.85, 1.2, 0.1, "#fff", [x + p[0], y + p[1], z + p[2] + 0.02]); } }
      town.put(q, [x, y, z]);
    }
    town.mesh(scene); tw.mesh(scene, night);
  }

  /* the page opens once everything asked for above has arrived; the models below follow during the ride */
  models.close();

  await pause();
  /* ---------- construction site ---------- */
  {
    const g = stopGroup(2), k = new Kit("concrete");
    /* concrete frames going up, with scaffolding on the nearest one */
    const fr = models.make("frames"); fr.position.set(-14, -0.2, -62); g.add(fr);
    for (let f = 0; f < 5; f++) {
      const w = f > 3 ? 14 : 22, cx = -16 + (f > 3 ? -4 : 0); k.use("concrete").box(w, 0.42, 14, "#a7a59e", [cx, f * 3.6 + 0.2, -34]).use("wood").box(w, 0.1, 14.2, "#8a6238", [cx, f * 3.6 - 0.05, -34]);
      if (f < 4) for (let a = 0; a < (f > 2 ? 3 : 4); a++) for (const z of [-28, -34, -40]) k.use("concrete").box(0.6, 3.6, 0.6, "#979590", [-26 + a * 6.6, f * 3.6 + 2, z]);
      for (let a = 0; a < 16; a++) k.use("steel").cyl(0.025, 0.025, 1.1, "#7d4022", [cx - w / 2 + 0.4 + a * (w - 0.8) / 15, f * 3.6 + 0.9, -27.3], undefined, 5); if (f < 3) k.use("stone").box(5.6, 3, 0.25, "#9a5238", [-22.6 + f * 6.6, f * 3.6 + 1.9, -28.2]);
    }
    for (let y = 0; y < 5; y++) { for (const z of [-25.9, -27]) { k.use("steel").rod([-28.4, y * 3 + 2.9, z], [-3.6, y * 3 + 2.9, z], 0.045, "#b98a1c", 6).rod([-28.4, y * 3 + 1.4, z], [-3.6, y * 3 + 1.4, z], 0.035, "#b98a1c", 6); for (let x = 0; x < 9; x++) k.rod([-28.4 + x * 3.1, y * 3, z], [-28.4 + x * 3.1, y * 3 + 3, z], 0.05, "#b98a1c", 6); } for (let i = 0; i < 4; i++) k.use("wood").box(24.8, 0.05, 0.24, "#94703f", [-16, y * 3 + 1.95, -26.05 - i * 0.27]); for (let x = 0; x < 8; x += 2) k.use("steel").rod([-28.4 + x * 3.1, y * 3, -25.88], [-25.3 + x * 3.1, y * 3 + 3, -25.88], 0.03, "#b98a1c", 5); }
    const Y = "#d99a10"; for (let y = 0; y < 12; y++) { for (const q of [[-0.8, -0.8], [0.8, -0.8], [-0.8, 0.8], [0.8, 0.8]]) k.use("paint").box(0.17, 2, 0.17, Y, [1 + q[0], y * 2 + 1, -36 + q[1]]); for (const m of [-0.8, 0.8]) k.rod([0.2, y * 2, -36 + m], [1.8, y * 2 + 2, -36 + m], 0.045, Y, 6).rod([1.8, y * 2, -36 + m], [0.2, y * 2 + 2, -36 + m], 0.045, Y, 6).rod([1 + m, y * 2, -36.8], [1 + m, y * 2 + 2, -35.2], 0.045, Y, 6).rod([0.2, y * 2, -36 + m], [1.8, y * 2, -36 + m], 0.04, Y, 6); } k.use("concrete").box(5, 1, 5, "#a7a59e", [1, 0.3, -36]);
    for (let i = 0; i < 9; i++) k.use("concrete").plate([[-0.38, 0], [0.38, 0], [0.2, 0.3], [0.13, 1], [-0.13, 1], [-0.2, 0.3]], 2.4, i % 2 ? "#c9c6be" : "#b23a2a", [-24 + i * 5.6, 0.1, -7.6], [0, PI / 2, 0]);
    for (let i = 0; i < 8; i++) M.cone(k, 4 + i * 3.1, 0, -10.6); for (let i = 0; i < 9; i++) k.use("concrete").add(new T.LatheGeometry([[0.62, -3.5], [0.8, -3.5], [0.8, 3.5], [0.62, 3.5], [0.62, -3.5]].map(q => new T.Vector2(...q)), 26), "#a09d95", [27 + (i % 3) * 1.65 + (i > 5 ? 0.8 : 0), 0.8 + Math.floor(i / 3) * 1.4, -20], [PI / 2, 0, 0]);
    for (let i = 0; i < 14; i++) k.use("steel").rod([14, 0.2 + Math.floor(i / 5) * 0.14, -22 + (i % 5) * 0.2], [22, 0.2 + Math.floor(i / 5) * 0.14, -22 + (i % 5) * 0.2], 0.05, "#7d4022", 6); for (let i = 0; i < 24; i++) k.use("wood").box(3.4, 0.08, 0.26, "#a87b45", [20, 0.1 + Math.floor(i / 6) * 0.1, -26 + (i % 6) * 0.3]);
    tipper(g, "#c26a0c", [8, 0, -16], 0.15); const mx = models.make("mixer"); mx.position.set(-24, 0, -15.5); mx.rotation.y = PI + 0.12; mx.scale.setScalar(1.12); g.add(mx); const ld = models.make("loader"); ld.position.set(23, 0, -13.6); ld.rotation.y = PI - 0.35; g.add(ld);
    crew(g, [[5, -2, 0, -10.4, 0.6], [5, -0.6, 0, -10.9, 3.4], [5, 15, 0, -11.6, 2.4], [5, 16, 0, -20.6, 1], [5, -13, 0, -22, 0.4], [3, -14.4, 0, -21.6, 3]]);
    k.mesh(g);
    const top = group(g, [1, 24.5, -36]), j = new Kit("paint"); j.round(2.2, 1.6, 2.2, Y, [0, 0.4, 0], undefined, 0.1).use("glass").round(1.3, 1.6, 1.3, "#22313b", [1.5, 0.4, 1.7], undefined, 0.08).use("concrete"); for (let i = 0; i < 4; i++) j.box(0.9, 2.6, 1.6, "#8f8d88", [-13 + i * 1, 0.2, 0]);
    j.use("paint"); for (const q of [[1.6, 0.75], [1.6, -0.75]]) j.rod([-14, q[0], q[1]], [33, q[0], q[1]], 0.08, Y, 6); j.rod([1, 3.1, 0], [33, 2.8, 0], 0.08, Y, 6); for (let i = 0; i < 20; i++) { const x = 1 + i * 1.6; for (const z of [-0.75, 0.75]) j.rod([x, 1.6, z], [x + 0.8, 3.1, 0], 0.035, Y, 5).rod([x + 0.8, 3.1, 0], [x + 1.6, 1.6, z], 0.035, Y, 5); j.rod([x, 1.6, -0.75], [x + 1.6, 1.6, 0.75], 0.03, Y, 5); } for (const m of [-0.6, 0.6]) j.rod([m, 1.2, m], [0, 8, 0], 0.09, Y, 6).rod([m, 1.2, -m], [0, 8, 0], 0.09, Y, 6); j.use("steel").rod([0, 8, 0], [24, 2.9, 0], 0.035, "#1d2125", 5).rod([0, 8, 0], [-12, 1.7, 0], 0.035, "#1d2125", 5); j.mesh(top);
    const hook = group(top, [22, 1.5, 0]); new Kit("steel").box(1.2, 0.3, 1.6, "#33393f", [0, 0.05, 0]).rod([-0.2, 0, 0], [-0.2, -4, 0], 0.02, "#111", 4).rod([0.2, 0, 0], [0.2, -4, 0], 0.02, "#111", 4).use("paint").round(0.6, 0.8, 0.4, "#b52218", [0, -4.2, 0], undefined, 0.08).use("steel").rod([0, -4.5, 0], [-2.2, -6, 0], 0.02, "#111", 4).rod([0, -4.5, 0], [2.2, -6, 0], 0.02, "#111", 4).box(5.4, 0.06, 0.34, "#8d3f20", [0, -6, 0]).box(5.4, 0.4, 0.05, "#8d3f20", [0, -6.22, 0]).box(5.4, 0.06, 0.34, "#8d3f20", [0, -6.44, 0]).mesh(hook);
    moving.push(t => { top.rotation.y = 3.5 + 0.55 * Math.sin(t * 0.16); hook.position.x = 18 + 5 * Math.sin(t * 0.23); });
    const bh = models.make("backhoe", { then: m => moving.push(t => { m.parts.arm[0].rotation.y = 0.42 * Math.sin(t * 0.5); }) }); bh.position.set(-7.5, 0, -17); bh.rotation.y = PI + 0.75; bh.scale.setScalar(1.25); g.add(bh);
  }

  await pause();
  /* ---------- sand quarry ---------- */
  {
    const g = stopGroup(3), k = new Kit("earth");
    const dune = (x, z, r, h) => { const c = new T.ConeGeometry(r, h, 56, 22), p = c.attributes.position; for (let i = 0; i < p.count; i++) { const X = p.getX(i), Z = p.getZ(i), Y = p.getY(i), a = Math.atan2(Z, X), q = 1 + 0.07 * Math.sin(a * 5 + z) + 0.045 * Math.sin(a * 13 + x) * (0.5 - Y / h) + 0.03 * Math.sin(a * 29 + Y); p.setXYZ(i, X * q, Y - Math.max(0, Y / h - 0.36) * h * 0.4, Z * q); } c.deleteAttribute("uv"); c.computeVertexNormals(); k.use("earth").add(c, "#c99a56", [x, h / 2 - 0.3, z]); };
    dune(-28, -34, 15, 13); dune(-6, -42, 18, 17); dune(24, -40, 14, 11); dune(40, -30, 9, 7); dune(-3, -22.5, 5, 3.6); dune(-42, -22, 9, 6); dune(33.5, -25, 5, 6);
    const A = [10, 4.6, -25], B = [33, 13.4, -25]; for (const z of [-0.8, 0.8]) for (const y of [0, 1]) k.use("paint").rod([A[0], A[1] + y, A[2] + z], [B[0], B[1] + y, B[2] + z], 0.08, "#d9a313", 6); for (let i = 0; i < 20; i++) { const f = i / 20, e = (i + 1) / 20, p = q => [lerp(A[0], B[0], q), lerp(A[1], B[1], q)]; for (const z of [-0.8, 0.8]) k.rod([...p(f), A[2] + z], [p(e)[0], p(e)[1] + 1, A[2] + z], 0.04, "#d9a313", 5); k.use("steel").cyl(0.1, 0.1, 1.7, "#4a5259", [p(f)[0], p(f)[1] + 1.05, A[2]], [PI / 2, 0, 0], 10).use("paint"); }
    k.use("rubber").box(24.6, 0.06, 1.3, "#15171a", [21.5, 10.18, -25], [0, 0, 0.366]).use("earth").loft([[-12, 0.35, 0, 0.35, 2.5], [-4, 0.45, 0, 0.42, 2.5], [4, 0.4, 0, 0.36, 2.5], [12, 0.42, 0, 0.4, 2.5]], "#c99a56", [21.5, 10.15, -25], [0, 0, 0.366]);
    for (const q of [[14, 6], [21, 8.7], [28, 11.4]]) for (const z of [-0.9, 0.9]) k.use("steel").rod([q[0] - 0.7, -0.3, -25 + z * 1.7], [q[0], q[1], -25 + z], 0.11, "#4a5259").rod([q[0] + 0.7, -0.3, -25 + z * 1.7], [q[0], q[1], -25 + z], 0.11, "#4a5259");
    k.use("paint").round(4.4, 3, 3.8, "#d9a313", [10, 3.2, -25], undefined, 0.12).use("steel").cyl(3.6, 1.7, 2.6, "#5a636a", [10, 6, -25], [0, PI / 4, 0], 4); for (const x of [8.2, 11.8]) for (const z of [-26.5, -23.5]) k.box(0.3, 2, 0.3, "#3a4147", [x, 0.8, z]);
    tipper(g, "#1f7d30", [13, 0, -13], 0.12, 1.2, "#c99a56"); tipper(g, "#b52218", [-31, 0, -14], PI - 0.2, 1.1, "#c99a56"); for (let i = 0; i < 7; i++) M.cone(k, -14 + i * 2.8, 0, -7.6); crew(g, [[5, -9, 0, -9.5, 0.5], [5, 5.6, 0, -9.2, 2.4]]); const ld = models.make("loader"); ld.position.set(-14, 0, -15.5); ld.rotation.y = 0.5; ld.scale.setScalar(1.15); g.add(ld);
    for (let i = 0; i < 50; i++) k.use("concrete").add(new T.IcosahedronGeometry(rnd(0.12, 0.5), 0), "#8f7a5c", [rnd(-40, 44), -0.02, rnd(-32, -6)], [rnd(3), rnd(3), 0]);
    k.mesh(g); const bh = models.make("backhoe", { then: m => moving.push(t => { m.parts.arm[0].rotation.y = 0.5 * Math.sin(t * 0.45); }) }); bh.position.set(2, 0, -15.5); bh.rotation.y = PI + 1.0; bh.scale.setScalar(1.35); g.add(bh);
    trail(g, small ? 5 : 9, "#c9a066", 3.2, 4.5, t => [-1 + Math.sin(t), 1.2, -20, 0.22]);
  }

  await pause();
  /* ---------- airport: runway beside the railway, gates behind it, planes taking off, landing and circling ---------- */
  const HR = 92, hAng = t => 2.2 - t * 0.085; let hero;
  {
    const g = stopGroup(4), k = new Kit("earth"), w = new Kit("gloss"), RZ = -23, TZ = -45, PZ = -65, FRONT = -88;
    const put = (name, x, z, ry = 0, s = 1, o) => { const m = models.make(name, o); m.position.set(x, 0.15, z); m.rotation.y = ry; m.scale.setScalar(s); g.add(m); return m; };
    /* runway, taxiway, apron */
    k.box(330, 0.16, 20, "#3f4347", [0, 0.13, RZ]).box(330, 0.12, 1.6, "#6b6f72", [0, 0.06, RZ - 10.8]).box(330, 0.12, 1.6, "#6b6f72", [0, 0.06, RZ + 10.8]).box(270, 0.14, 11, "#4a4e52", [0, 0.115, TZ]); for (const x of [-120, -62, 58, 118]) k.box(12, 0.14, 8, "#4a4e52", [x, 0.085, -36.3]);
    k.use("concrete").box(236, 0.14, 40, "#8b8c8f", [0, 0.08, -70.4]); for (let i = 0; i < 32; i++) k.use("earth").box(0.07, 0.02, 40, "#58595c", [-116 + i * 7.5, 0.162, -70.4]); for (let i = 0; i < 6; i++) k.box(236, 0.02, 0.07, "#58595c", [0, 0.162, -53 - i * 7]);
    k.use("plain"); for (let x = -112; x < 116; x += 11) k.box(6, 0.02, 0.5, "#e3e4e0", [x, 0.23, RZ]); for (const z of [-9.4, 9.4]) k.box(320, 0.02, 0.4, "#e3e4e0", [0, 0.23, RZ + z]);
    for (const m of [-1, 1]) { for (let i = 0; i < 12; i++) k.box(12, 0.02, 0.85, "#e3e4e0", [m * 140, 0.23, RZ - 8 + i * 1.45]); for (const z of [-5, 5]) k.box(16, 0.02, 2.4, "#e3e4e0", [m * 88, 0.23, RZ + z]); for (const z of [-6, -4, 4, 6]) k.box(9, 0.02, 0.8, "#e3e4e0", [m * 62, 0.23, RZ + z]); }
    k.box(270, 0.02, 0.24, "#e0a412", [0, 0.205, TZ]); for (const x of [-120, -62, 58, 118]) k.box(0.24, 0.02, 11.6, "#e0a412", [x, 0.205, -39]); for (let i = 0; i < 20; i++) k.box(1.14, 0.02, 0.2, i % 2 ? "#e0a412" : "#b5140d", [-62 + (i % 10) * 1.2 - 5.4, 0.18, -34.9 - (i > 9 ? 0.5 : 0)]);
    /* gates */
    const TURN = -0.62, S = 0.82, gate = (x, map, i) => {
      const m = put("airliner", x, PZ, TURN, S, { map }); const door = [x + Math.cos(TURN) * 10.4 + Math.sin(TURN) * 1.6, PZ - Math.sin(TURN) * 10.4 - Math.cos(TURN) * 1.6];
      const a = [x + 14, FRONT + 1.5], dx = door[0] - a[0], dz = door[1] - a[1], l = Math.hypot(dx, dz), b = models.make("jetbridge"); b.position.set((door[0] + a[0]) / 2, 0.15, (door[1] + a[1]) / 2); b.rotation.y = Math.atan2(-dz, dx); b.scale.set(l / 20, 1.02, 1); g.add(b);
      k.use("plain").box(30, 0.02, 0.26, "#e0a412", [x, 0.19, PZ], [0, TURN, 0]); for (const s of [-1, 1]) M.cone(k, x + 6 + s * 4, 0.15, PZ + 17 + s); return m;
    };
    gate(-70, "airliner-green"); gate(-28, "airliner"); gate(14, "airliner-blue");
    const prop = put("turboprop", 56, -62, -0.75, 0.92, { map: "turboprop-red" });
    /* buildings */
    for (const x of [-80, -40, 0, 40]) { const b = models.make("terminal"); b.position.set(x, 0.1, FRONT - 27); g.add(b); }
    { const s = label("IMPERIAL ARTS AIRPORT", 46, 3.6, "#c21a12", "#ffffff"); s.position.set(-20, 11.6, FRONT + 2.4); g.add(s); k.use("steel").box(46.6, 4.1, 0.3, "#2a2f34", [-20, 11.6, FRONT + 2.15]); for (let i = 0; i < 8; i++) k.box(0.25, 5, 0.25, "#2a2f34", [-41 + i * 6, 8.4, FRONT + 1.9]); }
    const tw = put("tower", 74, -97, 0.2); put("hangar", 104, -84, 0, 0.9); put("hangar2", -128, -84, 0, 0.9); put("offices", 88, -122, 0, 1.2); put("mast", 124, -118, 0, 1);
    /* ground crews and their vehicles */
    put("catering", -13, -75.5, 2.6); put("tanker", -44, -56.4, 0.05, 0.9); put("beltloader", 9.5, -57.5, 2.0); put("bagcart", 14.5, -52.6, 0.4); put("tug", 32.5, -52.5, 2.5); put("stairs", 70.4, -58.4, 2.35, 0.62); put("firetruck", 92, -60, -1.2); put("firetruck", 99, -60, -1.2); put("bus", 74, -52.8, 0.3, 0.92); put("tug", -56, -52, 0.6);
    const roll = (name, z, x0, x1, v, lag, s = 1) => { const m = models.make(name, { then: q => moving.push(t => { for (const w of q.parts.wheel || []) w.rotation.z = -t * v * 1.8; }) }); m.scale.setScalar(s); g.add(m); const n = x1 - x0; moving.push(t => { const d = (t * v + lag) % (2 * n), back = d > n; m.position.set(back ? x1 - d + n : x0 + d, 0.15, z + (back ? -2.4 : 0)); m.rotation.y = back ? PI : 0; }); };
    roll("bagcart", -51, -100, 48, 5, 30); roll("bus", -53.8, -96, 90, 6.4, 120, 0.9); roll("bagcart", -83, -100, 60, 4, 60);
    const people = []; for (let i = 0; i < 9; i++) people.push([1 + i % 4, 61 + i * 1.15, 0.15, -56 + (i % 2) * 0.7 + i * 0.2, 2.6 + (i % 3) * 0.3]); for (const q of [[-17, -55, 1], [-15.6, -55.6, 3.6], [12, -56.4, 0.5], [30.5, -49.8, 1.9], [-52, -53, 0.4], [4, -52.4, 1.6], [-36, -52.6, 3], [83, -56, 2], [84.2, -56.6, 5]]) people.push([5, q[0], 0.15, q[1], q[2]]); crew(g, people);
    /* fence, floodlights, runway lights, windsock, signs */
    for (let x = -150; x < 151; x += 3) if (Math.abs(x) > 40) k.use("steel").box(0.07, 1.7, 0.07, "#6d767c", [x, 0.9, -7.6]); for (const s of [-1, 1]) for (const y of [0.7, 1.7]) k.rod([s * 40, y, -7.6], [s * 150, y, -7.6], 0.025, "#8d969c", 5);
    for (let i = 0; i < 6; i++) { const x = -96 + i * 38; k.use("steel").cyl(0.16, 0.26, 17, "#8b949a", [x, 8.6, FRONT + 5], undefined, 10).box(3.4, 0.4, 0.8, "#2a2f34", [x, 17.2, FRONT + 5.4]); for (let j = 0; j < 4; j++) w.box(0.66, 0.5, 0.1, "#fff", [x - 1.25 + j * 0.83, 17.1, FRONT + 5.86], [0.5, 0, 0]); }
    for (let x = -156; x < 157; x += 12) for (const z of [-10.6, 10.6]) { k.use("steel").cyl(0.08, 0.12, 0.3, "#2a2f34", [x, 0.25, RZ + z], undefined, 8); w.ball(0.14, "#fff", [x, 0.46, RZ + z]); } for (let i = 0; i < 5; i++) for (let j = 0; j < 7; j++) k.use("lamp").ball(0.11, j % 2 ? "#fff0c8" : "#ff3a18", [-166 - i * 4.5, 0.5, RZ - 6 + j * 2]);
    k.use("steel").rod([48, 0, -9.6], [48, 5.4, -9.6], 0.06, "#e6e8e8"); for (let i = 0; i < 5; i++) k.use("cloth").cyl(0.42 - i * 0.055, 0.365 - i * 0.055, 0.55, i % 2 ? "#f2f2ee" : "#e8500f", [47.6 - i * 0.54, 5.1 - i * 0.07, -9.6], [0, 0, PI / 2 + 0.12], 14);
    for (const [x, a, b] of [[-54, "B2", "#e0a412"], [66, "09-27", "#b5140d"]]) { const s = label(a, 3.2, 1.1, b, b === "#e0a412" ? "#15181b" : "#ffffff"); s.position.set(x, 1, -34.2); g.add(s); k.use("plain").box(3.4, 1.3, 0.24, "#1d2125", [x, 1, -34.34]); }
    k.mesh(g); w.mesh(g, night);

    /* one runway, two movements: a red jet takes off, then a turboprop lands */
    const spin = v => m => moving.push(t => { for (const f of [...(m.parts.fan || []), ...(m.parts.fan2 || [])]) f.rotation.x = t * v; }), jet = models.make("airliner", { map: "airliner", then: spin(26) }), lander = models.make("turboprop", { then: spin(31) }); jet.scale.setScalar(S); lander.scale.setScalar(0.92); jet.rotation.order = lander.rotation.order = "YZX"; g.add(jet, lander);
    const CYC = 21, off = t => { const c = t % CYC, x = -128 + 2.9 * c * c, up = Math.max(0, x - 6); return [x, 0.2 + up * up * 0.0021 / (1 + up * 0.0042), up]; };
    const down = t => { const c = (t + CYC * 0.47) % CYC, x = c < 6 ? -300 + 43 * c : -42 + 43 * (c - 6) - 1.95 * (c - 6) ** 2; return [x, 0.2 + Math.max(0, -44 - x) * 0.115, c]; };
    moving.push(t => {
      const a = off(t + 4), b = down(t + 4); jet.position.set(a[0], a[1], RZ); jet.visible = a[0] < 420; jet.rotation.z = 0.17 * smooth(-22, 14, a[0]) + 0.05 * smooth(20, 120, a[0]); if (jet.parts.gear) jet.parts.gear[0].visible = a[1] < 9;
      lander.position.set(b[0], b[1], RZ); lander.rotation.z = -0.05 * smooth(2, 12, b[1]) + 0.07 * smooth(7, 0.5, b[1]) * smooth(0.2, 1.4, b[1]); lander.visible = b[2] < 15.5;
    });
    trail(g, small ? 5 : 9, "#c9ccd0", 1.4, 3, t => { const b = down(t + 4), k = b[2] > 5.9 && b[2] < 7.6 ? 0.7 : 0; return [b[0] - 1, 0.2, RZ + 1, k]; });

    /* the flying shot: a jet circling high over the airport, wisps of cloud streaming past it */
    const sky = group(scene); owner = null; sky.userData.always = true; const C = [STOPS[4] - 6, 66, railZ(STOPS[4]) - 62], ace = models.make("airliner", { map: "airliner-orange", shadow: false, then: m => { m.parts.gear[0].visible = false; spin(30)(m); } }); ace.rotation.order = "YXZ"; sky.add(ace);
    const pose = t => { const a = hAng(t); return [C[0] + Math.cos(a) * HR, C[1] + 1.6 * Math.sin(t * 0.4), C[2] + Math.sin(a) * HR, a]; }, eye = new T.Vector3(), look = new T.Vector3();
    moving.push(t => { sky.visible = Math.abs(camera.position.x - STOPS[4]) < 280; const [x, y, z, a] = pose(t); ace.position.set(x, y, z); ace.rotation.set(0.24 + 0.05 * Math.sin(t * 0.6), PI / 2 - a, 0.03 + 0.02 * Math.sin(t * 0.5)); });
    hero = t => { const [x, y, z, a] = pose(t), f = [Math.sin(a), -Math.cos(a)], o = [Math.cos(a), Math.sin(a)], sw = Math.sin(t * 0.17) * 6; eye.set(x + f[0] * (27 + sw) + o[0] * 44, y + 14, z + f[1] * (27 + sw) + o[1] * 44); look.set(x - o[0] * 9 + f[0] * 3, y - 8, z - o[1] * 9 + f[1] * 3); return { eye, look }; };
    const puffs = []; for (let i = 0; i < (small ? 7 : 14); i++) { const s = new T.Sprite(new T.SpriteMaterial({ map: puffTex, color: 0xffffff, transparent: true, depthWrite: false, rotation: rnd(6.28) })); sky.add(s); puffs.push([s, rnd(-1, 1), rnd(1), rnd(9, 20), rnd(-16, 9)]); }
    moving.push(t => { const [x, y, z, a] = pose(t), f = [Math.sin(a), -Math.cos(a)], o = [Math.cos(a), Math.sin(a)]; for (const [s, side, lag, size, h] of puffs) { const k = (t * 0.16 + lag) % 1, d = 95 - 190 * k, q = side * 34 + (side > 0 ? 6 : -22); s.position.set(x + f[0] * d + o[0] * q, y + h, z + f[1] * d + o[1] * q); s.scale.setScalar(size); s.material.opacity = 0.75 * Math.sin(k * PI) ** 1.5; } });
  }

  await pause();
  /* ---------- Crazy Driving: a street race on a mountain circuit ---------- */
  {
    const g = stopGroup(5), k = new Kit("earth"), track = a => { const c = Math.cos(a), s = Math.sin(a); return [35 * c, -27.5 + (10.5 + 3.4 * Math.cos(2 * a) - 1.5 * Math.cos(3 * a)) * s + 1.8 * Math.sin(2 * a)]; };
    const N = 220, wide = 4.1, edge = (a, w) => { const p = track(a), q = track(a + 0.01), dx = q[0] - p[0], dz = q[1] - p[1], l = Math.hypot(dx, dz); return [p[0] - dz / l * w, p[1] + dx / l * w]; };
    const strip = (w0, w1, y, col, surf, skip) => { const v = []; for (let i = 0; i < N; i++) { if (skip && skip(i)) continue; const a = i / N * PI * 2, b = (i + 1) / N * PI * 2, p = edge(a, w0), q = edge(a, w1), r = edge(b, w0), s = edge(b, w1); v.push(p[0], y, p[1], r[0], y, r[1], q[0], y, q[1], q[0], y, q[1], r[0], y, r[1], s[0], y, s[1]); } const m = new T.BufferGeometry(); m.setAttribute("position", new T.Float32BufferAttribute(v, 3)); m.computeVertexNormals(); if (m.attributes.normal.getY(0) < 0) { for (let i = 0; i < v.length; i += 9) for (let j = 0; j < 3; j++) { const t = v[i + 3 + j]; v[i + 3 + j] = v[i + 6 + j]; v[i + 6 + j] = t; } m.setAttribute("position", new T.Float32BufferAttribute(v, 3)); m.computeVertexNormals(); } k.use(surf).add(m, col); };
    strip(-wide - 1.4, wide + 1.4, 0.07, "#8a7356", "earth"); strip(-wide, wide, 0.12, "#37393d", "earth"); strip(-0.08, 0.08, 0.14, "#d9d6cc", "plain", i => i % 6 > 2); for (const s of [-1, 1]) { strip(s * (wide - 0.35), s * (wide - 0.22), 0.14, "#d9d6cc", "plain"); strip(s * wide, s * (wide + 0.8), 0.17, "#b5241a", "paint", i => i % 4 > 1); strip(s * wide, s * (wide + 0.8), 0.19, "#dcdad4", "paint", i => i % 4 < 2); }
    /* tyre marks, guard rail, chevrons, tyre wall, start gantry, crowd */
    for (const w of [-1.9, -1.1, 0.7, 1.5]) strip(w, w + 0.26, 0.135, "#1b1c1e", "plain", i => (i * 7 + Math.round(w * 9)) % 50 > 30);
    for (let i = 0; i < 74; i++) { const a = PI + 0.12 + i / 74 * (PI - 0.24), b = PI + 0.12 + (i + 1) / 74 * (PI - 0.24), p = edge(a, -wide - 2.3), q = edge(b, -wide - 2.3), r = edge(a, wide + 2.3), P = p[1] < r[1] ? p : r, Q = p[1] < r[1] ? q : edge(b, wide + 2.3); k.use("steel").box(0.12, 1, 0.16, "#7d868c", [P[0], 0.5, P[1]]); for (const y of [0.62, 0.86]) k.rod([P[0], y, P[1] + 0.1], [Q[0], y, Q[1] + 0.1], 0.1, "#b9c0c5", 6); if (i % 9 === 4) k.use("paint").box(1.7, 0.9, 0.08, "#b5241a", [P[0], 1.7, P[1]]).plate([[-0.5, 0.35], [-0.15, 0.35], [0.35, 0], [-0.15, -0.35], [-0.5, -0.35], [0, 0]], 0.1, "#f1efe8", [P[0], 1.7, P[1]]).use("steel").rod([P[0], 0, P[1]], [P[0], 1.3, P[1]], 0.05, "#7d868c"); }
    for (const [cx, n] of [[-43.6, 13], [43.8, 13]]) for (let i = 0; i < n; i++) for (let y = 0; y < 3; y++) k.use(y === 1 ? "plain" : "rubber").add(new T.TorusGeometry(0.36, 0.2, 8, 16), y === 1 ? (i % 2 ? "#d9d6cc" : "#b5241a") : "#17181a", [cx, 0.25 + y * 0.38, -34.5 + i * 1.05], [PI / 2, 0, 0]);
    const zz = track(PI * 1.5)[1]; for (const z of [zz - 5.6, zz + 5.6]) k.use("steel").box(0.4, 7, 0.4, "#2a2f34", [6, 3.4, z]); k.box(0.5, 1.7, 11.6, "#15181b", [6, 6.6, zz]); for (let i = 0; i < 14; i++) for (let y = 0; y < 2; y++) k.use("plain").box(0.06, 0.4, 0.82, (i + y) % 2 ? "#f1efe8" : "#111", [5.73, 6.2 + y * 0.4, zz - 5.3 + i * 0.82]);
    for (let r = 0; r < 4; r++) { k.use("concrete").box(34, 0.8 * (r + 1), 1.6, "#8f8d88", [-14, 0.4 * (r + 1), -47 - r * 1.6]); for (let i = 0; i < 30; i++) if (rnd() > 0.2) M.person(k, -30 + i * 1.12, 0.8 * (r + 1), -47 - r * 1.6, ["#a82019", "#c98f1a", "#2b5d8f", "#d9d6cd", "#2f7a55", "#33363a"][Math.floor(rnd(6))], { far: true, lite: small }); }
    for (let i = 0; i < 9; i++) M.lampPost(k, new Kit(), -38 + i * 9.5, 0, -46, 7.5);
    /* rock wall behind the circuit; corners that touch are partly blended, which softens the facets but keeps the edges */
    let same = null; const soften = c => { const n = c.attributes.normal.array, sum = new Float32Array(n.length); for (let j = 0; j < same.length; j++) for (let q = 0; q < 3; q++) sum[same[j] * 3 + q] += n[j * 3 + q]; for (let j = 0; j < same.length; j++) { const o = same[j] * 3, l = Math.hypot(sum[o], sum[o + 1], sum[o + 2]) || 1; for (let q = 0; q < 3; q++) n[j * 3 + q] = n[j * 3 + q] * 0.5 + sum[o + q] / l * 0.5; } };
    for (let i = 0; i < 34; i++) { const c = new T.IcosahedronGeometry(rnd(3, 5.4), small ? 4 : 8), p = c.attributes.position; if (!same) { const seen = new Map(); same = Array.from({ length: p.count }, (_, j) => { const id = [p.getX(j), p.getY(j), p.getZ(j)].map(v => Math.round(v * 500)).join(); if (!seen.has(id)) seen.set(id, j); return seen.get(id); }); } for (let j = 0; j < p.count; j++) { const x = p.getX(j), y = p.getY(j), z = p.getZ(j), q = vnoise(x * 0.34 + i * 9 + z * 0.21, y * 0.4 + z * 0.3)[0], n = q * 0.66 + 0.2 * vnoise(i * 3.7, y * 1.5)[0] + 0.2 * vnoise(x * 1.1 + z * 0.9 + i, y * 1.2)[0]; p.setXYZ(j, x * (0.6 + n * 0.8), y * (0.7 + n * 0.85), z * (0.6 + n * 0.8)); } c.computeVertexNormals(); soften(c); k.use("concrete").add(c, "#7f7468", [12 + (i % 17) * 3 + rnd(-1, 1), i > 16 ? 5.5 : 0.8, -50 - (i > 16 ? 4 : 0) + rnd(-1, 1)]); }
    k.mesh(g);
    const cars = [["car3", "#e0a10c", 0, -1.15, 0.3], ["car1", "#a8120d", -0.24, 1.25, 0.36], ["car2", "#1553a8", 1.2, 0.4, 0.3], ["car4", "#dfe3e4", 2.35, -0.9, 0.34], ["car5", "#d2500c", 3.4, 0.9, 0.32], ["car3", "#2f7f1c", 4.6, -0.4, 0.34]];
    cars.forEach(([name, paint, lead, off, drift], n) => {
      const car = models.make(name, { paint, then: m => moving.push(t => { for (const w of m.parts.wheel) w.rotation.z = -t * 41; }) }); g.add(car); car.scale.setScalar(1.12);
      const pos = t => { const a = t * 0.42 + lead + 0.05 * Math.sin(t * 0.9 + n * 2), p = edge(a, off), q = edge(a + 0.02, off), r = edge(a + 0.12, off), h = Math.atan2(-(q[1] - p[1]), q[0] - p[0]); let bend = Math.atan2(-(r[1] - q[1]), r[0] - q[0]) - h; bend = Math.atan2(Math.sin(bend), Math.cos(bend)); return [p, h, bend]; };
      moving.push(t => { const [p, h, b] = pos(t), slip = clamp(b * 5, -1, 1) * drift * 1.9; car.position.set(p[0], 0.14, p[1]); car.rotation.set(slip * 0.09, h + slip, 0.012 * Math.sin(t * 21 + n)); });
      if (n < (small ? 2 : 6)) trail(g, small ? 8 : 12, "#c9c4bc", 1.6, 3.8, t => { const [p, h, b] = pos(t), y = h + clamp(b * 5, -1, 1) * drift * 1.9; return [p[0] - Math.cos(y) * 2, 0.1, p[1] + Math.sin(y) * 2, clamp(Math.abs(b) * 7 - 0.25, 0.08, 0.9)]; });
    });
  }

  await pause();
  /* ---------- the police chase: a racer bursts past the train, the police car behind it hits the crates and rolls over ---------- */
  {
    const g = stopGroup(5), Z = -8.4, HIT = 2.2, X = 11, FLY = 1.42, HOP = 0.72, road = new Kit("earth"); let from = null, past = 99;
    const lay = x => { const z = laneZ(x); return Math.max(0.05, ...[-2.3, 0, 2.3].map(w => ground(STOPS[5] + x, g.position.z + z + w) - G + 0.07)); };
    const paint = (from, to, w0, w1, up, col, step = 3) => { const v = []; for (let x = from; x < to - 0.01; x += step) { const e = Math.min(to, x + step), a = laneZ(x), b = laneZ(e), h = lay(x) + up, k = lay(e) + up; v.push(x, h, a + w0, x, h, a + w1, e, k, b + w0, e, k, b + w0, x, h, a + w1, e, k, b + w1); } const m = new T.BufferGeometry(); m.setAttribute("position", new T.Float32BufferAttribute(v, 3)); m.computeVertexNormals(); road.add(m, col); };
    paint(...LANE, -2.3, 2.3, 0, "#37393d"); road.use("plain"); for (const w of [-2.2, 2.1]) paint(...LANE, w, w + 0.1, 0.02, "#d9d6cc"); for (let x = LANE[0] + 1; x < LANE[1] - 3; x += 5) paint(x, x + 2.2, -0.06, 0.06, 0.02, "#d9d6cc", 2.2);
    road.mesh(g);
    /* the crates and barriers it runs into: each flies off, turning a whole number of quarter turns so it lands flat */
    const crate = new Kit("wood"), block = new Kit("paint"), bits = [];
    crate.box(0.9, 0.9, 0.9, "#a9743a"); for (const s of [-1, 1]) for (const q of [-0.4, 0.4]) crate.box(0.94, 0.1, 0.94, "#7d5226", [0, q, 0]).box(0.1, 0.94, 0.94, "#7d5226", [q, 0, 0]);
    block.box(0.5, 0.8, 1.3, "#dcdad4").box(0.52, 0.82, 0.44, "#b5241a");
    [[crate, 0, 0.45, -0.95], [crate, 0, 0.45, 0.05], [crate, 0.1, 1.35, -0.5], [crate, 0.95, 0.45, -0.5], [crate, 1, 0.45, 0.6], [crate, 0.9, 1.35, 0.1], [block, 0.1, 0.4, 1.7], [block, 2.4, 0.4, -1.4], [block, 2.6, 0.4, 0.2], [block, 2.4, 0.4, 1.7]].forEach(([kit, x, y, z], i) => {
      const m = i && bits.find(b => b.kit === kit) ? bits.find(b => b.kit === kit).m.clone() : kit.mesh(g); g.add(m); const up = rnd(5, 9.5), end = kit === crate ? 0.45 : 0.4, fall = (up + Math.sqrt(up * up + 26 * (y - end))) / 13;
      bits.push({ kit, m, p: [X + 1.8 + x, y, Z + z], v: [rnd(2, 10), up, (clamp(z * 2.4, -3.4, 2.2) - z) / fall], end, fall, turn: [Math.round(rnd(-3, 3)), rnd(-2, 2), Math.round(rnd(-5, -1))], late: i > 6 ? 0.12 : 0.03 * (i % 3) });
    });
    const at = s => { /* where the police car is, s seconds after the crash: [x, height, roll, pitch, turn] */
      if (s < 0) return [X + s * 28, 0, 0, 0, 0];
      if (s < FLY) return [X + s * 7.4, 6.5 * s * (FLY - s), s / FLY * PI * 1.85, 0.42 * Math.sin(s / FLY * PI), -0.3 * s / FLY];
      const b = s - FLY, a = X + FLY * 7.4; if (b < HOP) return [a + b * 4, 6.5 * b * (HOP - b), PI * (1.85 + 1.15 * b / HOP), 0.12 * Math.sin(b / HOP * PI), -0.3 - 0.4 * b / HOP];
      const c = 1 - Math.exp(-(b - HOP) * 1.5); return [a + HOP * 4 + c * 2.4, 0, PI * 3 + 0.09 * Math.sin((b - HOP) * 9) * Math.exp(-(b - HOP) * 2.4), 0, -0.7 - 1.5 * c];
    };
    const police = new T.Group(), body = new T.Group(); police.rotation.order = "YZX"; police.add(body); g.add(police); body.position.y = -0.66;
    const model = models.make("car4", { paint: "#0c0e12", then: m => {
      moving.push(() => { const s = past; for (const w of m.parts.wheel) w.rotation.z = -(s < 0 ? s * 41 : 41 * (1 - Math.exp(-s * 0.7)) / 0.7); });
      /* white doors and roof */
      const w = lin("#eceff1"), v = new T.Vector3(); m.updateMatrixWorld(true); const back = new T.Matrix4().copy(m.matrixWorld).invert(), dark = lin("#0c0e12"), done = new Set();
      m.traverse(q => { const c = q.isMesh && q.geometry.attributes.color; if (!c || !c.array || done.has(q.geometry)) return; done.add(q.geometry); const P = q.geometry.attributes.position, A = c.array, d = [dark.r, dark.g, dark.b].map(n => Math.floor(n * 65535));
        for (let i = 0; i < c.count; i++) { if (Math.abs(A[i * 3] - d[0]) > 2 || Math.abs(A[i * 3 + 2] - d[2]) > 2) continue; v.fromBufferAttribute(P, i).applyMatrix4(q.matrixWorld).applyMatrix4(back); if (v.x > -0.95 && v.x < 0.8) { A[i * 3] = w.r * 65535; A[i * 3 + 1] = w.g * 65535; A[i * 3 + 2] = w.b * 65535; } } });
    } }); model.scale.setScalar(1.12); body.add(model);
    const bar = new Kit("plain"); bar.box(0.34, 0.07, 1.25, "#15181b", [-0.15, 1.4, 0]).mesh(body);
    const lamps = [["#ff1208", 0.36, 0xff2a18], ["#0a3cff", -0.36, 0x2a5cff]].map(([c, z, light]) => { const k = new Kit("lamp"), s = new T.Sprite(new T.SpriteMaterial({ map: soft, color: new T.Color(light).multiplyScalar(0.55), blending: T.AdditiveBlending, transparent: true, depthWrite: false })); const m = k.box(0.3, 0.14, 0.5, c, [-0.15, 1.5, z]).mesh(body); s.position.set(-0.15, 1.55, z); s.scale.setScalar(3.4); body.add(s); return [m, s]; });
    const racer = models.make("car1", { paint: "#a8120d", then: m => moving.push(t => { for (const w of m.parts.wheel) w.rotation.z = -t * 45; }) }); racer.scale.setScalar(1.12); g.add(racer);
    const hot = new T.SpriteMaterial({ map: soft, color: new T.Color(5, 2, 0.45), blending: T.AdditiveBlending, transparent: true, depthWrite: false }), sparks = [];
    for (let i = 0; i < (small ? 18 : 48); i++) { const s = new T.Sprite(hot), hop = i % 3 === 0; g.add(s); sparks.push([s, hop ? FLY - 0.03 : FLY + HOP + rnd(0, 1) * rnd(0, 1.3), rnd(-3, 7), rnd(2, 6.5), rnd(-4.5, 4.5), rnd(0.5, 1.1), rnd(0.4, 0.85)]); }
    trail(g, small ? 6 : 12, "#b9b4ad", 1.4, 4.4, () => { const [x] = at(past); return [x - 0.5, 0.4, laneZ(x), past < 0 || past > 5 ? 0 : past < FLY + HOP ? 0.5 : 0.8 * Math.exp(-(past - FLY - HOP) * 0.6)]; });
    moving.push(time => {
      const key = KEYS.findIndex(k => k.stop === 5 && k.side); if (ride < key - 0.9 || ride > key + 1.5) from = null; else if (from === null && ride > key - 0.42) from = time; /* starts as the train pulls in */
      const s = past = from === null ? -HIT : time - from - HIT, on = from !== null, [x, y, roll, pitch, turn] = at(s);
      police.visible = racer.visible = on; police.position.set(x, 0.08 + y + Math.abs(Math.cos(roll)) * 0.66 + Math.abs(Math.sin(roll)) * 0.98, laneZ(x) - 0.3 + (s > 0 ? Math.min(s, 2.4) * 0.3 : 0)); police.rotation.set(roll, turn, pitch);
      const rx = X + 9.5 + s * 29, bend = Math.atan(laneZ(rx + 1) - laneZ(rx)); racer.position.set(rx, lay(rx) + 0.03, laneZ(rx) + (s < -0.75 ? 0 : 2.1 * smooth(-0.75, -0.45, s) * (1 - smooth(-0.1, 0.5, s)))); racer.rotation.y = -bend + (s > -0.75 && s < 0.5 ? -0.16 * Math.sin((s + 0.75) / 1.25 * PI * 2) : 0); if (s > 3) racer.visible = false;
      const n = Math.floor(time * 7) % 2; lamps.forEach(([m, q], i) => { m.visible = q.visible = on && i === n; });
      for (const b of bits) { const f = clamp(s - b.late, 0, b.fall), e = f / b.fall, h = b.p[1] + b.v[1] * f - 6.5 * f * f; b.m.position.set(b.p[0] + b.v[0] * f, 0.08 + Math.max(h, b.end), b.p[2] + b.v[2] * f + (laneZ(b.p[0] + b.v[0] * f) - Z) * e); b.m.rotation.set(b.turn[0] * PI / 2 * e, b.turn[1] * e, b.turn[2] * PI / 2 * e); }
      for (const [q, born, vx, vy, vz, life, size] of sparks) { const a = s - born; q.visible = a > 0 && a < life; if (q.visible) { const [bx] = at(born); q.position.set(bx + vx * a, 0.15 + Math.max(0, vy * a - 6.5 * a * a), laneZ(bx) + vz * a); q.scale.setScalar(size * (1.15 - a / life)); } }
    });
  }

  await pause();
  /* ---------- monster truck arena ---------- */
  {
    const g = stopGroup(6), k = new Kit("earth"), w = new Kit("gloss");
    const ramp = () => { const s = new T.Shape(); s.moveTo(0, 0); s.quadraticCurveTo(8, 0.4, 13, 5.4); s.lineTo(13.6, 5.2); s.lineTo(15.5, 0); const e = new T.ExtrudeGeometry(s, { depth: 6.4, bevelSize: 0.4, bevelThickness: 0.4, bevelSegments: 3, curveSegments: 20 }); e.translate(-13, 0, -3.2); return e; };
    k.add(ramp(), "#7a4726", [-11, 0, -17]).add(ramp(), "#7a4726", [11, 0, -17], [0, PI, 0]); ["#2b5d8f", "#c98f1a", "#d9d6cd", "#2f7a55", "#a82019", "#54407a"].forEach((c, i) => { const w = models.make("car" + (1 + i % 5), { paint: c }); w.position.set(-6.6 + i * 2.65, -0.12, -17); w.rotation.set(0.03 * (i % 3 - 1), PI / 2 + 0.06 * (i % 2), 0); w.scale.set(1.12, 0.9, 1.12); g.add(w); });
    for (let r = 0; r < 7; r++) { k.use("concrete").box(76, 1.1 * (r + 1), 1.8, r % 2 ? "#9a9892" : "#87857f", [0, 0.55 * (r + 1), -32 - r * 1.8]); for (let i = 0; i < 84; i++) if (rnd() > 0.12) M.person(k, -37 + i * 0.89 + rnd(-0.16, 0.16), 1.1 * (r + 1) - rnd(0.16), -32 - r * 1.8 + rnd(-0.45, 0.45), ["#a82019", "#c98f1a", "#2b5d8f", "#d9d6cd", "#2f7a55", "#33363a"][Math.floor(rnd(6))], { far: true, lite: small }); }
    k.use("concrete").box(78, 1.5, 0.4, "#b5b2aa", [0, 0.6, -30.4]); for (let i = 0; i < 13; i++) k.use("paint").box(5.6, 1, 0.06, ["#a5160f", "#1b2a3d", "#c98f1a"][i % 3], [-36 + i * 6, 0.75, -30.15]);
    for (const x of [-40, 40]) { for (const m of [-0.5, 0.5]) for (const q of [-0.5, 0.5]) k.use("steel").rod([x + m * 1.8, 0, -38 + q * 1.8], [x + m * 0.8, 24, -38 + q * 0.8], 0.11, "#6d767c"); for (let i = 0; i < 9; i++) for (const q of [-1, 1]) k.rod([x - 0.8 * q, i * 2.6, -37.2], [x + 0.75 * q, i * 2.6 + 2.6, -37.4], 0.05, "#6d767c", 5); k.box(8, 5, 0.5, "#23282c", [x, 25, -38]); for (let i = 0; i < 12; i++) { const p = [x - 2.85 + (i % 4) * 1.9, 23.5 + 1.5 * Math.floor(i / 4), -37.6]; k.use("chrome").cyl(0.66, 0.5, 0.3, "#c9ced2", p, [PI / 2, 0, 0], 20); w.cyl(0.55, 0.55, 0.1, "#fff", [p[0], p[1], p[2] + 0.16], [PI / 2, 0, 0], 20); } }
    for (let i = 0; i < 26; i++) for (let y = 0; y < 2; y++) k.use(y ? "plain" : "rubber").add(new T.TorusGeometry(0.62, 0.3, 9, 18), y ? (i % 2 ? "#a5160f" : "#d9d6cd") : "#17181a", [-32 + i * 2.55, 0.25 + y * 0.52, -9.5], [PI / 2, 0, 0]);
    const still = models.make("monster", { map: { "monster-truck-white": "monster-green" } }); still.position.set(25, 0, -13.5); still.rotation.y = -2.75; still.scale.setScalar(1.3); g.add(still); k.mesh(g); w.mesh(g, night); 
    const jump = t => { const c = (t * 0.2) % 1.25, x = -46 + 92 * Math.min(c, 1), up = q => 5.4 * clamp((q + 24) / 13, 0, 1) ** 2; if (Math.abs(x) < 11) { const q = x / 11; return [x, 5.4 + 5.5 * (1 - q * q), -0.5 * q]; } return [x, up(-Math.abs(x)), -Math.sign(x) * 0.62 * clamp((24 - Math.abs(x)) / 13, 0, 1)]; };
    for (const [paint, lag] of [["monster-orange", 0], ["monster-blue", 3.1]]) { const tr = models.make("monster", { map: { "monster-truck-white": paint }, then: m => moving.push(t => { for (const w of m.parts.wheel) w.rotation.z = -t * 9; }) }); g.add(tr); tr.scale.setScalar(1.35); moving.push(t => { const p = jump(t + lag); tr.position.set(p[0], p[1], -17); tr.rotation.z = p[2]; }); }
    trail(g, small ? 8 : 16, "#9a6a42", 2, 6, t => { const p = jump(t); return [p[0] - 3, p[1], -17, Math.abs(p[0]) > 11 && Math.abs(p[0]) < 45.5 ? 0.55 : 0]; });
  }

  await pause();
  /* ---------- the city ---------- */
  {
    station(CITY - 6, 92, "ALL GAMES"); const streets = group(scene), k = new Kit("facade"), w = new Kit("gloss");
    const blocks = new T.MeshStandardMaterial({ map: models.map("buildings-00"), roughness: 0.55, metalness: 0.1, envMapIntensity: 0.8 }); blocks.customProgramCacheKey = () => "blocks";
    blocks.onBeforeCompile = s => { /* windows light up at night, a few at a time */
      s.uniforms.uNight = gfx.U.uNight; s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vW;").replace("#include <begin_vertex>", "#include <begin_vertex>\n#ifdef USE_INSTANCING\nvW=(modelMatrix*instanceMatrix*vec4(position,1.)).xyz;\n#else\nvW=(modelMatrix*vec4(position,1.)).xyz;\n#endif");
      s.fragmentShader = s.fragmentShader.replace("#include <common>", "#include <common>\nvarying vec3 vW;uniform float uNight;float hc(vec3 p){return fract(sin(dot(p,vec3(12.99,78.23,37.72)))*43758.55);}").replace("#include <emissivemap_fragment>", `#include <emissivemap_fragment>
        vec3 dc=diffuseColor.rgb;float gw=max(smoothstep(1.25,1.7,dc.b/(dc.r+.01)),smoothstep(.05,.02,dot(dc,vec3(.33))));vec3 ce=floor(vec3(vW.x*.42,vW.y*.36,vW.z*.42));float on=step(.62,hc(ce)*.7+hc(vec3(ce.y,floor(vW.x*.05),floor(vW.z*.05)))*.3);
        totalEmissiveRadiance+=mix(vec3(1.,.6,.26),vec3(.7,.85,1.),step(.8,hc(ce+7.)))*gw*on*uNight*(.5+1.3*hc(ce+3.))*step(1.,vW.y);`); };
    const plots = [[], [], [], [], [], [], []]; for (let row = 0; row < 4; row++) for (let i = 0; i < 11; i++) { const x = CITY - 105 + i * 25 + (row % 2) * 11 + rnd(-2, 2), z = railZ(x) - 36 - row * 29 + rnd(-2, 2); plots[row ? Math.floor(rnd(7)) : [0, 1, 4, 1, 0, 4][i % 6]].push([x, -0.6, z, Math.floor(rnd(4)) * PI / 2, rnd(0.82, 0.98) + row * 0.09]); }
    plots.forEach((l, i) => models.crowd(scene, "city" + (i + 1), l, { material: blocks }));
    k.use("earth").box(250, 0.1, 7, "#36383c", [CITY + 10, -0.42, railZ(CITY) - 18.6]); for (let i = 0; i < 16; i++) { const x = CITY - 74 + i * 10; M.lampPost(k, w, x, -0.5, railZ(x) - 23, 6); if (i % 2) { const c = models.make("car" + (1 + i % 5), { paint: ["#8f1a14", "#d9dbda", "#1f3f63", "#d8a013"][(i >> 1) % 4] }); c.position.set(x + 3, -0.37, railZ(CITY) - 17.4); streets.add(c); } } k.mesh(scene); w.mesh(scene, night);
  }

  await pause();
  /* ---------- plants ---------- */
  {
    const leafTex = pine => { const c = document.createElement("canvas"); c.width = c.height = 256; const q = c.getContext("2d"); q.fillStyle = "#6b5038"; q.fillRect(0, 236, 20, 20); q.lineCap = "round";
      if (pine) { q.strokeStyle = "#4a3826"; q.lineWidth = 5; q.beginPath(); q.moveTo(28, 128); q.lineTo(236, 128); q.stroke(); for (let i = 0; i < 520; i++) { const x = rnd(34, 240), m = i % 2 ? 1 : -1, l = (1 - Math.abs(x - 80) / 190) * rnd(50, 100); q.strokeStyle = `hsl(${rnd(88, 118)},${rnd(26, 42)}%,${rnd(20, 42)}%)`; q.lineWidth = rnd(3, 6); q.beginPath(); q.moveTo(x, 128 + rnd(-5, 5)); q.lineTo(x + l * 0.5, 128 + m * l); q.stroke(); } }
      else for (let i = 0; i < 230; i++) { const a = rnd(6.28), d = Math.sqrt(rnd()) * 92; q.save(); q.translate(140 + Math.cos(a) * d, 120 + Math.sin(a) * d); q.rotate(rnd(6.28)); q.fillStyle = `hsl(${rnd(72, 104)},${rnd(34, 52)}%,${rnd(24, 48)}%)`; q.beginPath(); q.ellipse(0, 0, rnd(9, 16), rnd(5, 8), 0, 0, 7); q.fill(); q.restore(); }
      const t = new T.CanvasTexture(c); t.encoding = T.sRGBEncoding; t.anisotropy = 4; return t; };
    const grassTex = (() => { const c = document.createElement("canvas"); c.width = 256; c.height = 128; const q = c.getContext("2d"); for (let i = 0; i < 90; i++) { const x = rnd(20, 236), l = rnd(40, 118); q.strokeStyle = `hsl(${rnd(62, 96)},${rnd(34, 50)}%,${rnd(24, 46)}%)`; q.lineWidth = rnd(3, 6); q.beginPath(); q.moveTo(x, 128); q.quadraticCurveTo(x + rnd(-8, 8), 128 - l * 0.6, x + rnd(-26, 26), 128 - l); q.stroke(); } const t = new T.CanvasTexture(c); t.encoding = T.sRGBEncoding; return t; })();
    const cards = () => ({ P: [], N: [], U: [], C: [], quad(a, b, c, d, n, shade, uv = [0.09, 0.09, 1, 1]) { for (const [p, u, v] of [[a, 0, 0], [b, 1, 0], [c, 1, 1], [a, 0, 0], [c, 1, 1], [d, 0, 1]]) { this.P.push(...p); this.N.push(...n(p)); this.U.push(uv[0] + (uv[2] - uv[0]) * u, uv[1] + (uv[3] - uv[1]) * v); const s = shade(p); this.C.push(s, s, s); } },
      trunk(r0, r1, h) { const S = 7; for (let i = 0; i < S; i++) { const a = i / S * 2 * PI, b = (i + 1) / S * 2 * PI; this.quad([Math.cos(b) * r0, -0.5, Math.sin(b) * r0], [Math.cos(a) * r0, -0.5, Math.sin(a) * r0], [Math.cos(a) * r1, h, Math.sin(a) * r1], [Math.cos(b) * r1, h, Math.sin(b) * r1], p => { const l = Math.hypot(p[0], p[2]) || 1; return [p[0] / l, 0, p[2] / l]; }, () => 0.8, [0.02, 0.02, 0.05, 0.05]); } },
      geo() { const g = new T.BufferGeometry(); g.setAttribute("position", new T.Float32BufferAttribute(this.P, 3)); g.setAttribute("normal", new T.Float32BufferAttribute(this.N, 3)); g.setAttribute("uv", new T.Float32BufferAttribute(this.U, 2)); g.setAttribute("color", new T.Float32BufferAttribute(this.C, 3)); return g; } });
    const pine = cards(); pine.trunk(0.24, 0.04, 8); const tiers = small ? 7 : 10; for (let i = 0; i < tiers; i++) { const f = i / tiers, y = 1.1 + f * 7, R = 2.3 * (1 - f) ** 0.85 + 0.35, n = small ? 5 : 7; for (let j = 0; j < n; j++) { const a = (j + i * 0.5 + rnd(-0.15, 0.15)) / n * 2 * PI, c = Math.cos(a), s = Math.sin(a), w = R * 0.52, dr = 0.32 * R + rnd(-0.1, 0.2), up = 0.35; pine.quad([s * w * 0.6, y + up, -c * w * 0.6], [c * R + s * w, y - dr, s * R - c * w], [c * R - s * w, y - dr, s * R + c * w], [-s * w * 0.6, y + up, c * w * 0.6], p => { const l = Math.hypot(p[0], p[2]) + 0.6; return [p[0] / l * 0.75, 0.62, p[2] / l * 0.75]; }, p => 0.42 + 0.62 * Math.min(1, Math.hypot(p[0], p[2]) / R)); } }
    const blob = (k, cs, n, sz) => { for (let i = 0; i < n; i++) { const [cx, cy, cz, r] = cs[i % cs.length], a = rnd(6.28), v = rnd(-0.75, 1), h = Math.sqrt(1 - Math.min(1, v * v)), d = r * rnd(0.6, 1), o = [cx + Math.cos(a) * h * d, cy + v * d * 0.85, cz + Math.sin(a) * h * d], e = new T.Euler(rnd(-1, 1), rnd(6.28), rnd(-0.6, 0.6)), q = (x, y) => new T.Vector3(x * sz, y * sz, 0).applyEuler(e).add(new T.Vector3(...o)).toArray(); k.quad(q(-1, -1), q(1, -1), q(1, 1), q(-1, 1), p => { const u = [p[0] - cs[0][0], p[1] - cs[0][1] + 0.4, p[2] - cs[0][2]], l = Math.hypot(...u) || 1; return u.map(t => t / l); }, () => 0.45 + 0.6 * clamp((d / r - 0.5) * 1.6 + v * 0.25, 0, 1)); } };
    const oak = cards(); oak.trunk(0.3, 0.14, 3.4); blob(oak, [[0, 4.3, 0, 2.1], [1.3, 3.9, 0.4, 1.4], [-1.2, 3.7, -0.5, 1.5], [0.2, 5.4, -0.3, 1.3], [-0.2, 3.7, 1.3, 1.3]], small ? 60 : 105, 0.72);
    const bush = cards(); blob(bush, [[0, 0.35, 0, 0.75], [0.6, 0.25, 0.2, 0.5]], 20, 0.42); const tuft = cards(); for (let i = 0; i < 3; i++) { const a = i * 1.05, c = Math.cos(a) * 0.5, s = Math.sin(a) * 0.5; tuft.quad([-c, 0, -s], [c, 0, s], [c, 0.55, s], [-c, 0.55, -s], () => [0, 1, 0], p => 0.45 + p[1] * 1.1, [0, 0, 1, 1]); }
    const tp = leafTex(true), to = leafTex(false), LO = -140, HI = 1155;
    const scatter = (c, map, n, ok, s0, s1, x0, x1, z0, z1, shadow = true, reach = 0) => {
      const items = []; let k = 0;
      for (let tr = 0; k < n && tr < n * 16; tr++) { const x = rnd(x0, x1), off = rnd(z0, z1), z = railZ(x) + off, y = ground(x, z); if (y < -9.5 || y > 62 || !ok(x, off, y)) continue; const sl = Math.abs(ground(x + 2, z) - ground(x - 2, z)) + Math.abs(ground(x, z + 2) - ground(x, z - 2)); if (sl > 4.4) continue;
        o3.position.set(x, y - 0.12, z); o3.rotation.set(0, rnd(6.28), 0); const s = rnd(s0, s1); o3.scale.set(s, s * rnd(0.85, 1.2), s); o3.updateMatrix(); k++; items.push({ x, y, z, m: o3.matrix.clone(), c: new T.Color(rnd(0.75, 1.15), rnd(0.8, 1.1), rnd(0.6, 1)) }); }
      sections(c.geo(), gfx.foliage(map), items, shadow, shadow && new T.MeshDepthMaterial({ depthPacking: T.RGBADepthPacking, map, alphaTest: 0.38, side: T.DoubleSide }), reach);
    };
    const free = (x, off) => !onLane(x, off) && (off < -9 - 66 * smooth(0.25, 0.6, flatland(x)) - 95 * smooth(0.2, 0.5, bell(x, 705, 105)) || off > 64) && Math.abs(x - 495) > 40 - Math.min(0, off + 130);
    const grove = (x, off) => vnoise(x / 34, off / 34)[0];
    scatter(pine, tp, small ? 700 : 1700, (x, off, y) => free(x, off) && grove(x, off) > 0.4 && (y > 5 || x < 330), 0.9, 1.9, LO, HI, -300, 90); scatter(oak, to, small ? 200 : 520, (x, off, y) => free(x, off) && y < 14 && grove(x + 90, off) > 0.42, 0.8, 1.6, LO, HI, -150, 90);
    const verge = (x, off) => !onLane(x, off) && Math.abs(off) > 4 && Math.abs(x - 495) > 50 && !(x > 116 && x < 264 && Math.abs(off) < 6) && !(off < 0 && off > -14 && x > -20 && x < 62) && !(off < -4 && flatland(x) > 0.5);
    scatter(bush, to, small ? 200 : 620, (x, off) => verge(x, off) && Math.abs(x - 345) > 38 && Math.abs(x - 1070) > 40, 0.6, 1.3, LO, HI, -16, 24, !small, 170); scatter(tuft, grassTex, small ? 2600 : 9000, (x, off, y) => verge(x, off) && Math.abs(x - 345) > 34 && Math.abs(x - 1070) > 38 && y > -5, 0.6, 1.4, LO, HI, -15, 26, false, 120);
  }

  await pause();
  /* ---------- light: the sun crosses the sky as the train travels ---------- */
  const sun = new T.DirectionalLight(0xffffff, 1); sun.castShadow = true; sun.shadow.mapSize.setScalar(phone ? 1280 : 2048); Object.assign(sun.shadow.camera, { left: -66, right: 66, top: 58, bottom: -58, near: 5, far: 300 }); sun.shadow.bias = -0.0005; sun.shadow.normalBias = 0.06; scene.add(sun, sun.target);
  const beam = new T.SpotLight(0xffd9a0, 0, 90, 0.4, 0.7, 1), flood = new T.PointLight(0xfff0d0, 0, 90, 1.4); flood.position.set(STOPS[6], 22, railZ(STOPS[6]) - 14); if (!small) scene.add(beam, beam.target, flood);
  /* sun direction, sunlight, sky glow, cloud cover, exposure, saturation, contrast, shadow tint, highlight tint, night */
  const DAY = [
    [[-0.5, 0.42, 0.62], 2.5, 1, 0.5, 0.92, 1.1, 0.28, [-0.1, 0.1, 0.5], [0.35, 0.15, -0.2], 0], [[-0.45, 0.62, 0.55], 2.7, 1, 0.52, 0.9, 1.12, 0.28, [-0.1, 0.1, 0.4], [0.2, 0.1, -0.1], 0],
    [[-0.25, 0.7, 0.5], 2.7, 1, 0.46, 0.88, 1.1, 0.3, [0, 0.05, 0.3], [0.3, 0.15, -0.2], 0], [[0.2, 0.55, 0.6], 2.7, 1, 0.4, 0.86, 1.08, 0.3, [0, 0.05, 0.25], [0.45, 0.2, -0.35], 0],
    [[0.55, 0.4, 0.5], 2.6, 1.05, 0.55, 0.92, 1.1, 0.3, [-0.1, 0.05, 0.4], [0.4, 0.2, -0.25], 0], [[0.8, 0.2, 0.3], 2.8, 1.35, 0.5, 0.95, 1.16, 0.34, [-0.1, 0.05, 0.5], [0.7, 0.25, -0.5], 0],
    [[0.8, 0.085, -0.5], 2.3, 1.45, 0.5, 1.15, 1.22, 0.36, [0.1, -0.05, 0.8], [0.9, 0.2, -0.4], 0.12], [[0.4, 0.02, -0.85], 0.55, 1, 0.42, 1.55, 1.08, 0.24, [-0.1, 0.05, 0.9], [0.5, 0.2, -0.2], 1]
  ];

  /* ---------- camera marks, measured from each stop ---------- */
  const N = 6, KEYS = [{ s: 0, x: 0, at: [21, 2.4, 15], look: [-1, 6, -2], side: 0 }];
  const INTRO = [[[4, 1.9, 13.5], [-27, 2.9, 0]], [[-3.5, 1.5, -4.6], [-8.5, 4.4, -18]], [[2, 1.7, 5], [5.5, 4.4, -16]], [[25, 2.1, -8.6], [-13, 5.4, -33]], [[-17, 1.35, -8.6], [-31, 1.3, -25]], [[8, 1.7, -3.6], [23, 4.4, -16]]];
  const WIDE = [[[16, 2.5, 56], [-12, 1.5, 0], -1], [[12, 13.5, 42], [-3, 8.6, -14], 1], [[-6, 13, 38], [3, 5.6, -14], -1], [[14, 9.5, 31], [-7, 6.6, -40], 1], [[19, 8.6, 21], [16.5, 1.9, -12], -1], [[8, 11.5, 42], [-2, 7.6, -16], 1]];
  for (let i = 0; i < N; i++) { KEYS.push({ s: i + 0.9, x: -34, at: INTRO[i][0], look: INTRO[i][1], side: 0, stop: i + 1, title: 1 }); if (i === 3) KEYS.push({ s: 3.95, x: -20, at: [-60, 84, 30], look: [0, 74, -60], side: 0, stop: 4, fly: 1 }); KEYS.push({ s: i + 1, x: 0, at: WIDE[i][0], look: WIDE[i][1], side: WIDE[i][2], stop: i + 1 }); }
  KEYS.push({ s: 7, x: 0, at: [30, 5, 34], look: [0, 15.2, -14], side: 0, stop: 7 });
  KEYS.find(k => k.stop === 5 && k.side).tall = 5; /* upright screens are narrow: look further ahead, to where the police car ends up */
  /* store positions relative to the engine */
  for (const k of KEYS) { const c = STOPS[k.stop || 0], tx = c + k.x, dz = railZ(c) - railZ(tx); k.tx = tx; k.p = [k.at[0] - k.x, k.at[1], k.at[2] + dz]; k.l = [k.look[0] - k.x, k.look[1], k.look[2] + dz]; }

  /* skip whole stops that are far behind or ahead */
  scene.traverse(o => { const t = o.material && o.material.map; if (t && t.isCanvasTexture) t.onUpdate = () => { const c = t.image; t.image = { width: c.width, height: c.height }; }; });
  const areas = []; owner = null; scene.children.forEach(o => { if (train.includes(o) || o.userData.always || !o.isGroup) return; const b = new T.Box3().setFromObject(o); if (!b.isEmpty() && b.max.x - b.min.x < 420) areas.push([o, b.min.x, b.max.x]); });
  const P = new T.Vector3(), L = new T.Vector3(), dir = new T.Vector3(); let W = 1, H = 1, lastX = null, lastEnv = -9, quality = 1, tick = 0; const world = { small, speed: 0, marks: KEYS.map(k => k.stop || 0), ready: Promise.all(ready) };
  world.first = () => models.first(); world.progress = () => models.progress();
  /* Get everything ready behind the opening screen. The browser builds all the graphics programs side by side; wait until they are done. */
  world.compile = async () => {
    const stand = new T.Texture(); stand.mapping = T.CubeUVReflectionMapping; stand.format = T.RGBEFormat; stand.encoding = T.RGBEEncoding; scene.environment = stand; /* stands in for the sky light, which needs a finished program itself */
    renderer.compile(scene, camera);
    /* the shadow programs too, which would otherwise hold up the first picture */
    const plain = [0, 1].map(() => new T.MeshDepthMaterial({ depthPacking: T.RGBADepthPacking, side: T.BackSide })), was = [];
    scene.traverse(o => { if (o.isMesh && o.castShadow && !Array.isArray(o.material)) { was.push([o, o.material]); o.material = o.customDepthMaterial || plain[o.isInstancedMesh ? 1 : 0]; } });
    try { renderer.compile(scene, camera); } finally { for (const [o, m] of was) o.material = m; scene.environment = null; }
    const gl = renderer.getContext(), par = gl.getExtension("KHR_parallel_shader_compile"); if (!par) return;
    while (renderer.info.programs.some(p => p.program && !gl.getProgramParameter(p.program, par.COMPLETION_STATUS_KHR))) await new Promise(r => setTimeout(r, 30));
  };
  /* later pictures are sent to the graphics card one at a time, as they arrive */
  models.arrived(t => { try { renderer.initTexture(t); } catch (e) { /* sent when first drawn */ } });
  world.stop = () => { renderer.dispose(); if (renderer.extensions.has("WEBGL_lose_context")) renderer.forceContextLoss(); };
  world.setQuality = q => { quality = q; world.resize(); };
  world.resize = () => { W = innerWidth; H = innerHeight; let pr = Math.min(devicePixelRatio || 1, phone ? 1.75 : 1.5, Math.sqrt((phone ? 1.3e6 : small ? 1.7e6 : 3e6) / (W * H))); pr = Math.max(pr * quality, Math.min(pr, 0.68)); /* very large screens are drawn a little softer */ renderer.setPixelRatio(pr); renderer.setSize(W, H, false); camera.aspect = W / H; gfx.resize(W * pr, H * pr); };
  world.render = (u, time, dt) => {
    u = clamp(u, 0, KEYS.length - 1); const i = Math.min(Math.floor(u), KEYS.length - 2), f = u - i, a = KEYS[i], b = KEYS[i + 1], x = lerp(a.tx, b.tx, f), z = railZ(x), long = b.tx - a.tx > 60;
    const moved = lastX === null ? 0 : x - lastX; lastX = x; world.speed = lerp(world.speed, dt > 0 ? Math.abs(moved) / dt : 0, 0.12);
    for (const [o, p, q] of areas) { const near = q > x - 210 && p < x + 250; if (near !== !!o.parent) near ? scene.add(o) : scene.remove(o); } /* stops out of range are taken out of the scene altogether */ for (const [m, c, r] of reachable) m.visible = Math.abs(c - camera.position.x) < r;
    let px = x; train.forEach((g, n) => { place(g, px); px -= n ? GAP : 22.7; }); for (const w of wheels) w.rotation.z -= moved / 0.52; ride = u; for (const m of moving) if (!m.owner || m.owner.parent) m(time);

    const arc = Math.sin(f * PI) * (long ? 1 : 0.25), mix = (p, q, k) => lerp(p[k], q[k], f);
    P.set(x + mix(a.p, b.p, 0), mix(a.p, b.p, 1) + arc * 7, z + mix(a.p, b.p, 2) + arc * (long ? 20 : 4)); L.set(x + mix(a.l, b.l, 0) * (1 - 0.35 * arc), mix(a.l, b.l, 1), z + mix(a.l, b.l, 2) * (1 - 0.5 * arc));
    if (H > W * 1.05) { const e = lerp(a.tall || 0, b.tall || 0, f); L.x += e; P.x += e * 0.6; }
    /* the flying shot follows the plane round the airport */
    const fly = smooth(0.12, 0.95, lerp(a.fly || 0, b.fly || 0, f)); if (fly) { const q = hero(time); P.lerp(q.eye, fly); L.lerp(q.look, fly); }
    P.y = Math.max(P.y, ground(P.x, P.z) + 1.4) + Math.sin(time * 0.5) * 0.06 + Math.sin(time * 31) * Math.min(0.03, world.speed * 0.0004); P.x += Math.sin(time * 0.23) * 0.35;
    camera.position.copy(P); camera.lookAt(L); camera.fov = H > W * 1.05 ? 56 : lerp(36, 44, smooth(1.7, 1.1, W / H));
    const wide = smooth(760, 1000, W), last = KEYS.length - 1, info = Math.abs(lerp(a.side, b.side, f)) * (Math.sign(a.side) === Math.sign(b.side) || !a.side || !b.side ? 1 : 0); const title = lerp(a.title || 0, b.title || 0, f) * smooth(last, last - 1, u) * (i ? 1 : f); camera.setViewOffset(W, H, (lerp(a.side, b.side, f) * 0.17 - title * 0.1) * W * wide, (0.17 * (1 - wide) * info * smooth(last, last - 0.4, u) + title * 0.12) * H, W, H);

    const s = lerp(a.s, b.s, f), d0 = DAY[Math.min(6, Math.floor(s))], d1 = DAY[Math.min(7, Math.floor(s) + 1)], q = Math.min(1, s - Math.min(6, Math.floor(s))), num = k => lerp(d0[k], d1[k], q), vec = k => d0[k].map((v, n) => lerp(v, d1[k][n], q)), U = gfx.U;
    dir.set(...vec(0)).normalize(); const nt = num(9), moon = nt > 0.55; U.uSun.value.copy(dir); U.uNight.value = nt; U.uTime.value = time; U.uGlow.value = num(2); U.uCover.value = num(3);
    const c = moon ? [0.62, 0.76, 1] : gfx.sunColour(dir); U.uLight.value.set(...c); sun.color.setRGB(...c); sun.intensity = num(1) * (nt > 0.12 ? smooth(0, 0.35, Math.abs(nt - 0.55)) : 1);
    const l = moon ? [-0.45, 0.62, 0.55] : dir.toArray(), far = 120, y = Math.max(l[1], 0.16); sun.target.position.set(x + (b.stop && !long ? 4 : 0), 0, z - 9); sun.position.set(sun.target.position.x + l[0] * far, y * far, sun.target.position.z + l[2] * far);
    const fogA = gfx.atmosphereJS([0, 0.03, -1], dir.toArray(), num(2), nt), fogB = gfx.atmosphereJS([dir.x, 0.03, dir.z], dir.toArray(), num(2), nt); U.uFogA.value.set(...fogA); U.uFogB.value.set(...fogB);
    if (Math.abs(s - lastEnv) > (small ? 0.45 : 0.12)) { lastEnv = s; gfx.relight(scene); }
    night.emissiveIntensity = nt * nt * 5 + (nt > 0.05 ? 0.8 : 0); { /* the lamps shine forward, so the glow fades as the camera moves to the side */ const e = train[0], r = e.rotation.y, nx = e.position.x + Math.cos(r) * 9, nz = e.position.z - Math.sin(r) * 9, vx = camera.position.x - nx, vz = camera.position.z - nz, face = smooth(0.12, 0.7, (vx * Math.cos(r) - vz * Math.sin(r)) / (Math.hypot(vx, vz, camera.position.y - 2.2) || 1)); for (const g of glow) { g.scale.setScalar(lerp(0.42, 0.85, nt)); g.material.opacity = face * lerp(0.7, 1, nt); g.visible = face > 0.01; } } flood.intensity = 1.6 * bell(s, 6, 0.4);
    const e = train[0]; beam.position.set(x + 10.4, 2.2, e.position.z); beam.target.position.set(x + 40, 0, railZ(x + 40)); beam.intensity = nt * 7;
    U.uShift.value = moved; U.uTrain.value.set(x - TAIL, x + 10.2); renderer.shadowMap.needsUpdate = tick++ % (small && quality < 0.8 ? 3 : 2) === 0;
    gfx.render(scene, camera, { blur: dt > 0 ? clamp(0.55 * (1 / 60) / dt, 0.2, 1.2) * 0.9 : 0, exposure: num(4), saturation: num(5), contrast: num(6), low: vec(7), high: vec(8) });
  };
  world.resize();
  return world;
};
