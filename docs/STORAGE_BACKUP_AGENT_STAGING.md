# Agente de backup — prévia (desativado)

Não habilitar em produção. O agente consulta o catálogo paginado e baixa exclusivamente objetos Supabase de materiais com UUID e tamanho verificados. R2 continua via rclone read-only. Nenhuma operação de upload, exclusão ou restauração.

Variáveis somente no servidor Render staging: BACKUP_AGENT_ENABLED (ausente/false por padrão), BACKUP_AGENT_TOKEN_SHA256 (hash de token aleatório de 256 bits), BACKUP_SUPABASE_SERVICE_KEY (JWT service_role exclusivamente do projeto staging, nunca no computador, frontend ou Git). A verificação local do JWT não substitui a validação pelo Supabase.

GET /api/storage-backup/catalogo?after=<uuid> retorna até 50 registros, sem nomes de arquivos ou e-mails. GET /api/storage-backup/arquivos/<owner>/<id> exige reserva transacional antes da leitura e retorna bytes e X-Backup-SHA256 calculado. O agente deverá calcular novamente o SHA-256, armazenar via crypt e testar a recuperação. A leitura de catálogo não prova existência física de R2. Arquivos com caminhos inválidos, acima de 50 MiB ou sem vínculo válido exigem investigação, nunca exclusão.

Limites de leitura Supabase: 100 MiB/dia, 1 GiB/mês, 200 tentativas/dia, UTC; outras operações, incluindo pilotos anteriores, não são contabilizadas. Não é garantia de gratuidade. O token de agente permite leitura dos materiais de todos os alunos da prévia e deve ser tratado como segredo sensível. Antes de ativar: validar testes de integração HTTP com credenciais sintéticas, configurar credencial por dispositivo, verificar proteção de logs, instalar agente no PC e executar teste de ponta a ponta. Não copiar chaves administrativas para o PC. Não liberar a API nesta etapa.
