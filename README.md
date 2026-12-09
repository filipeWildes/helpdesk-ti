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

Acesse http://localhost:3000. Na primeira execução o banco `data/helpdesk.db` é criado vazio,
com o schema, as opções de formulário e apenas o administrador primário — sem chamados,
equipamentos, insumos, usuários de exemplo ou imagens. Uma base já existente nunca é
sobrescrita.

Para gerar uma base com dados de demonstração (ambiente de testes):

```bash
node --experimental-strip-types scripts/seed-demo.ts
```

O acesso é feito por **usuário e senha** (o e-mail fica apenas como dado de contato).

Primeiro acesso:

| Papel                | Usuário   | Senha      |
| -------------------- | --------- | ---------- |
| Administrador        | `admin`   | admin123   |

A conta `admin` é a única criada na primeira execução; os demais usuários, setores, filiais e
cadastros são preenchidos pela própria interface. Se você gerar a base de demonstração com
`scripts/seed-demo.ts`, os usuários de exemplo usam `Helpdesk@2026`. Troque as senhas em
**Meu perfil** depois do primeiro login.

Para começar do zero (sem usuários, chamados ou cadastros), pare o servidor e apague o
arquivo `data/helpdesk.db` (ou a pasta `data/`); o próximo start recria a base vazia.

## Dependências e segurança

O sistema roda apenas com as dependências de execução (Next.js, React, Tailwind e TypeScript).
O toolchain de publicação no Cloudflare (`@opennextjs/cloudflare` e `wrangler`) não é necessário
para usar o HelpDesk e foi retirado das dependências: ele trazia dependências transitivas com
avisos de segurança sem correção disponível. Com isso, `npm install` instala 56 pacotes e
`npm audit` termina sem vulnerabilidades. Para publicar no Cloudflare no futuro, instale o
toolchain separadamente com `npm i -D @opennextjs/cloudflare wrangler`.

## Triagem com IA (opcional)

Sem chave, o HelpDesk usa apenas as regras locais — nada é enviado a serviços externos. A chave
do provedor pode ser salva em **Administração → Configurações → I.A.** (fica no banco local do
servidor e nunca é enviada ao navegador) ou definida em variáveis de ambiente, que exigem
reiniciar a aplicação. A chave em uso é sempre uma linha da **lista de chaves**, com edição e
exclusão como as demais; quando ela vem só do ambiente, entra na lista uma única vez como
**Chave do ambiente**, já marcada **Em uso**:

```bash
AI_PROVIDER=openai            # openai | anthropic | gemini
AI_API_KEY=...                # ou OPENAI_API_KEY / ANTHROPIC_API_KEY / GEMINI_API_KEY
AI_MODEL=gpt-4o-mini          # opcional: padrão por provedor
# AI_BASE_URL=https://...     # opcional: gateways compatíveis com OpenAI
```

O mesmo cartão tem **Testar análise por IA**: a janela executa uma chamada real com um relato
de exemplo e mostra, passo a passo, a configuração, a conexão com o provedor (status HTTP e
latência), a resposta em JSON e a validação contra o cadastro, terminando com o resultado da
análise. O provedor é identificado pelo formato da chave (`sk-ant-…` Anthropic, `AIza…` ou
`AQ.…` Gemini, demais OpenAI ou gateway de `AI_BASE_URL`). No Gemini, o padrão é
`gemini-flash-lite-latest`, indicado para classificação; `AI_MODEL` escolhe outro modelo.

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
  Status: `Aberto`, `Em andamento`, `Aguardando solicitante`, `Resolvido`, `Excluído`.
- **Categorias de chamado**: Helpdesk, Hardware, Rede e Internet, E-mail, Microsoft 365,
  DBS Core, Impressoras, Telefonia, CFTV, Backup e Recuperação, Acessos e Permissões,
  Solicitação de Equipamentos, Solicitação de Software, Solicitação de Insumos e Outros.
