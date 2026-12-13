/* =====================================================================
   showroom.js — مشهد اللوبي ومعرض السيارات (سيارة على منصة دوّارة)
   ===================================================================== */
(function (root) {
  'use strict';
  const A = (root.AM1 = root.AM1 || {}), T = root.THREE;

  function gradTex(stops) {
    const c = document.createElement('canvas'); c.width = 4; c.height = 256; const g = c.getContext('2d'), gr = g.createLinearGradient(0, 0, 0, 256);
    stops.forEach(s => gr.addColorStop(s[0], s[1])); g.fillStyle = gr; g.fillRect(0, 0, 4, 256); return new T.CanvasTexture(c);
  }

  function create() {
    const scene = new T.Scene(), cam = new T.PerspectiveCamera(42, 1, 0.1, 400);
    const bgLobby = gradTex([[0, '#02100e'], [0.45, '#0b4a40'], [0.72, '#16a083'], [1, '#04150f']]);
    const bgGarage = gradTex([[0, '#030d0b'], [0.6, '#081f1b'], [1, '#050f0d']]);
    scene.background = bgLobby; scene.fog = new T.Fog(0x06201c, 80, 260);

    // أفق مدينة مظلم خلف المنصة
    const sky = new T.Group(), sm = new T.MeshBasicMaterial({ color: 0x07221e });
    for (let i = 0; i < 70; i++) {
      const a = i / 70 * Math.PI * 2, d = 90 + Math.random() * 30, h = 10 + Math.pow(Math.random(), 2) * 80, w = 5 + Math.random() * 9;
      const b = new T.Mesh(new T.BoxGeometry(w, h, w), sm); b.position.set(Math.cos(a) * d, h / 2 - 2, Math.sin(a) * d); sky.add(b);
    }
    scene.add(sky);
    const planet = new T.Mesh(new T.SphereGeometry(38, 32, 24), new T.MeshBasicMaterial({ color: 0x1b8f78, fog: false })); planet.position.set(-70, 46, -130); scene.add(planet);
    const halo = new T.Mesh(new T.RingGeometry(44, 50, 48), new T.MeshBasicMaterial({ color: 0x3ff0c4, transparent: true, opacity: 0.25, side: T.DoubleSide, fog: false })); halo.position.copy(planet.position); halo.lookAt(0, 20, 60); scene.add(halo);
    const sp = []; for (let i = 0; i < 250; i++) { const a = Math.random() * 6.28, e = 0.2 + Math.random() * 1.1, r = 300; sp.push(Math.cos(a) * Math.cos(e) * r, Math.sin(e) * r * 0.8, Math.sin(a) * Math.cos(e) * r); }
    const sg = new T.BufferGeometry(); sg.setAttribute('position', new T.Float32BufferAttribute(sp, 3)); scene.add(new T.Points(sg, new T.PointsMaterial({ color: 0xcffff0, size: 1.6, fog: false })));
    const floor = new T.Mesh(new T.CircleGeometry(140, 40), new T.MeshPhongMaterial({ color: 0x08120f, shininess: 60 })); floor.rotation.x = -Math.PI / 2; floor.position.y = -0.02; scene.add(floor);
    const plat = new T.Mesh(new T.CylinderGeometry(5, 5.3, 0.25, 48), new T.MeshPhongMaterial({ color: 0x0d1a17, shininess: 80 })); plat.position.y = -0.14; scene.add(plat);
    const ring = new T.Mesh(new T.RingGeometry(4.5, 4.65, 64), new T.MeshBasicMaterial({ color: 0x1ed1b0 })); ring.rotation.x = -Math.PI / 2; ring.position.y = 0.0; scene.add(ring);
    scene.add(new T.HemisphereLight(0xb8c8ff, 0x2a1a30, 0.9));
    const key = new T.DirectionalLight(0xffe4c0, 1.1); key.position.set(6, 9, 7); scene.add(key);
    const rim = new T.PointLight(0x1ed1b0, 1.2, 30); rim.position.set(-5, 2.5, -4); scene.add(rim);

    let car = null, yaw = 0.6, mode = 'lobby', t = 0;
    const api = {
      scene, camera: cam,
      setMode(m) { mode = m; scene.background = m === 'garage' ? bgGarage : bgLobby; scene.fog.color.set(m === 'garage' ? 0x050f0d : 0x06201c); },
      setCar(spec, paintHex) {
        if (car) { scene.remove(car); A.Vehicles.dispose(car); }
        car = A.Vehicles.build(spec, paintHex); car.userData.blob = car.children.find(c => c.geometry && c.geometry.type === 'PlaneGeometry'); if (car.userData.blob) car.userData.blob.visible = false;
        const s = Math.max(1, spec.length / 4.4); car.scale.setScalar(1 / Math.sqrt(s)); scene.add(car);
      },
      setAccent(hex) { ring.material.color.set(hex); rim.color.set(hex); },
      setPaint(hex) { if (car) A.Vehicles.recolor(car, hex); },
      update(dt) {
        t += dt; yaw += dt * 0.35;
        if (car) { car.rotation.y = yaw; A.Vehicles.update(car, { speed: 0, steer: Math.sin(t) * 0.2, latAcc: 0, acc: 0, braking: false }, dt, t); }
        ring.material.opacity = 1; rim.intensity = 1.1 + Math.sin(t * 2) * 0.15;
        // اللوبي: السيارة يمين الشاشة؛ المعرض: في الوسط
        const off = mode === 'lobby' ? -1.7 : 0; cam.position.set(6.2, 2.0, 8.2); cam.lookAt(off, 0.8, 0);
      },
      resize(w, h) { cam.aspect = w / h; cam.fov = w / h < 1 ? 60 : 42; cam.updateProjectionMatrix(); }
    };
    return api;
  }
  A.Showroom = { create };
})(typeof window !== 'undefined' ? window : globalThis);
