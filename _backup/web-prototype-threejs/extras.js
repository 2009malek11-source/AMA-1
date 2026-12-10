/* =====================================================================
   extras.js — المظهر الكامل، رمز QR، تثبيت PWA مع دليل حسب الجهاز، المشاركة، التحميل للعمل بدون إنترنت
   ===================================================================== */
(function (root) {
  'use strict';
  const A = (root.AM1 = root.AM1 || {}), $ = s => document.querySelector(s);
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const LOGO_HEX = '#1ed1b0';
  const PRESETS = ['#1ed1b0', '#35a7ff', '#ffc83a', '#ff6b6b', '#b388ff', '#ff9f43', '#7bed9f'];
  const UI_DEFAULT = { accent: LOGO_HEX, anim: 'full', blur: 14, scale: 1, hud: 1, shake: 1, tod: 'day' };
  let app = null, deferred = null;

  /* ---------- ألوان ---------- */
  const hex2rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
  const rgb2hex = a => '#' + a.map(v => clamp(Math.round(v), 0, 255).toString(16).padStart(2, '0')).join('');
  const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
  function applyUI(ui) {
    const rgb = hex2rgb(ui.accent), st = document.documentElement.style;
    st.setProperty('--acc', ui.accent); st.setProperty('--acc2', rgb2hex(mix(rgb, [0, 0, 0], 0.42))); st.setProperty('--acc3', rgb2hex(mix(rgb, [255, 255, 255], 0.5)));
    st.setProperty('--accrgb', rgb.join(',')); st.setProperty('--blur', ui.blur + 'px'); st.setProperty('--ui', ui.scale); st.setProperty('--hudop', ui.hud);
    document.body.className = document.body.className.replace(/anim-\w+/g, '').trim() + ' anim-' + ui.anim;
    document.querySelector('meta[name=theme-color]').content = rgb2hex(mix(rgb, [0, 0, 0], 0.9));
    if (app && app.onUI) app.onUI(ui);
    drawQR();
  }
  const ui = () => app.profile().settings.ui;

  /* ---------- QR جميل: وحدات دائرية بلون الموقع، عيون مربّعة مستديرة، شعار في الوسط ---------- */
  let logoImg = null;
  function drawQR() {
    const cv = $('#qr'); if (!cv || !root.qrcode) return;
    const url = location.href.split('#')[0], q = root.qrcode(0, 'H'); q.addData(url); q.make();
    const n = q.getModuleCount(), S = cv.width, quiet = 3, cell = S / (n + quiet * 2), g = cv.getContext('2d');
    const col = app ? rgb2hex(mix(hex2rgb(ui().accent), [0, 0, 0], 0.55)) : '#0b6a55';
    g.clearRect(0, 0, S, S); g.fillStyle = '#f4fffb'; rr(g, 0, 0, S, S, S * 0.09); g.fill();
    g.fillStyle = col;
    const inFinder = (r, c) => (r < 7 && c < 7) || (r < 7 && c >= n - 7) || (r >= n - 7 && c < 7);
    for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) {
      if (!q.isDark(r, c) || inFinder(r, c)) continue;
      const x = (c + quiet) * cell, y = (r + quiet) * cell; g.beginPath(); g.arc(x + cell / 2, y + cell / 2, cell * 0.46, 0, 6.2832); g.fill();
    }
    [[0, 0], [0, n - 7], [n - 7, 0]].forEach(([r, c]) => {     // العيون الثلاث بحواف دائرية
      const x = (c + quiet) * cell, y = (r + quiet) * cell;
      g.fillStyle = col; rr(g, x, y, cell * 7, cell * 7, cell * 2.2); g.fill();
      g.fillStyle = '#f4fffb'; rr(g, x + cell, y + cell, cell * 5, cell * 5, cell * 1.6); g.fill();
      g.fillStyle = col; rr(g, x + cell * 2, y + cell * 2, cell * 3, cell * 3, cell * 1.1); g.fill();
    });
    const d = S * 0.2, cx = S / 2;                              // الشعار في المنتصف
    g.fillStyle = '#fff'; g.beginPath(); g.arc(cx, cx, d * 0.66, 0, 6.2832); g.fill(); g.strokeStyle = col; g.lineWidth = 4; g.stroke();
    if (logoImg && logoImg.complete) g.drawImage(logoImg, cx - d * 0.55, cx - d * 0.55, d * 1.1, d * 1.1);
  }
  function rr(g, x, y, w, h, r) { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }

  /* ---------- التثبيت ---------- */
  const isStandalone = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
  function platform() {
    const u = navigator.userAgent, ios = /iPhone|iPad|iPod/.test(u) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1), and = /Android/.test(u);
    if (ios) return /CriOS|EdgiOS|FxiOS/.test(u) ? 'ios-other' : 'ios-safari';
    if (and) return /SamsungBrowser/.test(u) ? 'samsung' : /Firefox/.test(u) ? 'android-firefox' : 'android-chrome';
    if (/Edg\//.test(u)) return 'desktop-edge'; if (/Firefox/.test(u)) return 'desktop-firefox';
    if (/Safari/.test(u) && !/Chrome/.test(u)) return 'desktop-safari'; return 'desktop-chrome';
  }
  const GUIDES = [
    ['ios-safari', 'iPhone / iPad — متصفح Safari', ['افتح الموقع في Safari (وليس من داخل تطبيق آخر مثل واتساب).', 'اضغط زر «المشاركة» (مربع يخرج منه سهم للأعلى): أسفل الشاشة في iPhone، وأعلاها في iPad.', 'مرّر القائمة للأسفل واختر «إضافة إلى الشاشة الرئيسية» (Add to Home Screen).', 'اضغط «إضافة» في الأعلى.'], 'إن لم تجد «إضافة إلى الشاشة الرئيسية»: اضغط «عرض المزيد» (More) أو «تعديل الإجراءات» (Edit Actions) أسفل القائمة وأضفها، أو تأكد أنك لا تتصفح بوضع الخصوصية.'],
    ['ios-other', 'iPhone / iPad — Chrome أو Edge أو Firefox', ['اضغط زر القائمة (ثلاث نقاط) أو زر المشاركة.', 'اختر «مشاركة» ثم «إضافة إلى الشاشة الرئيسية».'], 'إن لم يظهر الخيار: انسخ رابط الموقع وافتحه في Safari ثم اتبع خطوات Safari.'],
    ['android-chrome', 'Android — Chrome', ['اضغط قائمة الثلاث نقاط أعلى المتصفح.', 'اختر «تثبيت التطبيق» (Install app).', 'أكّد بالضغط على «تثبيت».'], 'إن لم تجد «تثبيت التطبيق» فستجد «إضافة إلى الشاشة الرئيسية» (Add to Home screen) ثم اختر «تثبيت». وقد يظهر شريط «تثبيت» أسفل الشاشة.'],
    ['samsung', 'Android — Samsung Internet', ['اضغط أيقونة القائمة (ثلاثة خطوط) أسفل المتصفح.', 'اختر «إضافة الصفحة إلى» ثم «الشاشة الرئيسية».'], 'إن لم تجدها: ابحث عن أيقونة «+» أو أيقونة التثبيت في شريط العنوان.'],
    ['android-firefox', 'Android — Firefox', ['اضغط قائمة الثلاث نقاط.', 'اختر «تثبيت» أو «إضافة إلى الشاشة الرئيسية».'], 'إن لم يظهر: جرّب Chrome للحصول على تثبيت كامل.'],
    ['desktop-chrome', 'كمبيوتر — Chrome', ['ابحث عن أيقونة التثبيت (شاشة وسهم) داخل شريط العنوان يسار/يمين الرابط وانقر عليها.', 'اضغط «تثبيت».'], 'إن لم تظهر الأيقونة: قائمة الثلاث نقاط ← «Cast, save, and share» أو «حفظ ومشاركة» ← «تثبيت الصفحة كتطبيق».'],
    ['desktop-edge', 'كمبيوتر — Microsoft Edge', ['انقر أيقونة «التطبيق متاح» في شريط العنوان، أو قائمة (…) ← «التطبيقات».', 'اختر «تثبيت هذا الموقع كتطبيق».'], 'إن لم تجد «التطبيقات»: ستجد «Install this site as an app» داخل قائمة الإعدادات والمزيد.'],
    ['desktop-safari', 'Mac — Safari (macOS Sonoma فأحدث)', ['من شريط القائمة اختر «ملف» (File).', 'اضغط «إضافة إلى Dock» (Add to Dock).'], 'إن لم يظهر الخيار فتحقق من تحديث macOS وSafari.'],
    ['desktop-firefox', 'كمبيوتر — Firefox', ['Firefox على الكمبيوتر لا يدعم تثبيت المواقع كتطبيقات.'], 'استخدم Chrome أو Edge لتثبيت التطبيق.']
  ];
  function renderGuide() {
    const me = platform(), box = $('#instGuide');
    box.innerHTML = '<p class="hint">اختر جهازك (تم تمييز الأقرب إلى جهازك):</p>' + GUIDES.map(g => `<details class="${g[0] === me ? 'me' : ''}" ${g[0] === me ? 'open' : ''}><summary>${g[1]}</summary><ol>${g[2].map(s => `<li>${s}</li>`).join('')}</ol><p class="alt">${g[3]}</p></details>`).join('');
    $('#instStatus').textContent = isStandalone() ? 'التطبيق مثبّت ويعمل الآن في وضع التطبيق.' : deferred ? 'متصفحك يدعم التثبيت المباشر: اضغط الزر.' : 'لم يعرض المتصفح نافذة التثبيت. اتبع الشرح أدناه حسب جهازك.';
  }
  async function install() {
    if (isStandalone()) return app.toast('التطبيق مثبّت بالفعل.');
    if (deferred) { deferred.prompt(); const r = await deferred.userChoice; deferred = null; app.toast(r.outcome === 'accepted' ? 'جارٍ تثبيت التطبيق…' : 'تم إلغاء التثبيت — يمكنك اتباع الشرح أدناه.'); renderGuide(); return; }
    renderGuide(); app.toast('المتصفح لم يسمح بالتثبيت المباشر. اتبع الشرح الظاهر أدناه.', 4000); $('#instGuide').scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }
  root.addEventListener('beforeinstallprompt', e => { e.preventDefault(); deferred = e; if ($('#instStatus')) renderGuide(); });
  root.addEventListener('appinstalled', () => { deferred = null; if (app) app.toast('تم تثبيت AMA-1.'); });

  /* ---------- المشاركة ---------- */
  const shareUrl = () => location.href.split('#')[0];
  async function copy() {
    try { await navigator.clipboard.writeText(shareUrl()); } catch (e) { const t = $('#shUrl'); t.select(); document.execCommand('copy'); }
    app.toast('تم نسخ الرابط.');
  }
  function shareLinks() {
    const u = encodeURIComponent(shareUrl()), t = encodeURIComponent('AMA-1 – عالم مفتوح ضخم ثلاثي الأبعاد');
    const L = [['واتساب', 'https://wa.me/?text=' + t + '%20' + u, 'fa-brands fa-whatsapp'], ['تيليجرام', 'https://t.me/share/url?url=' + u + '&text=' + t, 'fa-brands fa-telegram'], ['X', 'https://twitter.com/intent/tweet?text=' + t + '&url=' + u, 'fa-brands fa-x-twitter'], ['فيسبوك', 'https://www.facebook.com/sharer/sharer.php?u=' + u, 'fa-brands fa-facebook'], ['البريد', 'mailto:?subject=' + t + '&body=' + u, 'fa-solid fa-envelope']];
    $('#shLinks').innerHTML = L.map(l => `<a class="btn ghost" target="_blank" rel="noopener" href="${l[1]}"><i class="${l[2]}"></i> ${l[0]}</a>`).join('');
  }

  /* ---------- التحميل للعمل بدون إنترنت ---------- */
  const OWN = ['./', 'index.html', 'style.css', 'config.js', 'world-data.js', 'physics.js', 'catalog.js', 'names.js', 'garage.js', 'vehicles.js', 'world.js', 'showroom.js', 'audio.js', 'cloud.js', 'help.js', 'extras.js', 'script.js', 'manifest.webmanifest', 'logo.png', 'icon-192.png', 'icon-512.png'];
  async function cssAssets(url) {                              // يقرأ ملف CSS ويستخرج روابط الخطوط ليُخزَّنها أيضاً
    try { const t = await (await fetch(url)).text(), out = []; t.replace(/url\(([^)]+)\)/g, (m, p) => { p = p.replace(/['"]/g, ''); if (!/^data:/.test(p)) out.push(new URL(p, url).href); }); return out; } catch (e) { return []; }
  }
  async function offline(setLabel) {
    if (!('serviceWorker' in navigator)) return app.toast('متصفحك لا يدعم العمل بدون إنترنت.', 4000);
    if (!navigator.onLine) return app.toast('تحتاج اتصالاً بالإنترنت للتحميل.', 3500);
    const reg = await navigator.serviceWorker.ready, links = [...document.querySelectorAll('link[rel=stylesheet][href^=http]')].map(l => l.href), scripts = [...document.querySelectorAll('script[src^=http]')].map(s => s.src);
    let urls = OWN.concat(links, scripts); for (const l of links) urls = urls.concat(await cssAssets(l));
    urls = [...new Set(urls)]; setLabel('جاري التحميل 0%');
    return new Promise(res => {
      const h = e => { const d = e.data || {}; if (d.type === 'precache-progress') setLabel('جاري التحميل ' + Math.round(d.done / d.total * 100) + '%'); if (d.type === 'precache-done') { navigator.serviceWorker.removeEventListener('message', h); localStorage.setItem('am1_offline', '1'); setLabel('جاهز للعمل بدون إنترنت'); app.toast('تم التحميل (' + d.ok + ' من ' + d.total + ' ملفاً). تسجيل الدخول والحفظ السحابي يحتاجان اتصالاً، وتتزامن بياناتك عند عودته.', 6000); res(); } };
      navigator.serviceWorker.addEventListener('message', h); (reg.active || navigator.serviceWorker.controller).postMessage({ type: 'precache', urls });
    });
  }

  /* ---------- التهيئة ---------- */
  function init(a) {
    app = a; logoImg = new Image(); logoImg.onload = drawQR; logoImg.src = 'logo.png';
    $('#uPresets').innerHTML = PRESETS.map(c => `<button type="button" style="background:${c}" data-c="${c}" aria-label="${c}"></button>`).join('');
    const bind = (id, key, conv) => { const el = $(id); el.oninput = el.onchange = () => { ui()[key] = conv ? conv(el.value) : el.value; app.markDirty(); applyUI(ui()); }; };
    bind('#uAccent', 'accent'); bind('#uAnim', 'anim'); bind('#uBlur', 'blur', Number); bind('#uScale', 'scale', Number); bind('#uHud', 'hud', Number); bind('#uShake', 'shake', Number); bind('#uTod', 'tod');
    $('#uPresets').onclick = e => { const c = e.target.dataset && e.target.dataset.c; if (c) { ui().accent = c; app.markDirty(); fill(); applyUI(ui()); } };
    $('#uAccentReset').onclick = () => { ui().accent = LOGO_HEX; app.markDirty(); fill(); applyUI(ui()); };
    $('#uReset').onclick = () => { Object.assign(ui(), UI_DEFAULT); app.markDirty(); fill(); applyUI(ui()); app.toast('أُعيدت إعدادات المظهر.'); };
    $('#instBtn').onclick = install; $('#qrSave').onclick = () => { const a = document.createElement('a'); a.download = 'AMA-1-QR.png'; a.href = $('#qr').toDataURL('image/png'); a.click(); };
    $('#shCopy').onclick = copy; $('#shNative').onclick = () => navigator.share ? navigator.share({ title: 'AMA-1', text: 'AMA-1 – عالم مفتوح ضخم ثلاثي الأبعاد', url: shareUrl() }).catch(() => { }) : copy();
    $('#shUrl').value = shareUrl(); shareLinks(); renderGuide();
    if (!navigator.share) $('#shNative').classList.add('hidden');
  }
  function fill() { const u = ui(); $('#uAccent').value = u.accent; $('#uAnim').value = u.anim; $('#uBlur').value = u.blur; $('#uScale').value = u.scale; $('#uHud').value = u.hud; $('#uShake').value = u.shake; $('#uTod').value = u.tod; }
  A.Extras = { init, fill, applyUI, offline, install, UI_DEFAULT, renderGuide, platform, GUIDES, drawQR };
})(typeof window !== 'undefined' ? window : globalThis);
