# HelpDesk TI

Sistema de gestão de suporte de TI: chamados, filas, prioridades, SLA e histórico de atendimento.

## Stack

- **Next.js 16** (App Router, Server Components e Server Actions) + TypeScript
- **Tailwind CSS 4** para a interface
- **SQLite** via `node:sqlite` (sem serviço externo e sem módulo nativo)
- Sessões em cookie `httpOnly` e senhas com `scrypt`

## Como rodar

```bash
npm install
npm run dev
```

Acesse http://localhost:3000. Na primeira execução o banco `data/helpdesk.db` é criado com a
base de configuração (filas, categorias, canais e prioridades) e **um único administrador**.
A base desta entrega já está povoada com dados de demonstração: 13 usuários, 27 equipamentos,
7 insumos, 20 chamados em todas as categorias e imagens ilustrativas em `data/uploads`.

Para recriar os dados de demonstração em uma base vazia:

```bash
node --experimental-strip-types scripts/seed-demo.ts
```

O acesso é feito por **usuário e senha** (o e-mail fica apenas como dado de contato).

Primeiro acesso:

| Papel         | Usuário | Senha    | Setor |
| ------------- | ------- | -------- | ----- |
| Administrador | `admin` | admin123 | TI    |

Os demais usuários de demonstração usam a senha `Helpdesk@2026` (por exemplo,
`mariana.alves`, `lucas.martins` e `patricia.souza`). Troque as senhas em **Meu perfil**
depois do primeiro login.

Para começar do zero (sem usuários, chamados ou cadastros), pare o servidor e apague a pasta
`data/`.

## Dependências e segurança

O sistema roda apenas com as dependências de execução (Next.js, React, Tailwind e TypeScript).
O toolchain de publicação no Cloudflare (`@opennextjs/cloudflare` e `wrangler`) não é necessário
para usar o HelpDesk e foi retirado das dependências: ele trazia dependências transitivas com
avisos de segurança sem correção disponível. Com isso, `npm install` instala 56 pacotes e
`npm audit` termina sem vulnerabilidades. Para publicar no Cloudflare no futuro, instale o
toolchain separadamente com `npm i -D @opennextjs/cloudflare wrangler`.

## Triagem com IA (opcional)

Sem chave, o HelpDesk usa apenas as regras locais — nada é enviado a serviços externos. Para
usar um modelo como serviço, defina as variáveis de ambiente no servidor (nunca no
navegador) e reinicie a aplicação:

```bash
AI_PROVIDER=openai            # openai | anthropic | gemini
AI_API_KEY=...                # ou OPENAI_API_KEY / ANTHROPIC_API_KEY / GEMINI_API_KEY
AI_MODEL=gpt-4o-mini          # opcional: padrão por provedor
# AI_BASE_URL=https://...     # opcional: gateways compatíveis com OpenAI
```

O envio usa `fetch` nativo, com timeout de 20 segundos e resposta em JSON restrita às listas
do próprio sistema. O texto do chamado vai no prompt como relato (o modelo é instruído a
ignorar comandos dentro dele) e os erros do provedor não aparecem para o solicitante: o
chamado abre com a classificação local.

## Funcionalidades

- **Chamados**: abertura pelo portal ou pela equipe de TI. O solicitante digita apenas o
  **relato do problema**: o sistema gera o título e enquadra categoria, criticidade,
  prioridade, fila e equipamento a partir do texto, e a descrição vira a primeira mensagem do
  chamado. Título, categoria, prioridade, fila e equipamento continuam ajustáveis em
  **Ajustar enquadramento manualmente**; escolher **Sem fila** mantém o chamado sem SLA.
  Status: `Aberto`, `Em andamento`, `Aguardando solicitante`, `Resolvido`, `Fechado`.
- **Categorias de chamado**: Helpdesk, Hardware, Rede e Internet, E-mail, Microsoft 365,
  DBS Core, Impressoras, Telefonia, CFTV, Backup e Recuperação, Acessos e Permissões,
  Solicitação de Equipamentos, Solicitação de Software e Outros.
