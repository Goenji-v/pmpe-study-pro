-- Catálogo de backup somente para o backend, sem acesso de estudantes.
create schema backup_engine;
revoke all on schema backup_engine from public,anon,authenticated;
grant usage on schema backup_engine to service_role;

create function backup_engine.catalogo(p_after uuid default null,p_limit integer default 50)
returns table(material_id uuid,owner_id uuid,origem text,object_key text,bytes bigint,sha256 text,atualizado_em timestamptz)
language sql stable security definer set search_path='' as $$
 select m.id,m.user_id,
   case when m.storage_path like 'r2/%' then 'r2' else 'supabase' end,
   case when m.storage_path like 'r2/%' then 'materiais/'||m.user_id::text||'/'||m.id::text else m.storage_path end,
   m.tamanho_bytes,case when m.storage_path like 'r2/%' then r.sha256 else null end,
   m.updated_at
 from public.materiais m
 join auth.users u on u.id=m.user_id
 left join storage_engine.reservas_r2 r on r.id=m.id and r.user_id=m.user_id
 left join storage.objects o on o.bucket_id='materiais' and o.name=m.storage_path and m.storage_path not like 'r2/%'
 where (p_after is null or m.id>p_after)
   and m.tamanho_bytes>0
   and (
     (m.storage_path='r2/'||m.user_id::text||'/'||m.id::text
       and r.estado='confirmado' and r.bytes=m.tamanho_bytes and r.sha256 ~ '^[0-9a-f]{64}$')
     or
     (m.storage_path not like 'r2/%' and split_part(m.storage_path,'/',1)=m.user_id::text
       and m.storage_path !~ '(^|/)(\.|\.\.)(/|$)' and m.storage_path not like '%//%'
       and position(chr(92) in m.storage_path)=0
       and o.id is not null
       and case when o.metadata->>'size' ~ '^[0-9]{1,15}$' then (o.metadata->>'size')::bigint=m.tamanho_bytes else false end)
   )
 order by m.id
 limit greatest(1,least(coalesce(p_limit,50),100))
$$;
revoke all on function backup_engine.catalogo(uuid,integer) from public,anon,authenticated,service_role;
grant execute on function backup_engine.catalogo(uuid,integer) to service_role;

create function public.storage_backup_catalogo(p_after uuid default null,p_limit integer default 50)
returns table(material_id uuid,owner_id uuid,origem text,object_key text,bytes bigint,sha256 text,atualizado_em timestamptz)
language sql stable security invoker set search_path='' as $$
 select * from backup_engine.catalogo(p_after,p_limit)
$$;
revoke all on function public.storage_backup_catalogo(uuid,integer) from public,anon,authenticated,service_role;
grant execute on function public.storage_backup_catalogo(uuid,integer) to service_role;
-- Nenhum endpoint HTTP de download, segredo de agente, ou permissão adicional de aluno é criado.
