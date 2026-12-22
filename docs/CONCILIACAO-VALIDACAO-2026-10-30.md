# Conciliação de comissões e validação — 30/10/2026

Leitura do projeto Supabase **Finanças RE9**, ref `nzrwlmjhbbmqlwfxqgsd`, pelo conector **reno@re9imob.com.br**. Ref conferida com a configuração local antes da primeira consulta. Nenhuma alteração financeira, de cadastro, RLS ou configuração fiscal foi executada em produção.

## Indicadores atuais e critérios

Valores de todas as comissões da RE9 Imóveis, sem filtro de data de venda:

| Indicador | Valor (R$) | Critério |
|---|---:|---|
| Comissões geradas | 421.204,74 | Soma de 29 `commissions.total_amount` |
| Recebimentos vinculados às parcelas | 212.920,31 | `receivables.received_amount` das 14 parcelas vinculadas |
| Gerado menos recebido | 208.284,43 | Diferença das duas linhas acima; **não é saldo de cobrança** |
| Parcelas pendentes, cálculo anterior | 82.699,12 | Soma nominal de parcelas com status pending/overdue |
| Saldo de parcelas pendentes, código corrigido | 63.007,12 | Saldo restante de contas vinculadas em aberto; exclui canceladas e quitadas |
| Contas a Receber em aberto | 75.618,27 | Sete contas; saldo restante, excluindo canceladas |
| Comissões recebidas sem parcelas | 116.453,30 | Quinze registros históricos; nenhum valor recebido inferido |
| Bruto das comissões com parcelas menos nominal das parcelas | 9.132,01 | Diferenças de base; inclui casos ambíguos |

Fechamento da diferença: **208.284,43 = 116.453,30 + 9.132,01 + 82.699,12**.

A diferença **82.699,12 − 63.007,12 = 19.692,00** vem da parcela `8a82ab39-f157-4836-896f-3fbf70cc2f21`, comissão `82d17e3d-6cac-4163-ad09-780c3e08bb2a`, vinculada à conta **cancelada** `f3d8d717-77df-4bd4-96f6-27daae283e76`. O audit_log mostra cancelamento da conta em **24/09/2026**, mantendo a parcela pending. A correção usa a conta como fonte do saldo; não reabre a conta nem muda o histórico.

A diferença **75.618,27 − 63.007,12 = 12.611,15** corresponde a três contas sem parcelas vinculadas: Enjoy 1201 (**11.462,65**, `25e800e0-8add-44d1-a68e-465c2de5f54e`), adiantamento CRECI (**689,00**, `9aa9b529-dc2d-4d68-a95a-94d33faa64a7`) e outro adiantamento CRECI (**459,50**, `c96f602e-2a95-4b36-8549-d08185ec3b81`).

As comissões filtram pela **data da venda**, não pela data da baixa. O dashboard considera todas as parcelas da empresa. Contas a Receber inclui também receitas não originadas em comissões. Nenhum desses critérios deve ser equiparado automaticamente.

## Comissões recebidas sem parcelas

Todos os quinze registros estão com status received e não têm recebíveis ligados por sale_id. Quatorze têm apenas um evento insert de comissão em **29/07/2026**; o bônus de 5.000,00 tem insert em **05/10/2026**. Esses eventos de importação não são datas de recebimento.

| ID da comissão | Empreendimento | Unidade | Bruto (R$) |
|---|---|---|---:|
| `02a9f588-b052-4bbd-a364-678a56044be4` | Vista di Mari | Não informada | 3.260,96 |
| `13992801-ed5b-4f7c-ac72-9b3a108f0318` | Maré | Não informada | 13.675,72 |
| `2b39cab8-f64d-4194-ac1f-25dbbeb4a337` | MLar Kennedy | Não informada | 7.466,78 |
| `2c7c85ee-9c15-4df9-a59e-9b47c3a60cd4` | Vista di Mari | Não informada | 2.961,23 |
| `32dea4d3-c5e6-4bfb-adc2-6f82afe806b7` | Bella Aldeota | Não informada | 10.800,53 |
| `380eb51f-b39e-4c50-a906-f6dad37cc179` | Bella Aldeota | Não informada | 10.800,53 |
| `4db0cc0d-5ff5-46d3-a028-e2406aa5dc0d` | Vibe Meireles | 2103 | 11.137,22 |
| `62597a1c-8200-4058-a8a7-f261387ad67b` | MLar Kennedy | 1106 | 6.648,80 |
| `78621a80-e011-476d-adae-5a35efce43cf` | Maré | Não informada | 13.623,40 |
| `7adbd79c-abb0-4f06-a81e-7c461d71f306` | MLar Jacarey | 808 | 6.752,90 |
| `8c31eaf2-539a-4ad6-aae9-2ad15aca7d2b` | Bella Aldeota | Não informada | 1.495,00 |
| `a25674bb-f103-4f26-9e6b-832ca2653509` | MLar Kennedy | Bônus R$ 5.000 | 5.000,00 |
| `a3bbc34e-eaf9-40d0-acc9-fa44849bf66a` | Não informado | Não informada | 4.324,38 |
| `b85f959d-660e-4287-aad1-61da62af1242` | Bella Aldeota | 601 | 9.763,10 |
| `e4fdc66c-4f8c-4661-a744-d18a1b43b545` | Bella Aldeota | 603 | 8.742,75 |

