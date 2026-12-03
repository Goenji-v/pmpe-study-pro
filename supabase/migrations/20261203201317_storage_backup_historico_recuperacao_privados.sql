-- Histórico privado: somente recibos do agente posteriormente validado.
-- Não existe endpoint de gravação ou restauração nesta etapa.
create table backup_engine.recibos (
 id uuid primary key default gen_random_uuid(),
 execucao_id uuid not null references backup_engine.execucoes(id) on delete restrict,
 material_id uuid not null,
 owner_id uuid not null,
 origem text not null check(origem in ('supabase','r2')),
 bytes bigint not null check(bytes>0),
 sha256 text not null check(sha256 ~ '^[0-9a-f]{64}$'),
 verificado_em timestamptz not null,
 unique(execucao_id,material_id)
);
alter table backup_engine.recibos enable row level security;
revoke all on backup_engine.recibos from public,anon,authenticated,service_role;
create index backup_recibos_owner_material_idx on backup_engine.recibos(owner_id,material_id,verificado_em desc);

create table backup_engine.recuperacoes (
 id uuid primary key default gen_random_uuid(),
 recibo_id uuid not null references backup_engine.recibos(id) on delete restrict,
 owner_id uuid not null,
 solicitado_em timestamptz not null default statement_timestamp(),
 estado text not null default 'pendente' check(estado in ('pendente','em_analise','concluido','recusado')),
 unique(recibo_id)
);
alter table backup_engine.recuperacoes enable row level security;
revoke all on backup_engine.recuperacoes from public,anon,authenticated,service_role;
-- Nenhuma conta pode solicitar ou executar recuperação enquanto não houver
-- agente validado, comprovantes por arquivo e canal de entrega autenticado.
-- Não criar FK de recibos para materiais/auth.users: registros de backup não
-- devem desaparecer automaticamente quando um cadastro é excluído.
