# Storage Engine — fase 1 (prévia)

- Diagnóstico HEAD autenticado e somente leitura, no boot do serviço staging; sem rota pública e sem log de credenciais.
- Cotas propostas em bytes decimais: 1 GB/aluno, 9 GB/R2; arquivo até 50 MiB. A função é apenas política testável, não bloqueia uploads atuais.
- Supabase continua responsável pelos materiais existentes e novos. Nenhum arquivo migrado ou apagado.
- Antes de habilitar R2 para estudantes: reserva transacional e reconciliação de bytes/objetos e operações, autorização no servidor por proprietário, URLs privadas temporárias, recuperação de falhas e testes de integração. A franquia R2 é mensal e compartilhada na conta; o teto de bytes não garante custo zero.
- Arquivamento por 35 dias: somente após backup redundante e restauração verificada; manter metadados, fila de recuperação e avisos; não habilitar exclusão automática nesta fase.
- Validar log `[storage-engine] R2: conectado` no Render e rodar suíte completa antes de avançar.

## Fase 2 — reservas privadas (staging)

Migração aplicada em 2026-12-02 exclusivamente no Supabase staging: `20261202165230_storage_engine_reservas_privadas.sql`. O esquema privado não concede acesso a anon, authenticated ou service_role. A linha de bloqueio serializa reservas, contando pendências e objetos confirmados; uma solicitação repetida não duplica bytes. Confirmação exige tamanho verificado, e liberação deve ocorrer só após comprovar ausência/exclusão do objeto. Nenhum upload usa esta estrutura ainda. Os testes transacionais SQL de limites, idempotência, propriedade e permissões passaram e foram revertidos, sem reservas persistentes. Concorrência real, integração HTTP e orçamento de operações R2 ainda precisam de testes.