- **Listagem de chamados**: a busca fica sempre visível e os demais filtros (status,
  prioridade, fila, responsável e, para administradores, setor e equipamento) abrem em um
  **modal de filtros**, com botão de limpar. O editor **Colunas** reordena e oculta pelo painel,
  esmaecendo as colunas ocultas em vez de usar checkboxes. A largura de cada coluna muda
  arrastando a linha que separa os títulos das colunas, como na lista de setores. Ordem,
  ocultação e largura ficam salvas para o usuário — as larguras são gravadas por resolução, então
  notebook e celular mantêm ajustes próprios e cada aparelho reaplica o seu. O solicitante não vê a coluna Solicitante
  (a lista traz só os próprios chamados) nem SLA, mas pode excluir o próprio chamado em
  **Ações do chamado**, com confirmação.
  A miniatura do primeiro print anexado aparece em cada chamado; sem imagem, aparece um X.
  A coluna **Data/hora** mostra a criação de cada chamado e a fila vai do mais antigo para o
  mais novo. Para o **solicitante**, três botões acima da busca resumem a lista, nesta ordem:
  **Ativos** (aberto, em andamento e aguardando solicitante), **Encerrados** (resolvido,
  excluído e cancelado) e **Todos**. A lista abre por padrão em **Ativos**. O filtro **Filial**
  (com **Todas as filiais**) fica dentro de Filtros e é exclusivo do **administrador**: o
  técnico já vê apenas as filiais pelas quais responde e o solicitante apenas os próprios
  chamados. O recorte **Não lidos** continua no menu lateral e no filtro **Leitura**, exclusivo da equipe,
  com contador; o recorte **Em andamento / Aguardando resposta** também mostra no menu lateral a
  quantidade de chamados em andamento ou aguardando (para o solicitante, só os próprios).
  Abrir o chamado marca a leitura apenas para o técnico/administrador e registra no log quem fez
  a leitura; solicitantes não alteram esse status. O filtro de status também aceita **Todos**,
  **Ativos** e **Encerrados**, além dos status reais.
- **Painel de chamados**: o item **Chamados** na cascata da lateral abre o painel, com o mesmo
  seletor **Resumo / Dashboard / Os dois** do painel inicial. O resumo destaca os não
  visualizados e os chamados novos; o dashboard reúne os quadros de status, prioridade, SLA,
  categoria, fila, setor, canal, solicitante e equipamento. A lista fica em **Chamados → Lista
  de Chamados**, com os recortes **Não lidos** (único item da lateral que exibe o contador de
  chamados não lidos), **Em andamento / Aguardando resposta**, **Resolvidos** e **Cancelados**; **Rascunhos** e **Lixeira** ficam no mesmo nível. O painel
  tem layout próprio de quadros, independente do painel inicial e traz o botão **Novo chamado**
  no canto direito do cabeçalho para todos os perfis; nos recortes **Não lidos**, **Em
  andamento**, **Resolvidos** e **Cancelados** o administrador e o técnico não veem o botão. **Gerar
  relatórios** fica restrito à equipe de TI. No painel inicial o **Novo chamado** aparece apenas
  para o solicitante.
- **Painel de equipamentos**: **Equipamentos** abre o painel com resumo (total, computadores,
  smartphones, impressoras e outros) e dashboard de situação, categoria, setor e tipo. A
  situação **Com defeito** identifica itens aguardando diagnóstico ou conserto, separada de
  **Em manutenção**. O inventário fica nas abas de categoria logo abaixo de **Equipamentos**
  na lateral: **Computadores**, **Smartphones**, **Impressoras** e **Outros**.
- **Painel de insumos**: **Insumos de impressão** abre o painel com resumo de cadastros,
  itens abaixo do mínimo, saídas em 30 dias e saldo, além do dashboard de categoria,
  impressora, movimentações por mês, saldo por insumo e estoque. A listagem completa fica no
  botão **Lista de insumos**, logo abaixo de **Insumos de impressão** na lateral, em
  `/admin/impressao/lista`.
- **Quadro de avisos**: o painel principal concentra todos os alertas do sistema em um único
  quadro no topo do painel — chamados não visualizados, equipamentos em manutenção ou com
  defeito, insumos abaixo do mínimo e novas mensagens nos chamados (estas em roxo). Manutenção e
  defeito aparecem em um único aviso, com a soma do quadro **Manutenção / defeito** e a contagem
  de cada situação. Cada aviso traz a descrição, um atalho para a lista correspondente e um
  botão para dispensá-lo; a dispensa fica salva no navegador (sessão atual) e o aviso volta
  quando a condição muda. As demais telas (chamados, equipamentos, insumos, perfil e abertura de
  chamado) não exibem mais faixas de alerta.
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
- **Lixeira**: cada usuário tem a própria caixa em `/chamados/excluidos`, com o item **Lixeira**
  logo abaixo de **Rascunhos** no menu — solicitante, técnico e administrador enxergam apenas o que
  eles mesmos excluíram, e o administrador vê a de todos, com a coluna **Usuário** indicando
  quem excluiu. O registro fica fechado, com
  mensagens, anexos e histórico preservados. O administrador pode **Restaurar** (o chamado volta
  a ficar ativo para o solicitante e para a equipe) ou **Excluir definitivamente**, com confirmação em
  modal, apagando o registro, os anexos e os arquivos; as duas ações entram no log geral.
