global.window = undefined;
for (const f of ['world-data','physics','catalog','names','garage']) require('./'+f+'.js');
const A = globalThis.AM1, W = A.WorldData, P = A.Physics, G = A.Garage; let fails = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; }; const dt = 1/60;

// ---- ملكية السيارات ----
const pr = { coins: 100000, username: 'Tester', vehicles: [], current: null }; G.ensureStarter(pr);
ok(pr.vehicles.length === 1 && /^AMA \d{4} [A-Z]{2}$/.test(pr.vehicles[0].plate), 'سيارة البداية بلا ثمن برقم تسجيل: ' + pr.vehicles[0].plate);
const r1 = G.purchase(pr, A.carById('vega-gt'), 'ruby', 'معرض'), r2 = G.purchase(pr, A.carById('vega-gt'), 'cobalt', 'معرض');
ok(r1.vehicle && r2.vehicle && r1.vehicle.plate !== r2.vehicle.plate && pr.coins === 100000 - 56000, 'شراء نسختين من الطراز نفسه بلوحتين مختلفتين، الرصيد=' + pr.coins);
ok(new Set(pr.vehicles.map(v => v.plate)).size === 3 && new Set(pr.vehicles.map(v => v.x)).size === 3, 'لوحات فريدة ومواقف منزل مختلفة');
ok(G.purchase({ coins: 5, vehicles: [] }, A.carById('apex-r'), 'x').error, 'الشراء يُرفض بلا رصيد');
// ---- الاستمرارية: ركن، تخزين JSON، إعادة تحميل ----
const car = P.spawn(A.carById('vega-gt'), 500, W.highwayZ(500) - 3.5, 1.57, { fuel: 20, cond: 90 }); car.speed = 20; for (let i = 0; i < 600; i++) P.step(car, { throttle: 0.5 }, dt);
G.park(r1.vehicle, car, 'الطريق السريع «الكثيب» — صحراء الرمل الذهبي');
const back = JSON.parse(JSON.stringify(pr)), v1 = back.vehicles.find(v => v.id === r1.vehicle.id);
ok(v1.parked && Math.abs(v1.x - car.x) < 0.01 && Math.abs(v1.fuel - car.fuel) < 0.01 && v1.cond === 90 && v1.history.length >= 2, 'الموقع والوقود والحالة وسجل الأحداث تُحفظ وتعود كما هي (x=' + v1.x + ', fuel=' + v1.fuel + ')');
// استدعاء مُعلَن مع سجل
const rc = G.recover(pr, v1, { x: 520, z: 0, heading: 1.57 }, 'قرب اللاعب'); ok(rc.fee === 500 && /استدعاء/.test(v1.history[v1.history.length - 1].text), 'الاستدعاء بخدمة نقل مُسجَّل بوضوح في سجل المركبة');
// بيع ونقل
const before = pr.coins, sl = G.sell(pr, r2.vehicle.id); ok(sl.amount > 0 && pr.coins === before + sl.amount && pr.vehicles.length === 2, 'البيع يضيف ' + sl.amount + ' ويحذف السجل');
ok(G.sell({ vehicles: [{ id: 'a' }], coins: 0 }, 'a').error, 'لا يُباع آخر مركبة');
// ---- الوقود ----
{ const c = P.spawn(A.carById('urban-s'), -300, -3.5, Math.PI / 2, { fuel: 0.3 }); let t = 0; while (t < 600 && !c.noFuel) { P.step(c, { throttle: 1 }, dt); t += dt; }
  const d0 = c.x; for (let i = 0; i < 1200; i++) P.step(c, { throttle: 1 }, dt); ok(c.noFuel && c.speed < 2 && c.x - d0 < 80, 'نفاد الوقود يوقف السيارة (قطعت ' + c.dist.toFixed(0) + 'م بـ0.3 لتر)'); const rf = G.refuel({ coins: 1000 }, { fuel: 0 , history: [] }, A.carById('urban-s')); ok(rf.cost === 80, 'تعبئة 40 لتر = 80 عملة'); }
