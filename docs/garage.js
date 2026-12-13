/* =====================================================================
   garage.js — ملكية المركبات: سجل دائم لكل مركبة (رقم تسجيل، مكان، وقود، حالة، تعديلات، سجل أحداث)
   دوال نقية على كائن الملف (profile) لتُختبر في Node وتُحفظ كما هي في Supabase (عمود vehicles).
   ===================================================================== */
(function (root) {
  'use strict';
  const A = (root.AM1 = root.AM1 || {});
  const LET = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
  const rnd = n => Math.floor(Math.random() * n);
  const uid = () => 'v' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  const SLOT0 = { x: -300, z: -5.4 };                      // موقف المنزل: على حافة الشارع الرئيسي
  const HOME = 'موقف المنزل — جادة الأفق';

  function plate(profile, worldId) {                       // رقم تسجيل فريد داخل الحساب: AMA 4821 QX
    const w = (A.WORLDS.find(x => x.id === worldId) || A.WORLDS[0]).plate, used = new Set((profile.vehicles || []).map(v => v.plate));
    for (let i = 0; i < 1000; i++) { const p = w + ' ' + String(1000 + rnd(9000)) + ' ' + LET[rnd(24)] + LET[rnd(24)]; if (!used.has(p)) return p; }
    return w + ' ' + Date.now();
  }
  function log(v, text) { v.history = v.history || []; v.history.push({ t: Date.now(), text }); if (v.history.length > 30) v.history.shift(); }
  function homeSlot(profile) {                             // أول موقف فارغ (7 م بين السيارات)
    const used = (profile.vehicles || []).filter(v => v.parked && Math.abs(v.z - SLOT0.z) < 1);
    for (let i = 0; i < 60; i++) { const x = SLOT0.x + i * 7; if (!used.some(v => Math.abs(v.x - x) < 3)) return { x, z: SLOT0.z, heading: Math.PI / 2 }; }
    return { x: SLOT0.x, z: SLOT0.z - 8, heading: Math.PI / 2 };
  }
  function create(profile, spec, paint, source, price) {   // سجل ملكية جديد باسم اللاعب
    const s = homeSlot(profile), v = { id: uid(), model: spec.id, world: spec.world || 'main', plate: plate(profile, spec.world), owner: profile.username || 'Player',
      paint: paint || spec.color, fuel: spec.tank * 0.6, cond: 100, odo: 0, x: s.x, z: s.z, heading: s.heading, parked: true, where: HOME, tires: spec.tire, history: [], bought: Date.now(), paid: price || 0 };
    log(v, 'تسجيل الملكية — المصدر: ' + (source || 'معرض') + (price ? ' — السعر ' + price : '')); profile.vehicles.push(v); return v;
  }
  function purchase(profile, spec, paint, source) {
    if (profile.coins < spec.price) return { error: 'رصيدك لا يكفي.' };
    profile.coins -= spec.price; const v = create(profile, spec, paint, source, spec.price); return { vehicle: v };
  }
  const value = (v, spec) => Math.round(spec.price * 0.6 * (0.4 + 0.6 * v.cond / 100));   // قيمة إعادة البيع
  function sell(profile, id) {
    if (profile.vehicles.length < 2) return { error: 'لا يمكن بيع آخر مركبة تملكها.' };
    const i = profile.vehicles.findIndex(v => v.id === id); if (i < 0) return { error: 'مركبة غير موجودة.' };
    const v = profile.vehicles[i], spec = A.carById(v.model), amt = spec.price === 0 ? 2000 : value(v, spec);
    profile.vehicles.splice(i, 1); profile.coins += amt; if (profile.current === id) profile.current = profile.vehicles[0].id;
    (profile.sales = profile.sales || []).push({ t: Date.now(), plate: v.plate, model: v.model, amount: amt }); return { amount: amt };
  }
  /* تثبيت حالة المركبة المقودة في سجلها (موقع/وقود/حالة): يُستدعى دورياً وعند الخروج */
  function sync(v, car, where) { v.x = +car.x.toFixed(2); v.z = +car.z.toFixed(2); v.heading = +car.heading.toFixed(3); v.fuel = +car.fuel.toFixed(2); v.cond = +car.cond.toFixed(1); v.odo = +((v.odo || 0) + 0).toFixed(1); if (where) v.where = where; }
  function park(v, car, where) { sync(v, car, where); v.parked = true; log(v, 'رُكنت في: ' + where); }
  function board(v) { v.parked = false; }
  /* استدعاء: نقل مُعلَن بسبب لعبي (رسم + سجل) إلى نقطة قرب اللاعب */
  function recover(profile, v, nearPos, label) {
    const fee = 500; if (profile.coins < fee) return { error: 'رسوم الاستدعاء ' + fee + ' وعملاتك لا تكفي.' };
    profile.coins -= fee; const from = v.where; v.x = nearPos.x; v.z = nearPos.z; v.heading = nearPos.heading; v.parked = true; v.where = label;
    if (v.fuel < 5) v.fuel = 5; log(v, 'استدعاء بخدمة النقل (رسوم ' + fee + ') من: ' + from + ' إلى: ' + label); return { fee };
  }
  function refuel(profile, v, spec) {
    const need = spec.tank - v.fuel, cost = Math.ceil(need * 2); if (need < 0.5) return { error: 'الخزان ممتلئ.' }; if (profile.coins < cost) return { error: 'تحتاج ' + cost + ' عملة.' };
    profile.coins -= cost; v.fuel = spec.tank; log(v, 'تعبئة وقود: ' + need.toFixed(0) + ' لتر'); return { cost };
  }
  function repair(profile, v) {
    const need = 100 - v.cond, cost = Math.ceil(need * 25); if (need < 1) return { error: 'الحالة ممتازة.' }; if (profile.coins < cost) return { error: 'تحتاج ' + cost + ' عملة.' };
    profile.coins -= cost; v.cond = 100; log(v, 'إصلاح كامل'); return { cost };
  }
  function ensureStarter(profile) {
    if (!Array.isArray(profile.vehicles) || !profile.vehicles.length) { profile.vehicles = []; const v = create(profile, A.carById('urban-s'), 'cobalt', 'هدية البداية', 0); profile.current = v.id; }
    if (!profile.vehicles.some(v => v.id === profile.current)) profile.current = profile.vehicles[0].id; return profile;
  }
  A.Garage = { homeSlot, plate, create, purchase, sell, value, sync, park, board, recover, refuel, repair, ensureStarter, log, HOME };
})(typeof window !== 'undefined' ? window : globalThis);