- **Alertas de chamados novos**: administradores recebem um aviso na tela para qualquer
  chamado aberto; técnicos recebem apenas para chamados atribuídos a eles. O painel consulta
  o feed autenticado quando o servidor envia o comando único de atualização e mostra o aviso no canto da tela em azul (indigo),
  seguindo o padrão global de alertas, com a prioridade indicada no texto e opção de dispensar o aviso.
- **Novas mensagens**: quando chega mensagem nova no chamado, o aviso aparece no **Quadro de
  avisos** do painel principal, em roxo, com o trecho da mensagem e atalho para o chamado — para
  os técnicos, nos chamados atribuídos a eles; o administrador recebe também as respostas do
  solicitante em qualquer chamado, mesmo os atribuídos a outro técnico, além dos ainda sem
  responsável. O quadro se atualiza quando o servidor envia o comando único de atualização, sem
  F5; abrir o chamado dispensa o aviso daquele chamado.
- **Triagem automática**: o título e o enquadramento do chamado saem do relato. As regras
  locais de palavras-chave (categoria, termo de urgência, fila e equipamento citado) funcionam
  sem configuração e sem enviar nada para fora. Com uma chave de IA configurada no servidor,
  um modelo (OpenAI, Anthropic Claude ou Google Gemini) refina a mesma classificação e
  devolve um JSON validado contra o cadastro de categorias, prioridades, filas e equipamentos;
  o cadastro de equipamentos vai com o nome do responsável de cada um e o chamado com o nome do
  solicitante, então “meu notebook” ou “o computador da Ana” também preenchem o equipamento — só
  quando há um único equipamento compatível. Se a chamada falhar, a abertura segue com as regras locais. O administrador **liga ou
  desliga a análise por IA** em **Administração → Configurações → I.A.**, sem reiniciar o sistema;
  desligada, a triagem usa apenas as regras locais. A classificação aplicada fica registrada
  no histórico do chamado e administrador ou técnico pode revisar tudo em **Editar propriedades**.
- **Finalização do chamado**: o quadro **Finalizar chamado** fica em **Ações do chamado**,
  abaixo de **Andamento**, com confirmação em modal. O administrador vê **Excluir** (vermelho),
  **Cancelado** (secundário) e **Resolvido** (verde); o **técnico** vê apenas **Cancelado** e
  **Resolvido**. O **Excluir** tira o chamado das listas e o leva para a **Lixeira**, de onde pode
  ser restaurado. O status `Cancelado` fica disponível nos filtros e no histórico. O **solicitante**
  cancela o próprio chamado ativo pelo botão **Cancelar chamado** — o botão de excluir o próprio
  chamado foi removido.
- **Setores**: cada setor do cadastro pode ser vinculado a uma **filial** (opcional), exibida na
  lista e considerada na busca. Cada usuário pertence a um setor do cadastro e o chamado herda esse setor
  automaticamente na abertura; a equipe de TI pode trocar o setor do chamado nas
  propriedades (fica registrado no histórico). O solicitante vê o setor apenas como
  informação, sem poder alterá-lo.
