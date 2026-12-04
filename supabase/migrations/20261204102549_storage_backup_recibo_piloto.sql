-- Recibo declarado pelo agente autenticado. Não constitui prova independente do HD.
create function backup_engine.registrar_piloto(p_owner uuid,p_material uuid,p_bytes bigint,p_sha text,p_atualizado timestamptz)
returns jsonb language plpgsql volatile security definer set search_path='' as $$
declare
 agora timestamptz := statement_timestamp();
 dia timestamptz := date_trunc('day',agora at time zone 'UTC') at time zone 'UTC';
 exec_id uuid;
begin
 if p_owner is null or p_material is null or p_bytes is null or p_bytes not between 1 and 10485760 or p_sha is null or p_sha !~ '^[0-9a-f]{64}$' or p_atualizado is null then
   return jsonb_build_object('status','invalido');
 end if;
 if not exists(select 1 from public.materiais m
  join auth.users u on u.id=m.user_id
  join storage.objects o on o.bucket_id='materiais' and o.name=m.storage_path
  where m.id=p_material and m.user_id=p_owner and m.updated_at=p_atualizado
  and m.tamanho_bytes=p_bytes and split_part(m.storage_path,'/',1)=p_owner::text
  and m.storage_path not like 'r2/%'
  and case when o.metadata->>'size' ~ '^[0-9]{1,15}$' then (o.metadata->>'size')::bigint=p_bytes else false end) then
   return jsonb_build_object('status','divergente');
 end if;
 perform pg_advisory_xact_lock(681294731,120327);
 select r.execucao_id into exec_id from backup_engine.recibos r
  where r.owner_id=p_owner and r.material_id=p_material and r.origem='supabase'
  and r.verificado_em>=dia and r.verificado_em<dia+interval '1 day'
  and r.bytes=p_bytes and r.sha256=p_sha limit 1;
 if found then return jsonb_build_object('status','ja_registrado'); end if;
 if (select count(*) from backup_engine.recibos where verificado_em>=dia and verificado_em<dia+interval '1 day')>=20 then
   return jsonb_build_object('status','limite');
 end if;
 exec_id:=gen_random_uuid();
 insert into backup_engine.execucoes(id,iniciado_em,concluido_em,status,arquivos_verificados,bytes_verificados)
 values(exec_id,agora,agora,'verificado',1,p_bytes);
 insert into backup_engine.recibos(execucao_id,material_id,owner_id,origem,bytes,sha256,verificado_em)
 values(exec_id,p_material,p_owner,'supabase',p_bytes,p_sha,agora);
 return jsonb_build_object('status','registrado');
end $$;
revoke all on function backup_engine.registrar_piloto(uuid,uuid,bigint,text,timestamptz) from public,anon,authenticated,service_role;
grant execute on function backup_engine.registrar_piloto(uuid,uuid,bigint,text,timestamptz) to service_role;
create function public.storage_backup_registrar_piloto(p_owner uuid,p_material uuid,p_bytes bigint,p_sha text,p_atualizado timestamptz)
returns jsonb language sql volatile security invoker set search_path='' as $$
 select backup_engine.registrar_piloto(p_owner,p_material,p_bytes,p_sha,p_atualizado)
$$;
revoke all on function public.storage_backup_registrar_piloto(uuid,uuid,bigint,text,timestamptz) from public,anon,authenticated,service_role;
grant execute on function public.storage_backup_registrar_piloto(uuid,uuid,bigint,text,timestamptz) to service_role;