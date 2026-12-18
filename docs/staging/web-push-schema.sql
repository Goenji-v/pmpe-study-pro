-- Web Push experimental. Aplicar somente no Supabase de staging.
create table if not exists public.study_push_config (
  id boolean primary key default true check(id),
  cron_secret text not null default (gen_random_uuid()::text || gen_random_uuid()::text),
  public_key text,
  private_key text,
  dispatch_nonce text,
  dispatch_until timestamptz
);
alter table public.study_push_config enable row level security;
revoke all on public.study_push_config from public, anon, authenticated;
grant select, insert, update on public.study_push_config to service_role;
insert into public.study_push_config(id) values(true) on conflict(id) do nothing;

create table if not exists public.study_push_devices (
  id uuid primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  session_id uuid not null references auth.sessions(id) on delete cascade,
  subscription jsonb not null,
  endpoint text not null unique,
  timezone text not null default 'America/Recife',
  expires_at timestamptz not null default now()+interval '30 days',
  timer_id text,
  timer_due timestamptz,
  timer_sent text,
  reviews_sent text,
  study_sent text,
  checked_at timestamptz not null default now()
);
alter table public.study_push_devices enable row level security;
revoke all on public.study_push_devices from public, anon, authenticated;
grant select,insert,update,delete on public.study_push_devices to service_role;
create index if not exists study_push_devices_owner_idx on public.study_push_devices(user_id);
create index if not exists study_push_devices_session_idx on public.study_push_devices(session_id);
create index if not exists study_push_devices_checked_idx on public.study_push_devices(checked_at);