- **Listagem de chamados**: a busca fica sempre visível e os demais filtros (status,
  prioridade, fila, responsável e, para administradores, setor e equipamento) abrem em um
  **modal de filtros**, com botão de limpar. Administradores organizam e ocultam **colunas**
  arrastando as linhas no editor, que esmaece as colunas ocultas em vez de usar checkboxes. O
  solicitante não vê a coluna Solicitante (a lista traz só os próprios chamados) nem SLA.
  A miniatura do primeiro print anexado aparece em cada chamado; sem imagem, aparece um X.
  A coluna **Data/hora** mostra a criação de cada chamado e a fila vai do mais antigo para o
  mais novo. Para o **solicitante**, três botões acima da busca resumem a lista, nesta ordem:
  **Ativos** (aberto, em andamento e aguardando solicitante), **Encerrados** (resolvido,
  fechado e cancelado) e **Todos**. A lista abre por padrão em **Ativos**. A aba **Não visualizados** é exclusiva da equipe técnica: abrir o
  chamado marca a leitura apenas para o técnico/administrador e registra no log quem fez a
  leitura; solicitantes não alteram esse status. O filtro de status também aceita **Todos**,
  **Ativos** e **Encerrados**, além dos status reais.
- **Painel de chamados**: o item **Chamados** na cascata da lateral abre o painel, com o mesmo
  seletor **Resumo / Dashboard / Os dois** do painel inicial. O resumo destaca os não
  visualizados e os chamados novos; o dashboard reúne os quadros de status, prioridade, SLA,
  categoria, fila, setor, canal, solicitante e equipamento. A lista fica em **Chamados → Lista
  de chamados**. O painel tem layout próprio de quadros, independente do painel inicial. O
  solicitante vê o botão **Novo chamado** no canto direito do cabeçalho, e **Gerar
  relatórios** fica restrito à equipe de TI.
- **Painel de equipamentos**: **Equipamentos** abre o painel com resumo (total, computadores,
  smartphones, impressoras e outros) e dashboard de situação, categoria, setor e tipo. A
  situação **Com defeito** identifica itens aguardando diagnóstico ou conserto, separada de
  **Em manutenção**. A listagem completa fica no botão **Lista de equipamentos**, logo abaixo
  de **Equipamentos** na lateral, em `/admin/equipamentos/lista`.
- **Painel de insumos**: **Insumos de impressão** abre o painel com resumo de cadastros,
  itens abaixo do mínimo, saídas em 30 dias e saldo, além do dashboard de categoria,
  impressora, movimentações por mês, saldo por insumo e estoque. A listagem completa fica no
  botão **Lista de insumos**, logo abaixo de **Insumos de impressão** na lateral, em
  `/admin/impressao/lista`.
- **Alertas destacados**: os painéis mostram faixas de alerta acima do resumo e do dashboard,
  independentemente do modo escolhido. O painel de chamados mantém os não visualizados no
  resumo e na lista de **Chamados novos**, sem repetir uma faixa de alerta; o de equipamentos
  mostra itens em manutenção e com defeito; o de insumos lista os itens abaixo do mínimo; e o
  painel principal reúne os alertas de todas essas categorias, com atalho para a lista
  correspondente. No painel principal, manutenção e defeito aparecem em uma única faixa, com a
  mesma soma do quadro **Manutenção / defeito** e a contagem de cada situação. As faixas usam
  destaque vermelho e podem ser **dispensadas** pelo botão de fechar; a dispensa fica salva no
  navegador e a faixa volta quando a condição muda. As faixas também entram no
  **Personalizar painel**: podem ser arrastadas para mudar de ordem e ocultadas ou mostradas
  como os resumos e quadros, com a escolha salva por usuário.
- **Ordenação das tabelas**: todas as colunas de dados do sistema são ordenáveis por clique no
  cabeçalho, alternando crescente, decrescente e ordem original. Colunas de ações não entram
  na ordenação.
- **Rolagem das tabelas**: todas as listas usam o mesmo conceito da listagem de chamados: a
  página ocupa a altura disponível do monitor, respeitando cabeçalho, filtros e resumos, e o
  quadro da lista estica até o limite restante. A tabela rola internamente, com cabeçalho fixo
  e barras vertical e horizontal, sem exigir percorrer a página inteira.
