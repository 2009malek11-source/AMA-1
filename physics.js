/* =====================================================================
   physics.js — قيادة أركيد متوسطة الواقعية (نقية بلا THREE، قابلة للاختبار في Node)
   نموذج الدراجة + حدّ تماسك + نوع الدفع (2WD/4WD) + إطارات + رمل ناعم (غرز) + تعليق نابضي
   + وقود + تلف. الوحدات: م، م/ث، لتر.
   ===================================================================== */
(function (root) {
  'use strict';
  const A = (root.AM1 = root.AM1 || {});
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  // معامل التماسك: [سطح][إطار]
  const MU = { road: { street: 1, allroad: 0.95, offroad: 0.85 }, city: { street: 1, allroad: 0.95, offroad: 0.85 }, sand: { street: 0.5, allroad: 0.7, offroad: 0.95 } };
  const DRIVE_SHARE = { fwd: 0.55, rwd: 0.5, awd: 1, '4wd': 1 };

  function spawn(spec, x, z, heading, state) {
    state = state || {};
    return { spec, x, z, y: A.WorldData.heightAt(x, z), yv: 0, heading: heading || 0, speed: 0, steer: 0, pitch: 0, roll: 0, yaw: 0, latAcc: 0, acc: 0, hit: 0, dist: 0,
      atBound: false, braking: false, surface: 'road', fuel: state.fuel != null ? state.fuel : spec.tank * 0.6, cond: state.cond != null ? state.cond : 100,
      sink: 0, stuck: false, wheelspin: false, noFuel: false, lastDir: 0, soft: 0, traction: 1, obstacles: null };
  }

  function step(c, inp, dt) {
    const W = A.WorldData, s = c.spec;
    const surf = W.surfaceAt(c.x, c.z), sand = surf === 'sand', soft = sand ? W.softness(c.x, c.z) : 0;
    c.surface = surf; c.soft = soft;
    const pf = 0.6 + 0.4 * c.cond / 100;                                  // أداء حسب الحالة
    const vmax = s.maxSpeed / 3.6 * pf * (sand ? (s.tire === 'offroad' ? 0.92 : s.tire === 'allroad' ? 0.82 : 0.68) : 1);
    c.noFuel = c.fuel <= 0;
    const th = c.noFuel ? 0 : clamp(inp.throttle || 0, 0, 1), br = clamp(inp.brake || 0, 0, 1);
    let v = c.speed, a = 0;

    // --- التماسك: سطح × إطار × نوع الدفع × رخاوة ---
    const share = DRIVE_SHARE[s.drive] || 0.5, mu = MU[surf][s.tire] * (1 - 0.5 * soft);
    const aTrac = mu * 9.8 * (0.5 + share);                                // أقصى تسارع تتحمله العجلات
    c.traction = clamp(aTrac / 10, 0, 1);
    const engine = s.accel * pf * (c.stuck ? 0.05 : 1) * Math.max(0, 1 - Math.pow(Math.max(v, 0) / vmax, 3));
    c.wheelspin = th > 0 && v < 12 && engine * th > aTrac;
    if (th > 0) a += v >= -0.2 ? Math.min(engine * th, aTrac) : s.brake * th;
    if (br > 0) a += v > 0.4 ? -s.brake * br * Math.min(1, mu + 0.3) : -s.accel * 0.45 * br * Math.max(0, 1 - Math.abs(v) / (vmax * 0.28)) * (c.stuck ? 0.05 : 1);
    if (v > vmax) a -= (v - vmax) * 0.8;
    const v0 = v; v += a * dt;

    // --- الاحتكاك ومقاومة الأرض (الرمل الناعم يزيدها) ---
    let fr = (sand ? (s.tire === 'offroad' ? 0.9 : 2.0) * (1 + soft * 1.5) : 0.35) + Math.abs(v) * 0.02;
    if (inp.handbrake) fr += s.brake * 0.6;
    const dv = fr * dt; if (Math.abs(v) <= dv) { if (!th && !br) v = 0; } else v -= Math.sign(v) * dv;

    // --- الغرز في الرمل: يزيد عند البطء مع تماسك ضعيف، ويتحرّر بالتأرجح (أمام/خلف) أو بالزخم ---
    const bog = soft * clamp(1 - aTrac / 6, 0, 1);
    if (sand && Math.abs(v) < 7) c.sink += bog * dt * 0.6 * (c.stuck ? 0.4 : 1) * (th > 0 || br > 0 ? 1 : 0.2); else if (Math.abs(v) > 9) c.sink -= dt * 0.4;
    const dir = th > 0 ? 1 : br > 0 ? -1 : 0;
    if (c.stuck && dir !== 0 && c.lastDir !== 0 && dir !== c.lastDir) c.sink -= (s.drive === '4wd' || s.drive === 'awd') ? 0.28 : 0.18;
    if (dir !== 0) c.lastDir = dir;
    c.sink = clamp(c.sink, 0, 1);
    if (!c.stuck && c.sink >= 1) { c.stuck = true; v *= 0.2; } else if (c.stuck && c.sink < 0.5) c.stuck = false;
    c.acc = (v - v0) / dt; c.braking = br > 0 && v > 0.4 || !!inp.handbrake;

    // --- التوجيه ---
    const av = Math.abs(v), target = (inp.steer || 0) * 0.62 / (1 + Math.pow(av / s.steerRef, 2));
    c.steer += (target - c.steer) * Math.min(1, dt * 8);
    let w = av > 0.05 ? v * Math.tan(c.steer) / s.wheelbase : 0;
    const limit = 9.8 * s.grip * clamp(mu, 0.3, 1) * (inp.handbrake ? 0.7 : 1);
    if (av > 0.5 && Math.abs(w * av) > limit) w = Math.sign(w) * limit / av;
    c.heading += w * dt; c.yaw = w; c.latAcc = w * v;

    let fx = Math.sin(c.heading), fz = Math.cos(c.heading);
    c.x += fx * v * dt; c.z += fz * v * dt;

    // --- التصادم: مباني + عوائق ديناميكية (سيارات مركونة) ---
    c.hit = 0;
    const rad = s.width / 2 + 0.25, off = Math.max(0, s.length / 2 - rad), obs = c.obstacles;
    const react = (hit) => { c.x += hit.nx * hit.pen; c.z += hit.nz * hit.pen; const d = fx * hit.nx + fz * hit.nz; if (v * d < 0) { c.hit = Math.max(c.hit, Math.abs(v * d)); v *= Math.max(0, 1 - d * d) * 0.92; } };
    for (const sg of [1, -1]) {
      for (let it = 0; it < 2; it++) { const hit = W.collide(c.x + fx * off * sg, c.z + fz * off * sg, rad); if (!hit) break; react(hit); }
      if (obs) for (const o of obs) { const px = c.x + fx * off * sg, pz = c.z + fz * off * sg, dx = px - o.x, dz = pz - o.z, d2 = dx * dx + dz * dz, rr = rad + o.r; if (d2 < rr * rr && d2 > 1e-6) { const d = Math.sqrt(d2); react({ nx: dx / d, nz: dz / d, pen: rr - d }); } }
    }
    if (c.hit > 4) c.cond = Math.max(5, c.cond - c.hit * 0.35);          // تلف عند الاصطدام القوي

    const lim = W.BOUND - 15; c.atBound = false;
    if (Math.abs(c.x) > lim || Math.abs(c.z) > lim) { c.x = clamp(c.x, -lim, lim); c.z = clamp(c.z, -lim, lim); v *= 0.6; c.atBound = true; c.hit = Math.max(c.hit, 2); }

    // --- التعليق: نابض/مخمّد للارتفاع، وميلان من أربع نقاط ---
    fx = Math.sin(c.heading); fz = Math.cos(c.heading);
    const L = s.length / 2, Wd = s.width / 2, rx = Math.cos(c.heading), rz = -Math.sin(c.heading);
    const hf = W.heightAt(c.x + fx * L, c.z + fz * L), hb = W.heightAt(c.x - fx * L, c.z - fz * L);
    const hp = W.heightAt(c.x + rx * Wd, c.z + rz * Wd), hn = W.heightAt(c.x - rx * Wd, c.z - rz * Wd);
    const k = Math.min(1, dt * 10), tgt = (hf + hb + hp + hn) / 4 - c.sink * 0.28, su = s.susp || { k: 100, d: 11, travel: 0.15 };
    c.pitch += (-Math.atan2(hf - hb, s.length) - c.pitch) * k; c.roll += (Math.atan2(hp - hn, s.width) - c.roll) * k;
    c.yv += (su.k * (tgt - c.y) - su.d * c.yv) * dt; c.y += c.yv * dt; c.y = clamp(c.y, tgt - su.travel - 0.3, tgt + su.travel + 0.3);

    // --- الوقود ---
    const sp = Math.abs(v); c.fuel = Math.max(0, c.fuel - ((sp * s.cons / 100000) * (1 + 0.9 * th * (sand ? 1.5 : 1)) + 0.0004 + th * 0.0008) * dt);
    c.dist += sp * dt; c.speed = v;
  }
  A.Physics = { spawn, step };
})(typeof window !== 'undefined' ? window : globalThis);
