create schema storage_engine;
revoke all on schema storage_engine from public, anon, authenticated, service_role;

create table storage_engine.cota_lock (
  id boolean primary key check (id),
  versao bigint not null default 0
);
insert into storage_engine.cota_lock(id) values (true);
create table storage_engine.reservas_r2 (
  id uuid primary key,
  user_id uuid not null,
  bytes bigint not null check (bytes between 1 and 52428800),
  estado text not null default 'reservado' check (estado in ('reservado','confirmado','liberado')),
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);
create index reservas_r2_usuario_ativo on storage_engine.reservas_r2(user_id) where estado <> 'liberado';
alter table storage_engine.cota_lock enable row level security;
alter table storage_engine.reservas_r2 enable row level security;
revoke all on all tables in schema storage_engine from public, anon, authenticated, service_role;

create function storage_engine.reservar(p_id uuid,p_user uuid,p_bytes bigint)
returns text language plpgsql volatile security invoker set search_path = '' as $$
declare anterior storage_engine.reservas_r2%rowtype;
  aluno bigint; total bigint;
begin
  if p_id is null or p_user is null or p_bytes is null or p_bytes not between 1 and 52428800 then return 'arquivo_invalido'; end if;
  -- A atualização da linha única serializa as reservas; em isolamento
  -- repeatable read/serializable, uma disputa pode abortar para retry.
  update storage_engine.cota_lock set versao = versao+1 where id;
  if not found then raise exception 'Cota indisponivel'; end if;
  select * into anterior from storage_engine.reservas_r2 where id=p_id;
  if found then
    if anterior.user_id<>p_user or anterior.bytes<>p_bytes or anterior.estado='liberado' then return 'conflito'; end if;
    return anterior.estado;
  end if;
  select coalesce(sum(bytes) filter(where user_id=p_user),0),coalesce(sum(bytes),0)
    into aluno,total from storage_engine.reservas_r2 where estado<>'liberado';
  if aluno+p_bytes>1000000000 then return 'cota_aluno'; end if;
  if total+p_bytes>9000000000 then return 'cota_global'; end if;
  insert into storage_engine.reservas_r2(id,user_id,bytes) values(p_id,p_user,p_bytes);
  return 'reservado';
end $$;

create function storage_engine.confirmar(p_id uuid,p_user uuid,p_bytes_verificados bigint)
returns text language plpgsql volatile security invoker set search_path = '' as $$
declare r storage_engine.reservas_r2%rowtype;
begin
  update storage_engine.cota_lock set versao=versao+1 where id;
  if not found then raise exception 'Cota indisponivel'; end if;
  select * into r from storage_engine.reservas_r2 where id=p_id and user_id=p_user;
  if not found then return 'nao_encontrado'; end if;
  if r.estado='liberado' or p_bytes_verificados is distinct from r.bytes then return 'conflito'; end if;
  update storage_engine.reservas_r2 set estado='confirmado',atualizado_em=now() where id=p_id;
  return 'confirmado';
end $$;

-- Somente chamar após comprovar ausência/exclusão do objeto no R2.
-- Não liberar automaticamente reservas vencidas: o objeto pode existir.
create function storage_engine.liberar_apos_verificacao(p_id uuid,p_user uuid)
returns text language plpgsql volatile security invoker set search_path = '' as $$
begin
  update storage_engine.cota_lock set versao=versao+1 where id;
  if not found then raise exception 'Cota indisponivel'; end if;
  update storage_engine.reservas_r2 set estado='liberado',atualizado_em=now() where id=p_id and user_id=p_user;
  if not found then return 'nao_encontrado'; end if;
  return 'liberado';
end $$;
revoke all on all functions in schema storage_engine from public, anon, authenticated, service_role;