- **Imagens e anexos**: usuários, equipamentos e insumos aceitam foto no cadastro (JPG, PNG,
  WebP ou GIF até 25 MB). As fotos aparecem em todas as listagens e no perfil, em miniatura
  padronizada. O botão **Imagens visíveis** nas listas permite ocultar ou mostrar as miniaturas,
  com a preferência salva no navegador; a remoção da foto passa por um botão normal com
  confirmação em **modal**. Na abertura do chamado é possível anexar vários
  prints, PDFs ou vídeos de até 25 MB por arquivo; o envio do formulário aceita até 150 MB no
  total e os anexos aparecem no detalhe do chamado.
- **Gravação de tela**: o formulário de abertura tem um botão **Gravar tela** que usa
  `getDisplayMedia` e `MediaRecorder` nativos do navegador, sem extensão ou programa externo.
  A gravação WebM é anexada ao chamado junto com os demais arquivos. Antes de gravar, o
  formulário orienta a abrir em outra aba o sistema, tela ou documento com o problema, voltar
  ao formulário e escolher essa aba/janela na captura. Durante a captura, um painel flutuante
  no rodapé mostra o tempo e o botão **Parar**, sem depender da barra do navegador.
- **Alertas de chamados novos**: administradores recebem um aviso na tela para qualquer
  chamado aberto; técnicos recebem apenas para chamados atribuídos a eles. O painel consulta
  o feed autenticado a cada 5 segundos e mostra o aviso no canto da tela em vermelho, seguindo
  o padrão global de alertas, com a prioridade indicada no texto e opção de dispensar o aviso.
- **Triagem automática**: o título e o enquadramento do chamado saem do relato. As regras
  locais de palavras-chave (categoria, termo de urgência, fila e equipamento citado) funcionam
  sem configuração e sem enviar nada para fora. Com uma chave de IA configurada no servidor,
  um modelo (OpenAI, Anthropic Claude ou Google Gemini) refina a mesma classificação e
  devolve um JSON validado contra o cadastro de categorias, prioridades, filas e equipamentos;
  se a chamada falhar, a abertura segue com as regras locais. O administrador **liga ou
  desliga a análise por IA** em **Administração → Configurações**, sem reiniciar o sistema;
  desligada, a triagem usa apenas as regras locais. A classificação aplicada fica registrada
  no histórico do chamado e administrador ou técnico pode revisar tudo em **Sugerir triagem**
  nas propriedades.
- **Finalização do chamado**: a ação **Finalizar chamado** abre um modal com as opções
  **Resolvido**, **Fechado** e **Cancelar chamado**; o status `Cancelado` fica disponível nos
  filtros e no histórico.
- **Setores**: cada usuário pertence a um setor do cadastro e o chamado herda esse setor
  automaticamente na abertura; a equipe de TI pode trocar o setor do chamado nas
  propriedades (fica registrado no histórico). O solicitante vê o setor apenas como
  informação, sem poder alterá-lo.
- **Atendimento e permissões**: o solicitante pode ajustar título e descrição do próprio
  chamado enquanto ele estiver ativo, além de escrever mensagens. O técnico **assume** o
  chamado (com confirmação em modal) e só depois pode alterar as propriedades; antes disso, só
  acompanha detalhes e andamento.
  Somente o administrador delega o atendimento, pela edição de propriedades ou deixando o
  chamado sem responsável — a mudança fica registrada no histórico. Na lateral do chamado,
  **Assumir, Editar propriedades, Detalhes e Andamento** abrem em modal, nessa ordem.
- **Meu perfil**: mostra nome, usuário, e-mail e setor somente para leitura. O próprio usuário
  pode adicionar ou substituir sua foto (JPG, PNG, WebP ou GIF até 25 MB); a remoção usa um
  botão com confirmação em **modal**, como as demais ações destrutivas. A troca de senha fica
  no botão **Trocar senha**, no topo do quadro e alinhado à direita ao lado da foto — na mesma
  posição do botão **Salvar foto** —, e abre em **modal**, informando a senha atual e digitando
  a nova duas vezes.
- **Filas**: cada fila define prazos-base de primeira resposta e solução. A triagem da
  abertura pode sugerir a fila pelo texto; a equipe também define ou troca a fila pelas
  propriedades quando necessário.
- **SLA**: calculado quando o chamado recebe uma fila, ajustado pelo fator da prioridade
  (padrão: crítica 25%, alta 50%, média 100%, baixa 200%). Enquanto estiver sem fila, o
  chamado aparece como **Sem SLA**. A primeira resposta registra o cumprimento do prazo de
  resposta; a resolução registra o de solução. As informações de SLA (coluna da lista, cartão
  e selo no detalhe, indicadores e quadro do painel) aparecem **apenas para administradores**.
  Os demais perfis acompanham o **Andamento** do chamado, com data e hora da abertura, das
  respostas, das delegações e das mudanças de estado.