**Decisão necessária:** identificar documentalmente quais entradas/baixas correspondem a cada registro. Existem recebimentos sem vínculo, mas nomes, valores próximos ou a mesma unidade não bastam para criar ligações. Não foram criadas parcelas, baixas ou datas.

Casos que merecem atenção individual:

- O bônus `a25674bb-f103-4f26-9e6b-832ca2653509` declara bruto **5.000,00** e líquido **4.823,50** nas notas. A conta `6562b5f1-0a0e-41b8-9c15-a218b6e3210e` registra **4.823,50** recebidos, com baixa e transação, porém sem sale_id/commission_installment_id. Isso é uma possível correspondência, ainda sujeita à validação humana.
- Existem duas entradas sem vínculo de **10.800,53** (`bced6ca7-acfc-42b4-a322-31a4c4b77e1c` e `cabdc7b5-76d9-4bf1-a65e-96186f91e97e`) e duas comissões desse mesmo valor. Não é possível decidir a correspondência pelo valor.
- Recebimentos agregados de três vendas, **5.655,57** e **4.891,00**, citam Vista di Mari e MLar Cambeba. Não foram rateados.
- Enjoy tem uma parcela aberta de **23.764,17**, uma entrada sem vínculo de **11.462,65** e outra conta aberta sem vínculo de **11.462,65**. Precisa de confirmação de rateio, valor bruto/líquido e eventual saldo já contemplado, antes de qualquer ajuste.
- MLar Kennedy 1108 tem a parcela cancelada citada acima e entrada sem vínculo de **18.996,87** (`3b21d85a-9984-4cc7-b1d7-815f50deb6e5`). Não foi feita religação por suposição.

## Bruto, líquido e divergências

Nove comissões recebidas com parcelas têm diferença líquida conjunta de **7.143,10** entre total da comissão e recebimentos. Notas históricas de Garden, Piazza e La Vie explicitam uso de bruto na comissão e líquido no recebível. A diferença numérica não comprova, por si só, natureza tributária ou retenção.

- Vista Costeira: bruto **18.235,65**, recebido **18.235,86** (**0,21 a mais**). A própria origem contém marcador XXXX com essa divergência. Não foi arredondado ou corrigido por estimativa.
- Bella Aldeota 1306: comissão **18.960,09**, parcela/recebível aberto **16.971,18**, diferença **1.988,91**. Não há evidência suficiente para atribuir integralmente a impostos.
- **7.143,10 + 1.988,91 = 9.132,01**. Esta é uma conciliação das bases registradas, não uma validação fiscal das diferenças.

Consulta de integridade confrontou, para **todos os recebíveis**, received_amount com baixas líquidas de estornos e transações líquidas de estornos: **nenhuma diferença encontrada**. Isso comprova consistência entre essas fontes; não prova a correção comercial de vínculos ausentes.

## Outros indicadores conferidos em produção

- Próximos sete dias, de **30/10 a 06/11/2026**: quatro contas a pagar, nominal **36.975,73**, saldo pendente **26.111,76**. A tela antiga ainda exibe nominal no card, enquanto o alerta usa o saldo correto.
- Caixa acumulado de **15.621,88**. Transação `b74262a5-14b8-4fde-b84c-990328299163`, despesa de **750,00** em **14/10/2026**, continua sem categoria após aplicar o fallback das contas vinculadas. Deve integrar balancete e resultado.
- Snapshot de leitura: 225 contas a pagar (**606.699,87**); 47 recebíveis (**636.532,54**); 253 transações e 253 baixas (**1.104.591,38** em cada tabela); 29 comissões (**421.204,74**); 14 parcelas (**295.619,43**); 29 vendas (**14.432.436,29**); sete notas (**98.212,12**). Somas nominais não representam automaticamente caixa nem saldo pendente.

## Cadastros e marcadores históricos

Vista de Mari (`6df491ad-2a59-452e-9ac8-e83cc3b45d3c`) e Vista di Mari (`91545016-7a61-4eef-87ee-8d6ebd56571c`) estão ativos, ambos com construtora Tenda. O primeiro não tem vendas/funil; o segundo tem duas vendas e nenhum item de funil. Validar o nome e a identidade do empreendimento antes de propor inativação ou transferência.

