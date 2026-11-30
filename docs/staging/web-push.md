# Web Push — piloto de staging

Somente branch fix/estabilidade-notificacoes-20261129 e projeto Supabase de staging.
Não publicar esta configuração em produção. VITE_STUDY_PUSH=1 exige VITE_STUDY_PRO_STAGING_GUARD=1.

- Inscrição por dispositivo e conta, revogável pelo sino ou logout.
- A chave privada VAPID e o segredo do agendador ficam em tabela com RLS e grants restritos ao service_role.
- O agendador verifica a cada cinco minutos e invoca a função apenas se existirem inscrições ativas.
- Rotina diária às 19h no fuso do dispositivo; revisões pendentes consultadas no estado salvo.
- Cronômetro: a hora prevista é sincronizada no início, pausa, retomada e encerramento. Mudanças feitas offline podem atrasar a atualização.
- Entrega remota depende de permissão, suporte do sistema e conexão. No iOS, instale na tela inicial.
- Inscrições vencem em 30 dias sem renovação; sessão revogada remove a inscrição.
- O servidor reserva uma tentativa por tipo/período, por dispositivo; falhas de entrega podem não ser reenviadas.
- Testar em dispositivo real: ativar no sino, confirmar status remoto, iniciar sessão de teste, fechar site, verificar aviso após o limite, pausar/finalizar e testar revogação. A entrega simulada não substitui esse teste.

## Agendador de staging
```sql
create extension if not exists pg_cron;
create extension if not exists pg_net;
select cron.schedule('study-pro-push-staging','*/5 * * * *',$job$
select net.http_post(url:='https://isjzyyoqvftrltkctanw.supabase.co/functions/v1/study-push-staging',body:='{"action":"dispatch"}'::jsonb,headers:=jsonb_build_object('Content-Type','application/json','x-study-cron',c.cron_secret),timeout_milliseconds:=35000)
from public.study_push_config c where c.id and exists(select 1 from public.study_push_devices d where d.expires_at>now());
$job$);
```
Para interromper o piloto, desativar o agendador e remover o flag de preview, sem apagar dados de estudo.