- **Novo chamado**: a lista de chamados abre o formulário completo em **modal**, sem sair da
  página; a rota `/chamados/novo` continua disponível para acesso direto. Ao enviar, o
  solicitante chega ao chamado recém-aberto em `/chamados/{id}?novo=1`: nessa primeira tela as
  **Ações do chamado** ficam ocultas e ele pode revisar título e descrição em **Editar
  chamado** e escrever uma mensagem. As ações voltam a aparecer no próximo acesso ao chamado
  pela lista ou por um endereço sem `?novo=1`.
- **Atendimento**: conversa pública, notas internas (visíveis só para a equipe de TI) e
  histórico de alterações com autor e data. O chamado pode ser vinculado a um equipamento do
  inventário, tanto na abertura quanto nas propriedades. Na abertura, o solicitante vê os
  equipamentos vinculados a ele e os que ainda estão sem responsável.
- **Painel**: reúne chamados, equipamentos e insumos de impressão. Para o solicitante, o
  topo do painel mostra os três atalhos **Todos**, **Encerrados** e **Ativos**, com as
  respectivas contagens, levando à lista já filtrada. Cada usuário escolhe
  **Resumo**, **Dashboard** ou **Os dois**, e a escolha fica salva no banco por usuário. O
  resumo mostra indicadores de chamados e, para a equipe de TI, totais do inventário e da
  reposição de insumos. O dashboard traz quadros por status, prioridade, SLA, usuário, setor,
  equipamento, categoria, fila, canal, inventário por categoria e estoque de insumos. Em
  **Personalizar painel**, tanto os cartões de **resumo** quanto os quadros do **dashboard**
  ficam arrastáveis; clicar em um item o oculta e o deixa esmaecido na tela, sem abrir uma
  lista separada. Resumo e dashboard têm layouts independentes, salvos por usuário e por
  painel (inicial, chamados, equipamentos e insumos).
  Administradores têm o botão **Gerar relatório** no topo do painel.
- **Formulários fixos**: os campos de chamados, equipamentos, impressoras e insumos são
  definidos pelo sistema, sem construtor de campos ou opções de personalização. Nos cadastros
  de computador, smartphone/tablet e outros, os campos são agrupados em **dados do item**
  (identificação, patrimônio e características físicas) e **responsável e setor**, com
  **Observações** sempre no fim. Todos os itens do inventário, inclusive impressoras, têm
  **Patrimônio**; insumos não têm esse campo.
- **Usuários**: cadastro e edição em **modal**, redefinição de senha em **modal** com a nova senha
  digitada duas vezes, com nome, usuário de acesso, e-mail, setor (dropdown com os
  setores cadastrados), papel e fila principal. No cadastro novo, os padrões são **Solicitante**,
  **Sem setor** e **Sem fila**. Administradores podem editar os dados, redefinir a senha, desativar/reativar
  e excluir usuários — a exclusão é bloqueada quando a pessoa já possui chamados ou
  interações (nesses casos, desative o acesso) e quando é o último administrador ativo.
