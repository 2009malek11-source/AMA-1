/* =====================================================================
   world.js — عرض العالم المتصل بتحميل تدريجي لقطع 160م في الخلفية
   (تضاريس + طرق + مباني + نخيل/صخور + سماء). لا شاشات تحميل أثناء القيادة.
   ===================================================================== */
(function (root) {
  'use strict';
  const A = (root.AM1 = root.AM1 || {}), T = root.THREE, W = A.WorldData, CH = W.CHUNK;

  /* ---------- أداة دمج الهندسة في Mesh واحد (لتقليل عدد الرسمات) ---------- */
  function Merger() {
    const m = { p: [], n: [], c: [], uv: [] };
    m.add = function (geo, matrix, color) {
      const g = (geo.index ? geo.toNonIndexed() : geo.clone()); g.applyMatrix4(matrix);
      const P = g.attributes.position, N = g.attributes.normal, U = g.attributes.uv, col = new T.Color(color);
      for (let i = 0; i < P.count; i++) {
        m.p.push(P.getX(i), P.getY(i), P.getZ(i)); m.n.push(N.getX(i), N.getY(i), N.getZ(i));
        m.c.push(col.r, col.g, col.b); m.uv.push(U ? U.getX(i) : 0, U ? U.getY(i) : 0);
      }
      g.dispose();
    };
    m.empty = () => m.p.length === 0;
    m.geometry = function () {
      const g = new T.BufferGeometry();
      g.setAttribute('position', new T.Float32BufferAttribute(m.p, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(m.n, 3));
      g.setAttribute('color', new T.Float32BufferAttribute(m.c, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(m.uv, 2));
      return g;
    };
    return m;
  }

  /* ---------- الخامات (تُنشأ مرة واحدة) ---------- */
  function canvasTex(w, h, draw) { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new T.CanvasTexture(c); t.wrapS = t.wrapT = T.RepeatWrapping; t.anisotropy = 4; return t; }
  function makeMaterials() {
    const win = canvasTex(128, 128, (g, w, h) => {              // واجهة زجاجية: 4×4 نوافذ
      g.fillStyle = '#e9eef4'; g.fillRect(0, 0, w, h);
      for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) {
        const x = 6 + i * 30, y = 6 + j * 30, k = 0.7 + Math.random() * 0.3;
        g.fillStyle = 'rgb(' + (70 * k | 0) + ',' + (105 * k | 0) + ',' + (140 * k | 0) + ')'; g.fillRect(x, y, 24, 22);
        g.fillStyle = 'rgba(255,255,255,.25)'; g.fillRect(x, y, 24, 5);
      }
    });
    const road = canvasTex(128, 128, (g, w, h) => {              // أسفلت: خط أصفر متقطع في المنتصف وحافتان بيضاوان
      g.fillStyle = '#2b2e34'; g.fillRect(0, 0, w, h);
      for (let i = 0; i < 700; i++) { g.fillStyle = 'rgba(255,255,255,' + Math.random() * 0.05 + ')'; g.fillRect(Math.random() * w, Math.random() * h, 2, 2); }
      g.fillStyle = '#d8d8d8'; g.fillRect(7, 0, 3, h); g.fillRect(w - 10, 0, 3, h);
      g.fillStyle = '#e8c53a'; g.fillRect(w / 2 - 2, 8, 4, 48); g.fillRect(w / 2 - 2, 72, 4, 48);
    });
    return {
      terrain: new T.MeshLambertMaterial({ vertexColors: true }),
      road: new T.MeshLambertMaterial({ map: road, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }),
      pad: new T.MeshLambertMaterial({ color: 0x2b2e34, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }),
      building: new T.MeshLambertMaterial({ map: win, vertexColors: true }),
      prop: new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide })
    };
  }

  const TINTS = [0xbfd4e6, 0xa9c0d6, 0xdad4c6, 0x9fb3c8, 0xcbced3];
  const _m = new T.Matrix4(), _q = new T.Quaternion(), _e = new T.Euler(), _p = new T.Vector3(), _s = new T.Vector3();
  function mat(px, py, pz, rx, ry, rz, sx, sy, sz) { _e.set(rx, ry, rz); _q.setFromEuler(_e); return new T.Matrix4().compose(_p.set(px, py, pz), _q, _s.set(sx, sy, sz)); }

  /* ---------- تضاريس القطعة ---------- */
  function terrainGeo(x0, z0, seg) {
    const n = seg + 1, step = CH / seg, pos = new Float32Array(n * n * 3), nor = new Float32Array(n * n * 3), col = new Float32Array(n * n * 3), e = 2;
    let k = 0;
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++, k += 3) {
      const x = x0 + i * step, z = z0 + j * step, h = W.heightAt(x, z);
      pos[k] = x; pos[k + 1] = h; pos[k + 2] = z;
      let nx = W.heightAt(x - e, z) - W.heightAt(x + e, z), nz = W.heightAt(x, z - e) - W.heightAt(x, z + e), ny = 2 * e; const l = Math.hypot(nx, ny, nz);
      nor[k] = nx / l; nor[k + 1] = ny / l; nor[k + 2] = nz / l;
      const c = W.groundColor(x, z, h); col[k] = c[0]; col[k + 1] = c[1]; col[k + 2] = c[2];
    }
    const idx = [];
    for (let j = 0; j < seg; j++) for (let i = 0; i < seg; i++) { const a = j * n + i, b = a + 1, c = a + n, d = c + 1; idx.push(a, c, b, b, c, d); }
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.BufferAttribute(pos, 3)); g.setAttribute('normal', new T.BufferAttribute(nor, 3)); g.setAttribute('color', new T.BufferAttribute(col, 3));
    g.setIndex(idx); return g;
  }

  /* ---------- شريط طريق على طول مسار (إحداثيات uv عالمية لتتطابق الحدود بين القطع) ---------- */
  function addStrip(M, pts, width, axis) {
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i], b = pts[i + 1]; let dx = b.x - a.x, dz = b.z - a.z; const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l;
      const nx = -dz * width / 2, nz = dx * width / 2, va = (axis === 'x' ? a.x : a.z) / 20, vb = (axis === 'x' ? b.x : b.z) / 20;
      const q = [[a.x - nx, a.y, a.z - nz, 0, va], [a.x + nx, a.y, a.z + nz, 1, va], [b.x - nx, b.y, b.z - nz, 0, vb], [b.x + nx, b.y, b.z + nz, 1, vb]];
      const tri = [0, 2, 1, 1, 2, 3];
      for (const t of tri) { M.p.push(q[t][0], q[t][1], q[t][2]); M.n.push(0, 1, 0); M.c.push(1, 1, 1); M.uv.push(q[t][3], q[t][4]); }
    }
  }
  function runs(pts, ok) { const out = []; let cur = []; for (const p of pts) { if (ok(p)) cur.push(p); else { if (cur.length > 1) out.push(cur); cur = []; } } if (cur.length > 1) out.push(cur); return out; }

  function roadsFor(cx, cz, mats, group) {
    const x0 = cx * CH, z0 = cz * CH, x1 = x0 + CH, z1 = z0 + CH, B = W.B, R = W.CITY_R, M = Merger(), pads = Merger();
    const inCity = p => Math.hypot(p.x, p.z) <= R;
    // شوارع عمودية (x ثابت) وأفقية (z ثابت)
    for (let k = Math.ceil(x0 / B); k * B < x1; k++) {
      const x = k * B; if (Math.abs(x) > R) continue; const pts = [];
      for (let z = z0; z <= z1 + 0.1; z += 10) pts.push({ x, z, y: W.heightAt(x, z) + 0.06 });
      for (const r of runs(pts, inCity)) addStrip(M, r, W.ROAD_W, 'z');
    }
    for (let m = Math.ceil(z0 / B); m * B < z1; m++) {
      const z = m * B; if (Math.abs(z) > R) continue; const pts = [];
      for (let x = x0; x <= x1 + 0.1; x += 10) pts.push({ x, z, y: W.heightAt(x, z) + 0.06 });
      for (const r of runs(pts, p => inCity(p) && !(m === 0 && p.x >= 0))) addStrip(M, r, W.ROAD_W, 'x');
    }
    // الطريق السريع الشرقي (يبدأ من تقاطع المركز ويستمر عبر الصحراء)
    if (x1 > 0 && x0 < W.HW_END) {
      const pts = []; for (let x = Math.max(0, x0); x <= Math.min(x1, W.HW_END) + 0.1; x += 8) { const z = W.highwayZ(x); pts.push({ x, z, y: W.heightAt(x, z) + 0.06 }); }
      if (pts.length > 1) addStrip(M, pts, W.ROAD_W, 'x');
    }
    // بلاطات التقاطعات (أسفلت بلا خطوط)
    for (let i = Math.ceil(x0 / B); i * B < x1; i++) for (let j = Math.ceil(z0 / B); j * B < z1; j++) {
      const x = i * B, z = j * B; if (Math.hypot(x, z) > R - 6) continue;
      pads.add(new T.PlaneGeometry(W.ROAD_W + 0.2, W.ROAD_W + 0.2).rotateX(-Math.PI / 2), mat(x, W.heightAt(x, z) + 0.08, z, 0, 0, 0, 1, 1, 1), 0xffffff);
    }
    if (!M.empty()) { const me = new T.Mesh(M.geometry(), mats.road); me.receiveShadow = true; group.add(me); }
    if (!pads.empty()) { const me = new T.Mesh(pads.geometry(), mats.pad); me.receiveShadow = true; group.add(me); }
  }

  /* ---------- المباني ---------- */
  function buildingGeo(b) {
    const g = new T.BoxGeometry(b.w, b.h, b.d), uv = g.attributes.uv;
    for (let f = 0; f < 6; f++) for (let k = 0; k < 4; k++) {          // وجوه Box: +x,-x,+y,-y,+z,-z
      const i = f * 4 + k; let u = uv.getX(i), v = uv.getY(i);
      if (f < 2) { u *= b.d / 9; v *= b.h / 14; } else if (f >= 4) { u *= b.w / 9; v *= b.h / 14; } else { u = 0.02; v = 0.02; }
      uv.setXY(i, u, v);
    }
    return g;
  }

  /* ---------- عناصر البيئة ---------- */
  const _cyl = new T.CylinderGeometry(0.18, 0.3, 6, 6).translate(0, 3, 0), _leaf = new T.BoxGeometry(0.4, 0.06, 3.2).translate(0, 0, 1.6);
  const _rock = new T.IcosahedronGeometry(1, 0), _cac = new T.CylinderGeometry(0.28, 0.34, 3, 7).translate(0, 1.5, 0), _arm = new T.BoxGeometry(0.22, 1.0, 0.22);
  function addPalm(M, x, y, z, s, rot) {
    M.add(_cyl, mat(x, y, z, 0, rot, 0.05, s, s, s), 0x7a5a3a);
    for (let i = 0; i < 7; i++) {
      const base = new T.Matrix4().multiply(mat(x, y + 6 * s, z, 0, rot + i * 0.898, 0, s, s, s)).multiply(mat(0, 0, 0, 0.45, 0, 0, 1, 1, 1));
      M.add(_leaf, base, 0x3f8f3a);
    }
  }
  function addProp(M, p) {
    if (p.type === 'palm') addPalm(M, p.x, p.y, p.z, p.s, p.rot);
    else if (p.type === 'rock') M.add(_rock, mat(p.x, p.y + 0.2 * p.s, p.z, 0, p.rot, 0, 1.6 * p.s, 1.1 * p.s, 1.3 * p.s), p.y > 20 ? 0x6d6a66 : 0x9b8362);
    else { M.add(_cac, mat(p.x, p.y, p.z, 0, p.rot, 0, p.s, p.s, p.s), 0x3d7a45); M.add(_arm, mat(p.x + 0.55 * p.s, p.y + 1.7 * p.s, p.z, 0, p.rot, 0, p.s, p.s, p.s), 0x3d7a45); }
  }

  /* ---------- بناء قطعة كاملة ---------- */
  function buildChunk(cx, cz, seg, mats) {
    const group = new T.Group(), x0 = cx * CH, z0 = cz * CH;
    const terr = new T.Mesh(terrainGeo(x0, z0, seg), mats.terrain); terr.receiveShadow = true; group.add(terr);
    roadsFor(cx, cz, mats, group);
    const bm = Merger(), pm = Merger();
    for (let bx = Math.floor(x0 / W.B); bx * W.B < x0 + CH; bx++) for (let bz = Math.floor(z0 / W.B); bz * W.B < z0 + CH; bz++) {
      const mx = bx * W.B + W.B / 2, mz = bz * W.B + W.B / 2; if (mx < x0 || mx >= x0 + CH || mz < z0 || mz >= z0 + CH) continue;
      for (const l of W.blockLots(bx, bz)) {
        if (l.kind === 'building') bm.add(buildingGeo(l), mat(l.x, l.h / 2, l.z, 0, 0, 0, 1, 1, 1), TINTS[l.tint % TINTS.length]);
        else for (let i = 0; i < 4; i++) addPalm(pm, l.x + (i % 2 ? 8 : -8), 0, l.z + (i > 1 ? 8 : -8), 0.9 + (i % 3) * 0.15, i * 1.7);
      }
    }
    for (const p of W.chunkProps(cx, cz)) addProp(pm, p);
    if (!bm.empty()) { const me = new T.Mesh(bm.geometry(), mats.building); me.castShadow = false; me.receiveShadow = true; group.add(me); }
    if (!pm.empty()) group.add(new T.Mesh(pm.geometry(), mats.prop));
    return group;
  }

  /* ---------- السماء: ثلاث إعدادات لوقت اليوم ---------- */
  const SKY = {
    day:    { stops: [[0, '#1f63c4'], [0.45, '#6fb0ea'], [0.5, '#cfe3f2'], [0.55, '#d9cfae'], [1, '#d9cfae']], fog: 0xcfe3f2, hemi: [0xdcecff, 0xb59a6b, 0.85], sun: [0xfff1d6, 0.95], night: false },
    sunset: { stops: [[0, '#2a2f6e'], [0.42, '#d0617a'], [0.5, '#f5a05a'], [0.55, '#8a6a58'], [1, '#6a5040']], fog: 0xe3a37c, hemi: [0xffc99a, 0x6a4a5a, 0.7], sun: [0xff9a55, 0.9], night: false },
    night:  { stops: [[0, '#020611'], [0.45, '#0a1a38'], [0.5, '#16305a'], [0.55, '#0a1424'], [1, '#0a1424']], fog: 0x0a1830, hemi: [0x4a6aa8, 0x1a2030, 0.5], sun: [0x8fa8ff, 0.35], night: true }
  };
  function skyTexture(name) {
    const p = SKY[name] || SKY.day, c = document.createElement('canvas'); c.width = 4; c.height = 256; const g = c.getContext('2d'), gr = g.createLinearGradient(0, 0, 0, 256);
    p.stops.forEach(s => gr.addColorStop(s[0], s[1])); g.fillStyle = gr; g.fillRect(0, 0, 4, 256);
    if (p.night) { g.fillStyle = '#fff'; for (let i = 0; i < 60; i++) g.fillRect(Math.random() * 4, Math.random() * 110, 1, 1); }
    return new T.CanvasTexture(c);
  }
  function createSky(name) {
    const m = new T.Mesh(new T.SphereGeometry(3000, 24, 16), new T.MeshBasicMaterial({ map: skyTexture(name), side: T.BackSide, fog: false, depthWrite: false }));
    m.renderOrder = -1; return m;
  }
  function setSky(mesh, name) { const old = mesh.material.map; mesh.material.map = skyTexture(name); mesh.material.needsUpdate = true; if (old && old.dispose) old.dispose(); return SKY[name] || SKY.day; }

  /* ---------- مدير القطع ---------- */
  function createWorld(scene, quality) {
    const mats = makeMaterials(), chunks = new Map(), group = new T.Group(); scene.add(group);
    let radius = quality.radius, seg = quality.seg, lastKey = '', queue = [];
    const inRange = (cx, cz) => Math.max(Math.abs(cx * CH + CH / 2), Math.abs(cz * CH + CH / 2)) <= W.BOUND + 480;

    function plan(px, pz) {
      const pcx = Math.floor(px / CH), pcz = Math.floor(pz / CH), want = new Map();
      for (let i = -radius; i <= radius; i++) for (let j = -radius; j <= radius; j++) {
        if (i * i + j * j > (radius + 0.5) * (radius + 0.5) || !inRange(pcx + i, pcz + j)) continue; want.set((pcx + i) + ',' + (pcz + j), i * i + j * j);
      }
      for (const [k, c] of chunks) if (!want.has(k) && !c.keep) { group.remove(c.group); c.group.traverse(o => { if (o.geometry) o.geometry.dispose(); }); chunks.delete(k); }
      queue = [...want.entries()].filter(([k]) => !chunks.has(k)).sort((a, b) => a[1] - b[1]).map(e => e[0]);
    }
    function buildNext(n) {
      let done = 0; while (queue.length && done < n) { const k = queue.shift(); if (chunks.has(k)) continue; const [cx, cz] = k.split(',').map(Number); const g = buildChunk(cx, cz, seg, mats); group.add(g); chunks.set(k, { group: g }); done++; }
      return done;
    }
    return {
      group, mats,
      /* يُستدعى كل إطار: يعيد التخطيط عند عبور حدود قطعة، ويبني قطعتين كحد أقصى لكل إطار */
      update(px, pz) { const key = Math.floor(px / CH) + ',' + Math.floor(pz / CH); if (key !== lastKey) { lastKey = key; plan(px, pz); } buildNext(2); },
      /* تحميل مسبق قبل بدء اللعب مع نسبة تقدم */
      preload(px, pz, onProgress) {
        plan(px, pz); const total = queue.length || 1;
        return new Promise(res => { (function tick() { buildNext(3); onProgress && onProgress(1 - queue.length / total); if (queue.length) setTimeout(tick, 0); else res(); })(); });
      },
      setQuality(q) { radius = q.radius; seg = q.seg; lastKey = ''; },
      viewDistance() { return radius * CH; },
      dispose() { chunks.forEach(c => { group.remove(c.group); c.group.traverse(o => { if (o.geometry) o.geometry.dispose(); }); }); chunks.clear(); scene.remove(group); }
    };
  }

  A.World = { create: createWorld, createSky, setSky, SKY };
})(typeof window !== 'undefined' ? window : globalThis);