- **Atendimento e permissões**: o solicitante pode ajustar título e descrição do próprio
  chamado enquanto ele estiver ativo, além de escrever mensagens. O técnico **assume** o
  chamado (com confirmação em modal) e só depois pode alterar as propriedades; antes disso, só
  acompanha detalhes e andamento.
  Somente o administrador delega o atendimento, pela edição de propriedades ou deixando o
  chamado sem responsável, e também troca o **solicitante**: o campo tem busca por nome ou
  login dos usuários ativos. As mudanças ficam registradas no histórico. Na lateral do chamado,
  **Assumir, Editar propriedades, Detalhes e Andamento** abrem em modal, nessa ordem; o
  encerramento fica em três botões coloridos — **Resolvido** (verde), **Cancelado** (âmbar) e
  **Excluir** (vermelho) —, cada um com confirmação.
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
  pela lista ou por um endereço sem `?novo=1`, e o botão **Editar chamado** passa a ficar em
  **Ações do chamado**, acima de **Detalhes**.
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
- **Painel 2**: logo abaixo de **Painel**, um criador de dashboard por usuário. O botão
  **Novo quadro** pede o título, o **tipo de quadro** (indicador, medidor, faixa de progresso,
  ranking, gráfico de barras, linha, área e tabela), a **informação** que ele mostra, a
  **posição** e a **largura** (1 coluna, 2 colunas ou total). A faixa de progresso aceita uma
  meta. Cada quadro pode ser editado, excluído e movido pelas setas, e fica salvo por usuário
  em `dashboard_blocks`. O catálogo na própria página lista os tipos e as 52 informações
  disponíveis, agrupadas em **Chamados**, **Equipamentos**, **Insumos** e **Atividades**;
  solicitante vê apenas chamados, técnico vê também equipamentos e insumos, e as atividades do
  log geral ficam com o administrador.
- **Formulários fixos**: os campos de chamados, equipamentos, impressoras e insumos são
  definidos pelo sistema, sem construtor de campos ou opções de personalização. Nos cadastros
  de computador, smartphone/tablet e outros, os campos são agrupados em **dados do item**
  (identificação, patrimônio e características físicas) e **responsável e setor**, com
  **Observações** sempre no fim. Todos os itens do inventário, inclusive impressoras, têm
  **Patrimônio**; insumos não têm esse campo.
- **Usuários**: cadastro e edição em **modal**, com a seção **Redefinir senha** dentro do próprio modal de edição (e também pelo ícone da linha) — a nova senha
  digitada duas vezes, com nome, usuário de acesso, e-mail, setor (dropdown com os
  setores cadastrados), papel e fila principal. No cadastro novo, os padrões são **Solicitante**,
  **Sem setor** e **Sem fila**. Administradores podem editar os dados, redefinir a senha, desativar/reativar
  e excluir usuários — a exclusão é bloqueada quando a pessoa já possui chamados ou
  interações (nesses casos, desative o acesso) e quando é o último administrador ativo.
- **Administração** (menu com submenus): o **administrador** vê todas as opções; o **técnico** vê apenas **Usuários**, **Setores** e **Relatórios**, com os dados das filiais pelas quais responde.
  - **Cadastros** (cascata): reúne os cadastros básicos do sistema.
    - **Filas e SLA** (administradores): prazos-base de primeira resposta e solução por fila,
      com criação e edição em **modal**.
    - **Usuários**: cadastro e edição em **modal**, redefinição de senha, ativar/desativar e
      excluir. O **técnico** vê apenas as pessoas das filiais dele (nunca administradores) e
      cria/edita já na própria filial, sem poder atribuir o papel **Administrador**.
    - **Setores**: cadastro em **modal**, com nome, filial e observações, usado no dropdown de
      setor do usuário e no preenchimento automático do setor dos chamados. Setores usados por
      usuários ou chamados não podem ser excluídos. O **técnico** só cria, vê e altera setores
      das filiais dele.
    - **Cidades e filiais** (administradores): cidades e filiais com o técnico responsável, usadas nos chamados e
      nos cadastros de usuários e equipamentos. As duas listas têm colunas ajustáveis: arraste a
      linha que separa os títulos para mudar a largura, com a medida salva por usuário e por resolução
      do dispositivo.
  - **Configurações** (cascata, administradores): o rótulo só abre e fecha a cascata. Reúne **I.A.** (análise de
    chamados, chave da API e teste de conexão) e **Banco de dados** (exportação e importação).
  - **Log geral** (administradores): histórico de todas as movimentações do sistema, com filtros por tipo, ação,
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
    os mesmos registros vistos em **Impressoras**, com filtros por situação e tecnologia, sem
    misturar insumos e sem quadros de resumo (o resumo do parque fica no painel de insumos). Os equipamentos ficam disponíveis
    para vincular aos chamados (o solicitante vê os equipamentos dele e os sem responsável).
  - **Insumos** é item de primeiro nível, logo abaixo de **Equipamentos**, com **Informática**
    e **Impressão** (cada uma recolhe **Lista de insumos** e **Movimentações**). **Equipamentos →
    Impressoras**: a página de
    impressoras mostra o parque A4 (toner ou tinta) e térmicas (etiqueta e ribbon); a de
    insumos exibe o resumo do estoque, quadros de consumo por categoria/impressora e saldo por
    insumo antes do catálogo de toners, tintas, **drum de imagem**, papel A4, etiquetas e
    ribbons com estoque mínimo — cadastro e edição em **modal**, sem sair da lista. A aba
    **Movimentações** concentra o histórico de entradas e saídas (com
    impressora e responsável), sem repetir o estoque e sem quadros de resumo. O botão
    **Nova movimentação** registra uma entrada ou saída pelo próprio histórico, escolhendo o
    insumo no formulário. A outra ação é **Desfazer**, que cria o
    lançamento inverso e preserva os registros. O registro de novas entradas e saídas é feito na
    **Lista de insumos**, pela ação **Movimentar** de cada item, que recalcula o saldo pelo livro
    de movimentações. Nos insumos de informática, a movimentação também informa o **setor**, o
    **usuário** e o **equipamento** de destino do item. Em vez de excluir, uma movimentação pode ser **desfeita**:
    o sistema cria o lançamento inverso, marca o original como desfeito, mantém os dois no
    histórico e registra a ação no log. Os relatórios mostram consumo por insumo, categoria,
    impressora e mês, com alertas de reposição e exportação em CSV.
