-- Painel de monitoramento: somente agregados, sem nomes de objetos ou conteúdo.
-- O agente ainda não publica recibos. Ausência de recibo nunca significa sucesso.
create table backup_engine.execucoes (
 id uuid primary key,
 iniciado_em timestamptz not null,
 concluido_em timestamptz not null check(concluido_em>=iniciado_em),
 status text not null check(status in ('verificado','parcial','falha')),
 arquivos_verificados integer not null check(arquivos_verificados>=0),
 bytes_verificados bigint not null check(bytes_verificados>=0),
 check(status<>'verificado' or arquivos_verificados>0)
);
alter table backup_engine.execucoes enable row level security;
revoke all on backup_engine.execucoes from public,anon,authenticated,service_role;

create function backup_engine.resumo_admin()
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare d date := (statement_timestamp() at time zone 'UTC')::date; resultado jsonb;
begin
 if auth.uid() is null or not exists(select 1 from public.administradores a where a.user_id=auth.uid()) then
   raise exception 'Acesso negado' using errcode='42501';
 end if;
 with materiais as (
   select m.id,m.user_id,m.tamanho_bytes,
     case when m.storage_path like 'r2/%' then 'r2' else 'supabase' end as origem
   from public.materiais m where nullif(m.storage_path,'') is not null
 ), ultima as (
   select status,concluido_em,arquivos_verificados,bytes_verificados
   from backup_engine.execucoes order by concluido_em desc,id desc limit 1
 )
 select jsonb_build_object(
  'supabase_arquivos',(select count(*) from materiais where origem='supabase'),
  'supabase_bytes',(select coalesce(sum(greatest(tamanho_bytes,0)),0) from materiais where origem='supabase'),
  'r2_arquivos',(select count(*) from materiais where origem='r2'),
  'r2_bytes',(select coalesce(sum(greatest(tamanho_bytes,0)),0) from materiais where origem='r2'),
  'alunos',(select count(distinct user_id) from materiais),
  'sem_tamanho',(select count(*) from materiais where tamanho_bytes is null or tamanho_bytes<=0),
  'leitura_dia_bytes',(select coalesce(sum(bytes),0) from backup_engine.leituras where dia=d),
  'leitura_mes_bytes',(select coalesce(sum(bytes),0) from backup_engine.leituras where dia>=date_trunc('month',d::timestamp)::date and dia<=d),
  'leitura_dia_operacoes',(select coalesce(sum(operacoes),0) from backup_engine.leituras where dia=d),
  'ultima_execucao',(select to_jsonb(ultima) from ultima)
 ) into resultado;
 return resultado;
end $$;
revoke all on function backup_engine.resumo_admin() from public,anon,authenticated,service_role;
grant usage on schema backup_engine to authenticated;
grant execute on function backup_engine.resumo_admin() to authenticated;
create function public.storage_backup_resumo_admin()
returns jsonb language sql stable security invoker set search_path='' as $$
 select backup_engine.resumo_admin()
$$;
revoke all on function public.storage_backup_resumo_admin() from public,anon,authenticated,service_role;
grant execute on function public.storage_backup_resumo_admin() to authenticated;
-- Não há gravação de recibos por clientes; integração do agente é uma etapa separada.