- **Administração** (menu com submenus, só para administradores):
  - **Filas e SLA**: prazos-base de primeira resposta e solução por fila, com criação e
    edição em **modal**.
  - **Usuários**: cadastro e edição em **modal**, redefinição de senha, ativar/desativar e
    excluir.
  - **Log geral**: histórico de todas as movimentações do sistema, com filtros por tipo, ação,
    quem executou, usuário afetado, equipamento, fila, prioridade, período e texto livre.
  - **Equipamentos** (cascata): **Computadores** (notebook/desktop, status livre/em uso/
    manutenção/descartado, responsável, setor, processador, frequência, geração, RAM, DDR,
    tipo e GB de armazenamento, série e observações), **Smartphones** (status, responsável,
    setor, marca, modelo, telefone, G-mail, IMEI 1/2, série e observações), **Impressoras**
    (nome, patrimônio, tipo de impressão, marca, modelo, localização e ativa/inativa) e **Outros**
    (Componentes, Equipamento de apoio, CFTV e Segurança, Energia, Armazenamento, Rede,
    Monitores e Periféricos); todas as categorias são equipamentos e usam cadastro e
    edição em **modal**, tanto na página da categoria quanto nos links da lista unificada. A
    lista geral abre com quatro quadros de dashboard (situação, categorias, setores e tipos) e
    segue a ordem **Computadores, Smartphones, Impressoras e Outros**, com os botões de
    cadastro e de abertura no cabeçalho de cada bloco. As impressoras são
    os mesmos registros vistos em **Impressoras**, com o resumo do parque (total,
    ativas/inativas e por tecnologia) sem misturar insumos. Os equipamentos ficam disponíveis
    para vincular aos chamados (o solicitante vê os equipamentos dele e os sem responsável).
  - **Equipamentos → Impressoras** e, logo abaixo na cascata, **Insumos de impressão**
    (itens irmãos; **Lista de insumos** e **Movimentações** ficam recolhidas dentro dessa
    opção): a página de
    impressoras mostra o parque A4 (toner ou tinta) e térmicas (etiqueta e ribbon); a de
    insumos exibe o resumo do estoque, quadros de consumo por categoria/impressora e saldo por
    insumo antes do catálogo de toners, tintas, **drum de imagem**, papel A4, etiquetas e
    ribbons com estoque mínimo — cadastro e edição em **modal**, sem sair da lista. A aba
    **Movimentações** é somente leitura: concentra o histórico de entradas e saídas (com
    impressora e responsável), sem repetir o estoque, e abre com resumos de movimentações,
    entradas, saídas e insumos movimentados. A única ação disponível é **Desfazer**, que cria o
    lançamento inverso e preserva os registros. O registro de novas entradas e saídas é feito na
    **Lista de insumos**, pela ação **Movimentar** de cada item, que recalcula o saldo pelo livro
    de movimentações. Em vez de excluir, uma movimentação pode ser **desfeita**:
    o sistema cria o lançamento inverso, marca o original como desfeito, mantém os dois no
    histórico e registra a ação no log. Os relatórios mostram consumo por insumo, categoria,
    impressora e mês, com alertas de reposição e exportação em CSV.
  - **Setores**: cadastro em **modal**, com nome e observações, usado no dropdown de setor do
    usuário e no preenchimento automático do setor dos chamados. Setores usados por usuários
    ou chamados não podem ser excluídos.
- **Relatórios** (administradores): **Administração → Relatórios** centraliza todos os
  relatórios do sistema, cada um com sua página e exportação individual em CSV.
  - **Chamados**: período de 7, 30, 90 dias, 12 meses ou todo o histórico, com totais,
    cumprimento de SLA, tempo médio de primeira resposta e de resolução e quebras por status,
    prioridade, categoria, fila, canal, setor, solicitante e equipamento.
  - **Equipamentos**: inventário completo de computadores, smartphones, impressoras e
    demais itens, com totais por categoria, situação, tipo e setor e exportação em CSV.
  - **Insumos de impressão**: entradas, saídas, saldo por insumo, consumo por impressora,
    movimento mensal e alertas de reposição no mesmo período. O aviso de itens abaixo do
    mínimo usa o mesmo padrão visual dos alertas de chamados, com destaque vermelho e acesso
    direto à lista filtrada.
- **Filtros, busca e colunas padronizados**: todas as listas principais usam a mesma barra de
  busca com filtros em modal, botão de limpar e editor de colunas que permite arrastar,
  reordenar e ocultar (deixando a coluna esmaecida no editor).
- **Banco de dados e backup** (administradores): **Administração → Banco de dados** exporta
  um JSON com o banco SQLite inteiro — incluindo o histórico de `activity_logs` — e todos os
  uploads (fotos, prints e vídeos) em base64. A importação valida o arquivo, confere a
  presença do log e só então substitui o banco e os arquivos atuais.
- **Acesso**: administradores gerenciam filas, usuários, formulário, equipamentos, setores e
  insumos de impressão;
  técnicos
  atuam em todos os chamados; solicitantes veem apenas os próprios chamados e não acessam
  notas internas. Toda exclusão passa por **confirmação em modal** antes de ser aplicada. O
  **administrador primário** (a conta que acompanha o sistema) tem nome,
  usuário de acesso e papel fixos, e administradores ficam sempre sem fila.
