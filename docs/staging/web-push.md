# Web Push — piloto de staging

Somente branch fix/estabilidade-notificacoes-20261129 e projeto Supabase de staging.
Não publicar esta configuração em produção. VITE_STUDY_PUSH=1 exige VITE_STUDY_PRO_STAGING_GUARD=1.

- Inscrição por dispositivo e conta, revogável pelo sino ou logout.
- A chave privada VAPID e a autorização descartável do agendador ficam em tabela restrita ao service_role. O pg_net usa apenas autorização de uso único, válida por dois minutos; nenhum segredo duradouro transita pela fila de rede.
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
with pending as (
  update public.study_push_config
  set dispatch_nonce=gen_random_uuid()::text||gen_random_uuid()::text,
      dispatch_until=now()+interval '2 minutes'
  where id and exists(select 1 from public.study_push_devices d where d.expires_at>now())
  returning dispatch_nonce
)
select net.http_post(url:='https://isjzyyoqvftrltkctanw.supabase.co/functions/v1/study-push-staging',body:='{"action":"dispatch"}'::jsonb,headers:=jsonb_build_object('Content-Type','application/json','x-study-cron',p.dispatch_nonce),timeout_milliseconds:=35000)
from pending p;
$job$);
```
Para interromper o piloto, desativar o agendador e remover o flag de preview, sem apagar dados de estudo.
