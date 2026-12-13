/* =====================================================================
   world-data.js — بيانات العالم (دوال نقية بلا THREE، قابلة للاختبار في Node)
   عالم واحد متصل: المدينة ← الطريق السريع ← الصحراء ← سفوح الجبال (المرحلة 1)
   المحاور: x شرق، z جنوب، y للأعلى. الاتجاه heading=0 يعني الأمام نحو +z.
   ===================================================================== */
(function (root) {
  'use strict';
  const A = (root.AM1 = root.AM1 || {});

  const B = 80;          // طول البلوك (المسافة بين محاور الشوارع)
  const ROAD_W = 14;     // عرض الشارع
  const CITY_R = 480;    // نصف قطر المدينة
  const BOUND = 1500;    // حد العالم في المرحلة 1
  const HW_END = 1456;   // نهاية الطريق السريع الشرقي
  const CHUNK = 160;     // حجم قطعة التحميل التدريجي

  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

  /* ---------- ضجيج حتمي (نفس النتيجة دائماً لنفس الإحداثيات) ---------- */
  function hash2(ix, iz, seed) {
    let h = Math.imul(ix | 0, 374761393) ^ Math.imul(iz | 0, 668265263) ^ Math.imul(seed | 0, 982451653);
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    h ^= h >>> 16;
    return (h >>> 0) / 4294967296;
  }
  function vnoise(x, z, seed) {
    const ix = Math.floor(x), iz = Math.floor(z), fx = x - ix, fz = z - iz;
    const u = fx * fx * (3 - 2 * fx), v = fz * fz * (3 - 2 * fz);
    const a = hash2(ix, iz, seed), b = hash2(ix + 1, iz, seed);
    const c = hash2(ix, iz + 1, seed), d = hash2(ix + 1, iz + 1, seed);
    return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
  }
  function fbm(x, z, oct, seed) {
    let amp = 0.5, f = 1, s = 0, n = 0;
    for (let i = 0; i < oct; i++) { s += amp * vnoise(x * f, z * f, seed + i); n += amp; amp *= 0.5; f *= 2; }
    return s / n;
  }

  /* ---------- الطريق السريع الشرقي: يبدأ من شارع z=0 ويتعرّج نحو الصحراء ---------- */
  function highwayZ(x) {
    const t = Math.max(0, x - CITY_R);
    return 90 * Math.sin(t * 0.0032) * Math.min(1, t / 300);
  }

  /* ---------- الارتفاع: المدينة مسطّحة، الصحراء كثبان، الشمال جبال، الأطراف حواجز ---------- */
  function heightAt(x, z) {
    const r = Math.hypot(x, z);
    let h = (fbm(x * 0.004, z * 0.004, 3, 1) - 0.5) * 16 + (fbm(x * 0.02, z * 0.02, 2, 2) - 0.5) * 3;
    h += Math.sin(x * 0.012 + fbm(x * 0.003, z * 0.003, 2, 5) * 6) * 2.2;
    h += smooth(-850, -1300, z) * (60 + fbm(x * 0.006, z * 0.006, 4, 7) * 170);   // جبال الشمال
    h *= 1 - (1 - smooth(CITY_R - 20, CITY_R + 220, r));                          // تسطيح المدينة
    if (x > 0 && x < BOUND + 120) h *= smooth(10, 90, Math.abs(z - highwayZ(x))); // تمهيد جوار الطريق
    const m = Math.max(Math.abs(x), Math.abs(z));
    h += smooth(BOUND - 20, BOUND + 250, m) * 100;                                // حاجز حدود العالم
    return h;
  }

  /* ---------- الطرق والأسطح ---------- */
  function onRoad(x, z) {
    if (x * x + z * z <= CITY_R * CITY_R) {
      const fx = Math.abs(x - Math.round(x / B) * B), fz = Math.abs(z - Math.round(z / B) * B);
      if (fx < ROAD_W / 2 || fz < ROAD_W / 2) return true;
    }
    return x > 0 && x <= HW_END + 8 && Math.abs(z - highwayZ(x)) < ROAD_W / 2;
  }
  function surfaceAt(x, z) {
    if (onRoad(x, z)) return 'road';
    return Math.hypot(x, z) < CITY_R + 10 ? 'city' : 'sand';
  }
  /* أقرب نقطة على طريق (لزر «إعادة التموضع») */
  function nearestRoad(x, z) {
    if (Math.hypot(x, z) > CITY_R && x > 0) { const zc = highwayZ(x); return { x, z: zc - 3.5, heading: Math.PI / 2 }; }
    const gx = Math.round(x / B) * B, gz = Math.round(z / B) * B;
    if (Math.abs(x - gx) < Math.abs(z - gz)) return { x: gx - 3.5, z, heading: 0 };
    return { x, z: gz - 3.5, heading: Math.PI / 2 };
  }

  /* رخاوة الرمل 0..1: بقع رمل ناعم في منخفضات الكثبان (تسبب غرز السيارات) */
  function softness(x, z) {
    const r = Math.hypot(x, z); if (r < CITY_R + 80 || onRoad(x, z)) return 0;
    return smooth(0.52, 0.72, fbm(x * 0.012 + 40, z * 0.012 - 17, 2, 31)) * (1 - smooth(14, 40, heightAt(x, z)));
  }

  /* ---------- ألوان الأرض ---------- */
  function groundColor(x, z, h) {
    const r = Math.hypot(x, z), n = fbm(x * 0.05, z * 0.05, 2, 9);
    const cityK = 1 - smooth(CITY_R - 10, CITY_R + 40, r);
    let cr = 0.83 + n * 0.10, cg = 0.68 + n * 0.10, cb = 0.44 + n * 0.08;
    const crest = clamp(h / 10, -1, 1) * 0.05; cr += crest; cg += crest; cb += crest * 0.6;
    const rk = smooth(14, 60, h); cr += (0.44 - cr) * rk; cg += (0.40 - cg) * rk; cb += (0.37 - cb) * rk;
    const sn = smooth(150, 210, h); cr += (0.95 - cr) * sn; cg += (0.96 - cg) * sn; cb += (0.98 - cb) * sn;
    const g = 0.50 + n * 0.08;
    return [cr + (g - cr) * cityK, cg + (g - cg) * cityK, cb + (g + 0.02 - cb) * cityK];
  }

  /* ---------- مباني المدينة: كل بلوك = 4 قطع (مبنى أو حديقة) ---------- */
  const lotCache = new Map();
  function blockLots(bx, bz) {
    const key = bx + ',' + bz;
    let v = lotCache.get(key);
    if (v) return v;
    v = [];
    const cx = bx * B + B / 2, cz = bz * B + B / 2, rc = Math.hypot(cx, cz);
    if (rc < CITY_R - 45) {
      if (bx === 0 && bz === 0) {
        v.push({ kind: 'building', x: cx, z: cz, w: 40, d: 40, h: 230, tint: 0 });   // البرج المحوري
      } else {
        for (let i = 0; i < 4; i++) {
          const lx = bx * B + 7 + (i % 2) * 33 + 16.5 + (hash2(bx * 5 + i, bz, 21) - 0.5) * 3;
          const lz = bz * B + 7 + (i >> 1) * 33 + 16.5 + (hash2(bx, bz * 5 + i, 22) - 0.5) * 3;
          const rl = Math.hypot(lx, lz);
          if (rl > CITY_R - 30) continue;
          const pr = hash2(bx * 31 + i, bz * 17 + i * 5, 3);
          if (pr < 0.10) { v.push({ kind: 'park', x: lx, z: lz }); continue; }
          const rh = hash2(bx * 13 + i, bz * 7 + i * 11, 4);
          const h = rl < 210 ? 45 + Math.pow(rh, 1.6) * 150 : rl < 350 ? 22 + rh * 55 : 8 + rh * 22;
          v.push({ kind: 'building', x: lx, z: lz,
            w: 17 + hash2(bx + i, bz * 3, 5) * 10, d: 17 + hash2(bx * 3, bz + i, 6) * 10,
            h, tint: Math.floor(hash2(bx * 9 + i, bz * 9, 8) * 5) });
        }
      }
    }
    lotCache.set(key, v);
    return v;
  }

  /* تصادم دائرة مع مستطيلات المباني: يعيد {nx,nz,pen} أو null */
  function collide(x, z, r) {
    if (x * x + z * z > (CITY_R + 20) * (CITY_R + 20)) return null;
    let best = null;
    for (let bx = Math.floor((x - r) / B); bx <= Math.floor((x + r) / B); bx++) {
      for (let bz = Math.floor((z - r) / B); bz <= Math.floor((z + r) / B); bz++) {
        for (const l of blockLots(bx, bz)) {
          if (l.kind !== 'building') continue;
          const hw = l.w / 2, hd = l.d / 2;
          const qx = clamp(x, l.x - hw, l.x + hw), qz = clamp(z, l.z - hd, l.z + hd);
          let dx = x - qx, dz = z - qz, d2 = dx * dx + dz * dz;
          if (d2 >= r * r) continue;
          let nx, nz, pen;
          if (d2 > 1e-8) { const d = Math.sqrt(d2); nx = dx / d; nz = dz / d; pen = r - d; }
          else {   // المركز داخل المبنى: ادفع من أقرب ضلع
            const px = hw - Math.abs(x - l.x), pz = hd - Math.abs(z - l.z);
            if (px < pz) { nx = Math.sign(x - l.x) || 1; nz = 0; pen = px + r; } else { nx = 0; nz = Math.sign(z - l.z) || 1; pen = pz + r; }
          }
          if (!best || pen > best.pen) best = { nx, nz, pen };
        }
      }
    }
    return best;
  }

  /* ---------- عناصر البيئة (نخيل، صبّار، صخور) لكل قطعة ---------- */
  function chunkProps(cx, cz) {
    const out = [], x0 = cx * CHUNK, z0 = cz * CHUNK, cell = 32;
    for (let i = 0; i < CHUNK / cell; i++) for (let j = 0; j < CHUNK / cell; j++) {
      const gx = x0 / cell + i, gz = z0 / cell + j, v = hash2(gx, gz, 41);
      const x = (gx + 0.15 + hash2(gx, gz, 42) * 0.7) * cell, z = (gz + 0.15 + hash2(gx, gz, 43) * 0.7) * cell;
      if (Math.hypot(x, z) < CITY_R + 60) continue;
      if (x > 0 && Math.abs(z - highwayZ(x)) < 14) continue;
      const h = heightAt(x, z);
      let type = null;
      if (h > 20) { if (v < 0.22) type = 'rock'; }
      else if (v < 0.035) type = 'palm'; else if (v < 0.08) type = 'cactus'; else if (v < 0.15) type = 'rock';
      if (type) out.push({ type, x, z, y: h, s: 0.7 + hash2(gx, gz, 44) * 0.9, rot: hash2(gx, gz, 45) * 6.28 });
    }
    return out;
  }

  A.WorldData = { B, ROAD_W, CITY_R, BOUND, HW_END, CHUNK, clamp, smooth, hash2, fbm, highwayZ,
    heightAt, onRoad, surfaceAt, softness, nearestRoad, groundColor, blockLots, collide, chunkProps };
})(typeof window !== 'undefined' ? window : globalThis);