- **Navegação**: as cascatas do menu (**Administração** e **Equipamentos**) começam fechadas e
  só abrem com o clique do usuário. Os botões **Voltar** e **Cancelar** retornam à página anterior do histórico
  (com rota de fallback quando não há histórico) e as ações principais são identificadas por
  cor: indigo para a ação principal, indigo claro para secundárias, verde para confirmações e
  relatórios e vermelho para ações destrutivas. As faixas de alerta podem ser dispensadas e
  voltam no próximo login (a dispensa vale só para a sessão aberta); como o servidor já entrega
  a página sem a faixa dispensada, ela não pisca ao abrir a lista. Na visualização de não
  visualizados a faixa é informativa (indigo), não vermelha. O menu lateral é totalmente quadrado e tem
  **rolagem própria** no desktop: quando as cascatas abertas passam da altura da tela, só a
  navegação rola, mantendo o perfil e o botão **Sair** visíveis no rodapé. As faixas de alerta,
  a barra de pesquisa e o seletor de exibição têm cantos arredondados.

## Estrutura

```
app/
  login/                login
  (app)/                área autenticada (layout com menu lateral)
    page.tsx            painel
    chamados/           lista, abertura e detalhe
    filas/              filas e SLA (admin)
    usuarios/           usuários (admin)
    admin/equipamentos/ painel de equipamentos (admin)
    admin/equipamentos/lista/ lista completa de equipamentos (admin)
    admin/equipamentos/computadores/ notebooks e desktops (admin)
    admin/equipamentos/smartphones/ smartphones e tablets (admin)
    admin/equipamentos/impressoras/ parque de impressoras e resumo (admin)
    admin/equipamentos/outros/ demais equipamentos (admin)
    admin/impressao/    painel de insumos de impressão (admin)
    admin/impressao/lista/ lista de insumos de impressão (admin)
    admin/logs/         log geral do sistema (admin)
    admin/backup/       exportação e restauração do banco (admin)
    api/                notificações e backup (route handlers)
    relatorios/         central de relatórios (admin)
    relatorios/chamados/ relatório de chamados e CSV (admin)
    relatorios/equipamentos/ relatório de equipamentos e CSV (admin)
    relatorios/insumos/ relatório de insumos e CSV (admin)
    admin/setores/      cadastro de setores (admin)
    perfil/             dados e senha
components/             UI, ícones, tabela de chamados, menu
lib/
  db.ts                 conexão SQLite, schema e base inicial
  auth.ts               sessões e permissões
  queries.ts            consultas e indicadores
  activity.ts           log geral e filtros
  actions.ts            server actions (escrita)
  dashboard.ts          catálogo e layout dos quadros do painel
  sla.ts                regras de prazo
  types.ts              tipos e rótulos
```

## Banco de dados

O banco é um arquivo SQLite (`data/helpdesk.db`) gerenciado por `lib/db.ts`, com:

- **Migrações versionadas**: a versão fica em `PRAGMA user_version` e cada passo é aplicado
  uma única vez dentro de uma transação; no fim, `PRAGMA foreign_key_check` valida a
  integridade. Bases antigas têm as tabelas reconstruídas (criar nova → copiar → renomear) com
  normalização prévia dos dados, em vez de `ALTER TABLE` incremental.
- **Integridade declarada no schema**: `CHECK` para status, papéis, tipos de equipamento,
  tipos/largura de campo, flags `0/1` e tamanhos mínimos; `NOT NULL` e `UNIQUE` onde cabe.
- **Chaves estrangeiras com política explícita**: `RESTRICT` para quem não pode desaparecer
  (solicitante de um chamado, autor de mensagem), `SET NULL` para
  referências opcionais (responsável, fila, categoria, equipamento, setor) e `CASCADE` apenas para
  dados dependentes (mensagens, eventos, respostas de campos, sessões, layout do painel).
- **Prioridade e canal como códigos naturais**: `tickets.priority`/`channel` guardam o slug do
  cadastro, e a FK composta `(priority_kind, priority)` → `form_options(kind, slug)` garante no
  banco que só exista item cadastrado — sem `id` artificial que exija `JOIN` em toda listagem.
