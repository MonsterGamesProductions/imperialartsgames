/* Loads the 3D models in models/ (compact .bin files plus .webp pictures).
   make(name, options) returns a group at once; its shapes appear when the file has arrived.
   Models are in metres, face +x and stand on y = 0. Moving pieces are in group.parts, for example parts.wheel. */
window.createAssets = function (solid, night, SURF, lin, repeated) {
  const T = THREE, files = {}, maps = {}, mats = {}, pics = [], early = [], count = { all: 0, done: 0 }, wait = p => { if (!open) return p; count.all++; const f = () => count.done++; p.then(f, f); early.push(p.catch(() => 0)); return p; }, DIR = "models/", PACK = window.PACK || {}, src = f => PACK[f] || DIR + f;
  /* The first group of models is needed before the page opens. The others wait for it, then arrive during the ride, nearest first. */
  let open = true, go, tell = () => 0; const gate = new Promise(r => { go = r; }), queue = []; let busy = 0;
  const next = () => { while (busy < (window.LITE ? 2 : 4) && queue.length) { busy++; queue.shift()().then(() => { busy--; next(); }); } };
  const later = fn => new Promise((ok, no) => { queue.push(() => fn().then(ok, no)); gate.then(next); });
  /* a download that is cut off is tried again twice */
  const pull = async (url, kind, started) => {
    for (let n = 0; ; n++) try { const r = await (!n && started || fetch(url)); if (!r.ok) throw new Error(url.slice(0, 60) + " " + r.status); return await r[kind](); } catch (e) { if (n > 1) throw e; await new Promise(q => setTimeout(q, 400 + 900 * n)); }
  };
  /* pictures are unpacked away from the main thread where the browser can, then handed over */
  const map = n => maps[n] || (maps[n] = (() => {
    const t = new T.Texture(), url = src(n + ".webp"); t.encoding = T.sRGBEncoding; t.wrapS = t.wrapT = T.RepeatWrapping; t.anisotropy = window.LITE ? 4 : 8;
    const phone = window.PHONE, most = /^train/.test(n) ? (window.LITE ? 1024 : 2048) : phone ? 512 : 1024;
    /* once the graphics card has a picture, the page's own copy is thrown away */
    t.onUpdate = () => { const i = t.image; t.mipmaps = []; if (i && i.close) i.close(); t.image = { width: i.width, height: i.height }; };
    const press = async blob => { const l = await pressPicture(blob, most); t.isCompressedTexture = true; t.format = T.RGB_S3TC_DXT1_Format; t.generateMipmaps = false; t.mipmaps = l; t.image = { width: l[0].width, height: l[0].height }; t.flipY = false; t.needsUpdate = true; tell(t); };
    const use = (img, flip) => { t.image = img; t.flipY = flip; t.needsUpdate = true; tell(t); };
    const plain = () => new Promise((ok, no) => { const img = new Image(); img.onload = () => { if (img.width > most) { const c = document.createElement("canvas"); c.width = c.height = most; c.getContext("2d").drawImage(img, 0, 0, most, most); use(c, true); } else use(img, true); ok(); }; img.onerror = no; img.src = url; }); /* older browsers */
    const quick = async () => { const blob = await pull(url, "blob"); if (window.PRESS) try { return await press(blob); } catch (e) { /* keep it as it is */ } use(await createImageBitmap(blob, { ...(phone ? { resizeWidth: most, resizeHeight: most, resizeQuality: "high" } : {}), imageOrientation: "flipY", premultiplyAlpha: "none", colorSpaceConversion: "none" }), false); };
    t.ready = quick().catch(plain).catch(() => console.warn("Picture missing:", n)); pics.push(wait(t.ready)); return t;
  })());
  const textured = (n, r, m, tint) => { const k = [n, r, m, tint].join(); return mats[k] || (mats[k] = new T.MeshStandardMaterial({ map: map(n), roughness: r, metalness: m, envMapIntensity: 0.8, color: tint ? lin(tint) : 0xffffff })); };

  const read = head => { /* shapes from the numbers unpacked in prep.js */
    for (const p of head.parts) for (const m of p.mesh) {
      const g = m.geo = new T.BufferGeometry(); g.setAttribute("position", new T.BufferAttribute(m.pos, 3)); g.setAttribute("normal", new T.BufferAttribute(m.nor, 3, true)); if (m.uv) g.setAttribute("uv", new T.BufferAttribute(m.uv, 2));
      m.id = m.mi; m.pos = m.nor = m.uv = m.mi = null; g.setIndex(new T.BufferAttribute(m.idx, 1)); m.idx = null; g.boundingSphere = new T.Sphere(new T.Vector3(...m.lo).addScaledVector(new T.Vector3(...m.sz), 0.5), Math.hypot(...m.sz) / 2);
    }
    return head;
  };
  const get = n => pull(src(n + ".bin"), "arrayBuffer", window.FIRST && FIRST[n]).then(unpack).then(read);
  const load = n => files[n] || (files[n] = open ? wait(get(n)) : later(() => get(n)));
  /* plain surfaces carry their colour and finish per vertex, so they share the one material in gfx.js */
  const flat = (head, m, paint) => {
    m.cache = m.cache || {}; const key = paint || ""; if (m.cache[key]) return m.cache[key];
    const g = new T.BufferGeometry(), C = new Uint16Array(m.n * 3), B = new Uint8Array(m.n * 3), tab = head.mats.map(q => [lin(q.paint && paint ? paint : q.c), SURF[q.s]]);
    for (let i = 0; i < m.n; i++) { const [c, s] = tab[m.id[i]]; C[i * 3] = c.r * 65535; C[i * 3 + 1] = c.g * 65535; C[i * 3 + 2] = c.b * 65535; B[i * 3] = s[0] * 255 + 0.5; B[i * 3 + 1] = s[1] * 255 + 0.5; B[i * 3 + 2] = s[2] * 255 + 0.5; }
    g.setAttribute("position", m.geo.attributes.position); g.setAttribute("normal", m.geo.attributes.normal); g.setAttribute("color", new T.BufferAttribute(C, 3, true)); g.setAttribute("pbr", new T.BufferAttribute(B, 3, true)); g.setIndex(m.geo.index); g.boundingSphere = m.geo.boundingSphere;
    return m.cache[key] = g;
  };
  const surface = (head, m, o) => m.map ? [m.geo, o.material || textured(o.map ? o.map[m.map] || (typeof o.map === "string" ? o.map : m.map) : m.map, m.r, m.m, o.tint)] : m.night ? [m.geo, night] : [flat(head, m, o.paint), solid];

  function make(name, o = {}) {
    const g = new T.Group(); g.parts = {};
    g.ready = load(name).then(head => {
      for (const p of head.parts) {
        const h = new T.Group(); h.position.fromArray(p.at); (g.parts[p.name] = g.parts[p.name] || []).push(h); g.add(h);
        for (const m of p.mesh) { const q = new T.Mesh(...surface(head, m, o)); q.castShadow = o.shadow !== false; q.receiveShadow = true; h.add(q); }
      }
      if (o.then) o.then(g);
    }).catch(e => console.warn("Model missing:", e.message));
    return g;
  }
  /* many copies of a still model in few draw calls: items are [x, y, z, turn, size] */
  function crowd(parent, name, items, o = {}) {
    if (!items.length) return; const d = new T.Object3D(), M = items.map(([x, y, z, r = 0, s = 1]) => { d.position.set(x, y, z); d.rotation.set(0, r, 0); d.scale.setScalar(s); d.updateMatrix(); return d.matrix.clone(); });
    load(name).then(head => { for (const p of head.parts) for (const m of p.mesh) {
      const [geo, mat] = surface(head, m, o), off = new T.Matrix4().makeTranslation(...p.at), g = new T.BufferGeometry(); for (const k in geo.attributes) g.setAttribute(k, geo.attributes[k]); g.setIndex(geo.index);
      const box = new T.Box3(), v = new T.Vector3(); M.forEach(q => box.expandByPoint(v.setFromMatrixPosition(q))); g.boundingSphere = box.getBoundingSphere(new T.Sphere()); g.boundingSphere.radius += (geo.boundingSphere.radius + geo.boundingSphere.center.length() + off.elements[13]) * 1.5;
      const q = new T.InstancedMesh(g, repeated(mat), M.length); M.forEach((a, i) => q.setMatrixAt(i, a.clone().multiply(off))); q.castShadow = o.shadow !== false; q.receiveShadow = true; q.frustumCulled = true; parent.add(q);
    } }).catch(e => console.warn("Model missing:", e.message));
  }
  const first = async () => { for (let n = -1; n < early.length;) { n = early.length; await Promise.all(early); await new Promise(r => setTimeout(r, 0)); } go(); };
  return { make, crowd, load, map, first, close: () => { open = false; }, arrived: f => { tell = f; for (const t of Object.values(maps)) if (t.image) f(t); }, progress: () => count.all ? count.done / count.all : 0 };
};