- **Relatórios** (equipe de TI): **Relatórios** fica no fim de **Administração**, abaixo de
  **Log geral**, e centraliza todos os relatórios do sistema em uma **lista**, cada item com
  **Abrir relatório** e **Baixar CSV**. O administrador vê tudo; o
  **técnico** vê apenas os dados das filiais pelas quais responde, tanto na tela quanto no CSV.
  - **Chamados**: período de 7, 30, 90 dias, 12 meses ou todo o histórico, com totais,
    cumprimento de SLA, tempo médio de primeira resposta e de resolução e quebras por status,
    prioridade, categoria, fila, canal, setor, solicitante e equipamento.
  - **Equipamentos**: inventário completo de computadores, smartphones, impressoras e
    demais itens, com totais por categoria, situação, tipo e setor e exportação em CSV.
  - **Insumos de impressão**: entradas, saídas, saldo por insumo, consumo por impressora,
    movimento mensal e alertas de reposição no mesmo período. O aviso de itens abaixo do
    mínimo usa o mesmo padrão visual dos alertas de chamados, com destaque azul (indigo) e acesso
    direto à lista filtrada.
- **Filtros, busca e colunas padronizados**: todas as listas principais usam a mesma barra de
  busca com filtros em modal, botão de limpar e editor de colunas que permite arrastar,
  reordenar e ocultar (deixando a coluna esmaecida no editor). O tamanho das colunas muda
  arrastando a linha que separa os títulos do cabeçalho, em todas as listas. A configuração
  — ordem, colunas ocultas e larguras — fica salva no banco para cada usuário; as larguras
  guardam uma medida por resolução de tela.
- **Banco de dados e backup** (administradores): **Administração → Configurações → Banco de dados** exporta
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
- **Navegação**: as cascatas do menu (**Administração**, com as aninhadas **Cadastros** e
  **Configurações**, e **Equipamentos**) começam fechadas e só abrem com o clique do usuário. Os botões **Voltar** e **Cancelar** retornam à página anterior do histórico
  (com rota de fallback quando não há histórico) e as ações principais são identificadas por
  cor: indigo para a ação principal, indigo claro para secundárias, verde para confirmações e
  relatórios e vermelho para ações destrutivas. Os avisos do **Quadro de avisos** podem ser
  dispensados e voltam no próximo login (a dispensa vale só para a sessão aberta); como o
  servidor já entrega a página sem o aviso dispensado, ele não pisca ao abrir o painel. O quadro
  usa as cores de cada tipo de aviso — índigo para chamados não visualizados, âmbar para
  equipamentos e insumos, violeta para nova mensagem. O menu lateral é totalmente quadrado e tem
  **rolagem própria** no desktop: quando as cascatas abertas passam da altura da tela, só a
  navegação rola, mantendo o perfil e o botão **Sair** visíveis no rodapé. O quadro de avisos,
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
    admin/equipamentos/computadores/ notebooks e desktops (admin)
    admin/equipamentos/smartphones/ smartphones e tablets (admin)
    admin/equipamentos/impressoras/ parque de impressoras (admin)
    admin/equipamentos/outros/ demais equipamentos (admin)
    admin/impressao/    painel de insumos de impressão (admin)
    admin/impressao/lista/ lista de insumos de impressão (admin)
    admin/logs/         log geral do sistema (admin)
    admin/backup/       exportação e restauração do banco (admin)
    api/                notificações e backup (route handlers)
    relatorios/         central de relatórios (equipe de TI)
    relatorios/chamados/ relatório de chamados e CSV (equipe de TI, com recorte por filial)
    relatorios/equipamentos/ relatório de equipamentos e CSV (equipe de TI, com recorte por filial)
    relatorios/insumos/ relatório de insumos e CSV (equipe de TI, com recorte por filial)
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
  dashboard-blocks.ts   catálogo do Painel 2 (tipos e informações)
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
  Toda ação que cria, altera ou apaga dados entra no log — chamados e rascunhos, cadastros,
  campos do formulário, chaves de IA, teste de IA, backup e sessões. Só as preferências
  pessoais de visualização (quadros, colunas, larguras e modo do painel) ficam de fora.