// ---- التلف ----
{ const l = W.blockLots(1, 1).find(x => x.kind === 'building'); const c = P.spawn(A.carById('vega-gt'), l.x, l.z - l.d / 2 - 30, 0); c.speed = 30; for (let i = 0; i < 120; i++) P.step(c, { throttle: 1 }, dt); ok(c.cond < 100 && c.cond >= 5, 'الاصطدام يخفّض الحالة إلى ' + c.cond.toFixed(0)); }
// ---- الرمل: بقعة رخوة ----
let spot = null; for (let x = 700; x < 1300 && !spot; x += 10) for (let z = 120; z < 700; z += 10) if (W.softness(x, z) > 0.9) { spot = { x, z }; break; }
ok(!!spot, 'توجد بقع رمل ناعم (' + (spot ? spot.x + ',' + spot.z : '-') + ')');
const sandRun = (id, thr) => { const c = P.spawn(A.carById(id), spot.x, spot.z, 0, { fuel: 200 }); let t = 0, stuckAt = null; c.speed = 5; while (t < 40) { P.step(c, { throttle: thr }, dt); t += dt; if (c.stuck && stuckAt === null) stuckAt = t; } return { c, stuckAt }; };
const a = sandRun('vega-gt', 1), b = sandRun('dune-x', 1), d = sandRun('titan-4x4', 1);
ok(a.stuckAt !== null && a.stuckAt < 30, 'Vega (دفع خلفي/إطارات طرق) تعلق في الرمل الناعم بعد ' + (a.stuckAt || 0).toFixed(1) + 'ث');
ok(b.stuckAt === null, 'Dune X (رباعي/إطارات رمال) لا تعلق'); ok(d.stuckAt === null || d.stuckAt > a.stuckAt, 'Titan 4x4 أقل عرضة للتعلق من Vega');
// تحرير بالتأرجح
{ const c = a.c; let t = 0, dir = 1, tm = 0; while (t < 60 && c.stuck) { tm += dt; if (tm > 0.4) { tm = 0; dir = -dir; } P.step(c, dir > 0 ? { throttle: 1 } : { brake: 1 }, dt); t += dt; } ok(!c.stuck, 'التأرجح أمام/خلف يحرّر السيارة العالقة خلال ' + t.toFixed(0) + 'ث'); }
// تعليق: لا قفزات
{ const c = P.spawn(A.carById('dune-x'), 900, 0, 0.5); let mx = 0, py = c.y; c.speed = 15; for (let i = 0; i < 600; i++) { P.step(c, { throttle: 0.5 }, dt); mx = Math.max(mx, Math.abs(c.y - py)); py = c.y; } ok(mx < 0.3, 'التعليق يمتصّ التضاريس (أقصى قفزة/إطار=' + mx.toFixed(3) + ')'); }
// عوائق: سيارة مركونة تُصدم
{ const c = P.spawn(A.carById('urban-s'), -300, -3.5, Math.PI / 2); c.obstacles = [{ x: -250, z: -3.5, r: 1.2 }]; c.speed = 15; for (let i = 0; i < 400; i++) P.step(c, { throttle: 1 }, dt); ok(c.x < -250 - 1.2, 'السيارة المركونة تعمل كعائق صلب (x=' + c.x.toFixed(1) + ')'); }
// أسماء
ok(A.Names.placeAt(-40, -3.5).text.includes('—') && A.Names.allShops().length > 20, 'أسماء الشوارع والمحلات: ' + A.Names.placeAt(-40, -3.5).text + ' | محلات=' + A.Names.allShops().length);
ok(new Set(Array.from({ length: 13 }, (_, i) => A.Names.lineName(i - 6, true))).size === 13, 'أسماء الشوارع العمودية فريدة');
console.log(fails ? 'فشل ' + fails : 'كل الاختبارات نجحت'); process.exit(fails ? 1 : 0);