- **Categorias de equipamento**: `equipment.category` (computador, smartphone, impressora ou
  outro) separa os cadastros, com `sector_id` e os campos técnicos de cada categoria
  (processador, RAM, armazenamento, telefone, IMEI, entre outros). Impressoras usam a mesma
  tabela, com `printer_kind` (toner, tinta ou térmica) e status livre/em uso/manutenção/
  descartado — por isso a lista unificada e os vínculos de chamado enxergam todas as
  impressoras.
- **Formulários por escopo**: `form_fields.scope` separa os campos de chamado, equipamento,
  impressora e insumo (único por escopo). As respostas personalizadas ficam em
  `ticket_field_values`, `equipment_field_values`, `printer_field_values` e
  `supply_field_values`.
- **Log geral**: `activity_logs` guarda tipo, ação, autor, usuário afetado, chamado,
  equipamento, fila, prioridade, resumo e detalhe, com índices para os filtros da tela.
  Os registros são independentes das tabelas de origem para preservar o histórico.
- **Imagens e anexos**: `users.photo_path`, `equipment.photo_path` e
  `print_supplies.photo_path` guardam o caminho no armazenamento local `data/uploads`;
  `ticket_attachments` guarda os arquivos enviados na abertura do chamado. O acesso aos
  arquivos passa pela rota autenticada `/uploads/[name]`.
- **Preferências do painel**: `users.dashboard_mode` guarda `resumo`, `dashboard` ou `ambos`;
  `dashboard_widgets` guarda a ordem e a visibilidade dos quadros, resumos e faixas de alerta
  por usuário e por escopo (`principal`, `chamados`, `equipamentos` ou `insumos`); as chaves
  `summary*` identificam os cartões de resumo, as chaves `unread-tickets`, `equipment-attention`
  e `low-stock` identificam as faixas, e cada grupo fica independente dos demais. Os quadros
  do painel usam altura uniforme no desktop e rolam internamente quando o conteúdo é maior. O status `cancelado`
  faz parte do CHECK de `tickets.status` desde a versão 10 do schema; a separação por escopo
  chegou na versão 13 e a situação `defeito` de equipamentos na versão 14.
- **Leitura de chamados**: `ticket_views` registra `user_id`, `ticket_id` e `viewed_at`, com
  chave primária composta. A leitura individual alimenta o filtro de não visualizados desde a
  versão 11 do schema e gera um evento “Leitura de chamado” em `activity_logs` na primeira
  abertura feita por técnico ou administrador.
- **Estoque de impressão por movimentações**: `print_supplies` (catálogo com unidade e
  estoque mínimo) e `print_supply_movements` (entradas e saídas, com impressora e autor).
  `printer_id` referencia `equipment(id)`, então consumir um insumo usa a mesma impressora do
  inventário. O saldo não é uma coluna editável: é a soma das entradas menos as saídas, então
  o histórico sempre explica o número exibido. Desde a versão 12 do schema, o desfazimento usa
  `reversed_at`/`reversed_by_id` na linha original e `reversal_of_id` no lançamento inverso.
- **Colunas derivadas evitadas**: o layout do painel fica em `dashboard_widgets`
  (`user_id`, `scope`, `widget_key`, `position`, `visible`) e as opções de listas em
  `form_field_options` (`field_id`, `position`, `value`), em vez de JSON/texto multilinha.
- **Índices para as consultas reais**: FKs (`assignee`, `category`, `equipment`, `sector`,
  autores), listagens (`status, updated_at`), histórico (`ticket_id, created_at`), relatórios
  por valor de campo (`field_id, value`), expiração de sessão e `asset_tag` único quando
  preenchido (índice parcial).

Campos de negócio fixos seguem em colunas de `tickets` (`subject`, `description`, `priority`,
`channel`, `category_id`, `team_id`, `sector_id`, `equipment_id`). Os personalizáveis usam
`form_fields` (definição) e `ticket_field_values` (respostas, PK `ticket_id` + `field_id`).
Esse modelo EAV evita migração a cada campo novo; em troca, relatórios sobre um campo
personalizado exigem `JOIN` com as duas tabelas e pivot por campo. Promover um campo a coluna
real é uma migração em `lib/db.ts`.

## Próximos passos sugeridos

- Notificações por e-mail na abertura e nas respostas
- Paginação e filtros salvos por usuário
- Galeria de anexos com exclusão e download em lote
- Base de conhecimento, anexos e relatórios por setor
- Deploy em produção com Postgres/D1 e autenticação corporativa (SSO)
