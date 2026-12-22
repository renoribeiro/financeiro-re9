# Publicação no GHCR e implantação no Dokploy

Produção: https://financas.re9imob.com.br
Repositório: https://github.com/renoribeiro/financeiro-re9

## Fluxo efetivo do repositório

1. O workflow `.github/workflows/publish-ghcr.yml` roda em pull requests para main, pushes em main e execução manual.
2. O job quality executa instalação com lockfile congelado, lint, typecheck, testes, build e `scripts/check-production-audit.mjs`.
3. Com quality aprovado, publish publica `ghcr.io/renoribeiro/financeiro-re9:latest` e uma tag `sha-<commit curto>`. Pull requests não publicam imagens.
4. `docker-compose.yml` consome a imagem do GHCR. O proxy Traefik/Dokploy encaminha o domínio para a porta 3000, com HTTPS.
5. O workflow versionado **não contém uma chamada de atualização ao Dokploy**. Publicação de imagem não comprova implantação. É preciso conferir no painel/VPS o mecanismo de atualização configurado e o container efetivamente ativo.

Não há deploy pela Vercel. Não há login de demonstração com qualquer senha: a aplicação usa Supabase Auth e perfis/RLS.

Inspeção SSH de 30/10/2026: o serviço efetivo usa o projeto Compose `financas`, arquivo `/docker/financas/docker-compose.yml`, container `financas-app-1`. A rota Traefik aponta esse container para `financas.re9imob.com.br`. Nenhum container Dokploy foi encontrado no host; não presumir um painel ou webhook de atualização. O container estava saudável e seu label OCI confirmou o commit `4866ccedadfbfed212486b766b33e6126de7af79`, digest `sha256:08d94c8968a158115a88b83b6e9c4fecded39a32f2733d806e8c052bb3147aec`. Existe outro projeto chamado `re9-financeiro`, que atende `financeiro.re9imob.com.br`; ele não é o alvo deste repositório.

## Verificação antes da publicação

- Preservar alterações existentes e incluir no commit apenas arquivos pertinentes. Nunca versionar `.env`, certificados, chaves ou estados locais de ferramentas.
- Fazer fetch e conferir que a base local contém a versão atualmente implantada.
- Executar os mesmos gates de quality. Não ampliar exceções de auditoria para contornar uma falha.
- Conferir backup atualizado e registrar contagens/somas financeiras antes da implantação, conforme o plano de correções.
- Conferir URLs públicas do Supabase no build/runtime; manter chaves administrativas e integrações fiscais somente no servidor.
- Conferir Site URL, redirects exatos para `/redefinir-senha` e `/aceitar-convite` e SMTP de produção no Supabase. Não enviar recuperação para contas reais durante os testes.

## Implantação e evidência objetiva

Com todos os critérios atendidos, enviar pelo fluxo Git adotado, acompanhar quality e publish e registrar commit, execução do Actions, digest e tag da imagem. No Dokploy, preferir a tag imutável do commit a latest para identificar e reverter a versão com clareza.

Confirmar a imagem do container em execução e seu label OCI `org.opencontainers.image.revision`, comparando com o commit esperado. Registrar o estado do health check do container e a resposta pública de `/api/health`.

O health atual responde status, serviço e horário; **não informa versão**. Sozinho, ele não comprova o commit implantado.

Rever dashboard, Comissões, Relatórios, Histórico e acesso público sem gravar dados financeiros. Comparar a fotografia posterior com a anterior, considerando o uso normal da aplicação. Se houver falha, preservar evidências e restaurar a imagem anterior pelo mecanismo do Dokploy; não desfazer dados por suposição.

## Execução local de validação

O aplicativo pode ser validado contra uma cópia isolada do Supabase, usando seu próprio arquivo de ambiente. Manter NFS-e, credenciais externas, armazenamento externo e notificações reais desligados nessa cópia.

`scripts/check-auth-recovery-local.ts` testa envio para a caixa local, PKCE, troca de senha de usuário descartável, logout e novo login. Ele rejeita qualquer URL diferente de `http://127.0.0.1:56621`.

`scripts/preview-fixture-local.ts` inicia sessões somente das contas locais `admin.teste@copia.local` e `corretor.teste@copia.local`, sem alterar suas senhas ou conceder perfis. Escuta exclusivamente em loopback e deve ser encerrado ao terminar os testes. Não integra o servidor de produção.

Evitar build/typecheck concorrentes com um dev server que use a mesma pasta `.nuxt`. Para testar o bundle, terminar o build, iniciar `.output/server/index.mjs` e reiniciar o preview após cada novo build.
