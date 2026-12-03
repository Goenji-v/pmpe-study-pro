-- Reserva de leitura do Storage para o futuro agente de backup.
-- Não emite URLs, não baixa arquivos e não modifica materiais.
create table backup_engine.leituras (
 dia date primary key,
 bytes bigint not null check(bytes between 0 and 104857600),
 operacoes integer not null check(operacoes between 0 and 200)
);
alter table backup_engine.leituras enable row level security;
revoke all on backup_engine.leituras from public,anon,authenticated,service_role;

create function backup_engine.reservar_leitura(p_material uuid,p_owner uuid)
returns jsonb language plpgsql volatile security definer set search_path='' as $$
declare
 d date := (statement_timestamp() at time zone 'UTC')::date;
 inicio date := date_trunc('month',d::timestamp)::date;
 registro record;
 mensal bigint;
 dia_bytes bigint;
 dia_ops integer;
begin
 if p_material is null or p_owner is null then return jsonb_build_object('status','invalido'); end if;
 select m.id,m.user_id,m.storage_path,m.tamanho_bytes into registro
 from public.materiais m
 join auth.users u on u.id=m.user_id
 join storage.objects o on o.bucket_id='materiais' and o.name=m.storage_path
 where m.id=p_material and m.user_id=p_owner
   and m.storage_path not like 'r2/%'
   and split_part(m.storage_path,'/',1)=m.user_id::text
   and m.storage_path !~ '(^|/)(\.|\.\.)(/|$)' and m.storage_path not like '%//%'
   and right(m.storage_path,1)<>'/' and position(chr(92) in m.storage_path)=0
   and m.tamanho_bytes between 1 and 52428800
   and case when o.metadata->>'size' ~ '^[0-9]{1,15}$' then (o.metadata->>'size')::bigint=m.tamanho_bytes else false end;
 if not found then return jsonb_build_object('status','indisponivel'); end if;
 -- Serializa reservas concorrentes, inclusive na virada de mês.
 perform pg_catalog.pg_advisory_xact_lock(681294731,120326);
 select coalesce(sum(bytes),0) into mensal from backup_engine.leituras where dia>=inicio and dia<=d;
 insert into backup_engine.leituras(dia,bytes,operacoes) values(d,0,0) on conflict(dia) do nothing;
 select bytes,operacoes into dia_bytes,dia_ops from backup_engine.leituras where dia=d;
 if mensal+registro.tamanho_bytes>1073741824 or dia_bytes+registro.tamanho_bytes>104857600 or dia_ops>=200 then
   return jsonb_build_object('status','limite');
 end if;
 update backup_engine.leituras set bytes=bytes+registro.tamanho_bytes,operacoes=operacoes+1 where dia=d;
 -- Cobrar a tentativa, inclusive falhas. Sem liberação automática ou retry.
 return jsonb_build_object('status','reservado','material_id',registro.id,'owner_id',registro.user_id,'object_key',registro.storage_path,'bytes',registro.tamanho_bytes);
end $$;
revoke all on function backup_engine.reservar_leitura(uuid,uuid) from public,anon,authenticated,service_role;
grant execute on function backup_engine.reservar_leitura(uuid,uuid) to service_role;
create function public.storage_backup_reservar_leitura(p_material uuid,p_owner uuid)
returns jsonb language sql volatile security invoker set search_path='' as $$
 select backup_engine.reservar_leitura(p_material,p_owner)
$$;
revoke all on function public.storage_backup_reservar_leitura(uuid,uuid) from public,anon,authenticated,service_role;
grant execute on function public.storage_backup_reservar_leitura(uuid,uuid) to service_role;
