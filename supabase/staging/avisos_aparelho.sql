-- Somente no projeto de testes que já possui study_push_devices e study_push_config.
alter table public.study_push_devices
  add column if not exists categorias jsonb not null default '{}'::jsonb,
  add column if not exists test_due timestamptz,
  add column if not exists test_sent text,
  add column if not exists central_sent text,
  add column if not exists questoes_sent text;
revoke all on public.study_push_devices, public.study_push_config from public, anon, authenticated;
-- A cada minuto, só chama o serviço se houver teste ou cronômetro vencido.
-- A consulta geral continua uma vez a cada cinco minutos.
select cron.schedule('study-pro-push-staging','* * * * *',$job$
with pending as (
  update public.study_push_config
  set dispatch_nonce=gen_random_uuid()::text||gen_random_uuid()::text,
      dispatch_until=now()+interval '2 minutes'
  where id and exists(select 1 from public.study_push_devices d where d.expires_at>now()
    and (extract(minute from now())::int % 5=0 or d.test_due<=now()
      or (d.timer_due<=now() and d.timer_sent is distinct from d.timer_id)))
  returning dispatch_nonce
)
select net.http_post(url:='https://isjzyyoqvftrltkctanw.supabase.co/functions/v1/study-push-staging',body:='{"action":"dispatch"}'::jsonb,headers:=jsonb_build_object('Content-Type','application/json','x-study-cron',p.dispatch_nonce),timeout_milliseconds:=35000)
from pending p;
$job$);
notify pgrst, 'reload schema';