Fornecedores repetidos por empresa/nome normalizado:

| Nome | Registros | Ativos | Contas vinculadas |
|---|---:|---:|---:|
| amazon | 4 | 1 | 2 |
| angélica | 3 | 1 | 13 |
| assis | 3 | 1 | 3 |
| bruno | 4 | 1 | 1 |
| ce placas | 4 | 1 | 2 |
| cfci | 4 | 1 | 1 |
| contador | 3 | 1 | 3 |
| felipe | 3 | 1 | 2 |
| google | 4 | 1 | 36 |
| mercado livre | 4 | 1 | 1 |
| meta | 4 | 1 | 84 |
| nummis | 3 | 1 | 1 |
| pedro | 3 | 1 | 2 |
| receita federal | 4 | 1 | 4 |
| reno | 3 | 1 | 15 |
| souza | 3 | 1 | 1 |

Há **um ativo por grupo** e os demais estão inativos, sem contas vinculadas. Nenhum documento foi preenchido nesses grupos. O padrão é compatível com limpeza anterior, mas não comprova identidade jurídica. Recomenda-se preservar os inativos e confirmar documentos/identidades dos ativos antes de qualquer unificação.

Marcadores XXXX encontrados: **194 contas a pagar, 35 recebíveis, seis vendas e três empreendimentos**; nenhum fornecedor. Muitos registram conta bancária desconhecida ou ressalvas da origem, não são campos a substituir cegamente. Necessária validação documental do banco, competência, comprador ou diferença indicada em cada caso.

## Auth e fiscal em produção

Painel Supabase consultado após login do usuário:

- Site URL: **http://localhost:3000**.
- Redirect URLs: **nenhuma**.
- SMTP próprio: **desligado**.
- Template de recuperação padrão usa **ConfirmationURL**, compatível com o fluxo PKCE implementado, desde que os redirects estejam corretos.
- Configuração proposta: Site URL **https://financas.re9imob.com.br**, redirects exatos **https://financas.re9imob.com.br/redefinir-senha** e **https://financas.re9imob.com.br/aceitar-convite**. Ainda não aplicada.
- É necessário um provedor SMTP de produção configurado pelo administrador com remetente e domínio validados. [O SMTP padrão limita destinatários aos membros da organização e não se destina a produção](https://supabase.com/docs/guides/auth/auth-smtp).
- Não foi enviada recuperação para usuários reais nem alterada sua senha.

A tela fiscal de produção mostrou emissão indisponível. A inspeção autenticada não enviou operações à prefeitura. O endpoint de status verifica habilitação e A1 carregável, sem provar credenciamento/conectividade da SEFIN. A UI corrigida distingue carregamento, falha de consulta e configuração indisponível; não afirma conexão estabelecida apenas por carregar o certificado. O responsável fiscal deve validar A1, ambiente e credenciamento usando a configuração protegida do servidor. Nenhum certificado, segredo ou configuração fiscal foi alterado.

## Segurança e publicação

O último Actions concluído com publicação é [39357205269](https://github.com/renoribeiro/financeiro-re9/actions/runs/39357205269), do commit **4866ccedadfbfed212486b766b33e6126de7af79**. Às **18h11 de 30/10/2026 (Brasília)**, o acesso SSH à VPS confirmou esse mesmo commit no label OCI da imagem do container **financas-app-1**, saudável e roteado pelo Traefik para **financas.re9imob.com.br**. Digest da imagem em execução: `sha256:08d94c8968a158115a88b83b6e9c4fecded39a32f2733d806e8c052bb3147aec`. O serviço usa Docker Compose em `/docker/financas/docker-compose.yml`, imagem GHCR `latest`, sem build local. Nenhum container Dokploy foi encontrado no inventário desse host; o mecanismo de atualização pelo painel não foi presumido. Health interno e público responderam HTTP 200 / status ok. Após novo fetch, HEAD e origin/main continuaram iguais e a ancestralidade do commit de produção foi confirmada. O endpoint health, isoladamente, não informa commit.

Correções de dependências locais: Vite **7.3.7**, launch-editor **2.14.2**, seroval **1.6.11**, fast-uri **3.1.9**, serialize-javascript **7.1.3**, com lockfile atualizado. Não foram ampliadas as exceções da auditoria.

O gate **continua bloqueado** por Nuxt/Nitro (GHSA-vjh5-4x84-xrqp, GHSA-xfq5-w38q-pc2x, GHSA-jjm6-p2m9-9w4x) e deepmerge (GHSA-gcqx-w48m-w2h4). As condições dos avisos Nuxt não correspondem diretamente às funções usadas aqui: os controles de acesso ficam em middleware/RLS, a única routeRule é o redirect da raiz, não há server islands e pages está habilitado. Mesmo assim, não foi adicionada exceção silenciosa nem feita migração de versão principal sem validar todo o aplicativo. [Nuxt 3 terminou o suporte e as correções foram publicadas na linha 4](https://github.com/nuxt/nuxt/security/advisories/GHSA-xfq5-w38q-pc2x). deepmerge está na cadeia de build do Rollup, sem patch indicado pelo advisory.

Advisors do Supabase: duas tabelas internas com RLS e sem políticas (acesso server-side, bloqueio padrão), aviso de SECURITY DEFINER em save_sale_with_commission (função revisada contém verificações private.can_operate_sale/private.can_manage_finance) e proteção contra senhas vazadas desabilitada. Nenhuma permissão foi ampliada. A recomendação de senha vazada está na [documentação de segurança do Auth](https://supabase.com/docs/guides/auth/password-security#password-strength-and-leaked-password-protection).

**Publicação preservada** até resolver o gate, as configurações Auth, conferir backup atual e concluir as verificações pendentes. O acesso SSH e a versão do container já foram confirmados na nova tentativa solicitada pelo usuário. O único backup local encontrado é de 19/10/2026; não foi declarado backup atual nem executado deploy.


## Testes executados e limites da validação

- `pnpm lint:ci`, `pnpm typecheck`, suíte `pnpm test` e build Nuxt concluíram com sucesso após os ajustes de dependências. O teste adicional de status fiscal verifica que uma falha de rede remove o status verde anterior, não inventa configuração e permite recuperação por nova consulta.
- A integração de Auth local capturou o e-mail no Mailpit, validou o redirect e o PKCE, alterou apenas a senha de uma conta descartável, encerrou a sessão, confirmou login com a nova senha, recusou a antiga e recusou código reutilizado. A conta descartável foi removida. As senhas e os tokens ficaram somente em memória.
- Navegador, conta admin local já existente: dashboard em 320 px sem overflow horizontal; título H1 e lang pt-BR; gráfico sob demanda efetivamente renderizado; avisos de comissões, valores 421.204,74 / 212.920,31 / 208.284,43; segunda página 11–20 de 29; filtro futuro com zero registros e KPIs zero; paginação em português.
- Navegador, Relatórios: despesa sem categoria de 750,00 incluída; balancete e resultado fecharam ambos em **60.985,85 na cópia local**. Este banco é um snapshot anterior: possui menos pagamentos que a produção atual, cujo caixa de **15.621,88** foi conferido pelo conector. Não confundir os valores dos dois ambientes.
- Navegador, Histórico: estado carregando observado; depois 1–15 de 1.000 registros; busca sem correspondência exibiu mensagem vazia e 0–0 de 0.
- Navegador, Auth: link ausente recusado inclusive com sessão comum ativa, sem campos de senha; convite ausente recusado; e-mail obrigatório validado; Tab levou ao botão de envio; solicitação local sem conta exibiu mensagem neutra. A troca de senha completa foi validada pela integração API, não pela submissão do formulário no navegador.
- Navegador, corretor local já existente: acesso direto a Comissões, Histórico e Consolidado redirecionou ao Portal; menu mostrou apenas seu escopo. Nenhum perfil/permissão foi criado ou ampliado. Não houve teste autenticado de todos os demais perfis nem auditoria exaustiva de RLS.
- Fiscal: somente leitura. O endpoint autenticado de produção retornou `enabled=false`, `configured=false`, `ambiente=homologacao`, `certificate.present=false`. Nenhuma emissão, consulta à prefeitura, cancelamento ou simulação de nota foi executada. O estado de falha da consulta fiscal foi testado com Pinia e fetch simulado, sem certificado.
- Health público de produção respondeu `status=ok` às **16h40 de 30/10/2026 (Brasília)**. A resposta não comprova versão implantada.
- Build apresentou avisos de depreciação Sass/Vuetify e extração de estilos SSR, sem impedir a geração. Foram vistos avisos de peer dependencies na instalação. A auditoria de dependências permanece reprovada pelos avisos descritos acima.
- Não foram testados entrega SMTP em produção, recuperação de conta real, emissão fiscal, todas as combinações de perfis ou todos os estados de falha em navegador. Falhas transitórias do preview durante rebuild foram resolvidas encerrando o processo e reiniciando o bundle final.
- Nenhum commit, push ou deploy foi executado. Alterações originais preservadas; `.claude/` e `.omc/` são estados locais alheios ao commit e foram excluídos do contexto Docker. Varredura dos 43 arquivos de trabalho então revisados não encontrou padrões de credenciais privadas; isso é uma checagem auxiliar, não garantia absoluta.
