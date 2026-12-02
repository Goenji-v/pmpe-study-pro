-- Staging only. No existing material is modified.
create table storage_engine.operacoes_mensais_r2 (
 mes date primary key check (extract(day from mes)=1),
 classe_a bigint not null default 0 check(classe_a between 0 and 800000),
 classe_b bigint not null default 0 check(classe_b between 0 and 8000000)
);
alter table storage_engine.operacoes_mensais_r2 enable row level security;
revoke all on storage_engine.operacoes_mensais_r2 from public,anon,authenticated,service_role;

-- Charge attempted operations before calling R2, not just successful calls.
-- No decrement on failure. These are local safety counters, not Cloudflare billing.
create function storage_engine.reservar_operacoes(p_a integer,p_b integer)
returns boolean language plpgsql volatile security invoker set search_path='' as $$
declare m date := date_trunc('month',now() at time zone 'UTC')::date;
begin
 if p_a is null or p_b is null or p_a not between 0 and 100 or p_b not between 0 and 100 or p_a+p_b=0 then return false; end if;
 insert into storage_engine.operacoes_mensais_r2(mes) values(m) on conflict do nothing;
 update storage_engine.operacoes_mensais_r2
 set classe_a=classe_a+p_a,classe_b=classe_b+p_b
 where mes=m and classe_a<=800000-p_a and classe_b<=8000000-p_b;
 return found;
end $$;
revoke all on function storage_engine.reservar_operacoes(integer,integer) from public,anon,authenticated,service_role;

-- Only own aggregate. No client-supplied user ID or write access.
create function storage_engine.meu_consumo_r2()
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare u uuid := auth.uid(); ativos bigint; pendentes bigint;
begin
 if u is null then raise exception 'Sessao obrigatoria' using errcode='42501'; end if;
 select coalesce(sum(bytes) filter(where estado='confirmado'),0),
        coalesce(sum(bytes) filter(where estado='reservado'),0)
 into ativos,pendentes from storage_engine.reservas_r2
 where user_id=u and estado<>'liberado';
 return jsonb_build_object('confirmados_bytes',ativos,'reservados_bytes',pendentes,'limite_bytes',1000000000);
end $$;
revoke all on function storage_engine.meu_consumo_r2() from public,anon,authenticated,service_role;
grant usage on schema storage_engine to authenticated;
grant execute on function storage_engine.meu_consumo_r2() to authenticated;
create function public.storage_engine_meu_consumo()
returns jsonb language sql stable security invoker set search_path='' as $$
 select storage_engine.meu_consumo_r2();
$$;
revoke all on function public.storage_engine_meu_consumo() from public,anon,authenticated,service_role;
grant execute on function public.storage_engine_meu_consumo() to authenticated;
