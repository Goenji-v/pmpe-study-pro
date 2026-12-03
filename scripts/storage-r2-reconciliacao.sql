-- Relatório somente leitura; executar apenas no Supabase staging.
-- Não libera reservas, não exclui objetos e não revela IDs ou conteúdo.
select estado, count(*) as quantidade, coalesce(sum(bytes),0) as bytes,
       count(*) filter (where criado_em < now() - interval '24 hours') as mais_de_24h
from storage_engine.reservas_r2 group by estado order by estado;
select mes,classe_a,classe_b,800000-classe_a as margem_a,8000000-classe_b as margem_b
from storage_engine.operacoes_mensais_r2 order by mes desc limit 3;
select count(*) as confirmados_sem_catalogo
from storage_engine.reservas_r2 r
where r.estado='confirmado' and not exists (
  select 1 from public.materiais m where m.id=r.id and m.user_id=r.user_id
  and m.storage_path='r2/'||r.user_id::text||'/'||r.id::text
);
