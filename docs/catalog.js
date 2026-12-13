/* =====================================================================
   catalog.js — كتالوج مركبات AMA-1 (بيانات فقط، تصاميم أصلية بالكامل)
   المرحلة 1: 8 مركبات قابلة للقيادة بأشكال مختلفة فعلياً.
   الوحدات: maxSpeed كم/س، accel وbrake م/ث²، الأبعاد بالمتر.
   لإضافة مركبة جديدة: أضف سطراً هنا فقط (وإن لزم شكل جديد: امتداد في vehicles.js).
   ===================================================================== */
(function (root) {
  'use strict';
  const A = (root.AM1 = root.AM1 || {});

  A.CATEGORIES = [
    { id: 'all', name: 'الكل', icon: 'fa-table-cells-large' },
    { id: 'city', name: 'مدينة', icon: 'fa-car-side' },
    { id: 'sport', name: 'رياضية', icon: 'fa-bolt' },
    { id: 'desert', name: 'صحراء', icon: 'fa-mountain-sun' },
    { id: 'suv', name: 'دفع رباعي', icon: 'fa-truck-pickup' },
    { id: 'truck', name: 'شاحنات', icon: 'fa-truck' },
    { id: 'police', name: 'شرطة', icon: 'fa-shield-halved' }
  ];

  A.PAINTS = [
    { id: 'cobalt', name: 'أزرق كوبالت', hex: 0x1d5cff },
    { id: 'ruby', name: 'أحمر ياقوتي', hex: 0xd4202c },
    { id: 'pearl', name: 'أبيض لؤلؤي', hex: 0xeeeeee },
    { id: 'graphite', name: 'رمادي غرافيت', hex: 0x3a3f48 },
    { id: 'sun', name: 'أصفر شمسي', hex: 0xf2b705 },
    { id: 'jade', name: 'أخضر يشبي', hex: 0x1f9d6b }
  ];

  // v = الشكل البصري: L طول، W عرض، bh ارتفاع الهيكل، clr الخلوص، r نصف قطر العجلة، wb قاعدة العجلات
  // cabin: l طول، h ارتفاع، z إزاحة، tl/tw نسبة تضييق السقف
  A.CARS = [
    { id: 'urban-s', world: 'main', drive:'fwd',tire:'street',tank:40,cons:7,susp:{k:90,d:11,travel:0.12}, name: 'AMA-1 Urban S', cat: 'city', price: 0, color: 'cobalt',
      desc: 'سيارة مدينة صغيرة رشيقة، سهلة القيادة في الشوارع الضيقة.',
      maxSpeed: 150, accel: 6.0, brake: 11, grip: 1.0, steerRef: 24, mass: 1100, length: 3.8, width: 1.72, wheelbase: 2.4,
      sound: { f: 55, t: 'sawtooth' },
      v: { L: 3.8, W: 1.72, bh: 0.68, clr: 0.22, r: 0.30, wb: 2.4, cabin: { l: 2.1, h: 0.58, z: -0.2, tl: 0.8, tw: 0.86 }, extras: [] } },

    { id: 'vega-gt', world: 'main', drive:'rwd',tire:'street',tank:55,cons:12,susp:{k:130,d:14,travel:0.08}, name: 'AMA-1 Vega GT', cat: 'sport', price: 28000, color: 'ruby',
      desc: 'كوبيه رياضي بتسارع قوي وثبات عالٍ على الطرق السريعة.',
      maxSpeed: 250, accel: 9.5, brake: 14, grip: 1.2, steerRef: 34, mass: 1350, length: 4.4, width: 1.86, wheelbase: 2.65,
      sound: { f: 70, t: 'sawtooth' },
      v: { L: 4.4, W: 1.86, bh: 0.52, clr: 0.16, r: 0.34, wb: 2.65, cabin: { l: 1.9, h: 0.44, z: -0.35, tl: 0.66, tw: 0.8 }, extras: ['spoiler'] } },

    { id: 'apex-r', world: 'main', drive:'awd',tire:'street',tank:65,cons:16,susp:{k:150,d:16,travel:0.06}, name: 'AMA-1 Apex R', cat: 'sport', price: 85000, color: 'graphite',
      desc: 'سيارة خارقة منخفضة، الأسرع في الكتالوج الحالي.',
      maxSpeed: 320, accel: 12, brake: 17, grip: 1.35, steerRef: 40, mass: 1450, length: 4.55, width: 2.0, wheelbase: 2.7,
      sound: { f: 85, t: 'sawtooth' },
      v: { L: 4.55, W: 2.0, bh: 0.46, clr: 0.12, r: 0.35, wb: 2.7, cabin: { l: 1.7, h: 0.4, z: -0.2, tl: 0.55, tw: 0.78 }, extras: ['bigspoiler'] } },

    { id: 'dune-x', world: 'main', drive:'awd',tire:'offroad',tank:70,cons:15,susp:{k:60,d:9,travel:0.35}, name: 'AMA-1 Dune X', cat: 'desert', price: 32000, color: 'sun', offroad: true,
      desc: 'عربة صحراء بقفص حماية وإطارات ضخمة، تتحمّل الرمال.',
      maxSpeed: 190, accel: 8.0, brake: 12, grip: 1.0, steerRef: 26, mass: 1000, length: 3.9, width: 1.95, wheelbase: 2.5,
      sound: { f: 62, t: 'square' },
      v: { L: 3.9, W: 1.95, bh: 0.4, clr: 0.5, r: 0.47, wb: 2.5, cabin: null, extras: ['cage', 'spare'] } },

    { id: 'titan-4x4', world: 'main', drive:'4wd',tire:'allroad',tank:90,cons:16,susp:{k:75,d:10,travel:0.25}, name: 'AMA-1 Titan 4x4', cat: 'suv', price: 34000, color: 'pearl', offroad: true,
      desc: 'دفع رباعي كبير بسقف حمولة، مريح على الطريق وفي الرمل.',
      maxSpeed: 200, accel: 6.5, brake: 12, grip: 0.95, steerRef: 28, mass: 2300, length: 4.9, width: 2.0, wheelbase: 2.95,
      sound: { f: 50, t: 'sawtooth' },
      v: { L: 4.9, W: 2.0, bh: 0.9, clr: 0.36, r: 0.43, wb: 2.95, cabin: { l: 2.9, h: 0.78, z: -0.45, tl: 0.9, tw: 0.92 }, extras: ['rack', 'bullbar'] } },

    { id: 'hauler-p', world: 'main', drive:'4wd',tire:'allroad',tank:80,cons:14,susp:{k:70,d:9,travel:0.25}, name: 'AMA-1 Hauler P', cat: 'suv', price: 22000, color: 'jade', offroad: true,
      desc: 'بيك أب بصندوق خلفي مفتوح للأعمال الشاقة.',
      maxSpeed: 180, accel: 6.0, brake: 11, grip: 0.95, steerRef: 27, mass: 2000, length: 5.3, width: 2.0, wheelbase: 3.3,
      sound: { f: 45, t: 'sawtooth' },
      v: { L: 5.3, W: 2.0, bh: 0.82, clr: 0.4, r: 0.43, wb: 3.3, bedL: 1.9, cabin: { l: 1.8, h: 0.72, z: 0.55, tl: 0.85, tw: 0.9 }, extras: ['bed', 'bullbar'] } },

    { id: 'guardian', world: 'main', drive:'rwd',tire:'street',tank:70,cons:13,susp:{k:110,d:13,travel:0.1}, name: 'AMA-1 Guardian', cat: 'police', price: 40000, color: 'graphite',
      desc: 'سيارة دورية بشريط إنارة متحرك، سريعة ومستقرة.',
      maxSpeed: 230, accel: 8.5, brake: 14, grip: 1.1, steerRef: 32, mass: 1700, length: 4.8, width: 1.9, wheelbase: 2.85,
      sound: { f: 65, t: 'sawtooth' },
      v: { L: 4.8, W: 1.9, bh: 0.62, clr: 0.2, r: 0.35, wb: 2.85, cabin: { l: 2.4, h: 0.52, z: -0.3, tl: 0.78, tw: 0.86 }, extras: ['lightbar', 'stripe'] } },

    { id: 'cargo-t', world: 'main', drive:'rwd',tire:'allroad',tank:200,cons:30,susp:{k:60,d:8,travel:0.18}, name: 'AMA-1 Cargo T', cat: 'truck', price: 30000, color: 'pearl',
      desc: 'شاحنة نقل ثقيلة بصندوق كبير؛ بطيئة التسارع وثقيلة التوجيه.',
      maxSpeed: 120, accel: 3.5, brake: 8, grip: 0.7, steerRef: 20, mass: 8000, length: 7.6, width: 2.4, wheelbase: 4.6,
      sound: { f: 35, t: 'sawtooth' },
      v: { L: 7.6, W: 2.4, bh: 0.5, clr: 0.5, r: 0.55, wb: 4.6, cabin: null, extras: ['truck'] } }
  ];

  /* ---------- العالم: خريطة واحدة متصلة تتوسع تدريجياً (مدن حديثة ومستقبلية، صحارى، غابات، بحار، جزر، مستنقعات، مزارع…) ---------- */
  A.WORLDS = [{ id: 'main', name: 'AMA-1', ready: true, plate: 'AMA', note: 'عالم مفتوح واحد متصل جغرافياً (المرحلة 1: مدينة، طريق سريع، صحراء، جبال).' }];
  /* قواعد الشخصيات (يلتزم بها مصنع الشخصيات في المرحلة 4): لا تحكّم بشخصية نسائية أبداً،
     الشخصيات النسائية الآلية محتشمة (عباءة واسعة وخمار)، وجود أطفال، وشخصية طفل (ولد) قابلة للتحكم. */
  A.CHAR_RULES = Object.freeze({ playable: ['adult_male', 'child_boy'], playableFemale: false, femaleNpcOutfit: 'abaya_khimar', children: true });
  A.TIRES = { street: 'إطارات طرق', allroad: 'إطارات متعددة التضاريس', offroad: 'إطارات رمال/وعرة' };
  A.DRIVES = { fwd: 'دفع أمامي', rwd: 'دفع خلفي', awd: 'دفع رباعي دائم', '4wd': 'دفع رباعي (4×4)' };
  A.carById = id => A.CARS.find(c => c.id === id) || A.CARS[0];
})(typeof window !== 'undefined' ? window : globalThis);
