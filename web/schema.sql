-- =====================================================================
-- AMA-1: مخطط قاعدة البيانات (Supabase / PostgreSQL)
-- نفّذ هذا الملف مرة واحدة في: Supabase → SQL Editor
-- الأمان: RLS مفعّلة؛ كل لاعب يقرأ ويعدّل صفّه فقط. لا تضع service_role في الموقع.
-- =====================================================================
create table if not exists public.player_profiles (
  user_id      uuid primary key references auth.users(id) on delete cascade,
  username     text not null default 'Player',
  coins        integer not null default 100000 check (coins >= 0),
  owned_cars   jsonb   not null default '["urban-s"]'::jsonb,
  selected_car text    not null default 'urban-s',
  car_paints   jsonb   not null default '{}'::jsonb,
  stats        jsonb   not null default '{"distance":0,"topSpeed":0,"playSeconds":0}'::jsonb,
  settings     jsonb   not null default '{"quality":"auto","sound":true,"volume":0.6,"touch":"auto"}'::jsonb,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);

alter table public.player_profiles enable row level security;

drop policy if exists "read own profile"   on public.player_profiles;
drop policy if exists "insert own profile" on public.player_profiles;
drop policy if exists "update own profile" on public.player_profiles;
create policy "read own profile"   on public.player_profiles for select using (auth.uid() = user_id);
create policy "insert own profile" on public.player_profiles for insert with check (auth.uid() = user_id);
create policy "update own profile" on public.player_profiles for update using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- إنشاء الملف تلقائياً عند تسجيل لاعب جديد
create or replace function public.handle_new_player() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.player_profiles (user_id, username)
  values (new.id, coalesce(new.raw_user_meta_data->>'username', split_part(new.email, '@', 1)))
  on conflict (user_id) do nothing;
  return new;
end $$;
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users for each row execute function public.handle_new_player();

-- الإصدار 0.2: سجل المركبات الدائم (رقم تسجيل، موقع، وقود، حالة، سجل أحداث) وحالة كل عالم
alter table public.player_profiles add column if not exists vehicles        jsonb not null default '[]'::jsonb;
alter table public.player_profiles add column if not exists current_vehicle text;
alter table public.player_profiles add column if not exists world_state     jsonb not null default '{}'::jsonb;
alter table public.player_profiles add column if not exists hints           jsonb not null default '{}'::jsonb;

-- ملاحظة مهمة: في المرحلة 1 يحسب العميل العملات والمشتريات ويحفظها (قابل للتلاعب).
-- قبل المرحلة 5 (Online) سننقل الشراء والمكافآت إلى دوال RPC من جهة الخادم.

-- حذف الحساب (يستدعيه اللاعب من الإعدادات): يحذف المستخدم الحالي فقط؛ player_profiles تُحذف تلقائياً (on delete cascade)
create or replace function public.delete_my_account() returns void
language plpgsql security definer set search_path = public, auth as $$
begin
  if auth.uid() is null then raise exception 'not authenticated'; end if;
  delete from auth.users where id = auth.uid();
end $$;
revoke all on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;
