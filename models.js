/* Shape toolkit and vehicles. A Kit bakes many simple shapes into one mesh; every shape carries PBR values.
   Vehicles face +x and stand on y = 0. */
window.createModels = function (solid) {
  const T = THREE, PI = Math.PI;
  const lin = c => new T.Color(c).convertSRGBToLinear();
  /* roughness, metalness, surface type (see gfx.js) */
  const SURF = {
    plain: [0.72, 0, 0], paint: [0.27, 0.1, 1], gloss: [0.12, 0.12, 0], chrome: [0.14, 1, 0], steel: [0.42, 0.85, 1], concrete: [0.92, 0, 2], earth: [0.96, 0, 3],
    stone: [0.9, 0, 4], lamp: [0.3, 0, 5], rubber: [0.88, 0, 6], facade: [0.8, 0, 7], tiles: [0.8, 0, 8], wood: [0.7, 0, 9], glass: [0.04, 0.55, 0], cloth: [0.95, 0, 0]
  };
  for (const k in SURF) SURF[k][2] /= 10; /* all between 0 and 1, so they fit in one byte each */
  const RED = "#c21a12", CREAM = "#efe3c8", DARK = "#1c2024", GLASS = "#22313b", STEEL = "#8d969d";

  const BOX = new T.BoxGeometry(1, 1, 1).toNonIndexed(), BP = BOX.attributes.position.array, BN = BOX.attributes.normal.array;

  class Kit {
    constructor(s = "plain") { this.parts = []; this.s = SURF[s]; }
    use(s) { this.s = SURF[s]; return this; }
    add(geo, color, p = [0, 0, 0], r = [0, 0, 0], s = [1, 1, 1]) {
      const m = new T.Matrix4().compose(new T.Vector3(...p), new T.Quaternion().setFromEuler(new T.Euler(...r)), new T.Vector3(...s));
      const g = (geo.index ? geo.toNonIndexed() : geo.clone()).applyMatrix4(m);
      this.parts.push({ pos: g.attributes.position.array, nor: g.attributes.normal.array, col: lin(color), pbr: this.s });
      return this;
    }
    /* most pieces are boxes, so these are worked out directly from one ready-made box */
    box(w, h, d, c, p = [0, 0, 0], r) {
      const e = r ? new T.Matrix4().makeRotationFromEuler(new T.Euler(...r)).elements : null, n = BP.length, P = new Float32Array(n); let N = BN;
      if (!e) for (let i = 0; i < n; i += 3) { P[i] = BP[i] * w + p[0]; P[i + 1] = BP[i + 1] * h + p[1]; P[i + 2] = BP[i + 2] * d + p[2]; }
      else {
        N = new Float32Array(n);
        for (let i = 0; i < n; i += 3) {
          const x = BP[i] * w, y = BP[i + 1] * h, z = BP[i + 2] * d, a = BN[i], b = BN[i + 1], q = BN[i + 2];
          for (let k = 0; k < 3; k++) { P[i + k] = e[k] * x + e[4 + k] * y + e[8 + k] * z + p[k]; N[i + k] = e[k] * a + e[4 + k] * b + e[8 + k] * q; }
        }
      }
      this.parts.push({ pos: P, nor: N, col: lin(c), pbr: this.s }); return this;
    }
    round(w, h, d, c, p, r, rad = 0.18) {
      rad = Math.min(rad, w / 2.2, h / 2.2, d / 2.2);
      const s = new T.Shape(), a = w / 2 - rad, b = h / 2 - rad; s.moveTo(-a, -b); s.lineTo(a, -b); s.lineTo(a, b); s.lineTo(-a, b); s.closePath();
      const g = new T.ExtrudeGeometry(s, { depth: d - rad * 2, bevelSize: rad, bevelThickness: rad, bevelSegments: 3 }); g.translate(0, 0, -(d - rad * 2) / 2);
      return this.add(g, c, p, r);
    }
    cyl(r1, r2, h, c, p, r, n = 16) { return this.add(new T.CylinderGeometry(r1, r2, h, n), c, p, r); }
    ball(rad, c, p, s, n = 2) { return this.add(new T.SphereGeometry(rad, 6 * n, 4 * n), c, p, [0, 0, 0], s); }
    rod(a, b, r, c, n = 8) {
      const A = new T.Vector3(...a), B = new T.Vector3(...b), d = B.clone().sub(A), l = d.length(), g = new T.CylinderGeometry(r, r, l, n);
      g.applyMatrix4(new T.Matrix4().makeRotationFromQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), d.normalize()))); const m = A.add(B).multiplyScalar(0.5);
      return this.add(g, c, [m.x, m.y, m.z]);
    }
    ram(a, b, r) { const m = a.map((v, i) => v + (b[i] - v) * 0.58); return this.use("steel").rod(a, m, r, "#33393f", 12).use("chrome").rod(m, b, r * 0.55, "#dfe4e8", 10); }
    plate(pts, d, c, p, r, bevel = 0) {
      const s = new T.Shape(); pts.forEach((q, i) => i ? s.lineTo(...q) : s.moveTo(...q)); s.closePath();
      const g = new T.ExtrudeGeometry(s, bevel ? { depth: d - bevel * 2, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 3 } : { depth: d, bevelEnabled: false }); g.translate(0, 0, -(bevel ? d - bevel * 2 : d) / 2);
      return this.add(g, c, p, r);
    }
    /* smooth skin through cross-sections [x, half width, bottom, top, squareness] */
    loft(secs, c, p, r) {
      const N = 36, v = [], idx = [], sg = Math.sign;
      for (const [x, w, a, b, n] of secs) for (let i = 0; i < N; i++) {
        const t = i / N * PI * 2 + 0.01, q = Math.cos(t), s = Math.sin(t), e = 2 / n;
        v.push(x, (a + b) / 2 + (b - a) / 2 * sg(s) * Math.abs(s) ** e, w * sg(q) * Math.abs(q) ** e);
      }
      for (let j = 0; j < secs.length - 1; j++) for (let i = 0; i < N; i++) { const a = j * N + i, b = j * N + (i + 1) % N; idx.push(a, a + N, b, b, a + N, b + N); }
      for (const [j, f] of [[0, 1], [secs.length - 1, 0]]) { const s = secs[j], k = v.length / 3; v.push(s[0], (s[2] + s[3]) / 2, 0); for (let i = 0; i < N; i++) { const a = j * N + i, b = j * N + (i + 1) % N; f ? idx.push(k, a, b) : idx.push(k, b, a); } }
      const g = new T.BufferGeometry(); g.setAttribute("position", new T.Float32BufferAttribute(v, 3)); g.setIndex(idx); g.computeVertexNormals();
      return this.add(g, c, p, r);
    }
    wheel(rad, w, x, y, z, o = {}) {
      const side = Math.sign(z) || 1, h = w / 2, k = o.rim || 0.62, prof = [[rad * k, -h], [rad * 0.9, -h], [rad * 0.985, -h * 0.72], [rad, -h * 0.35], [rad, h * 0.35], [rad * 0.985, h * 0.72], [rad * 0.9, h], [rad * k, h]].map(q => new T.Vector2(...q));
      this.use("rubber").add(new T.LatheGeometry(prof, 28), "#17181a", [x, y, z], [PI / 2, 0, 0]);
      const n = o.lugs || 0; for (let i = 0; i < n; i++) { const a = i / n * PI * 2; for (const s of [-1, 1]) this.box(rad * 0.13, rad * 0.15, w * 0.5, "#141517", [x + Math.cos(a + s * 0.07) * rad * 1.01, y + Math.sin(a + s * 0.07) * rad * 1.01, z + s * w * 0.25], [0, s * 0.35, a]); }
      this.use("steel").cyl(rad * k, rad * k, w * 0.5, "#25292d", [x, y, z], [PI / 2, 0, 0], 22);
      this.use("chrome").add(new T.TorusGeometry(rad * k * 0.97, rad * 0.035, 6, 26), o.color || "#c4cacf", [x, y, z + side * h * 0.96]);
      const sp = o.spokes || 0;
      if (sp) for (let i = 0; i < sp; i++) { const a = i / sp * PI * 2; this.box(rad * k, rad * 0.1, w * 0.12, o.color || "#c4cacf", [x + Math.cos(a) * rad * k * 0.5, y + Math.sin(a) * rad * k * 0.5, z + side * h * 0.82], [0, 0, a]); }
      else { this.cyl(rad * k * 0.94, rad * k * 0.6, w * 0.2, o.color || "#aab1b6", [x, y, z + side * h * 0.62], [side * PI / 2, 0, 0], 22); for (let i = 0; i < 8; i++) { const a = i / 8 * PI * 2; this.cyl(rad * 0.045, rad * 0.045, w * 0.1, "#dfe3e6", [x + Math.cos(a) * rad * 0.27, y + Math.sin(a) * rad * 0.27, z + side * h * 0.78], [PI / 2, 0, 0], 6); } }
      this.cyl(rad * 0.15, rad * 0.17, w * 0.35, "#8f979d", [x, y, z + side * h * 0.72], [PI / 2, 0, 0], 12);
      return this;
    }
    put(kit, p = [0, 0, 0], ry = 0, s = 1) {
      const m = new T.Matrix4().compose(new T.Vector3(...p), new T.Quaternion().setFromEuler(new T.Euler(0, ry, 0)), new T.Vector3(s, s, s)), g = kit.geometry().applyMatrix4(m), a = g.attributes;
      this.parts.push({ pos: a.position.array, nor: a.normal.array, colors: a.color.array, pbrs: a.pbr.array }); return this;
    }
    geometry() {
      const n = this.parts.reduce((t, q) => t + q.pos.length, 0), P = new Float32Array(n), N = new Float32Array(n), C = new Float32Array(n), B = new Float32Array(n); let o = 0;
      for (const q of this.parts) {
        P.set(q.pos, o); N.set(q.nor, o);
        if (q.colors) { C.set(q.colors, o); B.set(q.pbrs, o); }
        else for (let i = 0; i < q.pos.length; i += 3) { C[o + i] = q.col.r; C[o + i + 1] = q.col.g; C[o + i + 2] = q.col.b; B.set(q.pbr, o + i); }
        o += q.pos.length;
      }
      const g = new T.BufferGeometry(); [["position", P], ["normal", N], ["color", C], ["pbr", B]].forEach(([k, a]) => g.setAttribute(k, new T.BufferAttribute(a, 3))); return g;
    }
    /* the finished mesh: directions and colours need fewer digits than positions, and the pieces are no longer needed */
    mesh(parent, mat = solid) {
      const g = this.geometry(), { normal, color, pbr } = g.attributes, n = normal.array.length, N = new Int8Array(n), C = new Uint16Array(n), B = new Uint8Array(n); this.parts = []; g.computeBoundingSphere(); g.computeBoundingBox();
      for (let i = 0; i < n; i++) { N[i] = Math.round(normal.array[i] * 127); C[i] = Math.min(1, color.array[i]) * 65535 + 0.5; B[i] = pbr.array[i] * 255 + 0.5; }
      g.setAttribute("normal", new T.BufferAttribute(N, 3, true)); g.setAttribute("color", new T.BufferAttribute(C, 3, true)); g.setAttribute("pbr", new T.BufferAttribute(B, 3, true));
      const m = new T.Mesh(g, mat); m.castShadow = m.receiveShadow = true; parent.add(m); return m;
    }
  }
  const group = (parent, p = [0, 0, 0], ry = 0) => { const g = new T.Group(); g.position.set(...p); g.rotation.y = ry; parent.add(g); return g; };

  function label(text, w, h, bg, fg) {
    const c = document.createElement("canvas"); c.width = 1024; c.height = Math.round(1024 * h / w); const x = c.getContext("2d");
    if (bg) { x.fillStyle = bg; x.fillRect(0, 0, c.width, c.height); x.strokeStyle = fg; x.lineWidth = 8; x.strokeRect(12, 12, c.width - 24, c.height - 24); }
    x.fillStyle = fg; x.textAlign = "center"; x.textBaseline = "middle"; let size = c.height * 0.74; const f = () => { x.font = `900 ${size}px Overpass, Arial, sans-serif`; }; f(); size *= Math.min(1, 920 / x.measureText(text).width); f(); x.fillText(text, c.width / 2, c.height * 0.55);
    const t = new T.CanvasTexture(c); t.encoding = T.sRGBEncoding; t.anisotropy = 8;
    return new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshStandardMaterial({ map: t, transparent: !bg, roughness: 0.35 }));
  }

  /* ---------- railway ---------- */
  function wheelset() {
    const k = new Kit("steel");
    for (const z of [-0.85, 0.85]) { k.cyl(0.5, 0.5, 0.14, "#777f86", [0, 0, z], [PI / 2, 0, 0], 28).cyl(0.56, 0.56, 0.05, "#a9b1b7", [0, 0, z * 0.9], [PI / 2, 0, 0], 28).cyl(0.17, 0.17, 0.3, "#3a4148", [0, 0, z], [PI / 2, 0, 0], 12); for (let i = 0; i < 4; i++) k.box(0.8, 0.07, 0.16, "#4a5259", [0, 0, z], [0, 0, i * PI / 4]); }
    return k.cyl(0.09, 0.09, 1.7, "#4a5259", [0, 0, 0], [PI / 2, 0, 0], 8);
  }
  function bogie(k, x, axles, len) {
    k.use("steel");
    for (const z of [-1.16, 1.16]) {
      k.plate([[-len / 2, 0.5], [-len / 2 + 0.3, 0.86], [-0.6, 0.86], [-0.45, 0.66], [0.45, 0.66], [0.6, 0.86], [len / 2 - 0.3, 0.86], [len / 2, 0.5], [len / 2 - 0.5, 0.42], [-len / 2 + 0.5, 0.42]], 0.14, "#2c3237", [x, 0, z]);
      for (const a of axles) { k.round(0.42, 0.42, 0.2, "#3b4248", [x + a, 0.5, z * 1.04], undefined, 0.06); for (const s of [-0.34, 0.34]) for (let i = 0; i < 5; i++) k.add(new T.TorusGeometry(0.1, 0.025, 5, 12), "#c0581e", [x + a + s, 0.62 + i * 0.065, z * 1.04], [PI / 2, 0, 0]); }
      k.rod([x - 0.35, 0.8, z * 1.08], [x + 0.7, 0.5, z * 1.08], 0.05, "#7d868d");
    }
    k.box(0.8, 0.2, 2.2, "#22272b", [x, 0.75, 0]);
  }
  function loco(g) {
    const k = new Kit("paint"), side = [[-8.4, 1.02], [8.75, 1.02], [9.1, 1.5], [9.02, 2.1], [8.72, 2.5], [7.74, 3.82], [7.35, 4.06], [6.9, 4.14], [-7.7, 4.14], [-8.2, 3.95], [-8.4, 3.6]];
    k.plate(side, 2.98, RED, [0, 0, 0], undefined, 0.2);
    k.use("paint").box(16.4, 0.3, 3.02, CREAM, [0.05, 1.62, 0]).box(16.4, 0.05, 3.025, "#8f120c", [0.05, 1.84, 0]);
    k.plate([[9.18, 1.3], [9.3, 1.3], [9.3, 1.86], [9.24, 1.86]], 2.62, CREAM);
    k.use("plain").box(14.6, 0.12, 2.36, "#6d757b", [-0.5, 4.28, 0]);
    /* windscreen, wipers, side glazing */
    const rot = [0, 0, 0.638];
    k.use("rubber").box(0.05, 1.42, 2.5, "#101214", [8.4, 3.24, 0], rot); k.use("glass");
    for (const z of [-0.61, 0.61]) k.box(0.05, 1.28, 1.1, GLASS, [8.425, 3.26, z], rot);
    k.use("steel"); for (const z of [-0.95, 0.3]) k.rod([8.94, 2.62, z], [8.42, 3.38, z + 0.55], 0.018, "#111");
    for (const z of [-1.5, 1.5]) {
      const o = z > 0 ? 0.012 : -0.012;
      k.use("rubber").round(1.24, 0.92, 0.05, "#101214", [6.5, 3.12, z], undefined, 0.02).use("glass").round(1.1, 0.78, 0.07, GLASS, [6.5, 3.12, z], undefined, 0.03);
      k.use("rubber").box(0.02, 2.5, 0.03, "#300704", [4.62, 2.55, z]).box(0.02, 2.5, 0.03, "#300704", [5.62, 2.55, z]).box(1, 0.02, 0.03, "#300704", [5.12, 3.8, z]).use("glass").round(0.6, 0.62, 0.06, GLASS, [5.12, 3.2, z], undefined, 0.02);
      k.use("chrome").rod([4.46, 1.4, z * 1.05], [4.46, 2.9, z * 1.05], 0.026, "#e4e8ea").rod([5.8, 1.4, z * 1.05], [5.8, 2.9, z * 1.05], 0.026, "#e4e8ea").box(0.14, 0.05, 0.06, "#e4e8ea", [5.5, 2.4, z * 1.02]);
      for (const x of [-7.1, -5.35, -3.6, -1.85]) { k.use("plain").box(1.42, 0.92, 0.04, "#2a0c09", [x, 3.36, z]); k.use("steel"); for (let i = 0; i < 9; i++) k.box(1.38, 0.05, 0.07, "#8d1a13", [x, 2.95 + i * 0.1, z + o], [z > 0 ? 0.6 : -0.6, 0, 0]); }
      k.use("rubber"); for (const x of [-8, -6.2, -4.5, -2.75, -0.9, 2.9]) k.box(0.014, 2.9, 0.012, "#4c0a06", [x, 2.55, z]);
      k.use("plain").box(0.6, 0.34, 0.03, "#e9dfc6", [3.6, 2.2, z]).box(0.06, 0.34, 0.036, RED, [3.6, 2.2, z]);
      k.use("steel"); for (let i = 0; i < 3; i++) k.box(0.62, 0.05, 0.24, "#3b4248", [5.12, 0.42 + i * 0.26, z * 0.98]);
    }
    /* frame, tanks, pipes */
    k.use("steel").box(16.6, 0.3, 2.5, DARK, [0.2, 0.96, 0]).round(3.6, 0.72, 2.3, "#24292d", [0, 0.6, 0], undefined, 0.1).round(1.3, 0.5, 2.44, "#4a3d18", [-0.9, 0.62, 0], undefined, 0.06);
    for (const z of [-1.24, 1.24]) k.rod([-8, 0.86, z], [8.4, 0.86, z], 0.035, "#5a636a");
    bogie(k, -5.4, [-1.5, 0, 1.5], 4.5); bogie(k, 5.4, [-1.5, 0, 1.5], 4.5);
    /* nose: buffer beam, buffers, coupling, hoses, plough */
    k.use("paint").box(0.3, 0.62, 2.76, "#8f120c", [9.08, 1, 0]).use("steel").plate([[8.9, 0.14], [9.5, 0.2], [9.2, 0.64], [8.9, 0.64]], 2.5, "#2a2f34");
    for (const z of [-0.88, 0.88]) k.cyl(0.17, 0.2, 0.42, "#3b4248", [9.42, 1.02, z], [0, 0, PI / 2]).use("chrome").cyl(0.1, 0.1, 0.3, "#cfd5d9", [9.7, 1.02, z], [0, 0, PI / 2]).use("steel").cyl(0.33, 0.31, 0.08, "#4b545b", [9.86, 1.02, z], [0, 0, PI / 2], 26);
    k.add(new T.TorusGeometry(0.16, 0.05, 8, 16), "#6a737a", [9.42, 0.8, 0], [0, 0, 0], [1, 1.5, 1]).box(0.4, 0.12, 0.14, "#4b545b", [9.3, 1.05, 0]);
    k.use("rubber"); for (const z of [-0.45, -0.32, 0.36, 0.5]) k.add(new T.TorusGeometry(0.22, 0.035, 6, 12, PI), "#141618", [9.3, 0.86, z], [0, 0, PI]);
    /* lamps */
    for (const z of [-0.98, 0.98]) { k.use("chrome").cyl(0.27, 0.27, 0.14, "#c4cacf", [9.12, 2.14, z], [0, 0, PI / 2], 24).use("lamp").cyl(0.21, 0.21, 0.06, "#fff0cc", [9.2, 2.14, z], [0, 0, PI / 2], 24).cyl(0.09, 0.09, 0.06, "#ff2010", [9.17, 2.14, z * 0.62], [0, 0, PI / 2]); }
    k.use("lamp").cyl(0.14, 0.14, 0.08, "#fff0cc", [7.95, 3.98, 0], [0, 0, PI / 2]);
    k.use("plain").box(0.04, 0.22, 0.95, "#f2f2ee", [9.14, 2.14, 0]);
    /* roof: vents, insulators, busbar, pantographs, horns */
    k.use("steel"); for (const x of [-5.2, -2.4]) { k.round(2.2, 0.34, 1.7, "#737c82", [x, 4.48, 0], undefined, 0.08); for (let i = 0; i < 8; i++) k.box(0.09, 0.05, 1.5, "#3b4248", [x - 0.85 + i * 0.24, 4.67, 0]); }
    for (const x of [-0.6, 0.6, 1.8]) { for (let i = 0; i < 4; i++) k.use("gloss").cyl(0.13 - (i % 2) * 0.04, 0.13 - (i % 2) * 0.04, 0.08, "#6d2f1b", [x, 4.4 + i * 0.08, 0.5]); } k.use("chrome").rod([-1.2, 4.76, 0.5], [2.6, 4.76, 0.5], 0.03, "#b5752f");
    for (const z of [-0.3, 0.3]) k.use("chrome").cyl(0.05, 0.12, 0.5, "#d9c07a", [6.7, 4.42, z], [0, 0, -PI / 2]);
    for (const [x, up] of [[3.7, 1], [-7, 0]]) {
      k.use("steel").box(1.7, 0.08, 1.3, "#33393f", [x, 4.5, 0]);
      const a = up ? 1.32 : 0.2, b = up ? 1.5 : 0.28, kx = up ? 1 : 1.3;
      for (const z of [-0.45, 0.45]) k.rod([x - 0.6, 4.5, z], [x + kx, 4.5 + a * 0.55, z * 0.6], 0.04, RED).rod([x + kx, 4.5 + a * 0.55, z * 0.6], [x - 0.3, 4.4 + b, z * 0.9], 0.03, "#2a2f34");
      for (const q of [-0.16, 0.16]) k.box(0.08, 0.05, 1.7, "#1d2125", [x - 0.3 + q, 4.44 + b, 0]); for (const z of [-0.95, 0.95]) k.rod([x - 0.3, 4.44 + b, z * 0.85], [x - 0.3, 4.28 + b, z * 1.1], 0.03, "#1d2125");
    }
    k.mesh(g);
    for (const z of [1.515, -1.515]) { const t = label("IMPERIAL ARTS", 5.2, 0.62, null, "#fff1d2"); t.position.set(0.95, 2.62, z); t.rotation.y = z < 0 ? PI : 0; g.add(t); }
  }
  function coach(g, night) {
    const k = new Kit("paint"), w = new Kit("gloss");
    k.loft([[-7.95, 1.44, 1, 4.1, 7], [-7.85, 1.5, 0.98, 4.24, 7], [7.85, 1.5, 0.98, 4.24, 7], [7.95, 1.44, 1, 4.1, 7]], RED).box(15.6, 1.12, 3.03, CREAM, [0, 2.95, 0]).box(15.6, 0.06, 3.045, "#8f120c", [0, 2.36, 0]).box(15.6, 0.06, 3.045, "#8f120c", [0, 3.54, 0]);
    k.use("plain").loft([[-7.8, 1.2, 3.7, 4.36, 4], [7.8, 1.2, 3.7, 4.36, 4]], "#6b7379");
    for (const x of [-5.5, -1.9, 1.9, 5.5]) k.use("steel").round(1.7, 0.22, 1.3, "#7d868c", [x, 4.42, 0], undefined, 0.06);
    for (const z of [-1.52, 1.52]) {
      for (let j = 0; j < 8; j++) { const x = -5.25 + j * 1.5; k.use("rubber").round(1.2, 0.86, 0.04, "#15181a", [x, 2.98, z], undefined, 0.02); w.round(1.06, 0.72, 0.07, "#fff", [x, 2.98, z], undefined, 0.03); k.use("chrome").box(1.06, 0.025, 0.09, "#cfd5d9", [x, 3.16, z]); }
      for (const x of [-6.9, 6.9]) { k.use("rubber").box(0.02, 2.5, 0.02, "#300704", [x - 0.46, 2.4, z]).box(0.02, 2.5, 0.02, "#300704", [x + 0.46, 2.4, z]); w.round(0.5, 0.86, 0.06, "#fff", [x, 2.95, z], undefined, 0.03); k.use("chrome").rod([x + 0.56, 1.5, z * 1.03], [x + 0.56, 2.6, z * 1.03], 0.022, "#e4e8ea"); }
    }
    k.use("steel").box(15.6, 0.26, 2.4, DARK, [0, 0.96, 0]).round(2.6, 0.56, 2.2, "#262b30", [-1.6, 0.62, 0], undefined, 0.06).round(1.7, 0.5, 2.2, "#31373c", [1.5, 0.64, 0], undefined, 0.06).cyl(0.26, 0.26, 1.6, "#3b4248", [3, 0.62, 0.7], [0, 0, PI / 2]);
    k.use("rubber"); for (let i = 0; i < 6; i++) k.round(0.14, 2.5, 1.7, "#17191b", [8.02 + i * 0.17, 2.35, 0], undefined, 0.05);
    bogie(k, -5.4, [-0.95, 0.95], 3.1); bogie(k, 5.4, [-0.95, 0.95], 3.1); k.mesh(g); w.mesh(g, night);
  }

  /* ---------- road vehicles ---------- */
  function sportsCar(paint, stripe) {
    const k = new Kit("gloss");
    k.loft([[-2.24, 0.7, 0.42, 0.86, 3.5], [-2.16, 0.86, 0.34, 0.98, 4], [-1.75, 0.95, 0.26, 1.02, 4], [-1.3, 0.99, 0.2, 1.01, 4], [-0.75, 0.94, 0.18, 0.94, 5], [0, 0.91, 0.18, 0.89, 5], [0.7, 0.92, 0.18, 0.87, 5], [1.3, 0.97, 0.2, 0.85, 4], [1.75, 0.92, 0.22, 0.75, 3.6], [2.1, 0.78, 0.26, 0.62, 3.2], [2.28, 0.55, 0.32, 0.52, 3]], paint);
    k.use("glass").loft([[-1.75, 0.56, 0.86, 0.96, 3], [-1.2, 0.68, 0.84, 1.14, 3], [-0.6, 0.72, 0.82, 1.27, 3.2], [-0.1, 0.71, 0.82, 1.27, 3.2], [0.45, 0.69, 0.8, 1.1, 3], [1.02, 0.62, 0.78, 0.86, 3]], "#0d1318");
    k.use("gloss").loft([[-1.05, 0.52, 1.1, 1.215, 3], [-0.6, 0.6, 1.14, 1.3, 3], [-0.1, 0.6, 1.14, 1.3, 3], [0.22, 0.52, 1.08, 1.21, 3]], paint);
    for (const z of [-0.665, 0.665]) k.rod([0.98, 0.84, z * 1], [0.12, 1.22, z * 0.86], 0.035, paint).rod([-1.72, 0.96, z * 0.9], [-0.9, 1.22, z * 0.86], 0.05, paint);
    if (stripe) for (const z of [-0.2, 0.2]) k.loft([[0.95, 0.1, 0.7, 0.876, 6], [1.3, 0.1, 0.7, 0.862, 6], [1.75, 0.1, 0.6, 0.762, 6], [2.1, 0.1, 0.5, 0.63, 6], [2.27, 0.1, 0.4, 0.53, 6]], stripe, [0, 0, z]).loft([[-0.95, 0.1, 1.1, 1.245, 6], [-0.6, 0.1, 1.1, 1.308, 6], [-0.1, 0.1, 1.1, 1.308, 6], [0.18, 0.1, 1.1, 1.225, 6]], stripe, [0, 0, z]);
    k.use("plain").box(3, 0.08, 1.9, "#0e0f10", [0, 0.2, 0]).box(0.34, 0.05, 1.74, "#101112", [2.18, 0.22, 0]).box(0.3, 0.22, 1.3, "#101112", [-2.14, 0.33, 0]).box(0.06, 0.16, 0.9, "#070808", [2.24, 0.4, 0]);
    k.box(0.36, 0.045, 1.76, "#121415", [-2.02, 1.3, 0], [0, 0, 0.1]); for (const z of [-0.6, 0.6]) k.box(0.1, 0.32, 0.05, "#121415", [-1.95, 1.13, z]); for (const z of [-0.88, 0.88]) k.box(0.42, 0.18, 0.03, "#121415", [-2.02, 1.3, z]);
    for (const z of [-0.62, 0.62]) { k.use("chrome").box(0.2, 0.1, 0.32, "#e8ecee", [2, 0.6, z], [0, -Math.sign(z) * 0.45, -0.5]).use("lamp").box(0.1, 0.055, 0.24, "#fff6e0", [2.1, 0.585, z * 0.98], [0, -Math.sign(z) * 0.45, -0.5]).box(0.05, 0.08, 0.42, "#ff1606", [-2.2, 0.79, z * 0.82]); k.use("chrome").cyl(0.06, 0.06, 0.16, "#d5dade", [-2.26, 0.34, z * 0.6], [0, 0, PI / 2]); k.use("gloss").loft([[-0.12, 0.05, -0.06, 0.06, 3], [0, 0.09, -0.07, 0.07, 3], [0.1, 0.05, -0.05, 0.05, 3]], paint, [0.62, 0.98, z * 1.46]); }
    for (const x of [-1.32, 1.34]) for (const z of [-0.86, 0.86]) { k.use("plain").cyl(0.41, 0.41, 0.24, "#060707", [x, 0.4, z * 1.028], [PI / 2, 0, 0], 28); k.wheel(0.36, 0.26, x, 0.36, z * 1.035, { spokes: 10, color: "#30353a", rim: 0.72 }); }
    return k;
  }
  function saloon(paint) {
    const k = new Kit("paint"); k.loft([[-2.2, 0.75, 0.4, 0.95, 4], [-2.05, 0.88, 0.3, 1.02, 4.5], [-1, 0.92, 0.24, 1.02, 5], [0.9, 0.92, 0.24, 0.98, 5], [1.8, 0.88, 0.28, 0.9, 4], [2.15, 0.72, 0.36, 0.76, 3.5]], paint);
    k.use("glass").loft([[-1.7, 0.66, 0.9, 1.04, 3.5], [-1.05, 0.72, 0.88, 1.46, 4], [0.2, 0.72, 0.88, 1.5, 4], [1.15, 0.7, 0.88, 1, 3.5]], "#11181d").use("paint").loft([[-1.05, 0.62, 1.38, 1.5, 3.5], [0.2, 0.62, 1.4, 1.54, 3.5]], paint);
    k.use("lamp"); for (const z of [-0.6, 0.6]) k.box(0.06, 0.1, 0.26, "#e8d9b0", [2.08, 0.68, z]).box(0.05, 0.12, 0.28, "#b01005", [-2.16, 0.78, z]);
    for (const x of [-1.35, 1.35]) for (const z of [-0.84, 0.84]) { k.use("plain").cyl(0.38, 0.38, 0.2, "#080909", [x, 0.37, z * 1.02], [PI / 2, 0, 0], 22); k.wheel(0.34, 0.22, x, 0.34, z * 1.04, { spokes: 5 }); } return k;
  }
  function monster(paint, trim) {
    const k = new Kit("gloss");
    k.loft([[-2.8, 1, 2.75, 3.55, 7], [-2.7, 1.1, 2.65, 3.7, 8], [-0.9, 1.12, 2.62, 3.7, 8], [0.9, 1.12, 2.62, 3.66, 8], [2.3, 1.06, 2.68, 3.56, 7], [2.75, 0.96, 2.8, 3.4, 6]], paint);
    k.use("glass").loft([[-1, 0.94, 3.6, 4.55, 6], [-0.85, 0.94, 3.6, 4.72, 6], [0.3, 0.92, 3.6, 4.72, 6], [1.15, 0.96, 3.6, 3.75, 6]], "#0f161b").use("gloss").loft([[-1, 0.88, 4.5, 4.76, 5], [0.34, 0.86, 4.5, 4.78, 5]], paint);
    for (const z of [-0.93, 0.93]) k.rod([1.12, 3.66, z], [0.32, 4.66, z * 0.95], 0.07, paint).rod([-0.95, 3.66, z], [-0.95, 4.66, z * 0.95], 0.08, paint).rod([-0.2, 3.66, z], [-0.2, 4.68, z * 0.96], 0.06, paint);
    k.use("plain").box(1.6, 0.4, 1.8, "#0d0f10", [-1.85, 3.62, 0]);
    for (const z of [-1.13, 1.13]) k.use("gloss").plate([[2.3, 0], [0.9, 0.42], [1.1, 0.12], [-0.4, 0.5], [-0.1, 0.14], [-1.9, 0.4], [-1.2, -0.05], [0.4, -0.12]], 0.03, trim, [0, 3.1, z]);
    k.use("chrome").box(0.12, 0.46, 1.7, "#cfd5d9", [2.76, 3.06, 0]).rod([2.95, 2.75, -1], [2.95, 2.75, 1], 0.1, "#dfe4e8", 12); for (let i = 0; i < 7; i++) k.use("plain").box(0.13, 0.36, 0.05, "#0a0b0c", [2.78, 3.06, -0.66 + i * 0.22]);
    k.use("lamp"); for (const z of [-0.8, 0.8]) k.cyl(0.13, 0.13, 0.06, "#fff3d0", [2.8, 3.2, z], [0, 0, PI / 2]); for (let i = 0; i < 4; i++) k.use("chrome").cyl(0.16, 0.13, 0.16, "#cfd5d9", [0.35, 4.98, -0.6 + i * 0.4], [0, 0, PI / 2]).use("lamp").cyl(0.12, 0.12, 0.03, "#ffe9b0", [0.44, 4.98, -0.6 + i * 0.4], [0, 0, PI / 2]);
    k.use("chrome"); for (const z of [-0.42, 0.42]) { k.rod([1.6, 3.6, z], [1.3, 4, z * 1.4], 0.08, "#dfe4e8"); k.rod([-1.3, 3.7, z * 2], [-1.3, 4.9, z * 1.9], 0.06, trim).rod([-1.3, 4.9, z * 1.9], [-2.6, 3.7, z * 2], 0.05, trim); } k.rod([-1.3, 4.9, -0.8], [-1.3, 4.9, 0.8], 0.06, trim).round(0.8, 0.4, 0.7, "#b9c0c5", [1.55, 3.75, 0], undefined, 0.08);
    /* chassis, axles, coil-over shocks */
    k.use("paint"); for (const z of [-0.5, 0.5]) k.rod([-2.4, 2.35, z], [2.4, 2.35, z], 0.09, trim).rod([-1.9, 1.6, z], [0, 2.3, z], 0.07, trim).rod([1.9, 1.6, z], [0, 2.3, z], 0.07, trim);
    for (const x of [-1.95, 1.95]) { k.use("steel").rod([x, 1.55, -1.5], [x, 1.55, 1.5], 0.17, "#5d666d", 12).ball(0.42, "#4a5259", [x, 1.55, 0]); for (const z of [-0.95, 0.95]) for (const s of [-0.28, 0.28]) { k.ram([x + s, 1.65, z], [x + s * 0.4, 3, z * 0.8], 0.09); for (let i = 0; i < 7; i++) k.use("gloss").add(new T.TorusGeometry(0.14, 0.03, 5, 12), "#ffd21f", [x + s * (1 - i * 0.05), 1.9 + i * 0.11, z * (1 - i * 0.017)], [PI / 2, 0, 0]); } for (const z of [-1.75, 1.75]) k.wheel(1.5, 1.2, x, 1.5, z, { lugs: 20, rim: 0.46, color: "#d8dde0" }); }
    return k;
  }
  function dumper(paint) {
    const k = new Kit("steel"); for (const z of [-0.5, 0.5]) k.box(9, 0.34, 0.2, "#22272b", [0, 1.2, z]); for (const x of [-3.6, -1.6, 0.6, 2.4]) k.box(0.2, 0.2, 1.2, "#22272b", [x, 1.2, 0]);
    k.use("paint").loft([[2.05, 1.24, 1.55, 3.75, 9], [2.15, 1.3, 1.45, 3.86, 9], [3.9, 1.3, 1.4, 3.84, 9], [4.35, 1.28, 1.4, 3.3, 9], [4.5, 1.24, 1.4, 2.6, 9]], paint).use("glass").plate([[4.32, 2.62], [4.55, 2.62], [4.28, 3.6], [4.05, 3.6]], 2.3, GLASS);
    for (const z of [-1.31, 1.31]) { k.use("glass").plate([[2.7, 2.7], [3.95, 2.7], [3.75, 3.55], [2.7, 3.55]], 0.03, GLASS, [0, 0, z]); k.use("rubber").box(0.02, 2, 0.02, "#111", [2.55, 2.5, z]).box(0.02, 2, 0.02, "#111", [4.05, 2.3, z]).box(0.1, 0.62, 0.3, "#111417", [4.45, 3.05, z * 1.18]); k.use("chrome").rod([4.2, 3.4, z], [4.45, 3.35, z * 1.18], 0.025, "#ccc").rod([2.42, 1.7, z * 1.02], [2.42, 3, z * 1.02], 0.025, "#ccc"); k.use("steel").box(0.55, 0.06, 0.3, "#3b4248", [3.3, 0.85, z * 0.96]).box(0.55, 0.06, 0.3, "#3b4248", [3.3, 1.2, z * 0.98]).cyl(0.34, 0.34, 1.1, "#8a9299", [1.1, 1.0, z * 0.78], [0, 0, PI / 2], 18); k.use("lamp").box(0.06, 0.16, 0.34, "#fff0cf", [4.62, 1.72, z * 0.74]).box(0.05, 0.12, 0.3, "#c01208", [-4.55, 1.25, z * 0.7]); }
    k.use("steel").box(0.24, 0.62, 2.62, "#30363b", [4.55, 1.35, 0]); k.use("plain"); for (let i = 0; i < 5; i++) k.box(0.06, 0.07, 1.9, "#0e1011", [4.53, 1.95 + i * 0.12, 0]); k.use("chrome").rod([1.86, 1.4, 1.1], [1.86, 4.2, 1.1], 0.07, "#cfd5d9", 12); k.use("lamp").ball(0.12, "#ff9a14", [3, 3.98, 0.7]);
    /* tipping body: floor, sloped walls, ribs, rim, load */
    k.use("paint"); const prof = [[-4.7, 1.55], [1.5, 1.55], [1.85, 3.7], [2.7, 3.85], [2.7, 3.95], [1.7, 3.95], [-5, 3.3]];
    for (const z of [-1.32, 1.32]) { k.plate(prof.filter((q, i) => i < 3 || i === 5 || i === 6), 0.1, paint, [0, 0, z]); for (let x = -4.2; x < 1.5; x += 0.95) k.box(0.12, 1.75 + (x + 4.2) * 0.09, 0.12, paint, [x, 2.4 + (x + 4.2) * 0.045, z * 1.05]); k.plate([[-5, 3.3], [1.7, 3.95], [1.7, 4.07], [-5, 3.42]], 0.2, paint, [0, 0, z]); }
    k.box(6.2, 0.12, 2.6, paint, [-1.6, 1.6, 0]).plate([[1.5, 1.6], [1.6, 1.6], [1.95, 3.95], [1.85, 3.95]], 2.6, paint).plate([[-4.75, 1.55], [-4.65, 1.55], [-4.95, 3.3], [-5.05, 3.3]], 2.6, paint).plate([[1.7, 3.95], [2.95, 3.95], [2.95, 4.05], [1.7, 4.07]], 2.6, paint);
    k.use("earth").loft([[-4.7, 1.1, 2.2, 3.1, 3], [-3.6, 1.24, 2.2, 3.75, 2.6], [-2, 1.26, 2.2, 4.3, 2.3], [-0.6, 1.26, 2.2, 4.45, 2.3], [0.8, 1.24, 2.2, 4.05, 2.6], [1.7, 1.1, 2.2, 3.5, 3]], "#c08a48");
    for (const x of [3.2, -1.5, -3.2]) for (const z of [-1.08, 1.08]) { k.wheel(0.72, 0.52, x, 0.72, z, { lugs: 14, rim: 0.56 }); k.use("plain").add(new T.CylinderGeometry(0.86, 0.86, 0.6, 14, 1, true, 0, PI), "#111315", [x, 0.78, z], [PI / 2, PI / 2 * 0, 0]); }
    return k;
  }
  function excavator(parent, paint, p, ry, s, phase, moving) {
    const g = group(parent, p, ry); g.scale.setScalar(s); const b = new Kit("steel");
    for (const z of [-1.35, 1.35]) {
      const L = 1.85, R = 0.56; b.use("steel").box(3.7, 0.7, 0.42, "#3a4147", [0, 0.6, z]);
      for (let i = 0; i < 40; i++) { const per = 4 * L + 2 * PI * R; let d = i / 40 * per, x, y, a; if (d < 2 * L) { x = -L + d; y = 2 * R + 0.04; a = 0; } else if ((d -= 2 * L) < PI * R) { a = -d / R; x = L + Math.sin(-a) * R; y = R + 0.04 + Math.cos(a) * R; } else if ((d -= PI * R) < 2 * L) { x = L - d; y = 0.04; a = 0; } else { d -= 2 * L; a = -d / R; x = -L - Math.sin(-a) * R; y = R + 0.04 - Math.cos(a) * R; } b.use("steel").box(0.24, 0.09, 0.9, "#26292c", [x, y, z], [0, 0, a]).box(0.05, 0.16, 0.9, "#32373b", [x, y, z], [0, 0, a]); }
      for (const x of [-1.85, 1.85]) b.cyl(0.46, 0.46, 0.4, "#4a5259", [x, 0.6, z], [PI / 2, 0, 0], 20).cyl(0.2, 0.2, 0.62, "#6b747b", [x, 0.6, z], [PI / 2, 0, 0], 12); for (let i = 0; i < 6; i++) b.cyl(0.2, 0.2, 0.5, "#4a5259", [-1.3 + i * 0.52, 0.3, z], [PI / 2, 0, 0], 12);
    }
    b.box(2.2, 0.45, 2, "#2c3136", [0, 0.85, 0]).cyl(0.9, 0.9, 0.4, "#40474d", [0, 1.25, 0], undefined, 28); b.mesh(g);
    const up = group(g, [0, 1.45, 0]), k = new Kit("steel"); k.box(4.4, 0.2, 2.7, "#2c3136", [-0.6, 0.1, 0]);
    k.use("paint").round(2.6, 1.15, 2.86, paint, [-1.1, 0.8, 0], undefined, 0.14).round(1.4, 0.9, 1.3, paint, [0.75, 0.62, 0.78], undefined, 0.1); k.use("paint").loft([[-3.15, 1.1, 0.15, 1.3, 4], [-2.95, 1.42, 0.1, 1.45, 5], [-2.3, 1.45, 0.1, 1.45, 7]], "#2b3035");
    k.use("plain"); for (const z of [-1.44, 1.44]) for (let i = 0; i < 7; i++) k.box(0.9, 0.05, 0.03, "#111315", [-1.5, 0.55 + i * 0.09, z]); k.use("steel").cyl(0.1, 0.1, 0.7, "#2a2f33", [-1.6, 1.7, 0.7]).box(1.2, 0.14, 1, "#30363b", [-0.8, 1.42, -0.2]);
    k.use("chrome"); for (const x of [-2.2, -0.2]) k.rod([x, 1.35, 1.36], [x, 1.85, 1.36], 0.025, "#ddd"); k.rod([-2.2, 1.85, 1.36], [-0.2, 1.85, 1.36], 0.025, "#ddd");
    k.use("glass").loft([[0.18, 0.52, 0.3, 2.3, 8], [0.25, 0.58, 0.28, 2.38, 8], [1.35, 0.58, 0.28, 2.36, 8], [1.6, 0.54, 0.3, 1.7, 8]], "#18222a", [0, 0, -0.85]); k.use("paint").round(1.45, 0.12, 1.26, paint, [0.82, 2.42, -0.85], undefined, 0.05).box(1.4, 0.5, 1.2, paint, [0.86, 0.42, -0.85]);
    for (const x of [0.2, 1.02]) for (const z of [-1.44, -0.26]) k.rod([x, 0.5, z], [x, 2.4, z], 0.05, paint); for (const z of [-1.42, -0.28]) k.rod([1.62, 0.6, z], [1.42, 2.4, z], 0.05, paint); k.use("lamp").box(0.08, 0.12, 0.22, "#fff0cf", [1.5, 2.52, -1.2]).box(0.08, 0.12, 0.22, "#fff0cf", [1.5, 2.52, -0.5]).ball(0.09, "#ff9a14", [0.4, 2.56, -0.85]); k.mesh(up);
    const boom = group(up, [1.2, 0.75, 0.35]), bk = new Kit("paint"); bk.plate([[-0.2, -0.22], [0.2, -0.3], [3, 0.62], [5.75, -0.02], [5.85, 0.2], [5.7, 0.36], [3.1, 1.34], [2.5, 1.32], [-0.2, 0.28]], 0.52, paint, undefined, undefined, 0.04); bk.ram([0.5, -0.75, 0.42], [2.6, 0.55, 0.42], 0.13).ram([0.5, -0.75, -0.42], [2.6, 0.55, -0.42], 0.13).ram([2.5, 1.5, 0], [5.6, 0.85, 0], 0.14); bk.use("steel"); for (const q of [[0, 0], [2.7, 0.9], [5.7, 0.1]]) bk.cyl(0.16, 0.16, 0.74, "#59626a", [q[0], q[1], 0], [PI / 2, 0, 0], 16); bk.use("rubber").rod([0.3, 0.4, 0.3], [2.7, 1.42, 0.3], 0.03, "#111").rod([2.7, 1.42, 0.3], [5.5, 0.46, 0.3], 0.03, "#111"); bk.mesh(boom);
    const arm = group(boom, [5.7, 0.1, 0]), ak = new Kit("paint"); ak.plate([[-0.75, 0.3], [-0.5, 0.62], [0.2, 0.34], [3.3, 0.16], [3.35, -0.14], [0.1, -0.28], [-0.5, -0.05]], 0.4, paint, undefined, undefined, 0.03); ak.ram([0.1, 0.62, 0], [2.5, 0.5, 0], 0.11); ak.use("steel").rod([2.5, 0.5, 0.2], [2.75, 0, 0.2], 0.06, "#59626a").rod([2.5, 0.5, 0], [3.35, 0.62, 0], 0.07, "#59626a"); ak.mesh(arm);
    const bucket = group(arm, [3.15, 0, 0]), q = new Kit("steel"), sh = [[0, 0.3], [0.1, -0.15], [0.55, -0.75], [1.15, -0.8], [1.5, -0.4], [1.42, 0.05], [1.32, 0.05], [1.36, -0.36], [1.1, -0.68], [0.6, -0.64], [0.2, -0.1], [0.1, 0.3]]; q.plate(sh, 1.35, "#33393e"); for (const z of [-0.68, 0.68]) q.plate(sh.slice(0, 6), 0.07, "#3d444a", [0, 0, z]); for (let i = 0; i < 5; i++) q.box(0.12, 0.42, 0.13, "#9aa2a8", [1.42, 0.2, -0.56 + i * 0.28]); q.use("earth").ball(0.6, "#b98343", [0.75, -0.2, 0], [1, 0.75, 1.05], 3); q.mesh(bucket);
    moving.push(t => { const a = t * 0.45 + phase; up.rotation.y = 0.75 * Math.sin(a); boom.rotation.z = 0.62 + 0.18 * Math.sin(a * 2 + 1); arm.rotation.z = -1.7 + 0.3 * Math.cos(a * 2); bucket.rotation.z = -0.6 + 0.5 * Math.sin(a * 2); });
  }
  function jet(paint) {
    const pts = [[0, 11], [0.32, 10.85], [0.72, 10.4], [1.08, 9.7], [1.34, 8.8], [1.47, 7.6], [1.5, 6.5], [1.5, -4.5], [1.42, -6], [1.2, -7.6], [0.85, -9.3], [0.45, -10.8], [0.12, -11.4]].map(q => new T.Vector2(...q)).reverse(), R = [0, 0, -PI / 2];
    const k = new Kit("gloss"); k.add(new T.LatheGeometry(pts, 40), "#eef0f2", [0, 0, 0], R).add(new T.LatheGeometry(pts.filter(q => q.y < -3.5).map(q => new T.Vector2(q.x + 0.012, q.y)), 40), paint, [0, 0, 0], R);
    k.loft([[-4.5, 1.15, -1.75, -0.6, 3], [-2, 1.5, -1.85, -0.5, 3], [2.5, 1.5, -1.85, -0.5, 3], [4.6, 1.1, -1.7, -0.6, 3]], "#c9ced2");
    const wing = (root, tip, z0, z1, y0, y1, th, c, m) => { const v = [], id = [], N = 14, af = i => { const a = i / N * PI * 2, x = (1 + Math.cos(a)) / 2; return [x, Math.sin(a) * th * Math.sqrt(1 - x + 0.02) * (x < 0.02 ? 0.4 : 1)]; }; [[root, z0, y0, 1], [tip, z1, y1, 0.5]].forEach(([q, z, y, s]) => { for (let i = 0; i < N; i++) { const [u, w] = af(i); v.push(q[0] + (q[1] - q[0]) * (1 - u), y + w * s, z * m); } }); for (let i = 0; i < N; i++) { const j = (i + 1) % N; m > 0 ? id.push(i, j, i + N, j, j + N, i + N) : id.push(i, i + N, j, j, i + N, j + N); } for (let i = 1; i < N - 1; i++) m > 0 ? id.push(N, N + i, N + i + 1) : id.push(N, N + i + 1, N + i); const g = new T.BufferGeometry(); g.setAttribute("position", new T.Float32BufferAttribute(v, 3)); g.setIndex(id); g.computeVertexNormals(); k.add(g, c); };
    for (const m of [1, -1]) {
      wing([3.6, -2.2], [-4.2, -5.6], 1, 11.6, -0.95, 0.05, 0.42, "#d5dade", m); wing([-7.8, -10.2], [-10.3, -11.4], 0.5, 4.4, 0.5, 0.85, 0.2, "#d5dade", m);
      k.use("gloss").plate([[-3.9, 0], [-5.7, 0], [-6.2, 1.5], [-5.4, 1.5]], 0.09, paint, [0, 0.05, 11.6 * m]);
      const e = [[0.62, -1.7], [0.8, -0.9], [0.95, 0.2], [0.98, 1], [0.9, 1.45], [0.78, 1.5], [0.72, 1.2]].map(q => new T.Vector2(...q)); k.add(new T.LatheGeometry(e, 30), paint, [1.7, -1.75, 4.2 * m], R).use("chrome").add(new T.TorusGeometry(0.85, 0.09, 8, 30), "#e3e7ea", [3.18, -1.75, 4.2 * m], [0, PI / 2, 0]);
      k.use("steel").cyl(0.78, 0.78, 0.05, "#0d0f11", [2.7, -1.75, 4.2 * m], R, 26).cyl(0.02, 0.26, 0.5, "#c5cbcf", [2.95, -1.75, 4.2 * m], R, 16).cyl(0.6, 0.3, 0.9, "#6b6259", [-0.3, -1.75, 4.2 * m], [0, 0, PI / 2], 20); for (let i = 0; i < 18; i++) { const a = i / 18 * PI * 2; k.box(0.04, 0.55, 0.12, "#8d969c", [2.75, -1.75 + Math.sin(a) * 0.48, 4.2 * m + Math.cos(a) * 0.48], [PI / 2 - a, 0.5, 0]); }
      k.use("gloss").plate([[1.9, -1], [-1.2, -0.65], [-0.8, -0.35], [2.6, -0.6]], 0.2, "#c9ced2", [0, 0, 4.2 * m]);
      k.use("glass"); for (let i = 0; i < 34; i++) { const x = 7.4 - i * 0.42; k.round(0.2, 0.3, 0.05, "#101820", [x, 0.42, 1.44 * m * (x < -5 ? 0.975 : 1)], [m * -0.28, 0, 0], 0.02); }
      for (const x of [6.95, -5.6]) k.use("rubber").box(0.03, 1.5, 0.02, "#6b7379", [x, 0.2, 1.505 * m]).box(0.03, 1.5, 0.02, "#6b7379", [x + 0.75, 0.2, 1.5 * m]);
      k.use("glass").box(0.5, 0.42, 0.62, "#0e151b", [9.72, 0.62, 0.42 * m], [0, -0.5 * m, -0.62]).box(0.55, 0.34, 0.05, "#0e151b", [9.25, 0.66, 0.98 * m], [m * -0.45, m * 0.32, -0.2]);
      k.use("steel").rod([-0.6, -1.7, 1.7 * m], [-0.6, -2.9, 1.7 * m], 0.12, "#b9c0c5"); for (const x of [-1.05, -0.15]) for (const z of [-0.26, 0.26]) k.wheel(0.42, 0.26, x, -2.85, 1.7 * m + z); k.use("lamp").ball(0.09, m > 0 ? "#18ff50" : "#ff2010", [-4.5, 0.1, 11.7 * m]);
    }
    k.use("gloss").plate([[-6.6, 1.2], [-10.7, 0.5], [-11.9, 5.4], [-10.3, 5.4]], 0.3, paint, undefined, undefined, 0.1).plate([[-9.8, 3.1], [-10.9, 2.4], [-11.4, 4.4], [-10.4, 4.4]], 0.32, "#f4f5f6"); k.use("steel").rod([8, -1.2, 0], [8.1, -2.95, 0], 0.09, "#b9c0c5"); for (const z of [-0.17, 0.17]) k.wheel(0.32, 0.18, 8.1, -2.95, z);
    return k;
  }

  /* ---------- people and small things ---------- */
  const SKIN = ["#c98d66", "#8a5a3c", "#e0ac86", "#5f3d28"], HAIR = ["#17120e", "#3a2414", "#6b4a26", "#1a1a1c"];
  function person(k, x, y, z, top, o = {}) {
    const i = Math.abs(Math.round(x * 7 + z * 3)), sk = SKIN[i % 4], legs = o.legs || ["#1f2a3d", "#2b2b2e", "#4a4030"][i % 3], ry = i % 6, c = Math.cos(ry), s = Math.sin(ry), at = (a, b, d) => [x + a * c + d * s, y + b, z - a * s + d * c]; k.use("cloth");
    if (o.far) { /* spectators seen from a distance */
      const up = i % 3 === 0; if (o.lite) { k.box(0.16, 0.86, 0.3, legs, at(0, 0.43, 0), [0, ry, 0]).box(0.2, 0.62, 0.46, top, at(0, 1.14, 0), [0, ry, 0]); if (up) k.box(0.1, 0.56, 0.6, top, at(0.04, 1.6, 0), [0, ry, 0]); return k.use("plain").add(new T.SphereGeometry(0.14, 5, 3), sk, at(0.01, 1.62, 0)).use("cloth").add(new T.SphereGeometry(0.15, 5, 2), HAIR[i % 4], at(-0.025, 1.67, 0)); }
      for (const m of [-1, 1]) k.box(0.15, 0.86, 0.14, legs, at(0, 0.43, 0.09 * m), [0, ry, 0]).box(0.1, 0.56, 0.1, top, at(up ? 0.06 : 0, up ? 1.62 : 1.14, 0.25 * m), [0, ry, 0]);
      return k.add(new T.CylinderGeometry(0.2, 0.15, 0.62, 6), top, at(0, 1.14, 0), [0, ry, 0], [0.75, 1, 1.05]).use("plain").add(new T.SphereGeometry(0.125, 7, 5), sk, at(0.01, 1.62, 0)).use("cloth").add(new T.SphereGeometry(0.13, 7, 4), HAIR[i % 4], at(-0.025, 1.67, 0));
    }
    for (const m of [-1, 1]) { k.rod(at(0.05 * m, 0.08, 0.1 * m), at(0, 0.86, 0.09 * m), 0.075, legs, 8).box(0.26, 0.1, 0.11, "#141414", at(0.05 + 0.05 * m, 0.05, 0.1 * m), [0, ry, 0]); k.rod(at(0, 1.38, 0.2 * m), at(0.06 * m, 1.08, 0.27 * m), 0.055, top, 7).use("plain").rod(at(0.06 * m, 1.08, 0.27 * m), at(0.14, 0.84, 0.24 * m), 0.045, sk, 7).use("cloth"); }
    k.add(new T.CylinderGeometry(0.19, 0.15, 0.6, 12), top, at(0, 1.13, 0), [0, ry, 0], [0.75, 1, 1.05]).ball(0.17, top, at(0, 1.4, 0), [0.8, 0.5, 1.2]); k.use("plain").cyl(0.055, 0.06, 0.12, sk, at(0, 1.5, 0), undefined, 8).ball(0.115, sk, at(0.01, 1.64, 0), [0.95, 1.15, 0.85]); o.hat ? k.use("gloss").ball(0.15, o.hat, at(0, 1.7, 0), [1.05, 0.75, 1]).cyl(0.18, 0.18, 0.025, o.hat, at(0.03, 1.69, 0)) : k.use("cloth").ball(0.125, HAIR[i % 4], at(-0.02, 1.68, 0), [1, 1.02, 0.95]); return k;
  }
  const cone = (k, x, y, z) => k.use("plain").add(new T.CylinderGeometry(0.03, 0.2, 0.72, 16), "#e8500f", [x, y + 0.4, z]).cyl(0.088, 0.125, 0.15, "#f2f2ee", [x, y + 0.44, z]).box(0.5, 0.06, 0.5, "#1c1e20", [x, y + 0.03, z]);
  function lampPost(k, w, x, y, z, h = 6) { k.use("steel").cyl(0.06, 0.1, h, "#2f363b", [x, y + h / 2, z], undefined, 10).cyl(0.16, 0.2, 0.5, "#2f363b", [x, y + 0.25, z], undefined, 10).rod([x, y + h, z], [x, y + h + 0.25, z + 1.1], 0.045, "#2f363b").round(0.3, 0.12, 0.7, "#2f363b", [x, y + h + 0.25, z + 1.3], undefined, 0.04); w.box(0.22, 0.03, 0.55, "#fff", [x, y + h + 0.17, z + 1.3]); }

  return { SURF, Kit, group, label, lin, loco, coach, wheelset, sportsCar, saloon, monster, dumper, excavator, jet, person, cone, lampPost, RED, CREAM, DARK, GLASS };
};
