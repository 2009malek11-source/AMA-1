/* =====================================================================
   script.js — المنسّق الرئيسي لـ AMA-1: الشاشات، الحساب، الملف الدائم، سياراتي، حلقة اللعب، الإدخال، الخريطة
   ===================================================================== */
(function () {
  'use strict';
  const A = window.AM1, C = window.AM1_CONFIG, T = window.THREE, W = A.WorldData, N = A.Names, GA = A.Garage, AU = A.Audio;
  const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v)), fmt = n => Math.floor(n).toLocaleString('en-US');
  const isTouch = () => matchMedia('(pointer:coarse)').matches || 'ontouchstart' in window;
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  let toastT = 0;
  function toast(msg, ms) { const t = $('#toast'); t.textContent = msg; t.classList.add('show'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('show'), ms || 2600); }
  function fatal(msg) { $('#bootMsg').textContent = msg; $('#boot').classList.add('show'); }
  function setMsg(el, text, kind) { el.textContent = text || ''; el.className = 'msg' + (kind ? ' ' + kind : ''); }
  if (!T) { fatal('تعذّر تحميل مكتبة three.js. تحقق من الاتصال ثم أعد تحميل الصفحة.'); return; }

  /* ---------- الملف الدائم: اللاعب + سجل المركبات ---------- */
  const DEFAULT = () => ({ coins: 100000, vehicles: [], current: null, username: 'Player', stats: { distance: 0, topSpeed: 0, playSeconds: 0 },
    settings: { quality: 'auto', sound: true, volume: 0.6, touch: 'auto', ui: {} }, hints: {}, worldState: {}, waypoint: null });
  const S = { user: null, dev: false, profile: null, dirty: false, screen: 'auth', view: 'showroom', inGame: false, paused: false, returnTo: 'lobby', recovering: false, fromGame: false, offline: false };
  const P = () => S.profile, cur = () => P().vehicles.find(v => v.id === P().current);
  function sanitize(p) {
    p = Object.assign(DEFAULT(), p || {}); const d = DEFAULT();
    p.settings = Object.assign(d.settings, p.settings || {}); p.settings.ui = Object.assign({}, A.Extras.UI_DEFAULT, p.settings.ui || {});
    p.stats = Object.assign(d.stats, p.stats || {}); p.hints = p.hints || {}; p.worldState = p.worldState || {}; p.coins = Math.max(0, Math.floor(+p.coins || 0));
    if (!Array.isArray(p.vehicles) || !p.vehicles.length) {           // ترحيل من الصيغة القديمة (owned/selected/paints)
      p.vehicles = []; (Array.isArray(p.owned) ? p.owned : []).forEach(id => { if (A.CARS.some(c => c.id === id)) { const v = GA.create(p, A.carById(id), (p.paints || {})[id], 'ترحيل', 0); if (id === p.selected) p.current = v.id; } });
    }
    p.vehicles = p.vehicles.filter(v => v && A.CARS.some(c => c.id === v.model)); GA.ensureStarter(p); delete p.owned; delete p.selected; delete p.paints; return p;
  }
  const fromRow = r => sanitize({ coins: r.coins, vehicles: r.vehicles, current: r.current_vehicle, owned: r.owned_cars, selected: r.selected_car, paints: r.car_paints, stats: r.stats, settings: r.settings, username: r.username, worldState: r.world_state, hints: r.hints });
  const markDirty = () => { S.dirty = true; };
  const cacheKey = () => 'am1_cache_' + (S.dev ? 'dev' : S.user.id);
  const writeCache = d => { try { localStorage.setItem(cacheKey(), JSON.stringify({ profile: S.profile, dirty: d, t: Date.now() })); } catch (e) { } };
  const readCache = id => { try { return JSON.parse(localStorage.getItem('am1_cache_' + id)); } catch (e) { return null; } };
  function setNet(ok) { S.offline = !ok; $('#netText').textContent = ok ? 'متصل' : 'غير متصل — البيانات محفوظة محلياً'; $('#netChip').classList.toggle('warn', !ok); }
  addEventListener('online', () => { setNet(true); saveNow(true); }); addEventListener('offline', () => setNet(false));

  function syncCurrent() {                    // يثبّت موقع/وقود/حالة السيارة المقودة في سجلها (لا تضيع إن أُغلقت الصفحة)
    if (!S.inGame || !G.car || !P()) return; const v = cur(); if (!v) return;
    const moved = Math.abs(v.x - G.car.x) + Math.abs(v.z - G.car.z) > 0.5 || Math.abs(v.fuel - G.car.fuel) > 0.05;
    GA.sync(v, G.car, placeText(G.car)); v.parked = false; P().worldState.open = { x: v.x, z: v.z, heading: v.heading, vid: v.id }; if (moved) markDirty();
  }
  async function saveNow(force) {
    if (!S.profile) return; syncCurrent(); if (!S.dirty && !force) return; S.dirty = false; writeCache(true);
    if (S.dev) { writeCache(false); return; }
    const r = await A.Cloud.saveProfile(S.user.id, S.profile);
    if (r.error) { S.dirty = true; setNet(false); } else { writeCache(false); setNet(true); }
  }
  setInterval(() => { syncCurrent(); if (S.dirty) writeCache(true); }, 4000); setInterval(saveNow, 15000);
  document.addEventListener('visibilitychange', () => { if (document.hidden) { saveNow(); if (S.inGame && S.screen === null) openQuick(); } });
  addEventListener('pagehide', () => { syncCurrent(); if (S.profile) writeCache(true); saveNow(true); });
  function hint(k) { if (!P() || P().hints[k] || !A.HINTS[k]) return; P().hints[k] = 1; markDirty(); toast(A.HINTS[k], 5500); }

  /* ---------- المُصيِّر والجودة والعالم ---------- */
  let renderer;
  try { renderer = new T.WebGLRenderer({ canvas: $('#gl'), antialias: true, powerPreference: 'high-performance' }); } catch (e) { fatal('متصفحك أو جهازك لا يدعم WebGL المطلوب لتشغيل اللعبة.'); return; }
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = T.PCFSoftShadowMap;
  const QUAL = { low: { pr: 1, radius: 2, seg: 16, shadow: 0 }, medium: { pr: 1.5, radius: 3, seg: 24, shadow: 1024 }, high: { pr: 2, radius: 4, seg: 32, shadow: 2048 } };
  const Q = () => { const q = P() ? P().settings.quality : 'auto'; return QUAL[q === 'auto' ? (isTouch() ? 'low' : 'medium') : q] || QUAL.medium; };
  const showroom = A.Showroom.create();
  const G = { ready: false, scene: null, cam: null, world: null, sky: null, sun: null, hemi: null, head: null, car: null, model: null, parked: new Map(), camMode: 0, camH: 0, camSnap: true, shake: 0, time: 0, tod: '', acc: { place: 0, park: 0, sync: 0, hud: 0 } };
  const paintHex = id => (A.PAINTS.find(p => p.id === id) || A.PAINTS[0]).hex;
  function initGame() {
    G.scene = new T.Scene(); G.scene.background = new T.Color(0xcfe3f2); G.cam = new T.PerspectiveCamera(64, innerWidth / innerHeight, 0.4, 4000);
    G.sky = A.World.createSky('day'); G.scene.add(G.sky); G.hemi = new T.HemisphereLight(0xdcecff, 0xb59a6b, 0.85); G.scene.add(G.hemi);
    G.sun = new T.DirectionalLight(0xfff1d6, 0.95); const sc = G.sun.shadow.camera; sc.left = -45; sc.right = 45; sc.top = 45; sc.bottom = -45; sc.near = 1; sc.far = 260; G.sun.shadow.bias = -0.0006; G.scene.add(G.sun, G.sun.target);
    G.world = A.World.create(G.scene, Q()); G.scene.fog = new T.Fog(0xcfe3f2, 150, G.world.viewDistance() * 0.92); G.ready = true; applyQuality(); applyTod();
  }
  function applyTod() {
    if (!G.ready) return; const name = P().settings.ui.tod; if (name === G.tod) return; G.tod = name; const p = A.World.setSky(G.sky, name);
    G.scene.fog.color.set(p.fog); G.scene.background.set(p.fog); G.hemi.color.set(p.hemi[0]); G.hemi.groundColor.set(p.hemi[1]); G.hemi.intensity = p.hemi[2]; G.sun.color.set(p.sun[0]); G.sun.intensity = p.sun[1]; if (G.head) G.head.visible = p.night;
  }
  function applyQuality() {
    const q = Q(); renderer.setPixelRatio(Math.min(devicePixelRatio || 1, q.pr)); renderer.setSize(innerWidth, innerHeight, false); if (!G.ready) return;
    G.world.setQuality(q); G.scene.fog.far = G.world.viewDistance() * 0.92; G.sun.castShadow = q.shadow > 0;
    if (q.shadow) { G.sun.shadow.mapSize.set(q.shadow, q.shadow); if (G.sun.shadow.map) { G.sun.shadow.map.dispose(); G.sun.shadow.map = null; } }
  }
  function onResize() { renderer.setSize(innerWidth, innerHeight, false); showroom.resize(innerWidth, innerHeight); if (G.cam) { G.cam.aspect = innerWidth / innerHeight; G.cam.updateProjectionMatrix(); } $('#rotate').classList.toggle('on', innerHeight > innerWidth); }
  addEventListener('resize', onResize); addEventListener('orientationchange', () => setTimeout(onResize, 200));

  /* ---------- الشاشات ---------- */
  const SCREENS = ['auth', 'lobby', 'garage', 'fleet', 'help', 'settings', 'about', 'quick', 'mapScreen'];
  function show(name) {
    S.screen = name; SCREENS.forEach(id => $('#' + id).classList.toggle('hidden', id !== name));
    $('#hud').classList.toggle('hidden', !(S.inGame && S.view === 'game')); updateTouchUI();
  }
  const syncCoins = () => { const t = fmt(P().coins); ['#lobbyCoins', '#garageCoins', '#hudCoins', '#fleetCoins'].forEach(s => $(s).textContent = t); };
  const placeText = c => N.placeAt(c.x, c.z).text;
  function showLobby() {
    S.inGame = false; S.view = 'showroom'; S.paused = false; AU.stop(); showroom.setMode('lobby'); showroom.setAccent(P().settings.ui.accent);
    const v = cur(), spec = A.carById(v.model); showroom.setCar(spec, paintHex(v.paint)); $('#whoName').textContent = S.dev ? 'معاينة المطوّر' : (P().username || S.user.email); syncCoins(); updateOfflineLabel(); show('lobby');
  }
  function renderWorlds() {
  }

  /* ---------- الحساب ---------- */
  const authMsg = $('#authMsg');
  function authForm(name) {
    ['Login', 'Signup', 'Forgot', 'Recover'].forEach(n => $('#form' + n).classList.toggle('hidden', n.toLowerCase() !== name));
    $('#authTabs').classList.toggle('hidden', name === 'forgot' || name === 'recover'); $$('#authTabs button').forEach(b => b.classList.toggle('on', b.dataset.tab === name)); setMsg(authMsg, '');
  }
  $$('#authTabs button').forEach(b => b.onclick = () => authForm(b.dataset.tab)); $('#goForgot').onclick = () => authForm('forgot'); $('#backLogin').onclick = () => authForm('login');
  const busy = async (btn, fn) => { btn.disabled = true; try { await fn(); } finally { btn.disabled = false; } };
  $('#formLogin').onsubmit = e => { e.preventDefault(); busy(e.target.querySelector('button[type=submit]'), async () => { setMsg(authMsg, 'جاري تسجيل الدخول…'); const r = await A.Cloud.signIn($('#liEmail').value.trim(), $('#liPass').value); if (r.error) return setMsg(authMsg, r.error, 'err'); await enterAccount(r.data.user); }); };
  $('#formSignup').onsubmit = e => { e.preventDefault(); busy(e.target.querySelector('button[type=submit]'), async () => { setMsg(authMsg, 'جاري إنشاء الحساب…'); const r = await A.Cloud.signUp($('#suEmail').value.trim(), $('#suPass').value, $('#suName').value.trim()); if (r.error) return setMsg(authMsg, r.error, 'err'); if (r.data.session) return enterAccount(r.data.user); setMsg(authMsg, 'تم إنشاء الحساب. افتح رسالة التفعيل في بريدك ثم سجّل الدخول.', 'ok'); }); };
  $('#formForgot').onsubmit = e => { e.preventDefault(); busy(e.target.querySelector('button[type=submit]'), async () => { const r = await A.Cloud.resetPassword($('#fgEmail').value.trim()); setMsg(authMsg, r.error || 'إن كان البريد مسجّلاً فقد أُرسل إليه رابط الاستعادة.', r.error ? 'err' : 'ok'); }); };
  $('#formRecover').onsubmit = e => { e.preventDefault(); busy(e.target.querySelector('button[type=submit]'), async () => { const r = await A.Cloud.updatePassword($('#rcPass').value); if (r.error) return setMsg(authMsg, r.error, 'err'); S.recovering = false; const s = await A.Cloud.getSession(); if (s.data && s.data.session) await enterAccount(s.data.session.user); }); };
  $('#devBtn').onclick = () => { S.dev = true; S.user = { id: 'dev', email: 'dev' }; const c = readCache('dev'); S.profile = sanitize(c ? c.profile : {}); applyAll(); setNet(true); showLobby(); };
  async function enterAccount(user) {
    if (S.user && S.user.id === user.id && S.profile) return;
    const r = await A.Cloud.loadProfile(user), cache = readCache(user.id); let p = null, dirty = false;
    if (r.error) { if (!cache) { show('auth'); authForm('login'); return setMsg(authMsg, 'تعذّر تحميل ملف اللاعب: ' + r.error, 'err'); } p = sanitize(cache.profile); dirty = true; toast('لا يوجد اتصال بالخادم: تعمل ببياناتك المحفوظة محلياً وستتزامن لاحقاً.', 5000); }
    else { p = fromRow(r.data); if (cache && cache.dirty && cache.t > Date.parse(r.data.updated_at || 0)) { p = sanitize(cache.profile); dirty = true; } }
    S.user = user; S.dev = false; S.profile = p; S.dirty = dirty; applyAll(); setNet(!r.error); showLobby();
  }
  async function logout() { await saveNow(true); if (!S.dev) await A.Cloud.signOut(); S.user = null; S.profile = null; S.dev = false; S.inGame = false; AU.stop(); showroom.setMode('lobby'); show('auth'); authForm('login'); }

  /* ---------- الإعدادات ---------- */
  let extrasReady = false;
  const appApi = { profile: P, markDirty, toast, onUI: ui => { showroom.setAccent(ui.accent); applyTod(); } };
  function applyAll() {
    const s = P().settings; AU.setEnabled(s.sound); AU.setVolume(s.volume); applyQuality();
    $('#sQuality').value = s.quality; $('#sSound').checked = s.sound; $('#sVolume').value = s.volume; $('#sTouch').value = s.touch;
    $('#accInfo').textContent = S.dev ? 'وضع معاينة المطوّر: البيانات محلية فقط.' : 'الحساب: ' + (S.user.email || '');
    if (!extrasReady) { A.Extras.init(appApi); extrasReady = true; } A.Extras.fill(); A.Extras.applyUI(s.ui);
  }
  $('#sQuality').onchange = e => { P().settings.quality = e.target.value; markDirty(); applyQuality(); };
  $('#sSound').onchange = e => { P().settings.sound = e.target.checked; AU.setEnabled(e.target.checked); markDirty(); };
  $('#sVolume').oninput = e => { P().settings.volume = +e.target.value; AU.setVolume(+e.target.value); markDirty(); };
  $('#sTouch').onchange = e => { P().settings.touch = e.target.value; markDirty(); updateTouchUI(); };
  function updateTouchUI() {
    const on = P() && S.inGame && S.view === 'game' && S.screen === null && (P().settings.touch === 'on' || (P().settings.touch === 'auto' && isTouch()));
    $('#touch').classList.toggle('hidden', !on); document.body.classList.toggle('touch-on', !!on);
  }

  /* ---------- الحساب: خروج وحذف ---------- */
  $('#accLogout').onclick = logout;
  $('#accDelete').onclick = async () => {
    const msg = $('#accMsg'); if ($('#accDelWord').value.trim() !== 'حذف') return setMsg(msg, 'اكتب كلمة «حذف» للتأكيد.', 'err');
    const btn = $('#accDelete'); btn.disabled = true; setMsg(msg, 'جاري الحذف…');
    if (!S.dev) { const r = await A.Cloud.deleteAccount(); if (r.error) { btn.disabled = false; return setMsg(msg, 'تعذّر الحذف: ' + r.error, 'err'); } }
    try { Object.keys(localStorage).filter(k => k.indexOf('am1_cache_') === 0 || k === 'am1_offline').forEach(k => localStorage.removeItem(k)); } catch (e) { }
    S.user = null; S.profile = null; S.dev = false; S.dirty = false; S.inGame = false; AU.stop(); btn.disabled = false; $('#accDelWord').value = ''; setMsg(msg, '');
    showroom.setMode('lobby'); show('auth'); authForm('login'); setMsg(authMsg, 'تم حذف الحساب وبياناته نهائياً.', 'ok');
  };

  /* ---------- الدليل ---------- */
  let helpTopic = 'start';
  function renderHelp() {
    $('#hTopics').innerHTML = A.HELP.map(h => `<button data-t="${h.id}" class="${h.id === helpTopic ? 'on' : ''}">${h.t}</button>`).join('');
    const h = A.HELP.find(x => x.id === helpTopic);
    $('#hBody').innerHTML = `<h3>${h.t}</h3><span class="st ${h.s === 'soon' ? 'soon' : ''}">${h.s === 'soon' ? 'غير متوفر بعد' : 'متوفر ومُختبَر'}</span>` + h.b.map(p => `<p>${p}</p>`).join('');
    $$('#hTopics button').forEach(b => b.onclick = () => { helpTopic = b.dataset.t; renderHelp(); });
  }
  const openHelp = from => { S.returnTo = from; renderHelp(); show('help'); };
  $('#hClose').onclick = () => show(S.returnTo);

  /* ---------- معرض السيارات (شراء) ---------- */
  const GU = { cat: 'all', model: 'urban-s', paint: 'cobalt' };
  const carsIn = () => A.CARS.filter(c => (GU.cat === 'all' || c.cat === GU.cat));
  function renderGarage() {
    $('#cats').innerHTML = A.CATEGORIES.map(c => `<button data-c="${c.id}" class="${c.id === GU.cat ? 'on' : ''}"><i class="fa-solid ${c.icon}"></i>${c.name}</button>`).join('');
    $$('#cats button').forEach(b => b.onclick = () => { GU.cat = b.dataset.c; const l = carsIn(); l.some(c => c.id === GU.model) ? renderGarage() : pickModel(l[0].id); });
    const owned = id => P().vehicles.filter(v => v.model === id).length;
    $('#gStrip').innerHTML = carsIn().map(c => `<button data-id="${c.id}" class="${c.id === GU.model ? 'on' : ''} ${owned(c.id) ? 'own' : ''}">${c.name.replace('AMA-1 ', '')}</button>`).join('');
    $$('#gStrip button').forEach(b => b.onclick = () => pickModel(b.dataset.id));
    const spec = A.carById(GU.model), n = owned(spec.id);
    $('#gName').textContent = spec.name; $('#gDesc').textContent = spec.desc; $('#gSpec').textContent = `${A.DRIVES[spec.drive]} — ${A.TIRES[spec.tire]} — خزان ${spec.tank} لتر`;
    const tag = $('#gTag'); tag.textContent = (spec.price ? fmt(spec.price) + ' عملة' : 'مجانية') + (n ? ` — تملك ${n}` : ''); tag.className = 'tag' + (n ? '' : ' locked');
    $('#gBars').innerHTML = [['السرعة', spec.maxSpeed / 320], ['التسارع', spec.accel / 12], ['التحكم', spec.grip / 1.35], ['الفرامل', spec.brake / 17]].map(b => `<div class="bar-row"><span>${b[0]}</span><i><s style="width:${Math.round(clamp(b[1], 0.05, 1) * 100)}%"></s></i></div>`).join('');
    $('#gPaints').innerHTML = A.PAINTS.map(p => `<button class="sw ${p.id === GU.paint ? 'on' : ''}" data-p="${p.id}" title="${p.name}" aria-label="${p.name}" style="background:#${p.hex.toString(16).padStart(6, '0')}"></button>`).join('');
    $$('#gPaints .sw').forEach(b => b.onclick = () => { GU.paint = b.dataset.p; showroom.setPaint(paintHex(GU.paint)); renderGarage(); });
    $('#gAction').textContent = 'شراء وتسجيل باسمي — ' + fmt(spec.price); syncCoins();
  }
  function pickModel(id) { GU.model = id; const spec = A.carById(id); GU.paint = spec.color; setMsg($('#gMsg'), ''); showroom.setCar(spec, paintHex(GU.paint)); renderGarage(); }
  $('#gAction').onclick = () => {
    const spec = A.carById(GU.model), r = GA.purchase(P(), spec, GU.paint, 'معرض'); if (r.error) return setMsg($('#gMsg'), r.error, 'err');
    markDirty(); saveNow(true); toast(`سُجّلت ${spec.name} باسمك — اللوحة ${r.vehicle.plate}`, 4500); hint('bought'); renderGarage();
  };
  const openGarage = () => { S.view = 'showroom'; showroom.setMode('garage'); GU.cat = 'all'; pickModel(cur().model); show('garage'); };
  $('#gBack').onclick = showLobby;

  /* ---------- سياراتي: سجل الملكية والموقع والإدارة ---------- */
  const confirmSell = { id: null, t: 0 };
  function distTo(v) { return G.car ? Math.hypot(v.x - G.car.x, v.z - G.car.z) : null; }
  function renderFleet() {
    const game = S.inGame, home = v => v.where === GA.HOME;
    $('#fList').innerHTML = P().vehicles.map(v => {
      const spec = A.carById(v.model), isCur = v.id === P().current, d = game ? distTo(v) : null, st = isCur ? (game ? 'تقودها الآن' : 'مختارة (تبدأ منها)') : (v.parked ? 'مركونة' : 'متوقفة');
      const lob = !game, sellable = P().vehicles.length > 1 && !(isCur && game);
      return `<div class="fcard ${isCur ? 'sel' : ''}" data-id="${v.id}"><h4>${esc(spec.name)}</h4><span class="plate">${esc(v.plate)}</span>
        <div class="meta">${st} — ${esc(v.where || '—')}${d != null && !isCur ? ' — على بعد ' + (d > 1000 ? (d / 1000).toFixed(1) + ' كم' : Math.round(d) + ' م') : ''}<br>${A.DRIVES[spec.drive]} — ${A.TIRES[v.tires || spec.tire]} — المالك: ${esc(v.owner || '')}</div>
        <div class="mini-bar"><span>وقود</span><i><s style="width:${Math.round(v.fuel / spec.tank * 100)}%"></s></i></div><div class="mini-bar"><span>الحالة</span><i><s style="width:${Math.round(v.cond)}%"></s></i></div>
        ${lob ? `<div class="paints">${A.PAINTS.map(p => `<button class="sw ${p.id === v.paint ? 'on' : ''}" data-act="paint" data-p="${p.id}" aria-label="${p.name}" style="background:#${p.hex.toString(16).padStart(6, '0')}"></button>`).join('')}</div>` : ''}
        <div class="acts">
          ${lob && !isCur ? `<button class="pr" data-act="select">اختيار</button>` : ''}
          ${game && !isCur ? `<button class="pr" data-act="board" ${d > 10 ? 'disabled title="اقترب ضمن 10 أمتار"' : ''}>ركوب</button>` : ''}
          <button data-act="wp">تحديد على الخريطة</button>
          ${!(isCur && game) ? `<button data-act="recover">${game ? 'استدعاء (500)' : 'نقل للمنزل (500)'}</button>` : ''}
          ${lob ? `<button data-act="refuel" ${home(v) ? '' : 'disabled title="متاحة عند موقف المنزل"'}>تعبئة</button><button data-act="repair" ${home(v) ? '' : 'disabled title="متاح عند موقف المنزل"'}>إصلاح</button>` : ''}
          <button data-act="sell" ${sellable ? '' : 'disabled'}>${confirmSell.id === v.id ? 'تأكيد البيع' : 'بيع'} (${fmt(spec.price === 0 ? 2000 : GA.value(v, spec))})</button>
          <button disabled title="يتفعّل مع اللعب الجماعي (المرحلة 5)">نقل الملكية</button><button data-act="hist">السجل</button></div>
        <ul class="hist hidden">${(v.history || []).slice(-6).reverse().map(h => `<li>${new Date(h.t).toLocaleString('ar')} — ${esc(h.text)}</li>`).join('')}</ul></div>`;
    }).join(''); syncCoins();
  }
  $('#fList').onclick = e => {
    const b = e.target.closest('[data-act]'); if (!b) return; const card = b.closest('.fcard'), v = P().vehicles.find(x => x.id === card.dataset.id), spec = A.carById(v.model), act = b.dataset.act; if (!v) return;
    const done = msg => { markDirty(); saveNow(true); if (msg) toast(msg); renderFleet(); };
    if (act === 'paint') { v.paint = b.dataset.p; if (v.id === P().current) showroom.setPaint(paintHex(v.paint)); return done(); }
    if (act === 'select') { P().current = v.id; showroom.setCar(spec, paintHex(v.paint)); return done('اختيرت ' + v.plate + ' — ستبدأ من موقعها: ' + v.where); }
    if (act === 'board') return switchTo(v.id);
    if (act === 'wp') { setWaypoint(v.x, v.z, spec.name + ' ' + v.plate); return toast('حُدّد موقع السيارة على الخريطة: ' + v.where); }
    if (act === 'hist') return card.querySelector('.hist').classList.toggle('hidden');
    if (act === 'refuel') { const r = GA.refuel(P(), v, spec); return r.error ? toast(r.error) : done('تمت التعبئة (' + r.cost + ' عملة)'); }
    if (act === 'repair') { const r = GA.repair(P(), v); return r.error ? toast(r.error) : done('تم الإصلاح (' + r.cost + ' عملة)'); }
    if (act === 'recover') {
      let pos, label; if (S.inGame) { pos = freeSpot(W.nearestRoad(G.car.x, G.car.z)); label = 'قرب موقعك — ' + N.placeAt(pos.x, pos.z).text; } else { pos = GA.homeSlot(P()); label = GA.HOME; }
      const r = GA.recover(P(), v, pos, label); return r.error ? toast(r.error) : done('نُقلت ' + v.plate + ' إلى: ' + label + ' (رسوم ' + r.fee + ')');
    }
    if (act === 'sell') {
      if (confirmSell.id !== v.id || Date.now() - confirmSell.t > 4000) { confirmSell.id = v.id; confirmSell.t = Date.now(); return renderFleet(); }
      confirmSell.id = null; const wasCur = v.id === P().current, r = GA.sell(P(), v.id); if (r.error) return toast(r.error); if (wasCur) { const nv = cur(); showroom.setCar(A.carById(nv.model), paintHex(nv.paint)); } return done('بيعت ' + v.plate + ' بمبلغ ' + fmt(r.amount));
    }
  };
  const openFleet = from => { S.returnTo = from; renderFleet(); show('fleet'); };
  $('#fBack').onclick = () => show(S.returnTo === 'quick' ? 'quick' : 'lobby');
  function freeSpot(p) {                                   // أقرب موضع على الطريق خالٍ من سيارات أخرى
    const others = P().vehicles.filter(v => v.parked); let x = p.x, z = p.z; const fx = Math.sin(p.heading), fz = Math.cos(p.heading);
    for (let i = 0; i < 30; i++) { if (!others.some(v => Math.hypot(v.x - x, v.z - z) < 6)) break; x += fx * 7; z += fz * 7; } return { x, z, heading: p.heading };
  }

  /* ---------- وجهة/خريطة ---------- */
  function setWaypoint(x, z, label) { P().waypoint = { x, z, label }; markDirty(); }
  const dirItems = (() => {
    let items = null;
    return () => {
      if (items) return items; items = [];
      N.DIST.forEach((d, i) => { const a = (i + 0.5) / 8 * 2 * Math.PI - Math.PI; items.push({ n: d, k: 'حي', x: Math.cos(a) * 300, z: Math.sin(a) * 300 }); });
      items.push({ n: N.CENTER, k: 'منطقة', x: 0, z: 0 }, { n: N.CITY, k: 'مدينة', x: 0, z: 0 }, { n: N.HWY, k: 'طريق سريع', x: 700, z: W.highwayZ(700) }, { n: N.DESERT, k: 'منطقة', x: 1000, z: 400 }, { n: N.MOUNT, k: 'جبال', x: 0, z: -1100 });
      for (let k = -5; k <= 5; k++) { items.push({ n: N.lineName(k, true), k: 'شارع', x: k * W.B, z: 0 }); if (k !== 0) items.push({ n: N.lineName(k, false), k: 'جادة', x: 0, z: k * W.B }); }
      N.allShops().forEach(s => items.push({ n: s.name, k: 'محل', x: s.x, z: s.z, w: s.where })); return items;
    };
  })();
  function renderDir(q) {
    q = (q || '').trim(); const l = dirItems().filter(i => !q || i.n.includes(q) || i.k.includes(q) || (i.w || '').includes(q)).slice(0, 60);
    $('#dirList').innerHTML = l.map((i, ix) => `<button data-i="${dirItems().indexOf(i)}">${esc(i.n)}<small>${i.k}${i.w ? ' — ' + esc(i.w) : ''}</small></button>`).join('') || '<p class="hint">لا نتائج.</p>';
    $$('#dirList button').forEach(b => b.onclick = () => { const i = dirItems()[+b.dataset.i]; setWaypoint(i.x, i.z, i.n); $('#dirWp').textContent = 'الوجهة: ' + i.n; drawFullMap(); });
  }
  $('#dirSearch').oninput = e => renderDir(e.target.value);

  /* ---------- بدء اللعب والمركبات في العالم ---------- */
  const setBar = p => { $('#loadBar').style.width = Math.round(clamp(p, 0, 1) * 100) + '%'; };
  function buildModel(v) { const m = A.Vehicles.build(A.carById(v.model), paintHex(v.paint)); return m; }
  function spawnCar() {
    const v = cur(), spec = A.carById(v.model);
    if (G.model) { G.scene.remove(G.model); A.Vehicles.dispose(G.model); }
    if (G.parked.has(v.id)) { const pm = G.parked.get(v.id); G.scene.remove(pm); A.Vehicles.dispose(pm); G.parked.delete(v.id); }
    G.model = buildModel(v); G.scene.add(G.model);
    G.head = new T.SpotLight(0xfff3d0, 1.6, 70, 0.55, 0.5, 1); G.head.position.set(0, 0.9, 2); G.head.target.position.set(0, 0, 18); G.model.add(G.head, G.head.target); G.head.visible = A.World.SKY[P().settings.ui.tod].night;
    G.car = A.Physics.spawn(spec, v.x, v.z, v.heading, { fuel: v.fuel, cond: v.cond }); G.camH = v.heading; G.camSnap = true; v.parked = false;
    $('#hudCar').textContent = spec.name + ' — ' + v.plate; AU.start(spec); updateParked(true);
  }
  function updateParked(force) {          // يعرض سياراتك المركونة قربك ويجعلها عوائق صلبة؛ تبقى محفوظة في سجلها دائماً
    const c = G.car, obs = [];
    for (const v of P().vehicles) {
      if (v.id === P().current) continue; const d = Math.hypot(v.x - c.x, v.z - c.z), spec = A.carById(v.model);
      if (v.parked && d < 380) {
        let m = G.parked.get(v.id); if (!m) { m = buildModel(v); G.scene.add(m); G.parked.set(v.id, m); }
        m.position.set(v.x, W.heightAt(v.x, v.z), v.z); m.rotation.set(0, v.heading, 0);
        if (d < 150) { const r = spec.width / 2 + 0.15, off = Math.max(0, spec.length / 2 - r); const fx = Math.sin(v.heading), fz = Math.cos(v.heading); obs.push({ x: v.x + fx * off, z: v.z + fz * off, r }, { x: v.x - fx * off, z: v.z - fz * off, r }); }
      } else if (G.parked.has(v.id)) { const m = G.parked.get(v.id); G.scene.remove(m); A.Vehicles.dispose(m); G.parked.delete(v.id); }
    }
    c.obstacles = obs;
  }
  function nearestParked() { const c = G.car; let best = null, bd = 10; for (const v of P().vehicles) { if (v.id === P().current || !v.parked) continue; const d = Math.hypot(v.x - c.x, v.z - c.z); if (d < bd) { bd = d; best = v; } } return best; }
  function switchTo(id) {
    const old = cur(), nv = P().vehicles.find(v => v.id === id); if (!nv || nv === old) return;
    GA.park(old, G.car, placeText(G.car)); P().current = id; markDirty(); spawnCar(); G.world.update(G.car.x, G.car.z); saveNow(true); show(null); S.paused = false;
    toast('ركبت ' + A.carById(nv.model).name + ' — ' + nv.plate + ' ، وركنت سيارتك السابقة في مكانها');
  }
  function placePark(msg) { const v = cur(); GA.park(v, G.car, placeText(G.car)); markDirty(); if (msg) toast(msg + placeText(G.car), 4000); }
  async function startGame() {
    AU.ensure(); $('#loading').classList.add('show'); setBar(0);
    try { if (!G.ready) initGame(); applyTod(); spawnCar(); await G.world.preload(G.car.x, G.car.z, setBar); }
    catch (e) { console.error(e); $('#loading').classList.remove('show'); return toast('تعذّر تجهيز العالم: ' + e.message, 5000); }
    $('#loading').classList.remove('show'); S.inGame = true; S.view = 'game'; S.paused = false; G.time = 0; show(null); syncCoins(); onResize();
    toast(cur().fuel <= 0.05 ? 'سيارتك بلا وقود! استدعها للمنزل للتعبئة أو غيّر سيارتك.' : 'Esc: القائمة السريعة — E: ركوب سيارة قريبة', 3800);
  }

  /* ---------- القائمة السريعة ---------- */
  function openQuick() { if (!S.inGame) return; S.paused = true; resetInput(); syncCurrent(); show('quick'); }
  const resume = () => { S.paused = false; show(null); };
  $('#hMenu').onclick = openQuick; $('#qResume').onclick = resume;
  $('#qMap').onclick = openMap; $('#mapClose').onclick = () => show('quick');
  $('#qCars').onclick = () => openFleet('quick'); $('#qHelp').onclick = () => openHelp('quick'); $('#qSettings').onclick = () => { S.returnTo = 'quick'; show('settings'); };
  $('#qRespawn').onclick = () => { respawn(); resume(); };
  $('#qHome').onclick = async () => { placePark('رُكنت سيارتك في: '); await saveNow(true); showLobby(); };
  $('#hRespawn').onclick = respawn; $('#hCam').onclick = () => { G.camMode = (G.camMode + 1) % 3; G.camSnap = true; };
  $('#hBoard').onclick = () => { const v = nearestParked(); if (v) switchTo(v.id); };
  $('#hTow').onclick = () => {
    const c = G.car, fee = 800; if (P().coins < fee) return toast('رسوم الإنقاذ ' + fee + ' وعملاتك لا تكفي.');
    P().coins -= fee; const r = W.nearestRoad(c.x, c.z), from = placeText(c); c.x = r.x; c.z = r.z; c.heading = r.heading; c.speed = 0; c.sink = 0; c.stuck = false; G.camH = r.heading; G.camSnap = true;
    GA.log(cur(), 'إنقاذ بسيارة سحب (رسوم ' + fee + ') من: ' + from + ' إلى: ' + placeText(c)); markDirty(); syncCoins(); toast('سحبت سيارة الإنقاذ مركبتك إلى الطريق (رسوم ' + fee + ').', 4000);
  };
  function respawn() { const c = G.car, r = W.nearestRoad(c.x, c.z); c.x = r.x; c.z = r.z; c.heading = r.heading; c.speed = 0; c.steer = 0; c.sink = 0; c.stuck = false; G.camH = r.heading; G.camSnap = true; toast('تمت إعادة التموضع على الطريق'); }

  /* ---------- أزرار اللوبي ---------- */
  $('#mPlay').onclick = startGame; $('#mGarage').onclick = openGarage; $('#mFleet').onclick = () => openFleet('lobby'); $('#mHelp').onclick = () => openHelp('lobby');
  $('#mSettings').onclick = () => { S.returnTo = 'lobby'; show('settings'); }; $('#mAbout').onclick = () => { $('#aVer').textContent = C.VERSION; show('about'); };
  $('#mLogout').onclick = logout; $('#sClose').onclick = () => { saveNow(); show(S.returnTo); }; $('#aClose').onclick = () => show('lobby');
  const updateOfflineLabel = () => { $('#offText').textContent = localStorage.getItem('am1_offline') ? 'جاهز للعمل بدون إنترنت (تحديث)' : 'تحميل للعمل بدون إنترنت'; };
  $('#mOffline').onclick = () => A.Extras.offline(t => $('#offText').textContent = t);

  /* ---------- الإدخال ---------- */
  const keys = new Set(), touch = { steer: 0, gas: false, brake: false }, inp = { throttle: 0, brake: 0, steer: 0, handbrake: false };
  function resetInput() { keys.clear(); touch.steer = 0; touch.gas = touch.brake = false; $$('.pedal').forEach(p => p.classList.remove('act')); $('#wheel').style.transform = ''; }
  addEventListener('keydown', e => {
    if (/INPUT|SELECT|TEXTAREA/.test(e.target.tagName)) return;
    if (e.code === 'Escape') { if (S.inGame && S.screen === null) openQuick(); else if (S.inGame && S.screen === 'quick') resume(); return; }
    if (!(S.inGame && S.screen === null)) return;
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
    if (e.repeat) return; keys.add(e.code);
    if (e.code === 'KeyC') { G.camMode = (G.camMode + 1) % 3; G.camSnap = true; } if (e.code === 'KeyR') respawn(); if (e.code === 'KeyM') { openQuick(); openMap(); }
    if (e.code === 'KeyE') { const v = nearestParked(); if (v) switchTo(v.id); }
  });
  addEventListener('keyup', e => keys.delete(e.code)); addEventListener('blur', resetInput);
  (function bindTouch() {
    const wheel = $('#wheel'); let id = null, a0 = 0; const ang = e => { const r = wheel.getBoundingClientRect(); return Math.atan2(e.clientY - (r.top + r.height / 2), e.clientX - (r.left + r.width / 2)); };
    wheel.addEventListener('pointerdown', e => { id = e.pointerId; wheel.setPointerCapture(id); a0 = ang(e); e.preventDefault(); });
    wheel.addEventListener('pointermove', e => { if (e.pointerId !== id) return; let d = ang(e) - a0; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; touch.steer = clamp(-d / 1.0, -1, 1); wheel.style.transform = `rotate(${d * 57.3}deg)`; });
    const end = e => { if (e.pointerId !== id) return; id = null; touch.steer = 0; wheel.style.transform = ''; }; wheel.addEventListener('pointerup', end); wheel.addEventListener('pointercancel', end);
    [['#pGas', 'gas'], ['#pBrake', 'brake']].forEach(([sel, k]) => { const b = $(sel); b.addEventListener('pointerdown', e => { b.setPointerCapture(e.pointerId); touch[k] = true; b.classList.add('act'); e.preventDefault(); AU.ensure(); }); const up = () => { touch[k] = false; b.classList.remove('act'); }; b.addEventListener('pointerup', up); b.addEventListener('pointercancel', up); });
  })();
  function readInput() {
    const k = c => keys.has(c); inp.throttle = (k('KeyW') || k('ArrowUp') || touch.gas) ? 1 : 0; inp.brake = (k('KeyS') || k('ArrowDown') || touch.brake) ? 1 : 0;
    let st = 0; if (k('KeyA') || k('ArrowLeft')) st += 1; if (k('KeyD') || k('ArrowRight')) st -= 1; inp.steer = Math.abs(touch.steer) > 0.02 ? touch.steer : st; inp.handbrake = k('Space');
  }

  /* ---------- الكاميرا ---------- */
  const CAMS = [{ d: 7.5, h: 3.0, look: 1.2 }, { d: 12.5, h: 5.2, look: 1.6 }], _cp = new T.Vector3();
  function updateCam(dt) {
    const c = G.car, v = c.spec.v, cam = G.cam; let dh = c.heading - G.camH; while (dh > Math.PI) dh -= 2 * Math.PI; while (dh < -Math.PI) dh += 2 * Math.PI;
    G.camH += dh * (G.camSnap ? 1 : Math.min(1, dt * (G.camMode === 2 ? 30 : 4.5))); const fx = Math.sin(G.camH), fz = Math.cos(G.camH);
    if (G.camMode === 2) {
      const truck = c.spec.id === 'cargo-t', ey = truck ? v.clr + 2.15 : v.clr + v.bh + (v.cabin ? v.cabin.h * 0.62 : 0.85), ez = truck ? v.L / 2 - 1.3 : v.cabin ? v.cabin.z + v.cabin.l * 0.12 : v.L * 0.05;
      cam.position.set(c.x + fx * ez, c.y + ey, c.z + fz * ez); cam.lookAt(c.x + fx * 40, c.y + ey - 0.4, c.z + fz * 40);
    } else {
      const m = CAMS[G.camMode], k = Math.max(1, v.L / 4.6), d = m.d * k, h = m.h * Math.sqrt(k); _cp.set(c.x - fx * d, c.y + h, c.z - fz * d);
      if (G.camSnap) cam.position.copy(_cp); else cam.position.lerp(_cp, 1 - Math.exp(-dt * 7)); cam.position.y = Math.max(cam.position.y, W.heightAt(cam.position.x, cam.position.z) + 1.2);
      cam.lookAt(c.x + fx * 4, c.y + m.look * Math.sqrt(k), c.z + fz * 4);
    }
    const sk = P().settings.ui.shake; if (G.shake > 0.01) { cam.position.x += (Math.random() - 0.5) * G.shake * sk; cam.position.y += (Math.random() - 0.5) * G.shake * sk; G.shake *= Math.pow(0.001, dt); }
    cam.fov = 62 + clamp(Math.abs(c.speed) / 70, 0, 1) * 12; cam.updateProjectionMatrix(); G.camSnap = false;
  }

  /* ---------- الخريطة المصغّرة والكاملة ---------- */
  const mini = $('#mini').getContext('2d');
  function drawRoads(g, view) {
    const B = W.B, R = W.CITY_R; g.strokeStyle = '#3a3f47'; g.lineWidth = W.ROAD_W; g.beginPath();
    for (let k = Math.floor(view.x0 / B); k * B <= view.x1; k++) { const x = k * B; if (Math.abs(x) >= R) continue; const hc = Math.sqrt(R * R - x * x); g.moveTo(x, -hc); g.lineTo(x, hc); }
    for (let m = Math.floor(view.z0 / B); m * B <= view.z1; m++) { const z = m * B; if (Math.abs(z) >= R) continue; const hc = Math.sqrt(R * R - z * z); g.moveTo(-hc, z); g.lineTo(m === 0 ? 0 : hc, z); }
    g.stroke(); g.beginPath(); for (let x = 0; x <= W.HW_END; x += 30) { const z = W.highwayZ(x); x === 0 ? g.moveTo(x, z) : g.lineTo(x, z); } g.stroke();
  }
  function drawMini() {
    const c = G.car, g = mini, sc = 0.5; g.save(); g.clearRect(0, 0, 300, 300); g.beginPath(); g.arc(150, 150, 150, 0, 6.2832); g.clip(); g.fillStyle = '#d3bd86'; g.fillRect(0, 0, 300, 300); g.translate(150, 150);
    g.rotate(-Math.PI / 2 - Math.atan2(Math.cos(c.heading), Math.sin(c.heading))); g.scale(sc, sc); g.translate(-c.x, -c.z);
    g.fillStyle = '#8f8a82'; g.fillRect(c.x - 400, -1600, 800, 750); g.fillStyle = '#9aa1ab'; g.beginPath(); g.arc(0, 0, W.CITY_R, 0, 6.2832); g.fill();
    drawRoads(g, { x0: c.x - 320, x1: c.x + 320, z0: c.z - 320, z1: c.z + 320 });
    for (const v of P().vehicles) if (v.id !== P().current) { g.fillStyle = '#ffc83a'; g.fillRect(v.x - 5, v.z - 5, 10, 10); }           // سياراتي المركونة
    const wp = P().waypoint; if (wp) { let dx = wp.x - c.x, dz = wp.z - c.z; const d = Math.hypot(dx, dz), lim = 270; if (d > lim) { dx *= lim / d; dz *= lim / d; } g.fillStyle = '#ff4a5a'; g.beginPath(); g.arc(c.x + dx, c.z + dz, 9, 0, 6.2832); g.fill(); }
    g.restore(); g.fillStyle = '#fff'; g.strokeStyle = '#0d8f70'; g.lineWidth = 3; g.beginPath(); g.moveTo(150, 132); g.lineTo(162, 164); g.lineTo(150, 158); g.lineTo(138, 164); g.closePath(); g.fill(); g.stroke();
  }
  let mapBg = null;
  function drawFullMap() {
    const cv = $('#mapCanvas'), g = cv.getContext('2d'), span = 3200, s = cv.width / span, c = G.car; if (!c) return;
    const px = x => (x + span / 2) * s;
    if (!mapBg) {
      mapBg = document.createElement('canvas'); mapBg.width = mapBg.height = cv.width; const b = mapBg.getContext('2d'); b.fillStyle = '#d8c38f'; b.fillRect(0, 0, cv.width, cv.width); b.save(); b.scale(s, s); b.translate(span / 2, span / 2);
      const gr = b.createLinearGradient(0, -1500, 0, -850); gr.addColorStop(0, '#6f6a64'); gr.addColorStop(1, 'rgba(143,138,130,0)'); b.fillStyle = gr; b.fillRect(-1500, -1500, 3000, 650);
      b.strokeStyle = 'rgba(255,255,255,.5)'; b.lineWidth = 8; b.strokeRect(-W.BOUND, -W.BOUND, W.BOUND * 2, W.BOUND * 2); b.fillStyle = '#9aa1ab'; b.beginPath(); b.arc(0, 0, W.CITY_R, 0, 6.2832); b.fill(); drawRoads(b, { x0: -W.CITY_R, x1: W.CITY_R, z0: -W.CITY_R, z1: W.CITY_R }); b.restore();
      b.fillStyle = '#06201c'; b.textAlign = 'center'; b.font = '800 17px Cairo, sans-serif';
      N.DIST.forEach((d, i) => { const a = (i + 0.5) / 8 * 2 * Math.PI - Math.PI; b.fillText(d, px(Math.cos(a) * 340), px(Math.sin(a) * 340) ); });
      b.font = '800 22px Cairo, sans-serif'; [[N.CITY, 0, 0], [N.DESERT, 1000, 330], [N.MOUNT, 0, -1200], [N.HWY, 760, W.highwayZ(760) - 40]].forEach(([t, x, z]) => b.fillText(t, px(x), px(z)));
      b.fillStyle = '#0d8f70'; N.allShops().forEach(sh => { b.beginPath(); b.arc(px(sh.x), px(sh.z), 2.2, 0, 6.2832); b.fill(); });
    }
    g.drawImage(mapBg, 0, 0);
    for (const v of P().vehicles) if (v.id !== P().current) { g.fillStyle = '#ffc83a'; g.fillRect(px(v.x) - 4, px(v.z) - 4, 8, 8); }
    const wp = P().waypoint; if (wp) { g.fillStyle = '#ff4a5a'; g.beginPath(); g.arc(px(wp.x), px(wp.z), 7, 0, 6.2832); g.fill(); g.strokeStyle = '#fff'; g.lineWidth = 2; g.stroke(); }
    g.save(); g.translate(px(c.x), px(c.z)); g.rotate(Math.atan2(Math.cos(c.heading), Math.sin(c.heading))); g.fillStyle = '#0d8f70'; g.strokeStyle = '#fff'; g.lineWidth = 3; g.beginPath(); g.moveTo(14, 0); g.lineTo(-9, 9); g.lineTo(-4, 0); g.lineTo(-9, -9); g.closePath(); g.fill(); g.stroke(); g.restore();
  }
  function openMap() { drawFullMap(); renderDir(''); const wp = P().waypoint; $('#dirWp').textContent = wp ? 'الوجهة الحالية: ' + wp.label : ''; show('mapScreen'); }

  /* ---------- حلقة اللعب ---------- */
  let lastCoins = -1, lastKmh = -1, lastBound = 0, coinAcc = 0;
  function updateGame(dt) {
    readInput(); const c = G.car, n = Math.max(1, Math.ceil(dt / (1 / 60))), h = dt / n, d0 = c.dist;
    for (let i = 0; i < n; i++) A.Physics.step(c, inp, h);
    G.time += dt; const m = G.model; m.position.set(c.x, c.y, c.z); m.rotation.set(c.pitch, c.heading, c.roll); A.Vehicles.update(m, c, dt, G.time); G.world.update(c.x, c.z);
    G.sky.position.copy(G.cam.position); G.sun.position.set(c.x + 60, c.y + 90, c.z + 40); G.sun.target.position.set(c.x, c.y, c.z);
    if (c.hit > 3) { AU.thump(c.hit); G.shake = Math.min(0.6, c.hit / 30); if (c.hit > 6) hint('damage'); }
    AU.update(c.speed, c.noFuel ? 0 : inp.throttle); updateCam(dt);
    const st = P().stats, kmh = Math.abs(c.speed) * 3.6, dd = c.dist - d0; st.distance += dd; st.playSeconds += dt; st.topSpeed = Math.max(st.topSpeed, kmh);
    coinAcc += dd / 50; if (coinAcc >= 1) { const w = Math.floor(coinAcc); coinAcc -= w; P().coins += w; markDirty(); }
    if (P().coins !== lastCoins) { lastCoins = P().coins; syncCoins(); }
    const k = Math.round(kmh); if (k !== lastKmh) { lastKmh = k; $('#hudSpeed').textContent = k; }
    $('#gFuel').style.width = Math.round(c.fuel / c.spec.tank * 100) + '%'; $('#gCond').style.width = Math.round(c.cond) + '%';
    $('#hudStuck').classList.toggle('hidden', !c.stuck);
    if (c.stuck) hint('stuck'); else if (c.surface === 'sand' && c.soft > 0.5) hint('soft'); if (c.fuel < c.spec.tank * 0.12) hint('fuel_low');
    if (c.atBound && performance.now() - lastBound > 4000) { lastBound = performance.now(); toast('وصلت إلى حدود العالم في المرحلة 1 — المزيد من المناطق قادم'); }
    G.acc.place += dt; G.acc.park += dt; G.acc.sync += dt;
    if (G.acc.place > 0.5) { G.acc.place = 0; let t = placeText(c); const wp = P().waypoint; if (wp) { const d = Math.hypot(wp.x - c.x, wp.z - c.z); if (d < 25) { P().waypoint = null; markDirty(); toast('وصلت إلى: ' + wp.label); } else t += ' — ' + wp.label + ' ' + (d > 1000 ? (d / 1000).toFixed(1) + ' كم' : Math.round(d) + ' م'); } $('#hudPlace').textContent = t; }
    if (G.acc.park > 1) { G.acc.park = 0; updateParked(); const np = nearestParked(), b = $('#hBoard'); b.classList.toggle('hidden', !np || Math.abs(c.speed) > 4); if (np) { b.textContent = 'ركوب ' + np.plate + ' (E)'; hint('board'); } }
    if (G.acc.sync > 1) { G.acc.sync = 0; syncCurrent(); }
    drawMini();
  }
  let last = performance.now();
  function frame(now) {
    requestAnimationFrame(frame); const dt = Math.min(0.05, (now - last) / 1000); last = now;
    if (S.view === 'game' && G.ready) { if (S.inGame && !S.paused) updateGame(dt); renderer.render(G.scene, G.cam); } else { showroom.update(dt); renderer.render(showroom.scene, showroom.camera); }
  }

  /* ---------- الإقلاع ---------- */
  async function boot() {
    onResize(); if ('serviceWorker' in navigator && location.protocol.indexOf('http') === 0) navigator.serviceWorker.register('sw.js').catch(() => { });
    const cloudOk = A.Cloud.init(); authForm('login'); showroom.setCar(A.CARS[0], A.PAINTS[0].hex); show('auth'); $('#netChip').classList.toggle('warn', !navigator.onLine);
    if (!cloudOk) { if (C.DEV_PREVIEW) $('#devBox').classList.remove('hidden'); setMsg(authMsg, 'الحسابات غير مفعّلة: أضف مفاتيح Supabase في config.js (راجع README.md).', 'err'); }
    else {
      A.Cloud.onAuth((ev, session) => {
        if (ev === 'PASSWORD_RECOVERY') { S.recovering = true; show('auth'); authForm('recover'); }
        else if (ev === 'SIGNED_OUT' && S.user && !S.dev) { S.user = null; S.profile = null; S.inGame = false; show('auth'); authForm('login'); }
        else if (ev === 'SIGNED_IN' && session && !S.recovering && !S.profile) setTimeout(() => enterAccount(session.user), 0);
      });
      const r = await A.Cloud.getSession(); if (r.data && r.data.session && !S.recovering) await enterAccount(r.data.session.user);
    }
    $('#boot').classList.remove('show'); requestAnimationFrame(frame);
  }
  boot().catch(e => { console.error(e); fatal('حدث خطأ أثناء التشغيل: ' + e.message); });
})();
