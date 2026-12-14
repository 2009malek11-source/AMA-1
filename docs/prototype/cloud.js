/* =====================================================================
   cloud.js — الحسابات وحفظ التقدم عبر Supabase
   • يستخدم المفتاح العام (anon) فقط؛ الحماية من سياسات RLS في schema.sql.
   • لا يُجمع أي بيانات شخصية غير البريد الإلكتروني واسم اللاعب وتقدّم اللعبة.
   ===================================================================== */
(function (root) {
  'use strict';
  const A = (root.AM1 = root.AM1 || {}), C = root.AM1_CONFIG;
  let sb = null;

  const MSG = [
    [/invalid login/i, 'البريد أو كلمة المرور غير صحيحة.'],
    [/email not confirmed/i, 'لم يتم تفعيل البريد بعد. افتح رسالة التفعيل المرسلة إلى بريدك.'],
    [/already registered|already been registered/i, 'هذا البريد مسجّل مسبقاً. جرّب تسجيل الدخول.'],
    [/at least \d+ char/i, 'كلمة المرور قصيرة جداً.'],
    [/rate limit|too many/i, 'محاولات كثيرة. انتظر قليلاً ثم أعد المحاولة.'],
    [/valid email|invalid email/i, 'صيغة البريد الإلكتروني غير صحيحة.'],
    [/network|fetch/i, 'تعذّر الاتصال بالخادم. تحقق من الإنترنت.']
  ];
  const ar = e => { const m = (e && e.message) || ''; for (const [re, t] of MSG) if (re.test(m)) return t; return 'حدث خطأ: ' + (m || 'غير معروف'); };

  function init() {
    if (!C.SUPABASE_URL || !C.SUPABASE_ANON_KEY) return false;
    if (!root.supabase || !root.supabase.createClient) return false;
    sb = root.supabase.createClient(C.SUPABASE_URL, C.SUPABASE_ANON_KEY, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true } });
    return true;
  }
  const wrap = async fn => { try { const { data, error } = await fn(); if (error) return { error: ar(error) }; return { data }; } catch (e) { return { error: ar(e) }; } };
  const back = () => location.origin + location.pathname;

  A.Cloud = {
    init, ready: () => !!sb,
    onAuth(cb) { if (sb) sb.auth.onAuthStateChange((ev, session) => cb(ev, session)); },
    getSession: () => wrap(() => sb.auth.getSession()),
    signUp: (email, password, username) => wrap(() => sb.auth.signUp({ email, password, options: { emailRedirectTo: back(), data: { username } } })),
    signIn: (email, password) => wrap(() => sb.auth.signInWithPassword({ email, password })),
    signOut: () => wrap(() => sb.auth.signOut()),
    resetPassword: email => wrap(() => sb.auth.resetPasswordForEmail(email, { redirectTo: back() })),
    /* حذف الحساب نهائياً: دالة RPC آمنة في schema.sql تحذف المستخدم الحالي فقط (بيانات اللاعب تُحذف بالتتالي) */
    async deleteAccount() { const r = await wrap(() => sb.rpc('delete_my_account')); if (r.error) return r; try { await sb.auth.signOut(); } catch (e) { } return { data: true }; },
    updatePassword: password => wrap(() => sb.auth.updateUser({ password })),

    /* يحمّل ملف اللاعب، وينشئه إن لم يوجد */
    async loadProfile(user) {
      const r = await wrap(() => sb.from('player_profiles').select('*').eq('user_id', user.id).maybeSingle());
      if (r.error) return r;
      if (r.data) return { data: r.data };
      const ins = { user_id: user.id, username: (user.user_metadata && user.user_metadata.username) || user.email.split('@')[0] };
      return wrap(() => sb.from('player_profiles').upsert(ins).select().single());
    },
    saveProfile(userId, p) {
      return wrap(() => sb.from('player_profiles').update({
        coins: p.coins, vehicles: p.vehicles, current_vehicle: p.current, world_state: p.worldState, hints: p.hints, stats: p.stats, settings: p.settings, updated_at: new Date().toISOString()
      }).eq('user_id', userId));
    }
  };
})(typeof window !== 'undefined' ? window : globalThis);
