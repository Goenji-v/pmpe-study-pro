-- Auditoria administrativa de propriedade: somente leitura, sem dados pessoais na saída.
with supabase_catalogo as (
  select m.id, m.user_id, m.storage_path, m.tamanho_bytes,
    exists(select 1 from auth.users u where u.id=m.user_id) as usuario_valido,
    exists(select 1 from storage.objects o where o.bucket_id='materiais' and o.name=m.storage_path) as objeto_existe,
    split_part(m.storage_path,'/',1)=m.user_id::text as caminho_valido
  from public.materiais m
  where m.storage_path is not null and m.storage_path<>'' and m.storage_path not like 'r2/%'
), r2_catalogo as (
  select m.id, m.user_id,
    exists(select 1 from auth.users u where u.id=m.user_id) as usuario_valido,
    m.storage_path='r2/'||m.user_id::text||'/'||m.id::text as caminho_valido,
    coalesce(r.user_id=m.user_id and r.estado='confirmado' and r.bytes=m.tamanho_bytes and r.sha256 ~ '^[0-9a-f]{64}$',false) as reserva_valida
  from public.materiais m
  left join storage_engine.reservas_r2 r on r.id=m.id
  where m.storage_path like 'r2/%'
), objetos_supabase as (
  select o.id, exists(select 1 from supabase_catalogo m where m.storage_path=o.name and m.usuario_valido and m.caminho_valido) as catalogado
  from storage.objects o where o.bucket_id='materiais'
)
select jsonb_build_object(
  'supabase_catalogados',(select count(*) from supabase_catalogo),
  'supabase_validos',(select count(*) from supabase_catalogo where usuario_valido and caminho_valido and objeto_existe),
  'supabase_objetos_sem_vinculo',(select count(*) from objetos_supabase where not catalogado),
  'supabase_proprietarios',(select count(distinct user_id) from supabase_catalogo where usuario_valido and caminho_valido and objeto_existe),
  'supabase_caminhos_duplicados',(select count(*) from (select storage_path from supabase_catalogo group by storage_path having count(*)>1) d),
  'r2_catalogados',(select count(*) from r2_catalogo),
  'r2_metadados_validos',(select count(*) from r2_catalogo where usuario_valido and caminho_valido and reserva_valida),
  'r2_proprietarios',(select count(distinct user_id) from r2_catalogo where usuario_valido and caminho_valido and reserva_valida)
) as auditoria;
-- Metadados R2 não comprovam existência física nem integridade do conteúdo.
-- Objetos sem vínculo devem ser preservados e investigados, nunca excluídos.
