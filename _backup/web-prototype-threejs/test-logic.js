// اختبار المنطق النقي: العالم + الفيزياء + الكتالوج
global.window = undefined;
require('./world-data.js'); require('./physics.js'); require('./catalog.js');
const A = globalThis.AM1, W = A.WorldData, P = A.Physics;
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };

// 1) المدينة مسطّحة والطريق السريع مستوٍ نسبياً
ok(W.heightAt(0, 0) === 0 && W.heightAt(200, 150) === 0, 'المدينة مسطّحة تماماً');
let maxRoadH = 0, maxStep = 0, prev = null;
for (let x = 0; x <= W.HW_END; x += 4) { const z = W.highwayZ(x), h = W.heightAt(x, z); maxRoadH = Math.max(maxRoadH, Math.abs(h)); if (prev !== null) maxStep = Math.max(maxStep, Math.abs(h - prev)); prev = h; }
ok(maxRoadH < 1.5, 'ارتفاع الطريق السريع منخفض (max=' + maxRoadH.toFixed(2) + 'م)');
ok(maxStep < 0.4, 'لا قفزات حادة على الطريق (أقصى فرق/4م=' + maxStep.toFixed(2) + ')');
let maxSlope = 0; for (let x = -1400; x < 1400; x += 8) for (let z = -800; z < 1400; z += 40) maxSlope = Math.max(maxSlope, Math.abs(W.heightAt(x + 8, z) - W.heightAt(x, z)) / 8);
ok(maxSlope < 1.1, 'ميل التضاريس معقول (أقصى ميل=' + maxSlope.toFixed(2) + ')');

// 2) لا مبنى فوق أي شارع
let bad = 0, nb = 0;
for (let bx = -8; bx < 8; bx++) for (let bz = -8; bz < 8; bz++) for (const l of W.blockLots(bx, bz)) if (l.kind === 'building') {
  nb++; for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1], [0, 0]]) if (W.onRoad(l.x + sx * l.w / 2, l.z + sz * l.d / 2)) bad++; }
ok(nb > 150 && bad === 0, 'مباني=' + nb + ' ولا مبنى يتداخل مع شارع (تداخلات=' + bad + ')');

// 3) نقطة الانطلاق على طريق وخالية من التصادم
ok(W.onRoad(-40, -3.5) && !W.collide(-40, -3.5, 2), 'نقطة الانطلاق على الطريق وحرة');

// 4) الكتالوج
ok(A.CARS.length === 8 && new Set(A.CARS.map(c => c.id)).size === 8, '8 مركبات بمعرّفات فريدة');
ok(A.CARS.every(c => c.v.L === c.length && c.v.W === c.width && c.v.wb === c.wheelbase), 'اتساق أبعاد الفيزياء والشكل');

// 5) محاكاة قيادة آلية على الطريق السريع من المدينة إلى الصحراء لكل مركبة
const dt = 1 / 60;
for (const spec of A.CARS) {
  const c = P.spawn(spec, -40, -3.5, Math.PI / 2); let t = 0, hits = 0, maxOff = 0, vTop = 0, reached = null;
  while (t < 240 && c.x < W.HW_END - 20) {
    const look = 25 + c.speed * 0.8, tx = c.x + Math.sin(c.heading) * look, tz = c.z + Math.cos(c.heading) * look;
    const aimX = c.x + look, aimZ = W.highwayZ(aimX) - 3.5;
    const want = Math.atan2(aimX - c.x, aimZ - c.z); let d = want - c.heading; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI;
    P.step(c, { throttle: 1, brake: 0, steer: Math.max(-1, Math.min(1, d * 2.5)), handbrake: false }, dt);
    t += dt; if (c.hit > 0.5) hits++; vTop = Math.max(vTop, c.speed * 3.6); maxOff = Math.max(maxOff, Math.abs(c.z - (W.highwayZ(c.x) - 3.5)));
    if (reached === null && c.x > 600) reached = t;
  }
  ok(c.x >= W.HW_END - 25 && hits === 0 && maxOff < 8, spec.id + ': وصل لنهاية الطريق في ' + t.toFixed(0) + 'ث، أعلى سرعة ' + vTop.toFixed(0) + ' كم/س، أقصى انحراف ' + maxOff.toFixed(1) + 'م');
}

// 6) تصادم فعلي: القيادة مباشرة في مبنى يوقف السيارة ولا تخترقه
{
  const l = W.blockLots(1, 1).find(x => x.kind === 'building'); const spec = A.carById('vega-gt');
  const c = P.spawn(spec, l.x, W.B + 7 - 3 + 80 - 80, 0); c.x = l.x; c.z = l.z - l.d / 2 - 40; c.heading = 0; c.speed = 30;
  for (let i = 0; i < 400; i++) P.step(c, { throttle: 1 }, dt);
  ok(c.z < l.z - l.d / 2 + 0.01 && c.speed < 3, 'التصادم بالمبنى يوقف السيارة (z=' + c.z.toFixed(1) + ', v=' + c.speed.toFixed(1) + ')');
}
// 7) حدود العالم
{ const c = P.spawn(A.carById('apex-r'), 1400, 5, Math.PI / 2); c.speed = 80; for (let i = 0; i < 600; i++) P.step(c, { throttle: 1 }, dt); ok(Math.abs(c.x) <= W.BOUND - 15 + 1e-6, 'حد العالم يمنع الخروج (x=' + c.x.toFixed(1) + ')'); }
// 8) الفرملة والرجوع
{ const c = P.spawn(A.carById('urban-s'), -40, -3.5, Math.PI / 2); for (let i = 0; i < 300; i++) P.step(c, { throttle: 1 }, dt); const v1 = c.speed; for (let i = 0; i < 400; i++) P.step(c, { brake: 1 }, dt); ok(v1 > 15 && c.speed < 0 && c.speed > -15, 'فرملة ثم رجوع للخلف (v1=' + v1.toFixed(1) + ' → ' + c.speed.toFixed(1) + ')'); }
// 9) الرمل يبطئ السيارة العادية أكثر من سيارة الصحراء
{ const run = id => { const c = P.spawn(A.carById(id), 900, W.highwayZ(900) + 200, Math.PI / 2); for (let i = 0; i < 1500; i++) { P.step(c, { throttle: 1 }, dt); if (c.x > 1300) break; } return c.speed * 3.6; };
  const a = run('vega-gt'), b = run('dune-x'); ok(a < 250 * 0.75 && b > 100, 'الرمل: Vega=' + a.toFixed(0) + ' كم/س مقابل Dune=' + b.toFixed(0)); }
// 10) الأعمدة المنعطفة: السيارة تدور يسار/يمين بالاتجاه الصحيح
{ const c = P.spawn(A.carById('urban-s'), -200, -3.5, 0); c.speed = 10; const h0 = c.heading; for (let i = 0; i < 30; i++) P.step(c, { steer: 1 }, dt); ok(c.heading > h0, 'steer=+1 يزيد heading (يسار)'); }
// 11) props
let np = 0; for (let cx = 3; cx < 8; cx++) for (let cz = -3; cz < 3; cz++) np += W.chunkProps(cx, cz).length; ok(np > 20, 'عناصر البيئة في الصحراء=' + np);
console.log(fails ? '\nفشل ' + fails : '\nكل الاختبارات نجحت'); process.exit(fails ? 1 : 0);