- **Imagens e anexos**: `users.photo_path`, `equipment.photo_path` e
  `print_supplies.photo_path` guardam o caminho no armazenamento local `data/uploads`;
  `ticket_attachments` guarda os arquivos enviados na abertura do chamado. O acesso aos
  arquivos passa pela rota autenticada `/uploads/[name]`.
- **Preferências do painel**: `users.dashboard_mode` guarda `resumo`, `dashboard` ou `ambos`;
  `dashboard_widgets` guarda a ordem e a visibilidade dos quadros e resumos por usuário e por
  escopo (`principal`, `chamados`, `equipamentos` ou `insumos`); as chaves `summary*` identificam
  os cartões de resumo e cada grupo fica independente dos demais. Os avisos saíram da
  personalização: os alertas ativos aparecem sempre no **Quadro de avisos** do painel principal. Os quadros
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
- **Módulo E-mail**: `email_types` (modelo de assunto/corpo por tipo, cadastrável pela tela),
  `email_recipients` (destinatários de cada modelo, com `kind` Para/Cc), `email_messages`
  (rascunho/enviado/excluído, com `needed_by`/`needed_date` do prazo) e as tabelas filhas
  `email_message_recipients`, `email_message_items` e `email_message_attachments`, que guardam a
  cópia dos destinatários, dos itens e dos anexos no momento da geração. As áreas de insumo da
  requisição vêm de `supply_areas`, referenciada por `print_supplies.area`. O envio usa o
  Microsoft Graph (credenciais de cliente, com `ccRecipients` e anexos em base64) a partir do
  e-mail do cadastro do administrador que envia, e aceita `AZURE_TENANT_ID`, `AZURE_CLIENT_ID`,
  `AZURE_CLIENT_SECRET` e `EMAIL_SENDER`, com precedência para o que for salvo na tela. O
  administrador primário envia pelo e-mail remetente configurado (campo que só ele altera); os
  demais administradores enviam pelo e-mail do próprio cadastro, com o endereço da tela como
  reserva quando o cadastro não tem e-mail. A
  assinatura do modelo é preservada pela IA e a migração v40 acrescenta `Necessidade: {{prazo}}`
  aos modelos antigos. A requisição aceita itens de categorias diferentes: a área é gravada
  quando todos são da mesma categoria e o rótulo combinado entra no assunto e no corpo. A
  lista de insumos tem o botão **Requisição de compra**, que habilita a seleção das linhas e
  abre o modal de compra com os itens fixos (só a quantidade, o prazo e os anexos mudam). O
  corpo do modelo é enviado inteiro à IA, já com as variáveis e a tabela de itens resolvidas:
  pedidos escritos no próprio texto (ex.: “Justificativa: explique em duas frases com base nos
  insumos”) orientam a redação e não aparecem no e-mail enviado. A lista da requisição mostra o
  saldo e a **quantidade mínima** de cada insumo e tem busca no topo do quadro, por nome, modelo,
  categoria ou área, para requisitar qualquer item do inventário. O editor do corpo usa **TipTap** (ProseMirror): com o cursor
  dentro de uma tabela, a barra **Tabela** insere e exclui linhas e colunas, alterna o cabeçalho
  e mescla células, e a largura de cada coluna muda **arrastando a divisória** entre os títulos.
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
