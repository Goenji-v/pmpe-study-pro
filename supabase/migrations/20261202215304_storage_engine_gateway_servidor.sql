-- Gate exclusivo do backend: JWT do estudante + segredo independente.
create table storage_engine.gateway_config (
 id boolean primary key check(id),
 hash bytea not null check(octet_length(hash)=32)
);
alter table storage_engine.gateway_config enable row level security;
revoke all on storage_engine.gateway_config from public,anon,authenticated,service_role;
alter table storage_engine.reservas_r2 add column sha256 text check(sha256 is null or sha256 ~ '^[0-9a-f]{64}$');

create function storage_engine.gateway(p_secret text,p_acao text,p_id uuid,p_bytes bigint,p_sha text,p_meta jsonb)
returns jsonb language plpgsql volatile security definer set search_path='' as $$
declare u uuid := auth.uid(); r storage_engine.reservas_r2%rowtype; status text; resultado jsonb; caminho text;
begin
 if u is null or p_secret is null or p_secret !~ '^[0-9a-f]{64}$' or not exists(
 select 1 from storage_engine.gateway_config where id and hash=extensions.digest(p_secret,'sha256')
 ) then raise exception 'Acesso negado' using errcode='42501'; end if;
 if p_id is null then raise exception 'Identificador invalido'; end if;
 caminho := 'r2/'||u::text||'/'||p_id::text;
 if p_acao='reservar' then
   if p_bytes is null or p_bytes not between 1 and 5242880 then return jsonb_build_object('status','arquivo_invalido'); end if;
   status:=storage_engine.reservar(p_id,u,p_bytes);
   if status='reservado' and not storage_engine.reservar_operacoes(1,1) then
     raise exception 'Orcamento de operacoes esgotado' using errcode='P0001';
   end if;
   return jsonb_build_object('status',status);
 end if;
 select * into r from storage_engine.reservas_r2 where id=p_id and user_id=u;
 if not found then return jsonb_build_object('status','nao_encontrado'); end if;
 if p_acao='confirmar' then
   if r.estado<>'reservado' or p_sha is null or p_sha !~ '^[0-9a-f]{64}$' or r.bytes is distinct from p_bytes or jsonb_typeof(p_meta) is distinct from 'object' then
     return jsonb_build_object('status','conflito');
   end if;
   if nullif(trim(p_meta->>'nome'),'') is null or nullif(trim(p_meta->>'materia'),'') is null or nullif(trim(p_meta->>'assunto'),'') is null or nullif(trim(p_meta->>'nomeArquivo'),'') is null then
      return jsonb_build_object('status','metadados_invalidos');
   end if;
   status:=storage_engine.confirmar(p_id,u,p_bytes);
   if status<>'confirmado' then return jsonb_build_object('status',status); end if;
   update storage_engine.reservas_r2 set sha256=p_sha where id=p_id and user_id=u;
   insert into public.materiais(id,user_id,local_id,nome,materia,assunto,tipo,observacao,storage_path,nome_arquivo,mime_type,tamanho_bytes,dados)
   values(p_id,u,p_id::text,left(trim(p_meta->>'nome'),200),left(trim(p_meta->>'materia'),200),left(trim(p_meta->>'assunto'),200),'arquivo',left(coalesce(p_meta->>'observacao',''),4000),caminho,left(p_meta->>'nomeArquivo',220),'application/pdf',p_bytes,jsonb_strip_nulls(jsonb_build_object('materiaId',left(p_meta->>'materiaId',200),'modulo',left(coalesce(p_meta->>'modulo','Geral'),200),'moduloId',left(p_meta->>'moduloId',200),'assuntoId',left(p_meta->>'assuntoId',200))))
   returning to_jsonb(materiais) into resultado;
   return jsonb_build_object('status','confirmado','material',resultado);
 elsif p_acao in ('ler','excluir') then
   if r.estado<>'confirmado' or r.sha256 is null or not exists(select 1 from public.materiais where id=p_id and user_id=u and storage_path=caminho) then return jsonb_build_object('status','nao_encontrado'); end if;
   if not storage_engine.reservar_operacoes(case when p_acao='excluir' then 1 else 0 end,1) then return jsonb_build_object('status','limite_operacoes'); end if;
   return jsonb_build_object('status','permitido','bytes',r.bytes,'sha256',r.sha256);
 elsif p_acao='finalizar_exclusao' then
   if r.estado<>'confirmado' then return jsonb_build_object('status','conflito'); end if;
   -- Somente backend após DELETE e HEAD 404; a cota não é liberada antes.
   delete from public.materiais where id=p_id and user_id=u and storage_path=caminho;
   status:=storage_engine.liberar_apos_verificacao(p_id,u);
   return jsonb_build_object('status',status);
 end if;
 return jsonb_build_object('status','acao_invalida');
end $$;
revoke all on function storage_engine.gateway(text,text,uuid,bigint,text,jsonb) from public,anon,authenticated,service_role;
grant execute on function storage_engine.gateway(text,text,uuid,bigint,text,jsonb) to authenticated;
create function public.storage_engine_gateway(p_secret text,p_acao text,p_id uuid,p_bytes bigint,p_sha text,p_meta jsonb)
returns jsonb language sql volatile security invoker set search_path='' as $$
select storage_engine.gateway(p_secret,p_acao,p_id,p_bytes,p_sha,p_meta)
$$;
revoke all on function public.storage_engine_gateway(text,text,uuid,bigint,text,jsonb) from public,anon,authenticated,service_role;
grant execute on function public.storage_engine_gateway(text,text,uuid,bigint,text,jsonb) to authenticated;

-- O catálogo legado continua editável. Linhas R2 só mudam pelo backend.
create function storage_engine.proteger_catalogo_r2() returns trigger
language plpgsql security invoker set search_path='' as $$
begin
 if current_user in ('authenticated','anon') then
   if tg_op<>'INSERT' and old.storage_path like 'r2/%' then raise exception 'Material R2 exige API segura' using errcode='42501'; end if;
   if tg_op<>'DELETE' and new.storage_path like 'r2/%' then raise exception 'Material R2 exige API segura' using errcode='42501'; end if;
 end if;
 if tg_op='DELETE' then return old; end if;
 return new;
end $$;
revoke all on function storage_engine.proteger_catalogo_r2() from public,anon,authenticated,service_role;
create trigger proteger_catalogo_r2 before insert or update or delete on public.materiais for each row execute function storage_engine.proteger_catalogo_r2();
