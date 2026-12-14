/* =====================================================================
   vehicles.js — بناء مجسمات مركبات AMA-1 ثلاثية الأبعاد (إجرائياً، بدون ملفات خارجية)
   كل مركبة تُبنى من أشكال بسيطة مدمجة؛ الاتجاه المحلي: الأمام +z، الأعلى +y.
   ===================================================================== */
(function (root) {
  'use strict';
  const A = (root.AM1 = root.AM1 || {}), T = root.THREE;

  /* ---------- بيئة انعكاس (تُنشأ مرة واحدة من تدرّج سماء + ألواح إضاءة) لإعطاء الطلاء لمعاناً واقعياً ---------- */
  let ENV = null;
  function initEnv(renderer) {
    try {
      const c = document.createElement('canvas'); c.width = 512; c.height = 256; const g = c.getContext('2d'), gr = g.createLinearGradient(0, 0, 0, 256);
      gr.addColorStop(0, '#6fa8e8'); gr.addColorStop(0.45, '#dcefff'); gr.addColorStop(0.5, '#fff6e0'); gr.addColorStop(0.56, '#6a6a60'); gr.addColorStop(1, '#2a2a28'); g.fillStyle = gr; g.fillRect(0, 0, 512, 256);
      g.fillStyle = '#ffffff'; g.fillRect(60, 40, 90, 30); g.fillRect(300, 30, 140, 22);                                  // ألواح إضاءة (softbox)
      const sc = new T.Scene(), sp = new T.Mesh(new T.SphereGeometry(50, 32, 16), new T.MeshBasicMaterial({ map: new T.CanvasTexture(c), side: T.BackSide })); sc.add(sp);
      const pm = new T.PMREMGenerator(renderer); ENV = pm.fromScene(sc).texture; pm.dispose();
    } catch (e) { ENV = null; }
    A.Vehicles.env = ENV; return ENV;
  }
  const glass = new T.MeshPhongMaterial({ color: 0x0b1620, shininess: 140, specular: 0xbfe0ff, transparent: true, opacity: 0.88 });
  const dark = new T.MeshLambertMaterial({ color: 0x15171b });
  const tire = new T.MeshLambertMaterial({ color: 0x0c0c0e });
  const rimM = new T.MeshPhongMaterial({ color: 0xc9d1da, shininess: 90 });
  const headM = new T.MeshBasicMaterial({ color: 0xfff3c8 });
  const whiteM = new T.MeshPhongMaterial({ color: 0xf2f2f2, shininess: 40 });

  /* شعار AMA-1 (يُرسم على Canvas مرة واحدة) */
  let _logoTex = null, _blobTex = null;
  function logoTex() {
    if (_logoTex) return _logoTex;
    const c = document.createElement('canvas'); c.width = 256; c.height = 128;
    const g = c.getContext('2d'); g.fillStyle = '#0b1424'; g.fillRect(0, 0, 256, 128);
    g.strokeStyle = '#1ed1b0'; g.lineWidth = 6; g.strokeRect(4, 4, 248, 120);
    g.fillStyle = '#e8f4ff'; g.font = '800 56px Orbitron, Arial'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('AMA-1', 128, 68);
    return (_logoTex = new T.CanvasTexture(c));
  }
  function blobTex() {   // ظل دائري ناعم تحت المركبة (يعمل حتى مع إيقاف الظلال)
    if (_blobTex) return _blobTex;
    const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d');
    const gr = g.createRadialGradient(64, 64, 8, 64, 64, 62); gr.addColorStop(0, 'rgba(0,0,0,.55)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 128, 128); return (_blobTex = new T.CanvasTexture(c));
  }

  /* صندوق مُضيَّق السقف (للزجاج الأمامي المائل) */
  function tbox(w, h, l, topW, topL, shiftZ) {
    const g = new T.BoxGeometry(w, h, l), p = g.attributes.position;
    for (let i = 0; i < p.count; i++) if (p.getY(i) > 0) { p.setX(i, p.getX(i) * topW); p.setZ(i, p.getZ(i) * topL + (shiftZ || 0)); }
    g.computeVertexNormals(); return g;
  }
  function box(parent, mat, w, h, l, x, y, z) { const m = new T.Mesh(new T.BoxGeometry(w, h, l), mat); m.position.set(x, y, z); m.castShadow = true; parent.add(m); return m; }

  function build(spec, paintHex) {
    const v = spec.v, root3 = new T.Group(), chassis = new T.Group(); root3.add(chassis);
    const paint = [], mkPaint = () => { const m = ENV ? new T.MeshStandardMaterial({ color: paintHex, metalness: 0.55, roughness: 0.28, envMap: ENV, envMapIntensity: 1.1 }) : new T.MeshPhongMaterial({ color: paintHex, shininess: 90, specular: 0x555555 }); paint.push(m); return m; };
    const P = mkPaint(), ex = v.extras, has = k => ex.indexOf(k) >= 0;
    const { L, W, bh, clr, r } = v, wheels = [], front = [], ud = { wheels, front, paint, lb: null, tail: null };
    const ww = Math.min(0.32, r * 0.6);

    /* ----- الهيكل ----- */
    if (has('truck')) buildTruck(chassis, v, mkPaint(), ud);
    else if (has('cage')) {                                   // عربة صحراء: حوض منخفض + قفص حماية
      box(chassis, dark, W * 0.92, 0.18, L * 0.96, 0, clr + 0.05, 0);
      const t = new T.Mesh(new T.BoxGeometry(W, bh, L * 0.62), P); t.position.set(0, clr + 0.2 + bh / 2, L * 0.12); t.castShadow = true; chassis.add(t);
      box(chassis, dark, W * 0.8, 0.5, L * 0.28, 0, clr + 0.45, -L * 0.34);               // المحرك
      const barY = clr + 0.2 + bh, top = barY + 0.85;
      for (const sx of [-1, 1]) for (const sz of [0.34, -0.14]) box(chassis, dark, 0.06, 0.85, 0.06, sx * W * 0.4, barY + 0.42, L * sz);
      box(chassis, dark, W * 0.8, 0.06, L * 0.5, 0, top, L * 0.1);
      for (const sx of [-1, 1]) box(chassis, dark, 0.06, 0.06, L * 0.5, sx * W * 0.4, top, L * 0.1);
      for (const sx of [-0.2, 0.2]) box(chassis, dark, 0.34, 0.1, 0.38, sx * W, barY + 0.2, L * 0.12);   // مقاعد
    } else {
      const bedL = v.bedL || 0, zr = -L / 2 + bedL, zf = L / 2, Lb = zf - zr, y0 = clr, yd = clr + bh, bev = 0.07;
      /* الهيكل: مقطع جانبي (z للأمام، y للأعلى) يُبثق بعرض السيارة مع حواف مستديرة */
      const sh = new T.Shape(); sh.moveTo(zr, y0 + 0.03); sh.lineTo(zr, yd - bh * 0.15); sh.quadraticCurveTo(zr, yd, zr + 0.28, yd); sh.lineTo(zf - 0.7, yd + 0.01);
      sh.quadraticCurveTo(zf - 0.15, yd - bh * 0.06, zf, yd - bh * 0.45); sh.lineTo(zf, y0 + bh * 0.2); sh.quadraticCurveTo(zf, y0, zf - 0.22, y0); sh.lineTo(zr + 0.22, y0); sh.quadraticCurveTo(zr, y0, zr, y0 + 0.03);
      const hg = new T.ExtrudeGeometry(sh, { depth: W - 2 * bev, bevelEnabled: true, bevelThickness: bev, bevelSize: bev, bevelSegments: 3, curveSegments: 10 }); hg.translate(0, 0, -(W - 2 * bev) / 2); hg.rotateY(-Math.PI / 2);
      const body = new T.Mesh(hg, P); body.castShadow = true; chassis.add(body);
      box(chassis, dark, W * 0.98, 0.09, Lb * 0.97, 0, y0 + 0.07, zr + Lb / 2);                    // تنورة سفلية داكنة
      for (const sx of [-1, 1]) { const ax = sx * (W / 2 + 0.012);                                  // فتحات أقواس العجلات + مرايا + خطوط الأبواب
        for (const az of (has('truck') ? [] : [v.wb / 2, -v.wb / 2])) { const d = new T.Mesh(new T.CircleGeometry(r * 1.2, 20), new T.MeshBasicMaterial({ color: 0x050607 })); d.position.set(ax, r, az); d.rotation.y = sx * Math.PI / 2; chassis.add(d); }
        if (v.cabin) { const c = v.cabin; box(chassis, dark, 0.02, bh * 0.62, 0.02, ax, y0 + bh * 0.5, c.z + c.l * 0.12); box(chassis, dark, 0.02, bh * 0.62, 0.02, ax, y0 + bh * 0.5, c.z - c.l * 0.38); box(chassis, P, 0.16, 0.1, 0.12, sx * (W / 2 + 0.07), yd + c.h * 0.32, c.z + c.l * 0.46); } }
      if (v.cabin) {
        const c = v.cabin, rt = c.z - c.l / 2 * c.tl, ft = c.z + c.l / 2 * c.tl * 0.72, gw = W * 0.9 * (c.tw > 0.9 ? 1 : 0.94);
        const gs = new T.Shape(); gs.moveTo(c.z - c.l / 2, yd - 0.02); gs.lineTo(rt, yd + c.h); gs.lineTo(ft, yd + c.h); gs.lineTo(c.z + c.l / 2, yd - 0.02); gs.lineTo(c.z - c.l / 2, yd - 0.02);
        const gg = new T.ExtrudeGeometry(gs, { depth: gw - 0.06, bevelEnabled: true, bevelThickness: 0.03, bevelSize: 0.03, bevelSegments: 2 }); gg.translate(0, 0, -(gw - 0.06) / 2); gg.rotateY(-Math.PI / 2);
        chassis.add(new T.Mesh(gg, glass));
        box(chassis, P, gw * 0.96, 0.05, Math.max(0.3, ft - rt) + 0.12, 0, yd + c.h + 0.02, (rt + ft) / 2);               // سقف مطلي
        for (const sx of [-1, 1]) box(chassis, P, 0.07, c.h * 0.95, 0.09, sx * gw * 0.5, yd + c.h * 0.5, rt - 0.02 + (c.z - c.l / 2 - rt) * 0.5);   // عمودا السقف الخلفيان
        ud.cabinTop = yd + c.h;
      }
      if (has('bed')) {                                                                  // صندوق البيك أب
        const bz = -L / 2 + bedL / 2; box(chassis, dark, W * 0.96, 0.08, bedL, 0, clr + bh * 0.62, bz);
        for (const sx of [-1, 1]) box(chassis, P, 0.07, 0.42, bedL, sx * (W / 2 - 0.035), clr + bh * 0.62 + 0.21, bz);
        box(chassis, P, W, 0.42, 0.07, 0, clr + bh * 0.62 + 0.21, -L / 2 + 0.035); box(chassis, P, W, 0.42, 0.07, 0, clr + bh * 0.62 + 0.21, L / 2 - bedL);
      }
      if (has('stripe')) box(chassis, whiteM, W * 1.006, bh * 0.5, 1.7, 0, clr + bh * 0.55, -0.2);
      if (has('lightbar') && v.cabin) {
        const y = ud.cabinTop + 0.1, rM = new T.MeshBasicMaterial({ color: 0xff2020 }), bM = new T.MeshBasicMaterial({ color: 0x2060ff });
        box(chassis, dark, W * 0.55, 0.08, 0.28, 0, y - 0.03, v.cabin.z); box(chassis, rM, W * 0.24, 0.09, 0.24, W * 0.14, y + 0.02, v.cabin.z); box(chassis, bM, W * 0.24, 0.09, 0.24, -W * 0.14, y + 0.02, v.cabin.z);
        ud.lb = { r: rM, b: bM };
      }
      if (has('rack') && v.cabin) {
        const y = ud.cabinTop + 0.06; for (const sx of [-1, 1]) box(chassis, dark, 0.05, 0.05, v.cabin.l * 0.8, sx * W * 0.34, y, v.cabin.z);
        for (const k of [-0.3, 0, 0.3]) box(chassis, dark, W * 0.7, 0.05, 0.05, 0, y, v.cabin.z + v.cabin.l * k);
      }
      if (has('spoiler') || has('bigspoiler')) {
        const big = has('bigspoiler'), y = clr + bh + (big ? 0.42 : 0.3), z = -L / 2 + 0.28;
        box(chassis, dark, W * (big ? 0.95 : 0.8), 0.05, big ? 0.46 : 0.34, 0, y, z);
        for (const sx of [-1, 1]) box(chassis, dark, 0.05, y - (clr + bh) + 0.02, 0.14, sx * W * 0.3, (y + clr + bh) / 2, z);
      }
      // مقدمة ومؤخرة
      box(chassis, dark, W * 0.5, bh * 0.22, 0.05, 0, clr + bh * 0.42, L / 2 + 0.01);
      for (const sx of [-1, 1]) box(chassis, headM, W * 0.2, bh * 0.2, 0.06, sx * W * 0.33, clr + bh * 0.68, L / 2 + 0.005);
      ud.tail = new T.MeshBasicMaterial({ color: 0x7a0c0c });
      const tz = -L / 2 + (bedL ? 0 : 0) - 0.005; for (const sx of [-1, 1]) box(chassis, ud.tail, W * 0.22, bh * 0.2, 0.06, sx * W * 0.34, clr + bh * 0.68, tz);
      if (has('bullbar')) { box(chassis, dark, W * 0.8, 0.08, 0.08, 0, clr + bh * 0.4, L / 2 + 0.14); for (const sx of [-0.3, 0.3]) box(chassis, dark, 0.07, bh * 0.5, 0.07, sx * W, clr + bh * 0.4, L / 2 + 0.1); }
    }
    if (has('spare')) { const s = new T.Mesh(new T.CylinderGeometry(r * 0.95, r * 0.95, 0.3, 14), tire); s.rotation.x = Math.PI / 2; s.position.set(0, clr + 0.55, -L / 2 - 0.2); chassis.add(s); }

    /* ----- شعار AMA-1 خلفي وأمامي ----- */
    const lp = new T.Mesh(new T.PlaneGeometry(0.5, 0.25), new T.MeshBasicMaterial({ map: logoTex() }));
    lp.position.set(0, clr + bh * 0.52, -L / 2 - 0.045); lp.rotation.y = Math.PI; chassis.add(lp);
    if (!has('truck')) { const lf = lp.clone(); lf.scale.set(0.5, 0.5, 1); lf.position.set(0, clr + bh * 0.42, L / 2 + 0.04); lf.rotation.y = 0; chassis.add(lf); }

    /* ----- العجلات ----- */
    const axles = has('truck') ? [1.9, -0.9, -2.3] : [v.wb / 2, -v.wb / 2];
    axles.forEach((az, i) => {
      for (const sx of [-1, 1]) {
        const piv = new T.Group(), spin = new T.Group();
        piv.position.set(sx * (W / 2 - ww * 0.4), r, az);
        const t = new T.Mesh(new T.CylinderGeometry(r, r, ww, 18), tire); t.rotation.z = Math.PI / 2; t.castShadow = true; spin.add(t);
        const rm = new T.Mesh(new T.CylinderGeometry(r * 0.64, r * 0.64, ww + 0.02, 14), rimM); rm.rotation.z = Math.PI / 2; spin.add(rm);
        for (let k = 0; k < 3; k++) { const sp = new T.Mesh(new T.BoxGeometry(ww + 0.04, r * 1.15, r * 0.12), dark); sp.rotation.x = k * Math.PI / 3; spin.add(sp); }
        piv.add(spin); chassis.add(piv); wheels.push(spin); if (i === 0) front.push(piv);
      }
    });

    /* ----- إضاءة سفلية نيون (تُفعَّل في المعرض فقط) ----- */
    const gl = new T.Mesh(new T.PlaneGeometry(W * 1.5, L * 1.15), new T.MeshBasicMaterial({ map: blobTex(), color: 0x1ed1b0, transparent: true, blending: T.AdditiveBlending, depthWrite: false, opacity: 0.9 }));
    gl.rotation.x = -Math.PI / 2; gl.position.y = 0.06; gl.visible = false; root3.add(gl); ud.glow = gl;
    /* ----- ظل دائري ----- */
    const blob = new T.Mesh(new T.PlaneGeometry(W * 1.7, L * 1.25), new T.MeshBasicMaterial({ map: blobTex(), transparent: true, depthWrite: false }));
    blob.rotation.x = -Math.PI / 2; blob.position.y = 0.05; root3.add(blob);

    root3.rotation.order = 'YXZ'; root3.userData = ud; ud.chassis = chassis; ud.spec = spec; ud.spin = 0; ud.paintLocked = ud.paint.slice(0);
    return root3;
  }

  function buildTruck(ch, v, P, ud) {                                        // شاحنة: حاملة + كابينة + صندوق
    const W = v.W, L = v.L;
    box(ch, dark, W * 0.9, 0.35, L, 0, v.clr + 0.18, 0);
    box(ch, P, W, 1.8, 2.2, 0, v.clr + 1.25, L / 2 - 1.3);                    // الكابينة
    box(ch, glass, W * 1.01, 0.75, 1.5, 0, v.clr + 1.65, L / 2 - 1.15);
    box(ch, dark, W * 0.8, 0.5, 0.05, 0, v.clr + 0.8, L / 2 + 0.01);
    for (const sx of [-1, 1]) box(ch, headM, 0.35, 0.22, 0.06, sx * W * 0.35, v.clr + 0.75, L / 2 + 0.01);
    const cargoMat = new T.MeshPhongMaterial({ color: 0xdfe5ea, shininess: 30 });
    box(ch, cargoMat, W, 2.7, L - 3.7, 0, v.clr + 1.7, -L / 2 + (L - 3.7) / 2);                // صندوق الحمولة
    ud.tail = new T.MeshBasicMaterial({ color: 0x7a0c0c });
    for (const sx of [-1, 1]) box(ch, ud.tail, 0.3, 0.2, 0.06, sx * W * 0.38, v.clr + 0.5, -L / 2 - 0.005);
    const lg = new T.Mesh(new T.PlaneGeometry(1.4, 0.7), new T.MeshBasicMaterial({ map: logoTex() })); lg.position.set(W / 2 + 0.01, v.clr + 1.9, -L / 2 + 2.2); lg.rotation.y = Math.PI / 2; ch.add(lg);
    const lg2 = lg.clone(); lg2.position.x = -W / 2 - 0.01; lg2.rotation.y = -Math.PI / 2; ch.add(lg2);
  }

  /* تغيير لون الطلاء */
  function recolor(group, hex) { group.userData.paint.forEach(m => m.color.setHex(hex)); }

  /* تحديث العناصر المتحركة (دوران العجلات، التوجيه، الفرامل، إنارة الشرطة، الميلان) */
  function update(group, car, dt, t) {
    const ud = group.userData, r = ud.spec.v.r;
    ud.spin += car.speed * dt / r;
    for (const w of ud.wheels) w.rotation.x = ud.spin;
    for (const f of ud.front) f.rotation.y = car.steer * 0.9;
    if (ud.tail) ud.tail.color.setHex(car.braking ? 0xff1a1a : 0x7a0c0c);
    if (ud.lb) { const on = Math.floor(t * 6) % 2 === 0; ud.lb.r.color.setHex(on ? 0xff2020 : 0x300808); ud.lb.b.color.setHex(on ? 0x081030 : 0x2060ff); }
    const k = Math.min(1, dt * 6);
    ud.chassis.rotation.z += (Math.max(-0.06, Math.min(0.06, car.latAcc * 0.004)) - ud.chassis.rotation.z) * k;
    ud.chassis.rotation.x += (Math.max(-0.04, Math.min(0.04, -car.acc * 0.004)) - ud.chassis.rotation.x) * k;
  }

  function dispose(group) {
    group.traverse(o => { if (o.geometry) o.geometry.dispose(); });
  }

  A.Vehicles = { build, recolor, update, dispose, initEnv, env: null };
})(typeof window !== 'undefined' ? window : globalThis);
