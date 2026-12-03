# Backup local — Estude Pro (somente staging)

**Política: copiar, nunca remover materiais automaticamente.** Esta etapa não migra nem esvazia o Supabase/R2. Arquivamento por inatividade fica suspenso. O HD não deve ser uma biblioteca Jellyfin nem pasta pública do Study Pro Play.

## Preparação no Windows

1. Instale Node.js 24 e rclone pelos sites oficiais. Conecte o HD D: e confira que é o disco correto; reserve uma pasta nova D:\EstudeProBackup, fora de qualquer compartilhamento.
2. No repositório da prévia execute: node scripts/storageBackup.mjs --init r2,supabase (ou --init r2 se estiver testando apenas R2). Isso vincula o disco a um identificador local. Não reaproveita pasta existente não vazia.
3. Execute: rclone config --config "$env:LOCALAPPDATA\EstudeProBackup\rclone.conf". Crie o remote r2-staging (S3 / Cloudflare R2 / endpoint da conta / região auto / no_check_bucket=true) com um token separado **Object Read only** limitado ao bucket estude-pro-staging. Nunca reutilize o token de escrita do Render. Para supabase-staging, use a configuração S3 da prévia e o bucket materiais; chaves S3 de projeto podem ignorar RLS, portanto guarde-as só no perfil Windows protegido e não configure produção. Se ainda não tiver acesso autorizado, inicialize só r2.
4. Proteja a configuração e o HD (ACL exclusiva do usuário, criptografia do disco, acesso físico). O rclone.conf contém credenciais; nunca enviar ao GitHub ou disponibilizar pelo Jellyfin. A tarefa não deve ser executada como administrador.
5. Execute: node scripts/storageBackup.mjs --run. Revise logs e manifestos. Se a cópia falhar ou atingir a cota diária, não há certificado de sucesso para essa execução.
6. Execute: node scripts/storageBackup.mjs --verify. Compara localmente SHA-256 com o último manifesto. A comparação remota padrão do rclone verifica tamanho e hash comum quando disponível; não é uma verificação de conteúdo de todo arquivo remoto se o provedor não fornece hash comum. Verificação remota completa por download deve ser feita separadamente, com orçamento.
7. Depois de uma execução bem-sucedida, execute scripts/install-storage-backup.ps1 para registrar tarefa diária às 03:00 e ao login do usuário. Executa no máximo uma tentativa por fonte por dia UTC, sem iniciar quando o HD não está disponível. Após uma falha, verificar logs antes de qualquer tentativa adicional. Se houver lock abandonado por desligamento, confirmar que nenhum processo backup/rclone está ativo antes de remover apenas o arquivo .em-execucao.

## Estrutura

- atuais/r2 e atuais/supabase: cópias correntes, sem excluir objetos que sumam da origem.
- versoes: versões locais anteriores de objetos modificados; sem política de expiração.
- manifestos: relatórios SHA-256 locais por execução bem-sucedida.
- logs e execucoes: diagnósticos e controle diário, sem chaves no código.

O comando é rclone copy (não sync/move/delete/purge); --backup-dir preserva a versão local substituída. Limite preventivo de transferência de 500 MiB/dia R2 e 100 MiB/dia Supabase por tentativa, sem garantir custo zero. Listagens, verificações, outras aplicações e a conta Cloudflare inteira também contam. Não configurar credenciais de produção enquanto esta fase não for validada. Não há serviço HTTP público no PC e não há exclusão remota.

## Recuperação

Antes de restaurar, execute --verify e compare o SHA-256 do arquivo desejado no manifesto; copie o arquivo para uma pasta nova com nome distinto, sem sobrescrever o original. Se o arquivo estiver em versoes, confira com o manifesto histórico correspondente. A reimportação de material pelo site deve ser feita como novo arquivo na prévia; não editar manualmente caminhos do catálogo. O backup dos objetos não é backup do banco nem restauração completa do catálogo; manter exportação segura de metadados separada. O HD sozinho não garante redundância se futuramente uma cópia na nuvem for removida.

## Critérios ainda necessários

- Teste real no PC Windows e disco D:, rclone configurado, primeira cópia e restauração de teste.
- Conferência de permissões locais, egress e operações de toda a conta.
- Teste autenticado do piloto R2 pela interface, reconciliação de reservas ambíguas e backup do catálogo.
- Não habilitar arquivamento com remoção da nuvem; não promover para produção antes dos testes.

Referências: https://rclone.org/commands/rclone_copy/ ; https://rclone.org/commands/rclone_check/ ; https://developers.cloudflare.com/r2/examples/rclone/ ; https://supabase.com/docs/guides/storage/s3/authentication
