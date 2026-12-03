# Storage Engine — fase 1 (prévia)

- Diagnóstico HEAD autenticado e somente leitura, no boot do serviço staging; sem rota pública e sem log de credenciais.
- Cotas propostas em bytes decimais: 1 GB/aluno, 9 GB/R2; arquivo até 50 MiB. A função é apenas política testável, não bloqueia uploads atuais.
- Supabase continua responsável pelos materiais existentes e novos. Nenhum arquivo migrado ou apagado.
- Antes de habilitar R2 para estudantes: reserva transacional e reconciliação de bytes/objetos e operações, autorização no servidor por proprietário, URLs privadas temporárias, recuperação de falhas e testes de integração. A franquia R2 é mensal e compartilhada na conta; o teto de bytes não garante custo zero.
- Arquivamento por 35 dias: somente após backup redundante e restauração verificada; manter metadados, fila de recuperação e avisos; não habilitar exclusão automática nesta fase.
- Validar log `[storage-engine] R2: conectado` no Render e rodar suíte completa antes de avançar.

## Fase 2 — reservas privadas (staging)

Migração aplicada em 2026-12-02 exclusivamente no Supabase staging: `20261202165230_storage_engine_reservas_privadas.sql`. O esquema privado não concede acesso a anon, authenticated ou service_role. A linha de bloqueio serializa reservas, contando pendências e objetos confirmados; uma solicitação repetida não duplica bytes. Confirmação exige tamanho verificado, e liberação deve ocorrer só após comprovar ausência/exclusão do objeto. Nenhum upload usa esta estrutura ainda. Os testes transacionais SQL de limites, idempotência, propriedade e permissões passaram e foram revertidos, sem reservas persistentes. Concorrência real, integração HTTP e orçamento de operações R2 ainda precisam de testes.

## Fase 3 — teste de transporte real

Flag temporária de servidor `R2_SMOKE_TEST=true` habilita somente no staging um ciclo PUT condicional / GET com comparação de bytes / DELETE / HEAD 404 em objeto sintético de prefixo __diagnostico. Desativar a flag após validação. Não expõe rota pública, não grava documento real e não utiliza a cota dos estudantes. Em falha ambígua, reconciliar objetos de diagnóstico antes de avançar. O fluxo de materiais ainda usa Supabase; a integração da API com reservas e as permissões por proprietário são pré-requisitos para liberar uploads.

## Fase 4 — orçamento de operações e painel individual

Migração staging `20261202214739_storage_engine_orcamento_e_consumo_privado.sql` cria orçamento mensal UTC de 800 mil operações A e 8 milhões B. A reserva é atômica e contabiliza tentativas, não apenas sucessos. Estes contadores ainda não interceptam o transporte R2: o diagnóstico e operações fora do Estude Pro não são contabilizados. A função pública invoker de leitura retorna somente agregados do usuário autenticado via função privada com auth.uid(), sem acesso às tabelas ou às funções de escrita. Teste transacional confirmou limites, permissões e isolamento de dois usuários; rollback deixou zero registros. Painel somente na prévia mostra consumo catalogado atual e cota R2, com estado de erro e sem habilitar upload. O fluxo de arquivos e o backup existente permanecem inalterados.

## Fase 5 — API piloto de PDF

Migração staging `20261202215304_storage_engine_gateway_servidor.sql` cria gateway restrito por JWT e segredo de servidor independente, armazenado somente como SHA-256 no esquema privado. O catálogo R2 é protegido contra escritas diretas do cliente. O piloto limita PDF a 5 MiB, conta operações antes de tocar no R2, verifica SHA-256 após envio e a cada leitura, confirma catálogo e reserva na mesma transação e só libera bytes depois de DELETE + HEAD 404. Ambiguidades conservam reservas e precisam de reconciliação. Sem credencial e flag R2_UPLOAD_ENABLED=true, upload fica bloqueado. Ainda não liberado ao estudante; falta testar API autenticada e compatibilidade com exportação/restauração/arquivamento.

A interface oferece R2 opcional somente na prévia e somente para PDFs de teste até 5 MiB quando a API informa uploadAtivo=true. A seleção padrão mantém Supabase. Leitura, download e exclusão de caminhos r2/ passam pela API autenticada, sem fallback de upload após resultado ambíguo. Antes de dados reais, validar exportação/restore e fila de reconciliação.

## Fase 6 — backup sem exclusão

Scripts locais e relatório SQL somente leitura adicionados. Política alterada por solicitação do usuário: manter arquivos em nuvem e copiar ao HD; arquivamento com exclusão automática não será ativado. O backup incremental local preserva versões, registra SHA-256, limita transferências e rejeita HD não cadastrado. Configuração e instalação Windows ainda exigem execução no PC e token de leitura separado. Consulte docs/STORAGE_BACKUP_WINDOWS.md. Nenhuma credencial ou dado real foi incluído no repositório.
