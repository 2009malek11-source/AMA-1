/* =====================================================================
   names.js — أسماء خيالية للشوارع والأحياء والمدن والمعالم والمحلات (بيانات حتمية، بلا THREE)
   كل ما هو مسمّى هنا موجود فعلاً في العالم الحالي؛ الجزر والموانئ تُضاف أسماؤها مع بناء المرحلة 2.
   ===================================================================== */
(function (root) {
  'use strict';
  const A = (root.AM1 = root.AM1 || {}), W = A.WorldData;
  const AV = ['الزمرد', 'النور', 'الفجر', 'السحاب', 'الياقوت', 'المنارة', 'الصقر', 'الندى', 'البرق', 'الجوهرة', 'الفيروز', 'الصدى', 'الشروق', 'الربيع', 'العقيق', 'المرجان', 'الكوثر', 'السندس', 'الغيم', 'اللؤلؤ', 'الواحة', 'الأفق', 'النجمة', 'الهلال'];
  const DIST = ['حي الزمرد', 'حي المنارة', 'حي الصقر', 'حي النخيل', 'حي الشروق', 'حي السحاب', 'حي الياسمين', 'حي الأمواج'];
  const CITY = 'مدينة الأفق', CENTER = 'قلب الأفق', DESERT = 'صحراء الرمل الذهبي', MOUNT = 'جبال الرعد', HWY = 'الطريق السريع «الكثيب»';
  const SHOP_KINDS = [['مطعم', ['السنابل', 'الريحان', 'الياسمين', 'الفُلك', 'العنبر']], ['متجر', ['الأمل', 'الندى', 'الجوهرة', 'الربيع', 'السوق الكبير']], ['صيدلية', ['الشفاء', 'الحياة', 'النخبة']], ['مقهى', ['الغيمة', 'الهيل', 'القمر', 'الواحة']], ['ورشة', ['الصقر', 'التروس', 'المحور']], ['معرض سيارات', ['الأفق', 'الرحلة', 'الكثيب']], ['بنك', ['الأمان', 'الركن']], ['فندق', ['الزمرد', 'القمة', 'النجوم']]];

  const lineName = (k, vertical) => (vertical ? 'شارع ' : 'جادة ') + AV[(((k + 12) * (vertical ? 1 : 5) + (vertical ? 0 : 3)) % AV.length + AV.length) % AV.length];
  function districtAt(x, z) {
    const r = Math.hypot(x, z);
    if (r > W.CITY_R + 10) return z < -850 ? MOUNT : DESERT;
    if (r < 130) return CENTER;
    return DIST[Math.floor(((Math.atan2(z, x) + Math.PI) / (2 * Math.PI)) * 8) % 8];
  }
  /* الموقع النصي: الشارع الأقرب + الحي/المنطقة */
  function placeAt(x, z) {
    const B = W.B, d = districtAt(x, z), inCity = Math.hypot(x, z) <= W.CITY_R + 10;
    if (!inCity) return { street: (x > 0 && Math.abs(z - W.highwayZ(x)) < 60) ? HWY : '', area: d, text: ((x > 0 && Math.abs(z - W.highwayZ(x)) < 60) ? HWY + ' — ' : '') + d };
    const fx = Math.abs(x - Math.round(x / B) * B), fz = Math.abs(z - Math.round(z / B) * B);
    const st = fx <= fz ? lineName(Math.round(x / B), true) : (Math.abs(z) < 7 && x > 0 ? HWY : lineName(Math.round(z / B), false));
    return { street: st, area: d, text: st + ' — ' + d };
  }
  /* محلات: بعض المباني المنخفضة تُسمّى (واجهات فقط حالياً؛ الدخول إليها في مراحل لاحقة) */
  let shops = null;
  function allShops() {
    if (shops) return shops; shops = [];
    for (let bx = -7; bx < 7; bx++) for (let bz = -7; bz < 7; bz++) W.blockLots(bx, bz).forEach((l, i) => {
      if (l.kind !== 'building' || l.h > 60 || W.hash2(bx * 3 + i, bz * 5, 77) > 0.33) return;
      const k = SHOP_KINDS[Math.floor(W.hash2(bx, bz * 7 + i, 78) * SHOP_KINDS.length)], nm = k[1][Math.floor(W.hash2(bx + i, bz, 79) * k[1].length)];
      shops.push({ name: k[0] + ' ' + nm, kind: k[0], x: l.x, z: l.z, where: placeAt(l.x, l.z).text });
    });
    return shops;
  }
  A.Names = { lineName, districtAt, placeAt, allShops, CITY, CENTER, DESERT, MOUNT, HWY, DIST };
})(typeof window !== 'undefined' ? window : globalThis);
