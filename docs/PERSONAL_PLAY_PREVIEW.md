# Preview: integração pessoal Study Pro Play

Branches: preview/personal-integration em ambos os repositórios. Nenhuma mudança na main ou no banco Supabase. A versão 1.0 do Play continua estável. Para testar, configure somente no ambiente Preview (ou .env.local de uma cópia isolada) VITE_PERSONAL_PLAY_OWNER_ID com o UUID real da conta pessoal. Sem variável, nenhum botão aparece. O UUID é identificador de interface, não segredo; o Play local exige autenticação Jellyfin e confirmação explícita.

1. Execute a branch de preview do Play em uma cópia de teste no Windows, na porta 8787, sem rodar a versão estável em paralelo. Use diretório de dados de teste/cópia e backup prévio; não troque a main da instalação gerenciada. A versão experimental não foi validada em Windows.
2. Entre no Estude Pro de preview com a conta configurada.
3. No Plano de Estudos ou Conteúdos, clique Vincular aula no Play; faça login no Play quando necessário. Confira a origem apresentada e autorize.
4. Selecione a aula correta na busca. O vínculo utiliza ID e origem do Play, salvo por conta e chave de aula no armazenamento local do navegador. Confirme a seleção.
5. Conclua a aula no Play e clique Enviar conclusão ao Estude Pro. No Estude Pro, confirme a conclusão; a função existente definirConclusaoAula é chamada apenas para a aula explícita ainda pendente. Não conclui todo o assunto ou missão, nem soma horas. Não gera uma segunda revisão por código próprio.
6. Teste recarregar, trocar vínculo, ausência de servidor, outra conta, links externos e pop-up bloqueado. O uso do Play sem integração continua normal. Não envie credenciais entre sistemas.

A janela dedicada é um primeiro caminho compatível com a política de frames atual. Não é iframe e não implementa pareamento persistente ou login persistente após reiniciar o Play. O botão não existe para outras contas na configuração de preview. O navegador pode bloquear pop-ups ou comunicação entre janelas; validar antes de produção. Sem deploy automático intencional a partir desta instrução; nenhuma alteração nas políticas de segurança. 
