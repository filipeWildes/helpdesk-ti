# HelpDesk TI — Documentação do Sistema

**Versão do sistema:** 0.1.0  
**Versão do schema:** 38  
**Documento gerado em:** 17/11/2026  
**Base:** código-fonte atual, banco `data/helpdesk.db` e histórico de evolução do projeto.

---

## Sumário

1. [Objetivo](#1-objetivo)
2. [Visão geral](#2-visão-geral)
3. [Perfis e permissões](#3-perfis-e-permissões)
4. [Mapa de navegação e rotas](#4-mapa-de-navegação-e-rotas)
5. [Funcionalidades por módulo](#5-funcionalidades-por-módulo)
6. [Regras de negócio](#6-regras-de-negócio)
7. [Banco de dados](#7-banco-de-dados)
8. [Catálogo técnico de funções](#8-catálogo-técnico-de-funções)
9. [Componentes e padrões de interface](#9-componentes-e-padrões-de-interface)
10. [Atualizações realizadas](#10-atualizações-realizadas)
11. [Validação e estado atual](#11-validação-e-estado-atual)
12. [Limitações e próximos passos](#12-limitações-e-próximos-passos)

---

## 1. Objetivo

O **HelpDesk TI** é um sistema web de gestão de suporte técnico para centralizar:

- Abertura, triagem, atendimento e encerramento de chamados.
- Controle de filas, prioridades, prazos e SLA.
- Comunicação entre solicitantes e equipe de TI.
- Inventário de computadores, smartphones, impressoras e outros equipamentos.
- Controle de estoque de insumos de impressão por movimentações.
- Gestão de usuários, setores, permissões e histórico de auditoria.
- Relatórios operacionais em Excel (com a logo e as cores da empresa) e exportação em CSV.
- Backup e restauração completa do banco e dos arquivos enviados.

O sistema foi construído para funcionar localmente, sem dependência de banco externo, serviço de autenticação ou API de terceiros.

---

## 2. Visão geral

### 2.1 Stack

| Camada | Tecnologia |
|---|---|
| Framework | Next.js 16.4.5, App Router |
| Interface | React 19, Tailwind CSS 4 |
| Linguagem | TypeScript |
| Banco | SQLite via `node:sqlite` |
| Sessão | Cookie `httpOnly` `hd_session`, validade de 7 dias |
| Senhas | Hash `scrypt` com salt |
| Uploads | Sistema de arquivos local em `data/uploads` |
| Relatórios | Excel (XLSX) e CSV gerados no servidor |
| Backup | JSON com banco SQLite, uploads em base64 e histórico |

### 2.2 Estrutura de pastas

```
app/
  login/                  autenticação
  (app)/                  área autenticada com layout e menu lateral
    page.tsx              painel principal
    chamados/             lista, abertura, painel e detalhe
    filas/                filas e SLA
    usuarios/             gestão de usuários
    perfil/               dados, foto e senha do usuário
    admin/
      equipamentos/       painel, lista geral e listas por categoria
      impressao/          painel, lista, movimentações e relatórios
      logs/               log geral
      setores/            cadastro de setores
      backup/             exportação e restauração
    relatorios/           central e relatórios individuais
    api/                  notificações e backup
components/               UI, ícones, tabelas, modais e menu
lib/
  db.ts                   conexão, schema, migrações e seed
  auth.ts                 sessões e permissões
  queries.ts              consultas e indicadores
  actions.ts              server actions de escrita
  dashboard.ts            catálogo e resolução dos layouts
  activity.ts             log geral
  sla.ts                  cálculo de prazos
  triage.ts               sugestão de categoria/prioridade/equipamento
  backup.ts               exportação e restauração
  uploads.ts              gravação e remoção de arquivos
  timeline.ts             formatação do histórico
  ticket-columns.ts       colunas configuráveis
scripts/
  seed-demo.ts            dados de demonstração
data/
  helpdesk.db             banco SQLite
  uploads/                fotos, prints, PDFs e vídeos
```

### 2.3 Execução

```bash
npm install
npm run dev
```

Acesso: `http://localhost:3000`

Na primeira execução o banco é criado **vazio** (schema, opções de formulário e apenas o
administrador primário). Não há seed de demonstração embutido; uma base de testes pode ser
gerada com `node --experimental-strip-types scripts/seed-demo.ts`.

Primeiro administrador:

| Usuário | Senha |
|---|---|
| `admin` | `admin123` |

Os demais usuários são cadastrados pela própria interface. Na base de demonstração gerada
pelo script, os usuários de exemplo usam `Helpdesk@2026`.

---

## 3. Perfis e permissões

### 3.1 Administrador

- Acessa todos os módulos.
- Gerencia chamados, filas, usuários, setores, equipamentos, impressoras e insumos.
- Pode assumir, delegar, alterar propriedades e finalizar chamados.
- Vê SLA, relatórios, logs e backup.
- Pode criar, editar, desativar e excluir usuários, respeitando as proteções do sistema.
- É o único perfil que acessa as rotas `/admin/*` e `/relatorios/*`.

### 3.2 Agente / técnico

- Atua nos chamados de todos os solicitantes.
- Pode assumir chamados, responder, adicionar notas internas e alterar propriedades depois de assumir.
- Vê os botões de acesso rápido por **filial** na lista de chamados e o recorte **Não lidos**.
- Não acessa administração, relatórios, backup, cadastro de usuários, setores ou estoque.

### 3.3 Solicitante

- Vê apenas os próprios chamados.
- Abre chamados pelo portal e acompanha o andamento.
- Pode editar título e descrição do próprio chamado enquanto ele estiver ativo.
- Pode responder mensagens públicas.
- Não vê notas internas, SLA, coluna Solicitante nem ações administrativas.
- Não altera o status de leitura de chamados.

### 3.4 Administrador primário

- Conta principal que acompanha o sistema.
- Nome, usuário de acesso e papel são fixos.
- Não pode ser excluída nem ter o papel alterado.
- Administradores ficam sempre sem fila principal.

---

## 4. Mapa de navegação e rotas

### 4.1 Páginas

| Rota | Acesso | Tela | Principais recursos |
|---|---|---|---|
| `/login` | Público | Login | Usuário e senha, sessão em cookie |
| `/` | Autenticado | Painel principal | Resumo, dashboard, alertas, atalhos e personalização |
| `/chamados` | Autenticado | Lista de chamados | Busca, filtros, colunas, ordenação, não visualizados |
| `/chamados/novo` | Autenticado | Abertura de chamado | Formulário completo, anexos e gravação de tela |
| `/chamados/[id]` | Autenticado | Detalhe do chamado | Conversa, notas internas, propriedades, timeline e ações |
| `/filas` | Administrador | Filas e SLA | Criação, edição e prazos-base |
| `/usuarios` | Administrador | Usuários | Cadastro, edição, senha, status e exclusão |
| `/perfil` | Autenticado | Meu perfil | Foto, dados e troca de senha |
| `/admin/equipamentos` | Administrador | Painel de equipamentos | Resumo, dashboard e personalização |
| `/admin/equipamentos/computadores` | Administrador | Computadores | Notebooks e desktops |
| `/admin/equipamentos/smartphones` | Administrador | Smartphones | Celulares e tablets |
| `/admin/equipamentos/impressoras` | Administrador | Impressoras | Cadastro e filtros do parque |
| `/admin/equipamentos/outros` | Administrador | Outros equipamentos | Rede, CFTV, energia, periféricos etc. |
| `/admin/impressao` | Administrador | Painel de insumos | Resumo, dashboard e alertas |
| `/admin/impressao/lista` | Administrador | Lista de insumos | Estoque, mínimo, movimentação e edição |
| `/admin/impressao/movimentacoes` | Administrador | Movimentações | Histórico somente leitura e “Desfazer” |
| `/admin/impressao/relatorios` | Administrador | Redirecionamento legado | Encaminha para `/relatorios/insumos` |
| `/admin/impressao/relatorios/exportar` | Administrador | Redirecionamento legado | Encaminha para a exportação de insumos |
| `/admin/logs` | Administrador | Log geral | Auditoria com filtros |
| `/admin/setores` | Administrador | Setores | Cadastro e edição |
| `/admin/backup` | Administrador | Banco de dados | Exportar e restaurar backup |
| `/relatorios` | Administrador | Central de relatórios | Atalhos para os relatórios |
| `/relatorios/chamados` | Administrador | Relatório de chamados | Períodos, SLA, tempos e distribuições |
| `/relatorios/chamados/exportar` | Administrador | CSV de chamados | Exportação |
| `/relatorios/equipamentos` | Administrador | Relatório de equipamentos | Inventário por categoria, situação etc. |
| `/relatorios/equipamentos/exportar` | Administrador | CSV de equipamentos | Exportação |
| `/relatorios/insumos` | Administrador | Relatório de insumos | Consumo, saldo, movimentos e alertas |
| `/relatorios/insumos/exportar` | Administrador | CSV de insumos | Exportação |
| `/relatorios/exportar` | Administrador | Exportação consolidada | CSV conforme o tipo solicitado |
| `/uploads/[name]` | Autenticado | Arquivos | Serve fotos, prints, PDFs e vídeos |
| `/api/live` | Autenticado | Comando único de atualização | Conexão SSE aberta; o servidor avisa quando os dados mudam |
| `/api/notifications` | Autenticado | Feed de notificações | Consulta sob demanda, quando `/api/live` avisa |
| `/api/sidebar-count` | Autenticado | Contadores do menu lateral | Não lidos e em andamento/aguardando; consulta sob demanda, quando `/api/live` avisa |
| `/api/admin/backup/export` | Administrador | API de backup | Exportação JSON |
| `/api/admin/backup/import` | Administrador | API de backup | Importação JSON |

### 4.2 Navegação lateral

- **Painel**
- **Chamados** (cascata)
  - Painel de chamados
  - **Lista de Chamados** (cascata de recortes)
    - Não lidos (com contador; exclusivo da equipe técnica)
    - Em andamento / Aguardando resposta (com contador)
    - Resolvidos
    - Cancelados
  - Rascunhos
  - Excluídos (equipe técnica)
- **Filas e SLA** (admin)
- **Usuários** (admin)
- **Equipamentos** (admin, cascata)
  - Painel de equipamentos
  - Computadores
  - Smartphones
  - Impressoras
  - Outros
- **Insumos de impressão** (admin, cascata)
  - Painel de insumos
  - Lista de insumos
  - Movimentações
  - Relatórios de impressão
- **Administração** (admin, cascata)
  - **Cadastros** (cascata)
    - Filas e SLA
    - Usuários
    - Setores
    - Cidades e filiais (listas de cidades e de filiais com colunas ajustáveis)
  - **Configurações** (cascata; o rótulo só abre e fecha)
    - I.A.
    - E-mail (configurações do módulo)
    - Banco de dados
  - Log geral
  - Relatórios
- **Meu perfil**
- **Sair**

As cascatas começam fechadas e abrem com clique.

---

## 5. Funcionalidades por módulo

## 5.1 Autenticação e sessão

- Login por usuário e senha; e-mail é apenas dado de contato.
- Sessão em cookie `httpOnly`, `SameSite=Lax`, validade de 7 dias.
- Token de sessão aleatório armazenado na tabela `sessions`.
- Logout remove a sessão do banco e o cookie.
- Senhas armazenadas com `scrypt` e comparação em tempo constante.
- Rotas protegidas redirecionam para `/login` quando não há sessão.
- Permissões por papel: administrador, agente e solicitante.
- Sessões expiradas são removidas automaticamente na criação de nova sessão.

## 5.2 Chamados

### Abertura

- Abertura pelo portal, pela lista de chamados ou pela rota `/chamados/novo`.
- Formulário em modal na lista, sem sair da página.
- O mesmo formulário abre em modal no início e no painel de chamados: nesses casos o fluxo de revisão e envio devolve o usuário à tela onde ele abriu o modal (parâmetro `retorno`).
- O solicitante digita apenas o **relato** (descrição, mínimo de 10 caracteres); é o único campo obrigatório da classificação.
- O **título** é gerado a partir do relato; o campo de assunto é opcional e, em branco, usa a sugestão. A prévia do título aparece abaixo do campo enquanto se digita.
- **Enquadramento automático** de categoria, criticidade, prioridade, fila e equipamento a partir do texto:
  - título curto (até 90 caracteres), sem saudações como “bom dia” ou “prezados”;
  - categoria por termos do relato (impressora, e-mail, VPN, DBS, senha, notebook…);
  - criticidade por termos de urgência e impacto, aplicada como prioridade e fator de SLA;
  - fila sugerida pela categoria e, quando houver, pela fila vinculada à categoria;
  - equipamento citado por nome, modelo ou patrimônio (exige mais de uma coincidência ou o patrimônio exato, para não vincular item errado).
- Com a IA ativa, o cadastro enviado ao modelo inclui o **responsável de cada equipamento** (`user_name`) e o nome do solicitante: assim o relato pode citar a pessoa (“o notebook da Ana”, “meu computador”) e o equipamento é preenchido automaticamente. O modelo só escolhe quando há um único equipamento compatível; na dúvida, deixa sem equipamento.
- Categoria, prioridade, fila e equipamento abrem em **Automático pela triagem**; o ajuste manual fica em **Ajustar enquadramento manualmente (opcional)**.
- Escolher **Sem fila** mantém o chamado sem fila e sem SLA; **Sem equipamento** remove o vínculo sugerido.
- A classificação aplicada (motor, categoria, criticidade, prioridade, fila e equipamento) é gravada no evento de abertura do chamado.
- Descrição no fim do formulário; não existe campo separado de mensagem inicial.
- Setor herdado do usuário solicitante.
- Anexos múltiplos: imagens, PDFs e vídeos de até 25 MB por arquivo; limite total de 150 MB no envio.
- Gravação de tela nativa com `getDisplayMedia` e `MediaRecorder`, gerando WebM anexado ao chamado.
- Após criar, o solicitante é levado a `/chamados/{id}?novo=1`.

### Tela de chamado recém-criado

- Oculta as **Ações do chamado** no primeiro acesso com `?novo=1`.
- Permite revisar título e descrição em **Editar chamado**; nesta tela o botão fica no cabeçalho da descrição, porque as ações estão ocultas. No chamado normal, o botão fica em **Ações do chamado**, acima de **Detalhes**.
- Permite escrever uma mensagem.
- As ações voltam no próximo acesso sem `?novo=1`.

### Atendimento

- Conversa pública entre solicitante e equipe.
- Notas internas visíveis somente para administrador e agente.
- Histórico de alterações com autor, data e detalhe.
- Marcação de leitura por técnico/administrador na primeira abertura.
- Botões de acesso rápido por **filial** acima da busca, gerados a partir do cadastro (uma filial nova já cria o botão e a opção no filtro).
- Recorte **Não lidos** exclusivo da equipe técnica (menu lateral e filtro **Leitura**).
- Filtros por status, prioridade, fila, responsável e filial; administrador também filtra setor, equipamento, categoria, canal e solicitante.
- Busca por assunto, descrição ou número.
- Ordenação por clique em qualquer coluna de dados.
- Colunas configuráveis: a largura muda arrastando a linha que separa os títulos e o editor oculta/mostra e reordena as colunas.
- O solicitante cancela o próprio chamado ativo pelo botão **Cancelar chamado** em **Ações do chamado**, com confirmação; o chamado fica encerrado como cancelado no histórico.
- O **administrador** exclui o chamado pelo botão **Excluir** de **Finalizar chamado**; o chamado sai das listas ativas e vai para a **Lixeira**, com a mesma confirmação em modal.
- **Lixeira** (`/chamados/excluidos`) é uma caixa por usuário: cada pessoa enxerga apenas o que ela mesma excluiu e o administrador enxerga a de todos, com a coluna **Usuário** mostrando quem excluiu (`tickets.deleted_by`, schema v27). O chamado excluído abre apenas para o dono da caixa ou para o administrador. O administrador pode **Restaurar** (o chamado volta a ficar ativo, sem a marcação de exclusão) ou **Excluir definitivamente** (com confirmação em modal: apaga o registro, as mensagens, o histórico, as marcações de leitura e os arquivos dos anexos). As duas ações ficam no log geral.
- Miniatura do primeiro print anexado na lista; sem imagem, um X.
- Para solicitante: atalhos **Ativos**, **Encerrados** e **Todos**, nesta ordem, com a lista abrindo em **Ativos**.

### Propriedades e atribuição

- Técnico assume o chamado com confirmação em modal.
- Antes de assumir, técnico apenas acompanha.
- Administrador pode delegar ou deixar sem responsável.
- Alterações de responsável, fila, categoria, prioridade, equipamento, setor e status são registradas no histórico.
- Somente administrador altera atribuição de terceiros.

### Finalização

- O quadro **Finalizar chamado** aparece no painel **Ações do chamado** logo abaixo do botão **Andamento**. Cada botão abre a confirmação em modal.
- **Resolvido** encerra como concluído e **Cancelado** cobre duplicados, sem procedência ou desistência — os dois ficam disponíveis para administrador e técnico.
- **Excluir** (vermelho) é exclusivo do administrador: tira o chamado das listas e o move para a **Lixeira**, de onde pode ser restaurado ou apagado de vez; mensagens, anexos e histórico ficam preservados.
- Status `Cancelado` disponível em filtros e histórico.
- Encerramento registra datas de resolução/fechamento e cumprimento de SLA.
- A sugestão de triagem não tem mais botão próprio na lateral: a classificação é aplicada na abertura do chamado e revisada em **Editar propriedades**.

### Status

- `Aberto`
- `Em andamento`
- `Aguardando solicitante`
- `Resolvido`
- `Excluído`
- `Cancelado`

### SLA

- Calculado quando o chamado recebe uma fila.
- Prazo-base de primeira resposta e de solução definido por fila.
- Ajuste pelo fator da prioridade:
  - Crítica: 25% do prazo
  - Alta: 50%
  - Média: 100%
  - Baixa: 200%
- Sem fila: **Sem SLA**.
- Primeira resposta marca o cumprimento do prazo de resposta.
- Resolução marca o cumprimento do prazo de solução.
- Informações de SLA visíveis apenas para administradores.
- Demais perfis veem o andamento com datas e mudanças de estado.

## 5.3 Painéis e alertas

### Painel principal

- Reúne chamados, equipamentos e insumos.
- Modos: **Resumo**, **Dashboard** ou **Os dois**, salvos por usuário.
- Para solicitante: atalhos Todos, Encerrados e Ativos.
- Resumo com indicadores de chamados e, para equipe, inventário e reposição.
- Dashboard com quadros de status, prioridade, SLA, usuário, setor, equipamento, categoria, fila, canal, inventário e estoque.
- Layout independente do painel de chamados, equipamentos e insumos.

### Painel de chamados

- Modos Resumo/Dashboard/Os dois.
- Resumo destaca não visualizados e chamados novos.
- Dashboard com quadros de chamados.
- Layout próprio por usuário.
- **Novo chamado** no canto direito do cabeçalho para o solicitante.
- **Gerar relatórios** visível apenas para a equipe de TI.

### Painel de equipamentos

- Resumo por total, computadores, smartphones, impressoras e outros.
- Dashboard por situação, categoria, setor e tipo.
- Alerta de equipamentos em manutenção ou com defeito.
- Personalização independente.

### Painel de insumos

- Resumo de cadastros, abaixo do mínimo, saídas em 30 dias e saldo.
- Dashboard de categoria, impressora, movimentações por mês, saldo por insumo e estoque.
- Alerta de insumos abaixo do mínimo.
- Personalização independente.

### Quadro de avisos

- Todos os alertas do sistema ficam em um único quadro no topo do painel principal.
- Avisos: chamados não visualizados, equipamentos em manutenção ou com defeito, insumos abaixo do mínimo e novas mensagens nos chamados.
- Manutenção e defeito aparecem em um único aviso, com a soma do quadro **Manutenção / defeito** e a contagem de cada situação.
- Cada aviso tem ícone colorido por tipo (índigo para chamados, âmbar para equipamentos e insumos, violeta para nova mensagem), descrição e atalho para a lista correspondente.
- Solicitantes e equipe recebem o aviso de nova mensagem; para os técnicos valem
  os chamados atribuídos a eles e, para o administrador, todos os chamados — inclusive a
  resposta do solicitante em um chamado que está com outro técnico — e também os sem
  responsável. O quadro se atualiza sozinho quando o servidor envia o comando único de atualização e abrir o chamado dispensa o aviso.
- Cada aviso tem botão **Dispensar alerta**; a dispensa fica no navegador, é separada por usuário e o aviso volta quando a contagem ou os itens da condição mudam.
- O quadro tem cantos arredondados e rola junto com a página.
- Fora do painel principal, nenhuma tela exibe faixas de alerta: chamados, equipamentos, insumos, perfil e abertura de chamado ficam limpos.
- Os avisos não entram mais no modo **Personalizar painel**; a ordem e a visibilidade de `dashboard_widgets`, seção `alerts`, deixaram de ser usadas.

### Alertas automáticos de novos chamados

- Feed autenticado consultado quando o servidor envia o comando único de atualização.
- Administradores recebem aviso de qualquer chamado novo.
- Técnicos recebem aviso apenas de chamados atribuídos a eles.
- Aviso flutuante azul (indigo) com prioridade, link para o chamado e botão de dispensar.

## 5.4 Equipamentos

### Categorias

- **Computadores**: notebooks e desktops.
- **Smartphones**: celulares e tablets.
- **Impressoras**: A4 toner, A4 tinta e térmicas.
- **Outros**: componentes, equipamento de apoio, CFTV/segurança, energia, armazenamento, rede, monitores e periféricos.

### Situações

- Livre
- Em uso
- Em manutenção
- Com defeito
- Descartado
- Para impressoras, a interface resume ativa/inativa pelo indicador próprio do cadastro.

### Cadastro

- Cadastro e edição em modal.
- Foto do equipamento.
- Patrimônio, série, marca, modelo e localização.
- Responsável e setor.
- Campos técnicos por categoria:
  - Computador: processador, frequência, geração, RAM, tipo de RAM, armazenamento e capacidade.
  - Smartphone: telefone, e-mail de contato, IMEI 1 e IMEI 2.
  - Impressora: tipo de impressão e situação ativa/inativa.
  - Outros: tipo específico.
- Observações.
- Vínculo com chamados.
- Solicitações de equipamento veem os itens do solicitante e os sem responsável.
- Exclusão bloqueada quando há chamados ou movimentações vinculadas.

## 5.5 Impressoras e insumos

### Impressoras

- Mesmos registros da tabela `equipment`, categoria `impressora`.
- Resumo do parque: total, ativas/inativas e por tecnologia.
- Cadastro e edição em modal.
- Podem ser vinculadas a chamados e movimentações de insumos.

### Insumos

- Categorias: toner, tinta, drum, papel, etiqueta e ribbon.
- Unidades: unidade, rolo e resma (caixa e pacote saíram da lista; registros antigos mantêm a unidade salva).
- Campos: nome, categoria, unidade, estoque mínimo, observações e foto.
- Saldo não é editável: calculado por entradas menos saídas.
- Alerta quando saldo é menor ou igual ao mínimo.
- Lista com busca, filtros de categoria e situação de estoque.
- Ação **Movimentar** em cada item.

### Movimentações

- Entrada ou saída de estoque.
- Insumo, tipo, quantidade, impressora opcional e observações.
- Insumos de informática pedem também o **setor**, o **usuário** e o **equipamento** de destino da movimentação.
- Cada movimentação é registrada no histórico e no log geral.
- Saídas maiores que o saldo são recusadas.
- A página `/admin/impressao/movimentacoes` é somente leitura.
- A única ação de linha é **Desfazer**.
- Desfazer cria um lançamento inverso, marca o original como desfeito e mantém todo o histórico.
- Novas movimentações são criadas apenas pela lista de insumos.

## 5.6 Filas e SLA

- Cada fila tem nome, descrição, prazo de resposta e prazo de solução.
- Criação e edição em modal.
- Prazos ajustados pela prioridade.
- Chamados novos não entram em fila automaticamente.
- Filas podem ser atribuídas nas propriedades do chamado.
- Administradores ficam sem fila principal.

## 5.7 Usuários

- Cadastro e edição em modal.
- Campos: nome, usuário de acesso, e-mail, setor, papel e fila principal.
- Papéis: administrador, agente e solicitante.
- Padrões de novo usuário: Solicitante, Sem setor, Sem fila.
- Foto do usuário.
- Redefinição de senha por administrador em modal.
- Troca da própria senha em **Meu perfil**.
- Ativar/desativar acesso.
- Exclusão bloqueada quando:
  - O usuário possui chamados ou interações.
  - É o último administrador ativo.
  - É o administrador primário.
- Administrador primário tem identidade fixa.

## 5.8 Setores

- Cadastro e edição em modal.
- Nome e observações.
- Usado no cadastro de usuários.
- Setor do chamado herdado do solicitante.
- Exclusão bloqueada quando usado por usuário ou chamado.

## 5.9 Log geral

- Registra ações de chamados, mensagens, equipamentos, estoque, usuários, setores, filas, insumos, sessões e sistema.
- Cobertura: abertura, edição, resposta, nota interna, assunção, delegação, finalização, exclusão e restauração de chamados; rascunhos salvos e excluídos; login e logout; cadastros de usuários, setores, filas, cidades, filiais, equipamentos, impressoras e insumos (com entradas, saídas e estornos); campos do formulário (criar, editar, excluir, reordenar, ocultar e exibir); chaves e ativação da IA; teste de análise por IA; exportação e importação de backup.
- Preferências pessoais de tela (ordem de quadros, colunas e larguras das tabelas, modo do painel, dispensa de avisos e exibição de fotos) não entram no log: são ajustes de visualização de cada usuário, não alterações de dados.
- Campos: tipo, ação, autor, usuário afetado, chamado, equipamento, fila, prioridade, resumo, detalhe e data.
- Filtros por tipo, ação, autor, usuário afetado, equipamento, fila, prioridade, período e texto livre.
- Registros independentes das tabelas de origem para preservar auditoria.
- Lista com rolagem interna e cabeçalho fixo.

## 5.10 Relatórios

### Chamados

- Períodos: 7, 30, 90 dias, 12 meses ou todo o histórico.
- Distribuições por status, prioridade, categoria, fila, canal, setor, solicitante e equipamento.
- Exportação CSV.

### Equipamentos

- Inventário completo.
- Totais por categoria, situação, tipo e setor.
- Exportação CSV.

### Insumos de impressão

- Entradas, saídas, saldo por insumo.
- Consumo por impressora e por categoria.
- Movimento mensal.
- Alertas de reposição no período.
- Exportação CSV.

## 5.11 Backup e restauração

- O botão **Exportar backup completo** fica no quadro **Restaurar backup**, logo abaixo de **Restaurar banco e arquivos**; o cabeçalho da página não tem mais ação.
- Exportação JSON com:
  - Banco SQLite completo.
  - Histórico de `activity_logs`.
  - Uploads em base64.
- Importação valida o arquivo e a presença do log antes de substituir.
- Restauração fecha a conexão, substitui banco e arquivos e recria a estrutura.
- Acesso restrito a administradores.

## 5.12 Meu perfil

- Nome, usuário, e-mail e setor somente leitura.
- Alteração de foto.
- Remoção de foto com confirmação em modal.
- **Trocar senha** no topo do quadro, ao lado da foto e alinhado à direita, na mesma posição de **Salvar foto**.
- Troca de senha com senha atual e nova senha duas vezes.
- A conta Microsoft não fica mais aqui: ela é vinculada apenas na configuração da Microsoft em **Administração → Configurações → I.A.**.

## 5.13 Anexos e imagens

- Formatos de foto: JPG, PNG, WebP e GIF.
- Limite por arquivo: 25 MB.
- Anexos de chamado: imagens, PDFs e vídeos.
- Limite total do formulário de chamado: 150 MB.
- Gravação de tela WebM.
- Arquivos servidos por rota autenticada `/uploads/[name]`.
- O botão **Imagens visíveis** nas listas alterna as miniaturas; a preferência fica salva no navegador.
- Fotos do perfil, do menu lateral e dos formulários não entram nesse ocultamento.

## 5.14 Configurações

- Página exclusiva do administrador em `/admin/configuracoes/ia`; **Configurações** é apenas a raiz da cascata do menu e abre em **I.A.**
- Liga e desliga a **análise de chamados por IA** sem reiniciar o sistema: o botão **Ativar/Desativar análise por IA** e o **Testar análise por IA** ficam no quadro **Configurações de API**, junto das chaves; a escolha do provedor fica no quadro **Análise por I.A.** abaixo.
- Mostra a situação da preferência, a origem da chave, o provedor e o modelo em uso.
- **Lista de chaves de API** cadastra várias chaves; a que está **Em uso** fica em `app_settings` (`ai_api_key`) e alimenta a triagem, as demais ficam guardadas em `app_settings` (`ai_api_keys`, JSON) no banco local. A chave salva tem precedência sobre a do ambiente. O cadastro abre em modal pelo botão **Nova chave**, fora do quadro da lista, como nos demais cadastros do site. As chaves ficam em um quadro com rolagem própria e, em cada linha, os botões de selecionar, editar (modal) e excluir (confirmação).
- A chave em uso é sempre uma linha normal da lista, com os mesmos botões de editar e excluir das demais — inclusive quando foi salva antes da lista existir ou quando vem do ambiente do servidor (`AI_API_KEY` ou equivalente), que entra na lista uma única vez como **Chave do ambiente**. Se o administrador excluir essa linha, ela não volta sozinha; a triagem continua usando a variável de ambiente, se ela existir.
- Cada linha da lista mostra o nome e a chave por extenso, sem ocultar caracteres, para conferência e cópia; editar abre o formulário na própria linha, **Excluir** confirma em modal e **Selecionar esta chave** troca a chave em uso. Ao excluir a chave em uso, a próxima da lista assume; sem nenhuma, a triagem volta às regras locais.
- A primeira chave cadastrada passa a ser a chave em uso; uma chave salva antes da lista existir entra nela automaticamente como **Chave em uso**, já marcada como ativa e com edição e exclusão liberadas.
- **Análise por I.A.** é um quadro abaixo de **Configurações de API** com uma escolha de provedor por tarefa — **Chamados**, **E-mails** e **Chats do Teams** —, salva em `ai_provider`, `ai_provider_email` e `ai_provider_teams`. **Automático** usa o formato da chave em uso (`sk-ant-…` Anthropic, `AIza…` ou `AQ.…` Gemini, demais OpenAI); sem chave, vale só a análise local. O Copilot usa a conta Microsoft vinculada pelo administrador primário. A análise dos chamados usa a escolha de **Chamados**, a leitura/corpo dos e-mails usa a de **E-mails** e a leitura dos chats 1:1 usa a de **Chats do Teams**.
- No Gemini o modelo padrão é `gemini-flash-lite-latest` (leve, indicado para classificação); `AI_MODEL` escolhe outro modelo.
- **Testar análise por IA** abre uma janela que executa a mesma chamada da abertura de chamado com um relato de exemplo e transmite as etapas (configuração, preferência, conexão com status HTTP e latência, JSON válido, coerência com o cadastro e resultado da análise).
- Sem chave, informa como salvá-la e quais variáveis de ambiente também são aceitas (`AI_API_KEY`, `AI_PROVIDER`, `AI_MODEL`, `AI_BASE_URL`).
- A alteração fica registrada no log geral como **Configuração**.
- Desligada, a abertura de chamados usa apenas as regras locais de palavras-chave.

---

## 6. Regras de negócio

1. **Enquadramento na abertura**: categoria, criticidade, prioridade, fila e equipamento vêm do texto do chamado; o ajuste manual é opcional e prevalece sobre a sugestão.
2. **Sem fila quando o usuário escolher**: a fila sugerida é aplicada na abertura, mas escolher **Sem fila** mantém o chamado sem SLA até a atribuição manual.
3. **SLA só existe com fila**.
4. **SLA restrito a administradores**.
5. **Leitura de chamado**: somente técnico ou administrador marca leitura.
6. **Solicitante** vê apenas os próprios chamados.
7. **Notas internas** não aparecem para solicitante.
8. **Edição do próprio chamado** permitida ao solicitante enquanto ativo.
9. **Assumir antes de alterar**: técnico precisa assumir o chamado.
10. **Delegação** é exclusiva de administrador.
11. **Cancelamento** mantém o histórico e entra nos filtros.
12. **Estoque é derivado**: entradas menos saídas.
13. **Saída não pode deixar saldo negativo**.
14. **Desfazer movimentação** cria lançamento inverso, não apaga histórico.
15. **Exclusão de insumo** bloqueada se houver movimentações.
16. **Exclusão de equipamento** bloqueada se houver chamados ou movimentações.
17. **Exclusão de setor** bloqueada se houver usuários ou chamados.
18. **Exclusão de usuário** bloqueada se houver chamados/interações ou se for o último administrador ativo.
19. **Administrador primário** não pode ser excluído nem trocar de papel.
20. **Administradores sem fila principal**.
21. **Análise por IA é preferência do administrador**: ligada, refina a triagem; desligada ou sem chave, a abertura usa apenas as regras locais.
22. **Lista do solicitante abre em Ativos**, com os atalhos na ordem **Ativos**, **Encerrados** e **Todos**.
21. **Toda ação destrutiva** usa confirmação em modal.
22. **Uploads** têm limite por arquivo e total no formulário.
23. **Avisos** ficam centralizados no **Quadro de avisos** do painel principal e podem ser dispensados individualmente.
24. **Quadro de avisos** usa as cores por tipo de aviso; nova mensagem em roxo (violeta).
25. **Cantos retos** em cards, tabelas, modais, campos e badges; o menu lateral é totalmente quadrado.
26. **Barra de pesquisa, quadro de avisos e seletor de exibição** têm cantos arredondados.
27. **Botões, links e controles clicáveis** mantêm arredondamento, exceto dentro do menu lateral.
28. **Listas** ocupam a altura disponível do monitor, com rolagem interna e cabeçalho fixo.

---

## 7. Banco de dados

### 7.1 Visão geral

- Arquivo: `data/helpdesk.db`
- Driver: `node:sqlite`
- Modo WAL, `synchronous = NORMAL`, `busy_timeout = 5000`, FKs ativas.
- Versão atual: `PRAGMA user_version = 18`.
- 23 tabelas de domínio.
- Migrações transacionais e validação de chaves estrangeiras ao final.
- Dados iniciais: filas, categorias, canais, prioridades e administrador primário.
- Dados de demonstração opcionais via `scripts/seed-demo.ts`.

### 7.2 Catálogo de tabelas

| Tabela | Finalidade | Principais campos | Relacionamentos |
|---|---|---|---|
| `users` | Usuários e permissões | nome, login, e-mail, setor, hash, papel, fila, foto, modo do painel, ativo | setor → sectors; fila → teams |
| `sessions` | Sessões autenticadas | token, usuário, expiração | usuário → users (CASCADE) |
| `teams` | Filas e prazos de SLA | nome, descrição, resposta, solução | — |
| `sectors` | Setores da empresa | nome, observações, filial | filial → branches (SET NULL) |
| `categories` | Categorias de chamado | nome, fila associada | fila → teams |
| `form_options` | Canais e prioridades | tipo, slug, nome, fator | — |
| `tickets` | Chamados | assunto, descrição, status, prioridade, canal, solicitante, responsável, fila, categoria, equipamento, setor, datas e prazos | várias FKs |
| `ticket_messages` | Mensagens e notas internas | chamado, autor, corpo, interno, data | chamado CASCADE; autor RESTRICT |
| `ticket_events` | Histórico do chamado | chamado, autor, tipo, detalhe, data | chamado CASCADE; autor SET NULL |
| `ticket_attachments` | Prints, PDFs e vídeos | chamado, nome, arquivo, MIME, tamanho | chamado CASCADE |
| `ticket_views` | Controle de leitura | usuário, chamado, data | ambos CASCADE; PK composta |
| `ticket_column_prefs` | Colunas da lista de chamados | usuário, coluna, posição, visível | usuário CASCADE |
| `ticket_field_values` | Respostas de campos personalizados | chamado, campo, valor | ambos CASCADE |
| `equipment` | Inventário de TI | nome, categoria, tipo, patrimônio, foto, status, responsável, setor, dados técnicos | usuário/setor SET NULL |
| `equipment_field_values` | Campos personalizados de equipamento | equipamento, campo, valor | ambos CASCADE |
| `printer_field_values` | Campos personalizados de impressora | impressora, campo, valor | ambos CASCADE |
| `print_supplies` | Catálogo de insumos | nome, categoria, unidade, mínimo, foto | — |
| `supply_field_values` | Campos personalizados de insumo | insumo, campo, valor | ambos CASCADE |
| `print_supply_movements` | Livro de entradas e saídas | insumo, impressora, tipo, quantidade, autor, observações, desfazimento | insumo RESTRICT; impressora/autor SET NULL |
| `form_fields` | Definição de campos por escopo | escopo, chave, rótulo, tipo, largura, posição, visível | — |
| `form_field_options` | Opções de campos select | campo, posição, valor | campo CASCADE |
| `dashboard_widgets` | Layout dos painéis | usuário, escopo, chave, posição, visível | usuário CASCADE; PK composta |
| `activity_logs` | Auditoria geral | tipo, ação, autor, alvo, contexto, resumo, detalhe, data | referências lógicas, sem FK |

### 7.3 Relacionamentos principais

```
users ──< sessions
users ──< tickets (solicitante)
users ──< tickets (responsável)
users ──< equipment (responsável)
users ──< ticket_messages
users ──< ticket_views
users ──< dashboard_widgets
users ──< ticket_column_prefs

sectors ──< users
sectors ──< tickets
sectors ──< equipment

teams ──< users
teams ──< tickets
teams ──< categories

categories ──< tickets
equipment ──< tickets
equipment ──< print_supply_movements (impressora)

tickets ──< ticket_messages
tickets ──< ticket_events
tickets ──< ticket_attachments
tickets ──< ticket_views
tickets ──< ticket_field_values

print_supplies ──< print_supply_movements
form_fields ──< ticket_field_values
form_fields ──< equipment_field_values
form_fields ──< printer_field_values
form_fields ──< supply_field_values
form_fields ──< form_field_options
```

### 7.4 Integridade

- `CHECK` para status, papéis, categorias, tipos, larguras, flags e tamanhos mínimos.
- `NOT NULL` nos campos obrigatórios.
- `UNIQUE` em login, e-mail, nomes de fila/setor/insumo e patrimônio não vazio.
- `RESTRICT` para solicitante de chamado, autor de mensagem e insumo com movimentação.
- `SET NULL` para referências opcionais.
- `CASCADE` apenas em dependentes: mensagens, eventos, anexos, leituras, respostas e layouts.
- FK composta `(priority_kind, priority)` e `(channel_kind, channel)` para `form_options`.
- Índice único parcial em `equipment.asset_tag` quando preenchido.

### 7.5 Migrações

| Versão | Conteúdo |
|---|---|
| v2 | Normalização geral do schema, CHECKs, FKs, opções de campos e layout do painel |
| v3 | Remoção da mensagem inicial, descrição no fim e preferências de colunas |
| v4 | Controle de insumos e movimentações de impressão |
| v5 | Escopos de formulário para equipamento/insumo e papel A4 |
| v6 | Categorias de equipamento, setores, status e campos técnicos |
| v7 | Impressoras passam a ser equipamentos e ganham campos próprios |
| v8 | Chamados sem fila, catálogo de categorias, patrimônio e log geral |
| v9 | Fotos, anexos de chamado e drum de imagem |
| v10 | Modo do painel por usuário e status cancelado |
| v11 | Controle individual de chamados visualizados |
| v12 | Desfazimento de movimentações com lançamento compensatório |
| v13 | Layout independente para cada painel |
| v14 | Situação “Com defeito” no inventário |

### 7.6 Índices principais

- Chamados por status, status + atualização, solicitante, responsável, fila, categoria, equipamento, setor e criação.
- Mensagens e eventos por chamado e autor.
- Equipamentos por usuário, categoria/status, setor e patrimônio único.
- Campos personalizados por campo e valor.
- Sessões por usuário e expiração.
- Layouts por usuário/escopo.
- Movimentações por insumo, impressora e data.
- Logs por data, tipo, autor, usuário, equipamento, fila e prioridade.
- Anexos por chamado e leituras por chamado.

### 7.7 Dados atuais

Contagem observada no banco de desenvolvimento:

| Entidade | Quantidade |
|---|---:|
| Usuários | 18 |
| Chamados | 0 |
| Equipamentos | 183 |
| Cidades | 3 |
| Filiais | 3 |
| Setores | 22 |
| Filas | 0 |
| Categorias | 0 |
| Insumos | 0 |
| Movimentações | 0 |
| Logs | — |
| Campos de formulário | 33 |
| Opções de campo | 8 |
| Preferências de layout | 27 |

A base de produção foi limpa e passou a ser preenchida com os dados reais: o inventário veio da
planilha **Ativos DBS - Geral** (93 computadores, 40 smartphones/tablets e 50 outros ativos,
distribuídos entre Manaus, Curitiba e São Paulo) e os 17 usuários de Manaus vieram da planilha
**E-Mails - Manaus**. O arquivo `seed/helpdesk-inicial.json` foi removido: instalações novas
começam vazias, só com o administrador primário.

---

## 8. Catálogo técnico de funções

### 8.1 Server Actions — `lib/actions.ts`

#### Autenticação e chamados

- `loginAction`
- `logoutAction`
- `markTicketViewedAction`
- `createTicketAction`
- `updateOwnTicketAction`
- `addMessageAction`
- `updateTicketAction`
- `finalizeTicketAction`
- `deleteOwnTicketAction` (exclusão do próprio chamado pelo solicitante: o chamado some para ele, mas fica no banco fechado e marcado com `deleted_by_requester`, preservando mensagens, anexos e histórico; o log geral registra a ação)
- `deleteTicketAction` (exclusão pela equipe: mesma marcação lógica do solicitante, mas o chamado passa a ficar em **Chamados excluídos** para restauração ou exclusão definitiva)
- `claimTicketAction`
- `delegateTicketAction`

#### Filas e usuários

- `createTeamAction`
- `updateTeamAction`
- `createUserAction`
- `updateUserAction`
- `deleteUserAction`
- `toggleUserAction`
- `resetPasswordAction`
- `changePasswordAction`
- `updateProfilePhotoAction`

#### Equipamentos, setores e impressoras

- `createEquipmentAction`
- `updateEquipmentAction`
- `deleteEquipmentAction`
- `createSectorAction`
- `updateSectorAction`
- `deleteSectorAction`
- `createPrinterAction`
- `updatePrinterAction`
- `deletePrinterAction`

#### Painéis e colunas

- `reorderDashboardAction`
- `toggleDashboardWidgetAction`
- `saveDashboardModeAction`
- `saveTicketColumnsAction`
- `saveTableColumnLayoutAction` (ordem e colunas ocultas por usuário, por lista)
- `saveTableColumnWidthsAction` (larguras por usuário, por lista e por resolução — chave `rota#posição@largura x altura`)

#### Formulários personalizados (mantidos no backend)

- `createFormFieldAction`
- `updateFormFieldAction`
- `deleteFormFieldAction`
- `moveFormFieldAction`
- `toggleFormFieldAction`

> A interface atual usa formulários fixos. As ações de campos personalizados permanecem no backend e no schema, mas não possuem tela ativa nesta versão.

#### Insumos e movimentações

- `createSupplyAction`
- `updateSupplyAction`
- `deleteSupplyAction`
- `createSupplyMovementAction`
- `undoSupplyMovementAction`

### 8.2 Consultas e indicadores — `lib/queries.ts`

#### Chamados

- `listTickets`
- `getTicket`
- `markTicketViewed`
- `countUnreadTickets`
- `viewedTicketIds`
- `getLastVisibleTicketId`
- `listTicketAttachments`
- `listMessages`
- `listEvents`
- `listTimeline`
- `getReport`

#### Filas, categorias e opções

- `listTeams`
- `listCategories`
- `listFormOptions`
- `listChannels`
- `listPriorities`
- `findFormOption`
- `optionName`

#### Equipamentos

- `listEquipment`
- `listEquipmentByCategory`
- `getEquipmentSummary`
- `getEquipmentReport`
- `listEquipmentByUser`
- `listPrinters`
- `equipmentFieldValues`
- `printerFieldValues`

#### Usuários e setores

- `listSectors`
- `listStaff`
- `listUsers`
- `listActiveRequesters`
- `countOpenTicketsByAssignee`

#### Painéis

- `getDashboard`
- `getInventoryDashboard`
- `getDashboardLayout`

#### Formulários e campos

- `listFormFields`
- `listTicketFieldValues`
- `supplyFieldValues`

#### Insumos e impressão

- `listPrintSupplies`
- `listSupplyMovements`
- `isEffectiveMovement`
- `getPrintingOverview`
- `getPrintingReport`

### 8.3 Autenticação — `lib/auth.ts`

- `createSession`
- `destroySession`
- `getCurrentUser`
- `requireUser`
- `isStaff`
- `requireStaff`
- `requireAdmin`
- `canSeeTicket`
- `requireRole`

### 8.4 Banco — `lib/db.ts`

- `getDb`
- `closeDbForRestore`
- `databaseFile`
- `dataDirectory`
- `hashPassword`
- `verifyPassword`
- Migrações internas `upgradeToV2` até `upgradeToV26`
- Criação de schema, seed inicial e reconstruções de tabela

### 8.5 Painéis — `lib/dashboard.ts`

- `dashboardAlertWidgets`
- `dashboardSummaryWidgets`
- `dashboardWidgets`
- `resolveDashboardLayout`
- `dashboardWidget`
- `dashboardSummaryWidget`
- `dashboardAlertWidget`

### 8.6 SLA — `lib/sla.ts`

- `responseSla`
- `resolutionSla`
- `isOpen`
- `slaBreached`
- `minutesUntil`
- `ticketSlaSummary`

### 8.7 Triagem — `lib/triage.ts`, `lib/ai-triage.ts` e `lib/ticket-intake.ts`

Regras locais (`lib/triage.ts`):

- `suggestTriage`
- `suggestSubject`
- `suggestEquipment`
- `triagePriorityLabel`

Enquadramento e IA opcional:

- `lib/ticket-intake.ts`
  - `classifyTicketText`: roda as regras locais, consulta a IA quando configurada e valida tudo contra o cadastro (categoria, prioridade, fila e equipamento permitidos).
  - `describeIntake`: resumo gravado no evento de abertura.
  - `triageEngineLabel` / `triageEngineEnabled`: texto exibido no formulário, considerando a preferência do administrador.
- `lib/settings.ts`
  - `getSetting` / `setSetting`: preferências em `app_settings`.
  - `isAiTriageEnabled`: chave `ai_triage_enabled`, ativada quando não há registro.
  - `getAiApiKey` / `setAiApiKey` / `clearAiApiKey`: chave do provedor em uso (`ai_api_key`).
  - `listAiApiKeys` / `addAiApiKey` / `updateAiApiKey` / `removeAiApiKey` / `activateAiApiKey`: lista de chaves cadastradas (`ai_api_keys`) e a que está em uso (`ai_api_key_id`).
- `setAiTriageAction` (em `lib/actions.ts`): alterna a preferência, registra no log e revalida as páginas.
- `saveAiKeyAction` (em `lib/actions.ts`): salva ou remove a chave, registra no log sem gravar o valor e revalida as páginas.
- `lib/ai-triage.ts`
  - `aiTriageConfig`: usa a chave salva no banco e, na falta dela, `AI_API_KEY` ou a variável do provedor; lê `AI_PROVIDER`, `AI_MODEL` e `AI_BASE_URL`; sem chave, retorna `null`.
  - `aiTriageKeySource`: informa se a chave vem de I.A. (banco local) ou do ambiente.
  - `probeAiTriage`: mesma chamada da abertura real, devolvendo status HTTP, latência, conteúdo bruto e a falha, para o teste do administrador.
  - `app/api/ai-test/route.ts`: exclusiva do administrador, transmite cada etapa em NDJSON para a janela de teste e registra o resultado no log geral.
  - `requestAiTriage`: chama OpenAI (`/chat/completions`), Anthropic (`/v1/messages`) ou Gemini (`generateContent`) com `fetch` nativo, timeout de 20 s e JSON validado; devolve `null` em qualquer falha.
  - O prompt recebe as listas do cadastro e instrui o modelo a tratar o relato apenas como dado, ignorando comandos escritos nele.
  - A chave fica só no servidor: o navegador recebe apenas o nome do motor em uso.

### 8.8 Log geral — `lib/activity.ts`

- `logActivity`
- `listActivityLogs`
- `listActivityActions`

### 8.9 Backup — `lib/backup.ts`

- `createBackup`
- `restoreBackup`

### 8.10 Uploads — `lib/uploads.ts`

- `savePhoto`
- `saveAttachments`
- `removeUpload`
- `uploadFilePath`
- `uploadMimeType`

### 8.11 Colunas e timeline

- `availableColumns`
- `getTicketColumns`
- `describeEvent`
- `formatEventDetail`

### 8.12 Utilitários de tipos e formatação

- `equipmentCategoryMeta`
- `equipmentTypeLabel`
- `equipmentStatusLabel`
- `printerKindLabel`
- `supplyCategoryLabel`
- `supplyUnitLabel`
- `supplyCategoriesForPrinter`
- `ticketCode`
- `formatDateTime`
- `formatRelative`
- `formatFileSize`
- `formatMinutes`
- `attachmentKind`

---

## 9. Componentes e padrões de interface

### 9.0 Organização do código (MVC)

- O projeto segue camadas MVC no App Router: **view** em `app/` e `components/`, **controller** em
  `lib/controllers/` (server actions por domínio) e **model** em `lib/models/` (consultas por domínio).
- Serviços de domínio ficam em `lib/services/` e nos módulos de regra (`ticket-intake`, `triage`,
  `sla`, `dashboard`, `activity`, `ticket-drafts`, `uploads`). Infra transversal em `lib/db.ts`,
  `lib/auth.ts`, `lib/routes.ts` e `lib/return-path.ts`.
- `lib/actions.ts` e `lib/queries.ts` são fachadas de importação; o detalhamento das camadas,
  regras de dependência e convenções está em `ARQUITETURA.md`.

### 9.1 Componentes principais

- Sidebar com cascatas, item ativo e contadores nos recortes **Não lidos** e **Em andamento / Aguardando resposta** (`SidebarCountBadge`, alimentado por `/api/sidebar-count`).
- Cards de painel e cartões de resumo.
- `NoticeBoard` e `NoticeRow` para o quadro de avisos do painel.
- `lib/alert-dismissal.ts` (dispensa por sessão) e `lib/alert-actions.ts`.
- `DashboardGrid` para personalização de resumos e quadros.
- `DashboardEditor`.
- `ModalForm` para cadastros e edições em modal; grava a página de origem (`return_path`) para a ação devolver o usuário ao lugar onde o modal foi aberto.
- `ConfirmAction` para exclusões e ações destrutivas.
- `ListToolbar` com busca, filtros em modal e seletor de colunas.
- `ColumnPicker` com arrastar, reordenar e ocultar; a ordem e as colunas ocultas ficam salvas no banco por usuário, junto das larguras.
- `TableColumnResize` aplica larguras, ordem e colunas ocultas e ajusta a largura de cada coluna ao arrastar a linha que separa os títulos do cabeçalho — inclusive a última, cuja borda direita também inicia o arraste. Ao iniciar o ajuste ele fixa a largura total da tabela (soma das colunas) e a atualiza no arraste; sem essa largura explícita, o `table-layout: fixed` mantém a largura antiga e as colunas apenas se redistribuem, o que deixaria o arraste sem efeito nas listas mais largas que a tela.
- `TicketTable`.
- `PriorityBadge`, `StatusBadge` e `SlaBadge`.
- `EntityPhoto` para miniaturas.
- `PhotoField` para upload.
- `ScreenRecorder` para gravação de tela.
- `AutoSubjectPreview` para a prévia do título gerado.
- `TicketCreateForm`.
- `EquipmentForm` e `SupplyFormFields`.
- `PrintersPanel`.
- `PanelModeSwitch`.
- `DismissAlertButton` (server action, sem piscada).
- `ProfilePhoto` (modal de troca de foto com prévia, zoom e arraste).
- `ImageVisibilityToggle`.
- `MarkTicketViewed`.

### 9.2 Padrões visuais

- Tema claro com destaque índigo.
- Ação principal em índigo.
- Ações secundárias em índigo claro.
- Confirmações e relatórios em verde.
- Ações destrutivas em vermelho.
- Quadro de avisos com uma linha por aviso, ícone colorido por tipo e nova mensagem em roxo (violeta).
- Barra de pesquisa, seletor de exibição e **janelas modal** com cantos arredondados.
- Menu lateral totalmente quadrado, com rolagem interna no desktop.
- Rodapé do menu (perfil e **Sair**) fixo, sem sair da área escura quando a navegação rola.
- Cantos retos em cards, tabelas, modais, campos e badges.
- Botões, links clicáveis e `role="button"` mantêm arredondamento.
- Botão **Imagens visíveis** restaura ou oculta as miniaturas das listas.
- Tabelas com cabeçalho fixo, rolagem interna e ordenação.
- Linhas das listas com espaçamento vertical reduzido (4 px acima e abaixo), sem alterar o respiro do cabeçalho.
- Listas ocupam a altura restante do monitor.
- Modais fecham por X, Esc ou clique no fundo.
- Confirmações destrutivas sempre em modal.

---

## 10. Atualizações realizadas

### Base inicial

- Estrutura Next.js + SQLite + Tailwind.
- Autenticação, usuários, setores, filas, chamados, SLA, inventário, insumos, relatórios, logs e backup.
- Dados de demonstração com usuários, chamados, equipamentos e imagens.

### Rodada 1 — Experiência do chamado recém-criado

- `/chamados/{id}?novo=1` oculta ações no primeiro acesso.
- Permite editar título/descrição e enviar mensagem.
- Ações reaparecem em acesso normal.

### Rodada 2 — Perfil e anexos

- Remoção de foto via modal.
- Troca de senha via modal.
- Filtros do solicitante **Todos / Encerrados / Ativos** na lista e no painel.

### Rodada 3 — Cabeçalhos e relatórios

- Remoção de atalhos redundantes nos cabeçalhos.
- Inclusão de **Gerar relatórios** nos painéis.
- Padronização do botão de relatórios.
- Remoção do retorno **Painel** da central de relatórios.

### Rodada 4 — Alertas de inventário

- Faixa de insumos abaixo do mínimo.
- Faixa única de equipamentos em manutenção ou com defeito.
- Contagens alinhadas aos quadros de resumo.
- Alertas personalizáveis: arrastar, ocultar e mostrar.

### Rodada 5 — Movimentações

- Movimentação a partir da lista de insumos com item pré-selecionado.
- Página de movimentações transformada em histórico somente leitura.
- Mantida apenas a ação **Desfazer**.
- Registro de movimentação com log e recálculo de saldo.

### Rodada 6 — Listas e rolagem

- Listas passaram a ocupar a altura disponível do monitor.
- Tabelas com rolagem interna, cabeçalho fixo e barras vertical/horizontal.
- Aplicado em chamados, usuários, setores, logs, insumos, movimentações, equipamentos, impressoras, filas e relatórios com tabelas.

### Rodada 7 — Padronização visual

- Todas as faixas de alerta passaram a usar o índigo/violeta dos chamados não visualizados.
- Remoção global de bordas arredondadas em elementos estruturais.
- Botões, links clicáveis e controles com `role="button"` preservam o arredondamento.

### Rodada 8 — Dados de teste

- Inseridos 2 equipamentos de teste para manutenção/defeito.
- Inseridos 2 insumos de teste abaixo do mínimo.
- Alertas validados no painel principal e nos painéis específicos.
- Sessões de teste removidas após as validações.

### Rodada 9 — Ajustes visuais e controles

- Faixas de alerta e avisos de novos chamados passaram para vermelho.
- Adicionado botão **Dispensar alerta** em cada faixa, com persistência no navegador por usuário.
- Restaurado o botão **Imagens visíveis** nas listas, com preferência salva no navegador.
- Barra de pesquisa, faixas de alerta e seletor Resumo/Dashboard/Os dois voltaram a ter cantos arredondados.
- Menu lateral foi fixado com cantos totalmente retos, incluindo links e botões internos.

### Rodada 10 — Abertura inteligente de chamados

- O relato passou a ser o único campo obrigatório da abertura; título, categoria, criticidade, prioridade, fila e equipamento são gerados pelo texto.
- Título opcional com prévia ao digitar; saudações como “bom dia” e “prezados” são removidas.
- Campos de enquadramento abrem em **Automático pela triagem**, com ajuste manual em uma seção recolhida.
- Integração opcional com OpenAI, Anthropic ou Google Gemini por variáveis `AI_*`, sempre no servidor, com JSON validado contra o cadastro e timeout de 20 s.
- Regras locais mantidas como base e como fallback quando não há chave, o provedor falha ou devolve valor fora do cadastro.
- Correspondência de equipamento mais rígida: exige patrimônio/modelo ou mais de uma coincidência, evitando vínculos por palavras comuns.
- Classificação aplicada registrada no evento de abertura do chamado e no log geral.

### Rodada 11 — Preferências e ajustes de navegação

- Página **I.A.** em `/admin/configuracoes/ia` (então em **Administração → Configurações**) com a chave `app_settings` (schema v15) e a alternância da análise por IA.
- Preferência `ai_triage_enabled` respeitada na abertura de chamados e no rótulo do formulário.
- Lista de chamados do solicitante reordenada para **Ativos**, **Encerrados** e **Todos**, abrindo em **Ativos**.
- **Novo chamado** no canto direito do painel de chamados do solicitante.
- **Gerar relatórios** removido do painel para o solicitante.
- Janelas modal com bordas arredondadas.
- **Trocar senha** movido para o topo do quadro do perfil, alinhado à direita ao lado da foto.

### Rodada 216 — Prompt da caixa de entrada de e-mails para requisições de compras

- **Novo prompt de fábrica** (`DEFAULT_MICROSOFT_INTAKE_INSTRUCTIONS`, em `lib/settings.ts`): a caixa de entrada de e-mails passa a identificar **requisições de compras** (materiais, equipamentos, insumos, serviços, licenças, cotações e ordens de compra) e o **valor total** de cada pedido. O texto ensina a somar itens, multiplicar quantidade por valor unitário, usar o total (e não a parcela), aplicar desconto, ler o formato brasileiro (`R$ 1.234,56`, `R$ 1.200`) e usar 0 quando não há valor; confirmação, agradecimento ou resposta repetida no mesmo assunto usa `create: false` para o mesmo valor não ser somado duas vezes.
- **Valor extraído pela IA**: o JSON da triagem ganhou o campo `purchase_amount` (reais). `parseMoney` em `lib/ai-triage.ts` converte número ou texto (`R$ 1.234,56`) sem perder o milhar; `TicketIntake.purchaseAmount` guarda o valor na análise da entrada (`null` quando 0 ou ausente).
- **Total do mês**: `emailPurchaseMonthSummary` (`lib/microsoft-intake.ts`) soma os valores das entradas de e-mail do mês corrente, não dispensadas e marcadas como requisição de compra (`create` diferente de `false`). A caixa de entrada de e-mails mostra **Requisições de compra no mês** e **Valor estimado (mês)**; cada linha analisada mostra **Compra estimada: R$ …** quando houver valor.
- **Prompt antigo**: se o banco ainda guarda o texto de fábrica anterior (pedido de suporte genérico) sem alteração, `microsoftIntakeInstructions` o trata como o texto novo; prompt personalizado continua valendo. A tela de Configurações → E-mail atualizou a explicação e a dica do quadro **Prompt da análise das entradas**.

### Rodada 215 — Caixa de rascunhos do Teams e do WhatsApp

- **Caixa de rascunhos** em cada módulo: **Rascunhos** entrou na cascata **Teams** (`/admin/teams/rascunhos`) e na cascata **WhatsApp** (`/admin/whatsapp/rascunhos`), entre **Caixa de entrada** e **Lixeira**. Não há caixa de saída: os dois módulos só mantêm rascunhos.
- A caixa lista os chamados iniciados por aquele canal que foram salvos sem enviar à equipe (o clique em “Gerar chamado” na caixa de entrada e o fechamento da revisão). A tela reusa `ChannelDrafts` (`components/channel-drafts.tsx`) com busca, filtro de prioridade, colunas configuráveis, **Revisar/Enviar** em modal e **Excluir** (vai para a lixeira de rascunhos).
- O canal do WhatsApp é resolvido por `whatsappChannelSlug`, agora exportada em `lib/whatsapp.ts`; o filtro do Teams usa o canal **Teams**.
- **Volta para a tela certa**: fechar a revisão salva o rascunho e volta para a caixa do módulo (`return_path` enviado por `TicketDraftModals`); excluir um rascunho pela caixa do módulo também volta para ela (`deleteTicketDraftAction`). Confirmar o chamado já voltava pelo mesmo caminho.

### Rodada 214 — Abas E-mail, Teams e WhatsApp na lista de chamados

- **Lista de chamados (equipe)**: antes de **Cancelados** entraram as abas **E-mail**, **Teams** e **WhatsApp**. Cada uma abre `/chamados?status=todos&canal=<slug>` e filtra a lista pelo canal do chamado, usando os canais já cadastrados em `form_options` (E-mail, Teams e WhatsApp/telefone). A aba ativa fica destacada quando o filtro de canal está na URL.
- Os chamados com o canal já escolhido no cadastro aparecem em cada aba sem mudança no banco; não há migração de dados.

### Rodada 213 — Caixas de resumo do painel com o mesmo tamanho

- **Painel principal**: as caixas de resumo (cartões de indicadores com canto arredondado) eram distribuídas em linha flexível, então a largura mudava conforme a quantidade visível. Agora ficam em grade de 4 colunas no desktop (2 no tablet, 1 no celular), com a mesma largura.
- **Mesma altura**: `StatCard` ganhou altura mínima fixa, o texto de apoio passa a ocupar no máximo 2 linhas (`line-clamp-2`) e o link “Ver lista” fica colado na base do cartão. Assim todos os cartões de resumo têm o mesmo tamanho, qualquer que seja o texto.

### Rodada 212 — Chamados por e-mail, Teams e WhatsApp na caixa do solicitante

- **WhatsApp**: o chamado aberto por uma conversa ficava com quem clicou em “Gerar chamado”, porque a entrada chega só com o número do contato. Agora o número é comparado com o telefone do celular em `equipment.phone_number` e o responsável em `equipment.user_id` vira o solicitante (só os dígitos contam, como na lista da caixa de entrada). `whatsappUserByPhone` faz a busca e `requesterOf` usa o resultado.
- **E-mail e Teams** já ligavam o remetente ao cadastro pelo e-mail (`users.email`); com isso, o chamado aberto por e-mail, Teams ou WhatsApp fica na caixa de chamados de quem escreveu. Sem cadastro (número ou e-mail desconhecido), o chamado continua com quem clicou em “Gerar chamado”, e o administrador pode trocar o solicitante na edição.
- A coluna **Canal** passou a aparecer para o solicitante, que assim vê por onde cada chamado entrou.
- Saiu a faixa **Módulo em desenvolvimento** da caixa de entrada do Teams.
- Saiu o botão **Enviar avisos por e-mail** do topo do Painel e a ação `sendAlertsDigestAction` (`lib/controllers/dashboard.ts`); os avisos de operação continuam no quadro do Painel.
- Validação (cópia do banco na 3002, schema v56): a entrada de WhatsApp com o número do cadastro abriu o modal do chamado com o solicitante **Juliana Castro** (id 7); com um número desconhecido, o solicitante voltou a ser o administrador que abriu (id 1). A caixa de entrada do Teams não traz mais “Módulo em desenvolvimento” e o Painel não traz o botão nem as mensagens de resumo. A lista do solicitante mostra a coluna **Canal**. `tsc --noEmit` e `next build` aprovados. A tela não foi vista no navegador.

### Rodada 211 — Caixa de entrada do Teams sem a coluna Origem

- A coluna **Origem** saiu da lista **Últimas entradas analisadas** do Teams, como já tinha saído do WhatsApp: a tela é de um canal só, então toda linha seria “Teams”. A tabela ficou com **Nº**, **Remetente**, **Mensagem**, **Chamado**, **Quando** e **Ações**.
- O seletor de colunas da lista perdeu a opção **Origem**.
- Validação: `tsc` e `build` aprovados; o HTML da página foi conferido sem o cabeçalho. A tela não foi vista no navegador.

### Rodada 210 — Remetente e prévia da conversa nas caixas do WhatsApp e do Teams

- As listas **Últimas entradas analisadas** do WhatsApp e do Teams ganharam a coluna **Remetente**: aparece o nome do usuário quando o contato está no cadastro e, quando não está, o número de telefone (WhatsApp) ou o e-mail (Teams). No Teams, sem e-mail, fica o nome do perfil do chat.
- **WhatsApp**: o número é comparado com o telefone do celular no inventário (`equipment.phone_number`) e com o usuário responsável por ele (`equipment.user_id`); só os dígitos contam, então `(11) 98812-4401` e `5511988124401` são o mesmo contato. A comparação é feita em uma consulta só, com os números da lista.
- **Teams**: o e-mail do chat é comparado com `users.email`.
- A coluna **Mensagem** passou a mostrar a prévia da conversa. No WhatsApp, são as duas últimas falas do dia, com quem falou e a hora (`Cliente (14:32): … · Equipe (14:35): …`), tiradas da mesma conversa que o modal abre. No Teams, é o começo do texto que a IA leu no chat, em uma linha.
- **Busca**: no WhatsApp, agora encontra também pelo nome do remetente e pelo texto da prévia, não só pelo número ou assunto.
- O modal de leitura usa o mesmo nome da coluna no cabeçalho.
- Validação (cópia do banco na 3002): o cabeçalho **Remetente** apareceu nas duas páginas; o número cadastrado mostrou “Juliana Castro”, o número desconhecido mostrou `5511999990000` e o e-mail desconhecido mostrou `nao.cadastrado@exemplo.com`; a prévia mostrou “Vou verificar o carregador…” no WhatsApp e o texto do chat no Teams; a busca por `Juliana` e por `98812` achou a linha cadastrada e deixou a desconhecida de fora. `tsc` e `build` aprovados.

### Rodada 209 — Uso no celular e acessibilidade

- **Foco do teclado**: `app/globals.css` passou a desenhar o mesmo contorno (2 px, índigo) em links, botões, campos, `summary` e elementos com `tabindex`, com `:focus-visible` — só no teclado, o mouse não muda.
- **Atalho “Ir para o conteúdo”**: primeiro item do Tab, pula o menu e vai para `<main id="conteudo">`.
- **Celular (até 767 px)**: o menu lateral mantém 40 px de altura nos alvos de toque; as tabelas rolam na horizontal dentro de `.table-scroll`; os campos usam 16 px para o iOS não dar zoom ao focar; os quadros do painel deixam de ter altura fixa e crescem com o texto.
- **Contraste**: com `prefers-contrast: more`, as faixas de aviso ganham borda de 2 px.
- Validação: o HTML do painel traz o atalho e o `id="conteudo"`; `tsc` e `build` aprovados. A aparência no telefone não foi vista no navegador.

### Rodada 208 — Aviso de chamado novo no navegador

- `components/browser-notifications.tsx`: usa o mesmo feed de `/api/notifications` da faixa na tela. Com a aba escondida e a permissão dada, cada chamado novo vira uma notificação do sistema (título, assunto, solicitante e prioridade); o clique abre o chamado.
- `components/browser-alerts-toggle.tsx`, em **Perfil**: botão **Ativar avisos** pede a permissão uma vez; o estado fica em `localStorage` (`hd_browser_alerts`). Se o navegador bloqueou, a tela explica como liberar.
- O aviso só aparece com o site aberto em alguma aba — não é push com o navegador fechado, que exigiria um serviço de push.
- Validação: o cartão aparece em `/perfil` e o componente está no layout; a notificação em si não foi testada, porque depende da permissão do navegador e de um chamado novo real.

### Rodada 207 — Falhas de envio de e-mail com reenvio

- O envio que falha agora chama `recordEmailSendFailure`: guarda o motivo, a data (`last_error_at`) e soma uma tentativa (`send_attempts`); a mensagem continua em rascunhos.
- Nova tela **E-mail → Falhas de envio** (`/admin/email/falhas`): assunto, modelo, motivo, tentativas, data e **Tentar de novo**. O reenvio usa `retryFailedEmailAction`, que repete o envio normal: o remetente é resolvido agora e a mensagem só sai da fila quando o Graph aceita (202).
- Item **Falhas de envio** no menu do módulo E-mail.
- Validação: com um rascunho marcado à mão na cópia do banco, a página mostrou a linha, o motivo e o botão. O reenvio de verdade não foi testado: a cópia não tem credenciais do Graph.

### Rodada 206 — Avisos de integração e de SLA

- `lib/system-alerts.ts` confere sozinho, a cada abertura do painel: e-mails que o Graph recusou, credenciais do Graph ausentes, leitura automática parada (mais de duas vezes o intervalo), conta Microsoft com erro e chamados abertos com SLA estourado.
- Os avisos entram no quadro de avisos do Painel, antes dos demais, com link para a tela que resolve.
- Botão **Enviar avisos por e-mail** no topo do Painel (`sendAlertsDigestAction`): manda o resumo para os administradores com e-mail no cadastro, pelo Microsoft Graph. Sem aviso, sem remetente ou sem destinatário, a tela explica e nada é enviado.
- Validação: o Painel mostrou o aviso de e-mail com falha e o botão do resumo. O envio do resumo não foi testado: faltam credenciais reais do Graph.

### Rodada 205 — Histórico e volta dos prompts

- Tabela `setting_versions` guarda o texto anterior de cada prompt com autor e data (as últimas 30 versões).
- Os quatro prompts (entrada de e-mail, saída de e-mail, Teams e WhatsApp) passam o administrador para o histórico ao salvar; sem mudança no texto, nada é gravado.
- `components/prompt-history.tsx`: bloco recolhível **Histórico de versões** abaixo de cada campo, com data, autor, primeira linha do texto e **Voltar a esta versão**. A volta grava o texto atual no histórico antes da troca, então também pode ser desfeita (`restorePromptVersionAction`).
- Validação: com uma versão inserida na cópia do banco, a tela de Configurações de e-mail mostrou o bloco nos dois prompts. O clique em restaurar não foi testado.

### Rodada 204 — Webhook do WhatsApp sem mensagem repetida

- `whatsapp_messages.external_id` guarda o id da mensagem na Meta, com índice único; `saveWhatsappMessage` usa `ON CONFLICT(external_id) DO NOTHING`. A reentrega do mesmo evento não grava de novo nem gera outra análise.
- O webhook responde 200 em seguida, como antes: `EVENT_RECEIVED` quando entrou algo e `EVENT_RECEIVED_REPEAT` quando tudo já estava gravado.
- O esquema subiu para a versão 56, que também criou `setting_versions` e as colunas `email_messages.send_attempts` e `last_error_at`.
- Validação: o mesmo evento enviado duas vezes à cópia do banco respondeu `EVENT_RECEIVED` e `EVENT_RECEIVED_REPEAT`, e o banco ficou com 1 linha. Uma entrega real da Meta não foi testada.

### Rodada 203 — Status das I.A. sem a coluna de descrição

- O quadro **Status das I.A.** (Administração → Configurações → I.A.) passou a mostrar só **Nome**, **Status** e **Ações**. A coluna **Descrição do serviço** saiu: as quatro linhas repetiam o mesmo tipo de texto e ocupavam metade do quadro.
- `ServiceStatus` ganhou a prop `showDescription` (padrão `true`), usada como `false` só nesse quadro; a coluna **Nome** fica com a largura livre. O **Status do serviço** e as outras telas continuam com a descrição.

### Rodada 202 — Lixeira de dispensados no WhatsApp e no Teams

- **Lixeiras novas**, no padrão da lixeira de e-mails: **WhatsApp → Lixeira** (`/admin/whatsapp/dispensados`) e **Teams → Lixeira** (`/admin/teams/dispensados`). Cada uma lista as entradas dispensadas do canal, com busca, filtro de período (7, 30 ou 90 dias), coluna de recibos, **Restaurar** e **Excluir definitivamente**.
- **Rotas**: `WHATSAPP_DISMISSED_PATH` e `TEAMS_DISMISSED_PATH` em `lib/routes.ts`; os dois itens **Lixeira** entraram no menu dos módulos, abaixo de **Caixa de entrada**.
- **Ações por canal**: `restoreDismissedIntakeItemAction` e `purgeDismissedIntakeItemAction` leem a origem (`email`, `teams` ou `whatsapp`) do formulário e voltam para a lixeira certa; `IntakeDismissedTable` recebe `source` e mostra o aviso de exclusão com o nome do canal. A lixeira de e-mails continua igual (origem padrão `email`).
- **Textos**: o aviso de dispensa nas caixas de entrada do WhatsApp e do Teams passou a dizer que a conversa está na lixeira do módulo, de onde pode voltar, além de voltar sozinha com mensagem nova.

### Rodada 201 — Legendas recolhíveis em Configurações de e-mail

- As legendas dos cartões de **Configurações de e-mail** viraram blocos recolhíveis, no mesmo padrão do catálogo do Painel 2: `<details open>` com um `<summary>` clicável. Começam abertas; recolher deixa só a linha **Legenda** na tela.
- Componente novo `components/collapsible-note.tsx` (`CollapsibleNote`), usado nas legendas de **E-mail remetente**, **Intervalo entre análises**, **Modelos de e-mail**, **Prompt da análise das entradas**, **Prompt da análise das saídas**, **Variáveis do modelo** e **Como a IA lê o modelo**.
- As dicas de campo (por exemplo “Cada linha é uma regra” e o aviso em amarelo do Graph) continuam fixas.

### Rodada 200 — Prioridades resumidas no Status do serviço

- O quadro **Status do serviço** mostrava só se a I.A. estava ligada, qual atendia, quantas configurações existiam e quantas estavam prontas. As prioridades salvas em **Análise por I.A.** não apareciam ali.
- `ServiceStatus` ganhou a prop opcional `summary`, um bloco abaixo da lista. Em Configurações de I.A., o bloco **Prioridade por serviço** mostra uma linha por serviço (Chamados, E-mails, Chats do Teams e WhatsApp) com a fila salva separada por `→`; sem fila, mostra **Automático**. O texto fica em 11 px, alinhado à direita e com `title` para o valor completo.
- Nada foi gravado nem lido do banco: o resumo usa as mesmas funções da caixa de Análise por I.A. (`aiProviderPriority` e `aiProviderLabel`).

### Rodada 199 — Ações dentro da lista do Status das I.A.

- O quadro **Status das I.A.** mostrava os provedores na tabela e repetia os mesmos nomes numa lista de botões abaixo dela. A lista de baixo saiu (`providerActions`).
- `ServiceStatus` ganhou a prop opcional `action` em cada item e a coluna **Ações**, que só aparece quando alguma linha tem botões. Em Configurações de I.A., cada linha do Status das I.A. traz **Testar** (`AiTestDialog compact`) e **Ativar**/**Desativar** (`setAiProviderEnabledAction`).
- O botão geral **Desativar** do quadro Status do serviço continua no rodapé da caixa, alinhado à base.

### Rodada 198 — Caixas de status do mesmo tamanho

- Na coluna **Status** do quadro **Status do serviço** (e do **Status das I.A.**), cada caixa crescia conforme o texto (`cellTag` tem só largura mínima): “Ativada” ficava menor que “Microsoft Copilot”.
- Em `components/service-status.tsx`, o selo recebeu **largura fixa `w-40`** (10 rem), com o texto interno em `min-w-0 truncate` e `title` com o valor completo. Todas as caixas da coluna ficam do mesmo tamanho em qualquer tela que use o componente.

### Rodada 197 — Botão Desativar da I.A. no fundo da caixa

- Em **Administração → Configurações → I.A.**, o botão **Desativar** (ou **Ativar**) ficava logo abaixo da lista de **Status do serviço** e não no fundo do cartão, porque o rodapé do `ServiceStatus` vinha antes da nota e o cartão não era uma coluna flexível.
- `components/service-status.tsx` passou a montar o cartão como `flex flex-col`, com a nota antes do rodapé e o rodapé com `mt-auto`: como a grade usa `items-stretch` e os cartões têm `h-full`, o botão fica alinhado à parte inferior da caixa, na mesma altura do cartão ao lado. Vale para os dois quadros da tela (Status do serviço e Status das I.A.) e para as outras telas que usam o mesmo componente.

### Rodada 196 — Títulos das caixas em negrito

- Todos os títulos de caixa (`h2` e `h3` dentro dos cartões, dos quadros do painel, das listas e dos modais) passaram de `font-semibold` para **`font-bold`**. São 79 títulos em `app/` e `components/`; nenhum ficou em semibold.
- O rótulo dos cartões de resumo do painel (`StatCard`, em `components/ui.tsx`) era `font-medium` em cinza; passou a `font-bold text-slate-700`, para o título da caixa ficar em negrito como os demais.
- Títulos de página (`h1`) e o texto dos botões não mudaram.

### Rodada 195 — Endereço de retorno de chamada visível na caixa

- Em Administração → Configurações → WhatsApp, o administrador primário via a caixa **URL de retorno de chamada (Callback URL)** vazia quando nenhum endereço estava fixado: o valor em uso só aparecia como texto de exemplo e na linha “Em uso agora”. Agora a caixa já vem preenchida com o endereço em uso (`fixed || detected`), pronto para copiar para o painel da Meta.
- O texto de ajuda passou a dizer que o campo traz o endereço em uso (fixado ou do host do acesso), que ele precisa terminar com `/api/whatsapp/webhook` e que salvar o valor fixa o endereço. O botão **Usar endereço automático** continua a limpar o endereço fixo.

### Rodada 194 — WhatsApp: histórico do dia, coluna Origem e dispensar

- **De onde vem o histórico**: da leitura no código, não do prompt. `whatsappDayConversation` (em `lib/whatsapp.ts`) lê `whatsapp_messages` do mesmo número entre a meia-noite e a meia-noite do dia local e devolve as mensagens em ordem, com “Cliente”/“Equipe” e a hora. O prompt de Administração → Configurações → WhatsApp (`whatsapp_intake_instructions`) só diz à IA como classificar; ele não controla o que é lido nem por quanto tempo.
- **Análise com o dia inteiro**: `whatsappMessageText` passou a mandar à IA essa conversa do dia em vez de só a mensagem clicada, então “Gerar chamado” considera o que o cliente e a equipe escreveram no dia.
- **Clique na mensagem**: a janela de leitura do WhatsApp mostra a conversa do dia, buscada na hora em `GET /api/whatsapp/history?id=<entrada>` (só entrada do próprio usuário). A rota devolve 401 sem sessão. O botão da linha aparece mesmo antes da análise.
- **Coluna Origem**: saiu da caixa de entrada do WhatsApp (`showSource={false}` na tabela e no seletor de colunas), porque todas as linhas são do mesmo canal. E-mail, caixa de saída e Teams continuam com a coluna.
- **Dispensar no WhatsApp e no Teams**: o botão **Dispensar** da caixa de entrada de e-mails passou a valer nas duas telas. A ação `dismissIntakeItemAction` devolve para a caixa certa (`origem` no formulário) e o aviso diz que a conversa só volta com mensagem nova. No WhatsApp cada mensagem nova já é uma entrada nova; no Teams o id é o do chat, então `syncMicrosoftIntake` reabre a mesma linha quando chega mensagem com horário mais novo (`reopenTeamsItem`). Os números de “Chamados abertos” e “Aguardando chamado” passaram a ignorar as entradas dispensadas.

### Rodada 193 — Sessão encerrada por 30 minutos de inatividade

- **Regra**: quem não é o administrador primário perde a sessão depois de **30 minutos sem nenhum pedido autenticado**. O administrador primário (`users.is_primary = 1`) continua com a sessão de 7 dias, sem corte por inatividade.
- **Schema v55**: `sessions.last_seen_at` guarda o último pedido autenticado (`upgradeToV55`, `ALTER TABLE sessions ADD COLUMN`). Sessões criadas antes da migração ficam com valor vazio e começam a contar na primeira verificação; a tabela `sessions` do banco novo já nasce com a coluna.
- **No servidor** (`lib/auth.ts`): `getCurrentUser` compara `last_seen_at` com o agora. Passados mais de `SESSION_IDLE_MINUTES` (30), apaga a linha da sessão e devolve nulo, então `requireUser` manda para `/login`. Cada pedido válido grava `last_seen_at` de novo.
- **Na tela** (`components/session-idle-logout.tsx`, no layout da área logada): depois de 30 minutos sem mouse, teclado, rolagem ou toque, chama `POST /api/session/logout` e abre `/login`. A atividade é compartilhada entre as abas por `localStorage` (`hd_last_activity`), então usar uma aba reinicia o prazo das outras. O componente não é montado para o administrador primário.
- **Rota nova** `POST /api/session/logout`: registra no log “saiu do sistema por inatividade” e apaga a sessão.

### Rodada 192 — Configurações de e-mail: status, remetente e prompts

- **Status do serviço** ficou só com a linha **Microsoft Graph**. As linhas **Remetente**, **Modelos de e-mail** e **Intervalo de análise** saíram do quadro; o remetente continua no cartão ao lado, os modelos na lista e o intervalo no cartão próprio.
- **Como o status é verificado** passou a estar na nota do quadro: ao abrir a tela, o sistema pede um token ao Microsoft Graph com o ID do diretório, o ID do aplicativo e o segredo salvos em Administração → Configurações → I.A.; quando o token volta, o status fica “Autenticando”; o resultado é guardado por 5 minutos e salvar as credenciais descarta o resultado. Sem credenciais, a nota diz o que cadastrar; com recusa, mostra o motivo devolvido pelo login.
- **E-mail remetente**: o selo **Graph autenticando** saiu do cartão e o botão **Salvar remetente** virou **Salvar**, agora ao lado da caixa do e-mail (antes ficava no rodapé, alinhado à direita).
- **Prompts**: os textos dos dois cartões passaram a dizer que **Prompt da análise das entradas** lê a **caixa de entrada** e **Prompt da análise das saídas** lê a **caixa de saída**. O prompt das saídas (`email_outgoing_instructions`) passou a ser usado também em `prepareIntakeTicket` para a origem `email-out`, ao lado do uso já existente na redação (`composeEmailBody`); o texto de fábrica ganhou as duas primeiras linhas sobre a leitura da caixa de saída.
- **Aviso de prévia gerada**: “Prévia gerada. Revise o texto…” aparecia na faixa da lista e de novo na caixa flutuante do modal. A faixa fica oculta quando o modal abre com `?ok=gerado&ver=<id>`; só a caixa flutuante mostra o aviso.

### Rodada 191 — Aviso de insumos com o texto certo

- O aviso de insumos do **Quadro de avisos** dizia “insumo(s) abaixo do mínimo” para itens cujo saldo era **igual** ao mínimo. A regra do sistema é repor quando o saldo chega ao mínimo (`stock <= min_stock`), então o texto passou a dizer **“insumo no estoque mínimo ou abaixo”** (e o plural “insumos no estoque mínimo ou abaixo”).
- A contagem e o link para `?estoque=baixo` não mudaram: continuam incluindo os itens no mínimo.
- O cartão **Reposição pendente** já usava o texto “Insumos no estoque mínimo ou abaixo”.

### Rodada 190 — Segundo prompt em Configurações de e-mail

- **Duas caixas de prompt**: o quadro **Prompt da análise dos e-mails** virou dois quadros lado a lado, com a mesma altura: **Prompt da análise das entradas** (a IA lê os e-mails recebidos e abre chamados: `microsoft_intake_instructions`) e **Prompt da análise das saídas** (a IA escreve os e-mails que o sistema envia: `email_outgoing_instructions`).
- **Novo prompt das saídas**: texto de fábrica em `DEFAULT_EMAIL_OUTGOING_INSTRUCTIONS`, para o tom, o tamanho do texto, os dados que não podem mudar, a tabela de itens e a assinatura. A ação `saveEmailOutgoingInstructionsAction` valida pelo menos 20 caracteres, registra no log e volta para `?ok=instrucoes-saida`.
- **Uso na geração do corpo**: `composeEmailBody` (em `lib/email.ts`) passou a enviar o prompt das saídas junto das regras técnicas de ``INSTRUCOES_CORPO`` ao provedor de I.A. Sem valor salvo, vale o texto de fábrica.

### Rodada 189 — Quadros do painel ocupam a largura toda

- **Painel principal**: as duas fileiras de quadros (**resumos** e **quadros do painel**) deixaram de usar colunas fixas (`grid`) e passaram a usar `flex flex-wrap` com `flex-1`. Quantos quadros ficarem visíveis, eles se dividem na largura do painel e o último termina na mesma margem da lista da caixa de entrada de e-mails (1240 px numa tela de 1280 px).
- Com quatro resumos visíveis ficam quatro por linha; com dois, cada um ocupa metade da largura, sem sobra à direita.

### Rodada 188 — Larguras da tabela de itens do e-mail de requisição

- **Larguras das colunas**: a tabela **Item / Descrição / Quantidade / Especificação-Marca** do e-mail de requisição de insumos passou a usar as larguras da imagem de referência: **Item 19%**, **Descrição 26,5%**, **Quantidade 22%** e **Especificação/Marca 23%**, com a tabela em `table-layout:fixed`. Numa tabela de 528 px as colunas ficam com 114, 152, 128 e 134 px, como na imagem.
- **Cabeçalho em 11 px**: "Especificação/Marca" fica em uma linha só na coluna.
- **Largura em porcentagem**: `keepWidth` (em `fitItemsTable`) passou a aceitar `width` em `px` ou em `%`, e repete o valor no atributo `width` da célula.
- **Vale para a prévia e para o envio**: a função `itemsTableWidths` (em `lib/email.ts`) roda dentro de `fitItemsTable`, que já é usada por `emailPreviewHtml` e por `outlookEmailHtml`. Por isso a mudança vale também para modelos já gravados no banco, sem migração.
- O modelo de fábrica (`EMAIL_REQUISITION_BODY`, em `lib/db.ts`) e a tabela de reserva (`itemsListHtml`) usam as mesmas larguras.

### Rodada 187 — Listas compactas, teste sob clique e dropdown de serviço

- **Listas compactas**: os quadros **Status do serviço** e **Status das I.A.** (Administração → Configurações → I.A.) passaram a mostrar a tabela com três colunas: **Nome**, **Descrição do serviço** e **Status**. A coluna de ações saiu da lista.
- **Botões fora da lista**: o **Desativar**/**Ativar** da análise por IA ficou no fim do quadro **Status do serviço**, alinhado à direita. Os botões **Testar** e **Ativar**/**Desativar** de cada I.A. ficaram no fim do quadro **Status das I.A.**, no mesmo alinhamento.
- **Teste só no clique**: abrir a janela de teste de uma I.A. não dispara mais a chamada ao provedor. O teste começa quando o usuário clica em **Iniciar teste** na janela.
- **Dropdown de serviço**: o quadro **Análise por I.A.** ganhou o seletor **Serviço**, com **Chamados**, **E-mails**, **WhatsApp** e **Chats do Teams**. A tela mostra as opções do serviço escolhido; **Salvar prioridades** grava os quatro de uma vez.
- **Alturas iguais**: os quadros **Conta Microsoft** e **Análise por I.A.** ficam com a mesma altura, e os quadros **Endereço de retorno de chamada** e **Credenciais do envio** (WhatsApp) também.
- `components/service-status.tsx`: a lista perdeu a coluna de ações e ganhou a prop `footer`, para os botões do rodapé.

### Rodada 186 — Quadro Status das I.A. ao lado do Status do serviço

- Em Administração → Configurações → I.A., as quatro linhas dos provedores (**Microsoft 365 Copilot**, **Google Gemini**, **OpenAI** e **Anthropic**) saíram do quadro **Status do serviço** e passaram para um quadro novo, **Status das I.A.**, na mesma linha, ao lado dele.
- O **Status do serviço** ficou com quatro linhas: **Análise por IA**, **I.A. em uso**, **Configurações de API** e **I.As disponíveis**. O aviso “Sem nenhuma I.A. disponível…” passou para o **Status das I.A.**
- Os dois quadros ficaram com a mesma largura (metade da tela). Para o texto caber, as linhas passaram a mostrar o nome e o selo na primeira linha, a descrição embaixo e os botões à direita, abaixo da descrição.
- `components/service-status.tsx` ganhou as props opcionais `title` (`Status do serviço` por padrão) e `layout` (`table` ou `stacked`); as outras telas continuam com a tabela de quatro colunas.

### Rodada 185 — Vercel Blob sem o selo do token

- No cartão **Vercel Blob** de Administração → Banco de dados (`/admin/backup`), a linha **Token de gravação (injetado pela Vercel)** ficou só com o nome. Saiu o selo **Configurado**/**Pendente** que ficava ao lado.
- A situação continua no selo do topo do cartão, que já olha o mesmo token.

### Rodada 184 — Status do serviço do WhatsApp sem a contagem de mensagens

- No **Status do serviço** de Administração → Configurações → WhatsApp, a linha **Mensagens guardadas** saiu. A lista ficou com três linhas: **Endereço de retorno de chamada**, **Token de verificação** e **Credenciais do envio**.
- A descrição do quadro deixou de citar as mensagens guardadas, e a contagem deixou de ser lida na página.

### Rodada 183 — Teste de envio do WhatsApp em modal

- No cartão **Credenciais do envio** (Administração → Configurações → WhatsApp), o quadro **Enviar mensagem** saiu da página e passou para uma janela modal, aberta pelo botão **Teste de envio** no fim do cartão.
- A janela tem os campos **Número** e **Mensagem**, com **Cancelar** e **Enviar**, e fecha no X, no Cancelar e no Esc. O resultado do envio volta para o cartão: **Mensagem enviada pela Cloud API** ou o motivo da recusa da Meta, com o lembrete da janela de 24 horas.
- Sem o ID do número ou o token de acesso, o cartão mostra o aviso **Falta o ID do número ou o token de acesso** e o botão **Enviar** fica desativado.

### Rodada 182 — Teste de verificação sem o botão de nova aba

- No cartão **Endereço de retorno de chamada** (Administração → Configurações → WhatsApp), o botão **Abrir em nova aba** saiu do bloco **Teste de verificação**. Ficou só o botão **Rodar teste**, que faz o `GET` e mostra o resultado na própria tela.
- O endereço completo do webhook continua impresso abaixo dos botões; o link montado com o token deixou de ser gerado.

### Rodada 181 — Análise por I.A. compacta ao lado da Conta Microsoft

- O quadro **Análise por I.A.** ficou mais estreito e subiu para o lado do quadro **Conta Microsoft**, na mesma linha. O **Status do serviço** passou a ocupar a largura toda, no topo.
- Em cada serviço (**Chamados**, **E-mails** e **Chats do Teams**), as três opções agora ficam uma abaixo da outra, com os campos curtos: a posição (**1ª**, **2ª**, **3ª**), o seletor de I.A., o tempo de espera e **s**. Antes eram três colunas largas com o campo de segundos embaixo.
- O tempo de espera continua salvo por serviço e por opção (1 a 120 segundos), com o mesmo envio do formulário.

### Rodada 180 — Status do serviço no topo de todas as telas

- Em **Banco de dados** (`/admin/backup`), o quadro **Status do serviço** saiu do meio da página e passou para o topo, logo depois dos avisos e antes do cartão **Conteúdo do banco atual**.
- As outras quatro telas já abriam com o quadro. Conferi as cinco: em todas, o primeiro cartão da página é o **Status do serviço**.

### Rodada 179 — Um só quadro de status em Configurações de I.A.

- As caixas **Status do serviço** e **Status dos serviços de I.A.** viraram uma só, em `/admin/configuracoes/ia`. A lista tem **Nome**, **Descrição do serviço**, **Status** e **Ações**, com oito linhas: o resumo (Análise por IA, I.A. em uso, Configurações de API, I.As disponíveis) e os quatro provedores.
- **Ações**: o botão **Ativar**/**Desativar** da análise ficou na linha **Análise por IA**; cada provedor mantém **Testar** e **Ativar**/**Desativar**.
- `components/service-status.tsx` voltou a aceitar `action` por linha, mas só mostra a coluna **Ações** quando alguma linha traz botão. As outras quatro telas continuam com três colunas.
- `components/ai-services-status.tsx` foi apagado, junto do selo **Ativada** que ficava no topo da caixa antiga.

### Rodada 178 — Contagem de Configurações de API igual à lista

- No **Status do serviço** de I.A., a linha **Chaves de API** virou **Configurações de API**, com a descrição “Linhas da lista: chaves de API e a configuração da Microsoft”.
- A contagem passou a ser `keys.length + (microsoftListed ? 1 : 0)`, a mesma regra que monta a lista: as chaves salvas mais a linha da Microsoft, quando ela está na lista. Antes contava só as chaves, e a Microsoft ficava de fora.

### Rodada 177 — Status dos serviços de I.A. em lista com colunas

- O cartão **Status dos serviços de I.A.** (`/admin/configuracoes/ia`, componente `components/ai-services-status.tsx`) deixou de ser uma lista solta. Virou tabela com **Nome**, **Descrição do serviço**, **Status** e **Ações**, no mesmo desenho do quadro **Status do serviço**.
- **Descrição do serviço** mostra a observação do provedor e, abaixo, o motivo do selo (conta vinculada, chave salva ou o que falta).
- **Ações** mantém **Testar** e **Ativar**/**Desativar** em cada linha. As duas caixas continuam com papéis diferentes: a de cima resume a análise; a de baixo mostra e testa cada provedor.

### Rodada 176 — Lista de Configurações de API sem a coluna Situação

- A lista de **Configurações de API** (`/admin/configuracoes/ia`, componente `components/ai-keys-list.tsx`) ficou com **Nº**, **Nome**, **Chave da API** e **Ações**. O selo **Em uso** e o selo **Configurada**/**Incompleta** da linha da Microsoft saíram.
- A largura que sobrava na coluna Situação passou para a coluna **Chave da API**, para as ações continuarem estreitas à direita.
- Sem uso, saíram `cellTag` e a leitura de `emailCredentials` da página, que só alimentava o selo da Microsoft.

### Rodada 175 — Limpeza do teste de envio, do status e do Blob

- **Teste de envio do WhatsApp**: saíram as mensagens de erro que só o botão **Reenviar** gerava (`mensagem` e `reenvio`). A ação `resendWhatsappMessageAction` e a leitura de uma mensagem por id (`getWhatsappMessage`) foram apagadas, junto do export em `lib/actions.ts`.
- **`lib/whatsapp.ts`**: saíram `listWhatsappMessages`, a interface `WhatsappMessage`, `whatsappKindLabel` e o mapa `KIND_LABELS`, que ficaram sem uso. O webhook e o envio continuam gravando por `saveWhatsappMessage`; o total da tela usa `whatsappMessageCount`.
- **Status do serviço**: o componente ficou com três colunas e sem o tipo `ReactNode`, que só servia à ação.
- **Vercel Blob**: a variável do selo passou a se chamar `blobReady`, para dizer que ela olha só o token.
- **Imports sem uso**: saíram `formatDateTime` das Configurações de e-mail e `MicrosoftAccountFields` das Configurações do Teams. Conferi os nove arquivos mexidos com um script que compara cada import com o corpo do arquivo; nenhum ficou sem uso.

### Rodada 174 — “I.A. em uso” segue a prioridade da análise

- **Status do serviço de I.A.** (`/admin/configuracoes/ia`): o selo **I.A. em uso** deixou de olhar a chave marcada em Configurações de API. Agora usa `aiTriageConfig("chamados")`, a mesma ordem da análise: a 1ª opção salva em **Análise por I.A.** que consegue analisar agora, depois a 2ª e a 3ª. Sem nenhuma pronta, mostra **Sem chave**.
- Sem prioridade salva, a tela fica em “Automático” e vale a chave em uso, como antes.
- O Copilot só conta como disponível com a conta Microsoft do administrador primário vinculada; sem ela, a fila passa para a próxima I.A. pronta.

### Rodada 173 — Status do serviço sem ações e teste de envio sem a lista de mensagens

- **Status do serviço**: o quadro das cinco telas de configuração perdeu a coluna **Ações**. Ficaram **Nome**, **Descrição do serviço** e **Status**. O componente `components/service-status.tsx` não aceita mais `action` (os botões **Configurar**, **Abrir caixa de entrada** e **Ver conexão** saíram).
- **Teste de envio do WhatsApp**: o quadro **Mensagens** saiu de dentro do cartão das credenciais. O componente `components/whatsapp-send-test.tsx` ficou só com o quadro **Enviar mensagem**; não recebe mais `messages` nem `total`, e a tela não carrega a lista de 20 mensagens para esse quadro.
- A caixa de entrada do WhatsApp continua com a lista de mensagens no módulo WhatsApp.

### Rodada 172 — Selo do Vercel Blob segue o token de gravação

- **Selo do topo**: no cartão **Vercel Blob** de Administração → Banco de dados (`/admin/backup`), o selo **Configurado**/**Não configurado** passou a olhar só o token de gravação (`blobReady = Boolean(blob)`). Antes exigia também o endereço do Blob Store ou o identificador `store_…`, e na Vercel aparecia **Não configurado** mesmo com `BLOB_READ_WRITE_TOKEN` injetado.
- Endereço e identificador do Blob Store continuam na tela só para conferência; o envio de arquivo usa apenas o token.

### Rodada 171 — Status do serviço em lista com colunas

- **Quadro em lista**: o cartão **Status do serviço** passou a ser uma tabela com as colunas **Nome**, **Descrição do serviço**, **Status** e **Ações**. Cada linha é um serviço; o selo de situação usa `cellTag`, e a coluna **Ações** mostra o botão quando existe ou um traço.
- **I.A.**: análise por IA, I.A. em uso, chaves de API e I.As disponíveis; sem ação.
- **E-mail**: Microsoft Graph (com o botão **Configurar**, que abre Configurações → I.A.), remetente, modelos de e-mail e intervalo de análise.
- **Teams**: conta Microsoft (com **Configurar**), Microsoft Graph, intervalo de análise e última leitura.
- **WhatsApp**: endereço de retorno de chamada, token de verificação, credenciais do envio e mensagens guardadas (com **Abrir caixa de entrada**).
- **Banco de dados**: Turso (com **Ver conexão**, que desce até o quadro da conexão) e Vercel Blob.
- O componente `ServiceStatus` recebe `items` (nome, descrição, status, tom e ação opcional) e `note`; o selo geral do topo saiu.

### Rodada 170 — Status do serviço nas cinco telas de configuração

- **Quadro único**: cada tela de configuração passou a mostrar o cartão **Status do serviço** no topo, com um selo da situação geral e quatro dados que explicam o selo. O desenho fica em `components/service-status.tsx` (`ServiceStatus`), com os tons `ok`, `warn`, `off` e `error`.
- **I.A.** (`/admin/configuracoes/ia`): selo **Operando**, **Sem chave** ou **Desativada**; mostra a análise ligada ou não, a I.A. em uso, as chaves cadastradas e quantas I.As estão disponíveis.
- **E-mail** (`/admin/email/configuracoes`): selo **Operando**, **Falha na autenticação** ou **Não configurado**; mostra o Microsoft Graph, o remetente salvo, os modelos de e-mail e o intervalo entre análises.
- **Teams** (`/admin/teams/configuracoes`): selo **Operando**, **Falta vínculo** ou **Não configurado**; mostra a conta Microsoft (ou o endereço dela), o Graph, o intervalo entre análises e a última leitura. O erro da última leitura aparece como observação.
- **WhatsApp** (`/admin/configuracoes/whatsapp`): selo **Operando**, **Falta credencial** ou **Sem token**; mostra o tipo de endereço (fixo ou automático), o endereço em uso, o token de verificação, as credenciais do envio e as mensagens guardadas.
- **Banco de dados** (`/admin/backup`): o quadro que já existia passou a se chamar **Status do serviço**, com Turso e Vercel Blob.

### Rodada 169 — Teste de envio sem modal

- **Modal removido**: o teste de envio do WhatsApp não abre mais janela. O conteúdo dos dois quadros (**Enviar mensagem** e **Mensagens**) passou a ficar direto na tela, dentro do quadro **Teste de envio** do cartão **Credenciais do envio** (`/admin/configuracoes/whatsapp`).
- **Quadro Enviar mensagem**: número, texto em área de três linhas e botão **Enviar** pela Cloud API, em coluna única no cartão lateral. O resultado (enviada, dados faltando ou recusa da Meta) aparece acima do formulário.
- **Quadro Mensagens**: a lista continua com data, direção, número com nome, texto e o botão **Reenviar** em cada linha, com rolagem interna. As colunas Nome e Tipo saíram e o nome passou para baixo do número, para a tabela caber na meia largura.
- Componente novo `components/whatsapp-send-test.tsx` (sem `ModalForm`); `components/whatsapp-send-test-modal.tsx` foi apagado.

### Rodada 168 — Cada teste dentro do seu quadro, lado a lado

- **Teste de verificação dentro do quadro de endereço**: o teste saiu do cartão **Testes** e agora fica no fim do cartão **Endereço de retorno de chamada** (Administração → Configurações → WhatsApp), abaixo do token de verificação. Ele confere exatamente o endereço e o token desse cartão: faz o `GET` com `hub.mode=subscribe`, o token salvo e `hub.challenge=12345`, e mostra o selo **Aprovado**/**Recusado** com status, tempo e texto devolvido.
- **Teste de envio dentro do quadro de credenciais**: o modal do **Teste de envio** passou para o fim do cartão **Credenciais do envio**, abaixo dos campos do ID do número, do token de acesso e da chave secreta. O selo **Pronto para enviar**/**Falta credencial** continua no topo do cartão.
- **Cartões lado a lado**: **Endereço de retorno de chamada** e **Credenciais do envio** ficam em duas colunas a partir de `lg` (`grid items-start gap-3 lg:grid-cols-2`) e empilhados em telas menores. O cartão **Testes** deixou de existir, e os campos das credenciais passaram a ficar um por linha dentro da coluna.

### Rodada 167 — Endereço do WhatsApp, token do Blob e testes na mesma caixa

- **Token do Vercel Blob fora da tela**: o campo **Token de gravação do Vercel Blob** saiu de Administração → Banco de dados (`/admin/backup`), porque a Vercel injeta `BLOB_READ_WRITE_TOKEN` no ambiente do projeto. O quadro passou a explicar isso, o selo do token virou **injetado pela Vercel** e a ação `saveDatabaseConnectionAction` deixou de ler `blob_token`. As variáveis de ambiente continuam valendo no lugar do arquivo local.
- **URL de retorno de chamada só para o administrador primário**: o campo passou a ser editável apenas para quem tem `users.is_primary = 1`. O primário salva um endereço fixo com **Salvar endereço** (`saveWhatsappCallbackUrlAction`, chave `whatsapp_callback_url` em `app_settings`) e volta ao host do acesso com **Usar endereço automático**; os demais administradores veem o campo desabilitado e a ação recusa a troca (`erro=callback_permissao`). O endereço precisa começar com `http(s)://` e terminar em `/api/whatsapp/webhook` (`erro=callback`, `erro=callback_caminho`).
- **Texto técnico do endereço**: o cartão explica que é o endereço do site que a Meta “bate” quando o cliente manda mensagem: ela faz um `POST` em `/api/whatsapp/webhook` com texto, número e nome do perfil, e esse caminho grava a mensagem e a traz para a caixa de entrada.
- **Texto técnico do token**: a ajuda do **Token de verificação** diz que a Meta manda o valor em `hub.verify_token`, que o código compara com o token salvo (ou `WHATSAPP_VERIFY_TOKEN`) e que a resposta é `200` com o `hub.challenge` quando confere, ou `403` quando não confere.
- **Botão alinhado**: o botão **Salvar token** passou para a mesma linha do campo editável, com `flex` sobre o `input`, em vez de ficar na base do texto de ajuda.
- **Testes na mesma caixa**: o aviso de 403 e o botão que abria o teste em outra aba saíram do cartão de endereço. Um único cartão **Testes** reúne o **Teste de verificação** e o **Teste de envio** (o botão do modal saiu do topo da página). O teste de verificação virou ação de servidor `testWhatsappWebhookAction`: faz o mesmo `GET` da Meta no endereço em uso e mostra status, tempo e texto devolvido na própria tela, com o selo **Aprovado**/**Recusado**; o link **Abrir em nova aba** continua no cartão.
- **Teste de envio**: o modal recebeu o estado das credenciais (`ready`) e mostra um aviso quando falta o ID do número ou o token de acesso, antes de qualquer envio.

### Rodada 166 — Teste de envio do WhatsApp em modal

- **Botão Teste de envio** no topo de Administração → Configurações → WhatsApp (`/admin/configuracoes/whatsapp`), ao lado do título. Ele abre um modal com os dois quadros que antes ficavam soltos na tela: **Enviar mensagem** e **Mensagens**.
- **Quadro Enviar mensagem**: número e texto, com o botão **Enviar** pela Cloud API. O resultado (enviada, dados faltando ou recusa da Meta) aparece dentro do próprio modal: a ação volta com `?teste=1&ok=…` ou `?teste=1&erro=…` e a janela reabre aberta.
- **Quadro Mensagens**: lista com Nº, Data, Direção, Número, Nome, Tipo, Mensagem e a coluna **Ações**, com o botão **Reenviar** em cada linha de texto. O reenvio usa `resendWhatsappMessageAction`, que lê a mensagem por `getWhatsappMessage` e manda o mesmo texto para o mesmo número.
- Os avisos de envio saíram do topo da tela e passaram para o modal; a página manteve só os avisos de token, credenciais e prompt.
- Componente novo: `components/whatsapp-send-test-modal.tsx`, com o `ModalForm` do projeto (X, Esc e clique fora do conteúdo não fecha).

### Rodada 165 — Botão Configurações fora da caixa de entrada do WhatsApp

- O botão **Configurações** saiu do quadro **Últimas entradas analisadas** da caixa de entrada do WhatsApp (`/admin/whatsapp/entrada`). O botão **Verificar** continua no mesmo lugar, e a tela ainda aponta o caminho de Administração → Configurações → WhatsApp nos textos de ajuda e na dica do quadro.
- Os imports que só serviam ao botão (`Link`, `WHATSAPP_SETTINGS_PATH`, `buttonSecondary` e `Icon`) saíram da página.

### Rodada 164 — Caixa de saída de e-mails e módulo WhatsApp

- **Caixa de saída**, logo abaixo de **Caixa de entrada** na cascata E-mail (`/admin/email/saida`): a IA lê os e-mails da pasta de enviados da conta Microsoft vinculada (`listMicrosoftSentEmails`, Graph `/me/mailFolders/sentitems/messages`) e a tela repete a caixa de entrada — busca, filtro de situação, colunas, leitura da mensagem em modal e **Gerar chamado**. Quem escreveu a mensagem é o dono da conta vinculada, e o chamado nasce com o canal E-mail. A verificação tem botão próprio e só roda quando pedida; a coluna da lista mostra **Para:** com os destinatários.
- **Módulo WhatsApp** no menu, abaixo de Teams, com a cascata **WhatsApp → Caixa de entrada** (`/admin/whatsapp/entrada`). O botão **Verificar** lê as mensagens recebidas guardadas pelo webhook em `whatsapp_messages` (`syncWhatsappIntake`) e registra cada uma em `microsoft_intake_items` com a origem `whatsapp`, sem abrir chamado. A tela mostra chamados abertos, aguardando chamado e mensagens recebidas, com busca, filtro, leitura em modal e **Gerar chamado**; o chamado usa o canal de WhatsApp do cadastro.
- **Prompt próprio do WhatsApp** em Administração → Configurações → WhatsApp (`whatsapp_intake_instructions`), com o texto de fábrica em `DEFAULT_WHATSAPP_INTAKE_INSTRUCTIONS` e a ação `saveWhatsappIntakeInstructionsAction`. A análise das mensagens do WhatsApp tem provedor de I.A. próprio (`ai_provider_whatsapp`, tarefa `whatsapp`).
- **Schema v54**: `microsoft_intake_items.source` passou a aceitar `email-out` e `whatsapp`; a tabela foi reconstruída com os mesmos dados em `upgradeToV54` porque o SQLite não altera um `CHECK` existente.
- A caixa de saída e o WhatsApp ficam fora da verificação automática: a leitura acontece no clique em **Verificar** de cada tela.

### Rodada 163 — Integração do WhatsApp: 403 da Meta, credenciais e envio

- **Causa do 403 na verificação**: o token digitado no painel da Meta não era o mesmo token salvo no site (a tela gera um valor aleatório na primeira abertura, e o valor antigo continuava no banco). O `GET` de `/api/whatsapp/webhook` passou a comparar o token recebido com o valor salvo **e** com `WHATSAPP_VERIFY_TOKEN` do ambiente, sem espaços nas pontas: quem usa a variável da Vercel não fica preso ao valor aleatório do banco (`whatsappVerifyTokenMatches`).
- **Ajuda na própria tela**: a tela de Configurações → WhatsApp ganhou o aviso de como resolver o 403 e o botão **Abrir teste de verificação**, que abre a mesma chamada da Meta com o token salvo e o `hub.challenge=12345`; se aparecer 12345, o endereço está certo e o que falta é igualar o token na Meta.
- **Credenciais do envio** em `app_settings`: `whatsapp_phone_number_id`, `whatsapp_access_token` e `whatsapp_app_secret`, com `WHATSAPP_PHONE_NUMBER_ID`, `WHATSAPP_ACCESS_TOKEN`, `WHATSAPP_APP_SECRET` e `WHATSAPP_API_VERSION` como alternativa do ambiente. A ação `saveWhatsappCredentialsAction` valida o ID (só dígitos), exige 20 caracteres no token e 16 no segredo quando preenchidos, e mantém o valor salvo quando o campo vem em branco. A tela mostra só o fim do token e do segredo.
- **Envio de texto** por `sendWhatsappText` em `lib/whatsapp.ts`: `POST https://graph.facebook.com/{versão}/{Phone Number ID}/messages` com o texto livre, limite de 15 s, número normalizado (só dígitos; 10 ou 11 dígitos recebem o 55) e o motivo da recusa da Meta de volta na tela. A ação `sendWhatsappMessageAction` grava a mensagem enviada e registra a operação no log geral, sem guardar o texto. A tela tem o quadro **Enviar mensagem**, com o lembrete da janela de 24 horas.
- **Assinatura dos eventos**: com o segredo do app salvo, o `POST` do webhook confere `X-Hub-Signature-256` (HMAC-SHA256 do corpo cru) e recusa com 401 o evento sem assinatura válida; sem segredo salvo, o primeiro teste continua funcionando sem essa exigência.
- **Schema v53**: coluna `direction` (`in`/`out`, padrão `in`) em `whatsapp_messages`, criada em `upgradeToV53`; a lista da tela ganhou a coluna **Direção** com os selos **Recebida** e **Enviada**.

### Rodada 162 — Endereço de retorno de chamada (webhook) do WhatsApp

- **Endereço novo**: `GET` e `POST` em `/api/whatsapp/webhook` (`app/api/whatsapp/webhook/route.ts`). O `GET` responde à verificação da Meta: com `hub.mode=subscribe` e o `hub.verify_token` igual ao token salvo, devolve o `hub.challenge` com status 200; token diferente ou ausente devolve 403. O `POST` recebe os eventos da conta WhatsApp Business, guarda cada mensagem (número, nome do perfil, tipo e texto) em `whatsapp_messages` e responde 200 com `EVENT_RECEIVED`; eventos de outro tipo são ignorados com 404.
- **Token de verificação** em `app_settings` (`whatsapp_verify_token`). Ele é criado na primeira abertura da tela e pode ser trocado; sem valor no banco, vale `WHATSAPP_VERIFY_TOKEN` do ambiente.
- **Tela nova** em Administração → Configurações → **WhatsApp** (`/admin/configuracoes/whatsapp`, só administrador): mostra a **URL de retorno de chamada** montada com o endereço público da requisição, o campo do **token de verificação** com o botão **Salvar token** e a lista **Mensagens recebidas** (últimas 20, com Nº, Recebida em, Número, Nome, Tipo e Mensagem, no padrão de retângulos das colunas). A ação `saveWhatsappVerifyTokenAction` grava o token, registra no log geral e volta para a tela com `ok=token`; token com menos de 6 ou mais de 120 caracteres volta com `erro=token`.
- **Schema v52**: tabela `whatsapp_messages` (id, received_at, phone, name, kind, body), criada em `upgradeToV52` em `lib/db.ts`; ela entra no backup pelo mesmo mecanismo das demais tabelas.
- O endereço é do próprio site: a Meta não fornece a URL. No painel da Meta, em WhatsApp → Configuração da API, a URL e o token desta tela são colados em **URL de retorno de chamada** e **Verificar token**.

### Rodada 161 — Contorno do quadro de avisos sempre vermelho

- **Quadro de avisos** do painel: o contorno piscante passou a ser **vermelho** com qualquer quantidade de avisos (1 ou mais). Antes, 1 ou 2 avisos piscavam em amarelo e só 3 ou mais piscavam em vermelho. Sem avisos, o contorno continua verde fixo. A animação `notice-blink-attention` (amarela) saiu de `app/globals.css` e a classe `.notice-board-attention` usa a animação vermelha `notice-blink-urgent`.

### Rodada 160 — Situação das configurações de API

- **Coluna Situação** do quadro **Configurações de API** (tela de I.A.): os selos **Em uso** e **Configurada/Incompleta** passaram a usar o retângulo padrão `cellTag`, com largura mínima comum, altura de 28 px, texto centralizado e contorno (`ring`). Antes eram caixas sem contorno e com altura variável.

### Rodada 159 — Retângulos iguais em todo o site

- **Log geral do sistema**: a coluna **Tipo** deixou de ser um selo oval e passou a usar o retângulo padrão `cellTag`, com largura mínima comum, altura de 28 px, recuo nas laterais e texto centralizado.
- **Selos de chamados**: `StatusBadge`, `SlaBadge`, `RoleBadge` e `PriorityBadge` usam o mesmo retângulo de `cellTag`; o formato oval (`rounded-full`) saiu desses selos. A lista de chamados, a lixeira, os rascunhos e as telas de detalhe ficam com o mesmo desenho.
- **Outras colunas**: **Tipo** das movimentações de insumos, **Alteração** das movimentações de equipamentos, **Papel** dos usuários (selo Primário), **Itens** e **Para/Cc** dos e-mails e os selos de situação de Turso e Vercel Blob em **Backup** seguem a mesma regra. As larguras `min-w-14` e `min-w-16` subiram para `min-w-20` para as colunas vizinhas ficarem iguais.
- Validação: `npx tsc --noEmit` e `npx next build` passaram; `/admin/logs`, `/relatorios/insumos`, `/admin/equipamentos/movimentacoes`, `/usuarios`, `/admin/backup` e `/chamados` responderam 200 na instância 3001 com as classes novas no HTML.

### Rodada 158 — Retângulos das colunas com largura automática

- **Regra única**: toda coluna de lista que mostra um valor dentro de um retângulo (situação, saldo, tipo, contagem e papel) usa largura mínima comum e recuo nas laterais, como no papel em `components/ui.tsx`. O retângulo cresce conforme o texto e não corta valores longos; as linhas continuam alinhadas pela largura mínima.
- **Chips padronizados**: `cellTag` (retângulo de 28 px, fonte pequena) e `cellTagLarge` (retângulo de 32 px, fonte média) ficaram em `components/ui.tsx`. As larguras fixas `w-24`, `w-20`, `w-16` e `w-14` viraram `min-w-24`, `min-w-20`, `min-w-16` e `min-w-14` com `px-2`, `px-2.5` ou `px-3`.
- **Onde mudou**: coluna Saldo, Mínimo, Tipo e Qtd. dos insumos e das movimentações; contagem de anexos dos rascunhos; consumos e situação das impressoras; situação dos equipamentos; itens e destinatários dos e-mails; colunas de resposta e solução das filas; usuários dos setores, filiais das cidades e contagem de anexos; situação dos usuários e papel (Ativo/Inativo, Administrador e afins); status, prioridade e SLA dos chamados, inclusive o rótulo “Aguardando”, que usa fonte menor para caber.

### Rodada 157 — Teste de I.A. por serviço e canal

- **Quadro Status dos serviços de I.A. mais compacto**: cada provedor ocupa uma linha, com o nome, o selo (Disponível, Indisponível ou Desativada), o motivo curto e os botões **Testar** e **Desativar/Ativar**. A nota longa do provedor e a contagem de chaves saíram da linha.
- **Teste no modal**: o botão **Testar** abre o antigo modal de teste, agora por provedor. Ele tem dois campos: **Serviço** (leitura da entrada, elaboração do relato e autopreenchimento do chamado) e **Canal** (e-mail, Teams, WhatsApp e site). O teste usa a chave daquela I.A., mesmo que ela esteja desativada, e não segue a ordem de prioridade de “Análise por I.A.”.
- **Etapas**: o modal mostra serviço e canal, chave e configuração, chamada ao provedor com a latência, resposta recebida e resultado. Leitura mostra se a mensagem foi reconhecida como pedido de suporte; elaboração mostra o texto reescrito; autopreenchimento mostra categoria, prioridade, criticidade, fila, filial e equipamento, com aviso dos campos fora do cadastro.
- **Rota `/api/ai-test`**: passou a receber `provider`, `service` e `channel` e a usar `aiProviderTestConfig`, então o teste vale também para uma I.A. desativada. A elaboração usa `probeAiRevision`, novo em `lib/ai-triage.ts`, que devolve o texto, a latência e o erro do provedor.
- O teste por provedor da rota `/api/ai-test/provider` continua disponível; ele deixa de ser usado pelo botão da tela.

### Rodada 156 — Dashboard, rascunhos na lixeira, relatórios e telas de configuração

- **Rota `/dashboard`**: o painel de quadros saiu de `/painel-2` e agora abre em `/dashboard`; o item do menu aponta para o endereço novo. O caminho antigo não existe mais.
- **Rascunhos no menu de Chamados**: a cascata **Chamados** passou a ter **Lista de Chamados**, **Rascunhos** e **Lixeira**. A lista de rascunhos deixou de ser uma aba da Lixeira.
- **Lixeira dos rascunhos**: excluir um rascunho agora só o move para a lixeira (coluna `ticket_drafts.deleted_at`, schema 51). Ele aparece na aba **Rascunhos Excluídos** de `/chamados/excluidos/rascunhos`, com **Restaurar** e **Excluir em definitivo**. Só a exclusão definitiva apaga o registro e os anexos. O administrador vê a lixeira de todos.
- **Abas renomeadas**: na Lixeira de chamados, **Rascunhos** passou a **Rascunhos Excluídos**; na Lixeira de e-mails, **Mensagens excluídas** passou a **Rascunhos Excluídos**.
- **Relatórios**: o hub `/relatorios` ficou só com **Abrir relatório**; o botão **Baixar CSV** existe apenas dentro de cada relatório, junto de **Exportar CSV**. Os botões de voltar **← Relatórios** saíram das quatro telas de relatório.
- **Banco de dados**: o quadro **Banco na nuvem (Turso)** virou dois quadros, **Turso** e **Vercel Blob**, cada um com os próprios campos, o próprio selo e o próprio **Salvar**. O quadro **O que muda na Vercel** saiu e entrou **Status dos serviços**, com a situação do Turso e do Vercel Blob.
- **Tamanhos**: o campo **Tamanho do banco em disco** saiu. Entraram **Tamanho do banco (Turso)** (páginas × tamanho da página do banco em uso) e **Tamanho do banco (Vercel Blob)** (soma dos arquivos lidos com o token de gravação).
- **Restauração com quadro de carregamento**: ao confirmar, a tela mostra um quadro fixo com roda de carregamento, o texto “Restaurando o banco de dados…” e a barra de progresso até o fim.
- **E-mail remetente**: o campo **E-mail remetente de reserva** passou a **E-mail remetente** e continua editável apenas pelo administrador primário. Conta sem e-mail no cadastro não envia mais e-mail pelo endereço configurado: a prévia e o envio param com a mensagem `sem-remetente`.
- **I.A.**: o quadro **Análise de chamados por IA** virou **Status dos serviços de I.A.**, com uma linha por provedor, **Testar** individual (rota `/api/ai-test/provider`) e **Ativar/Desativar** individual (preferência `ai_disabled_providers`). Uma I.A. desativada não analisa nada, mas mantém a chave e a prioridade. O quadro **Legenda: qual I.A. analisa qual serviço** e as linhas **Ordem efetiva agora:** saíram.
- Validação: `npx tsc --noEmit` e `npx next build` passaram. Na instância 3001, `/dashboard`, `/chamados/rascunhos`, `/chamados/excluidos`, `/chamados/excluidos/rascunhos`, `/relatorios`, `/relatorios/chamados`, `/relatorios/equipamentos`, `/admin/backup`, `/admin/configuracoes/ia` e `/admin/email/configuracoes` responderam 200. Um rascunho de teste apareceu na lista de rascunhos, saiu dela ao receber `deleted_at` e apareceu na aba Rascunhos Excluídos com **Restaurar** e **Excluir em definitivo**; o registro foi apagado depois do teste.

### Rodada 155 — Restauração em pedaços: fim do erro 413 na Vercel

- **Erro**: `413 FUNCTION_PAYLOAD_TOO_LARGE` ao restaurar o arquivo exportado. A Vercel recusa requisições acima de 4,5 MB antes de elas chegarem ao sistema, e um backup com fotos e vídeos passa disso com facilidade.
- **Envio em pedaços**: a tela **Restaurar backup** agora divide o arquivo no navegador em pedaços de 1 MB, manda cada pedaço para `/api/admin/backup/import/chunk` e, no fim, chama `/api/admin/backup/import/finish`. O servidor junta os pedaços na ordem e restaura. O tamanho do arquivo deixa de ser um limite (até 500 MB).
- **Onde ficam os pedaços**: nas tabelas novas `backup_uploads` e `backup_upload_parts` (schema 50), que não entram no arquivo exportado. Pedaços de envios abandonados há mais de um dia são apagados no envio seguinte.
- **Sessão preservada**: a restauração troca a tabela de sessões pelo conteúdo do arquivo; agora a sessão de quem restaurou volta no fim, sem jogar a pessoa na tela de login.
- **Tela**: barra de progresso e mensagem de erro do servidor na própria página, sem recarregar. A rota antiga de arquivo único continua aceitando arquivos pequenos.
- **Testes**: no banco local, backup de 273 KB em 3 pedaços de 100 KB → `{"ok":true,"uploads":52}`; arquivo de 4,26 MB em 5 pedaços de 1 MB → `{"ok":true,"uploads":53}`; contagens mantidas (13 usuários, 20 chamados, 27 equipamentos), pedaços apagados e sessão válida depois. No Turso, 2 pedaços de 1 MB gravaram em 3,9 s e 0,9 s, o schema migrou para 50 e os pedaços foram apagados. `npx tsc --noEmit` e `npx next build` sem erro.
- **Ainda pendente**: o token `vercel_blob_rw_…` continua necessário para gravar fotos e anexos no Blob; sem ele a restauração de arquivos no site publicado não grava nada.

### Rodada 154 — Backup grande na Vercel: exportar sem os arquivos

- **Erro**: ao enviar o arquivo em `/api/admin/backup/import`, o site publicado devolve `413 FUNCTION_PAYLOAD_TOO_LARGE`. A Vercel recusa qualquer requisição acima de 4,5 MB antes de ela chegar ao sistema — um backup com fotos e vídeos passa disso com facilidade.
- **Escolha na exportação**: o botão **Exportar backup** virou um formulário com a opção **Incluir fotos, prints e vídeos**. Desmarcada — o padrão quando o banco é o da nuvem — o arquivo leva só as 44 tabelas e o log geral: no banco local, 197 KB contra 273 KB com os arquivos.
- **Aviso na tela**: o quadro **Restaurar backup** mostra o limite de 4 MB do site publicado e pede para exportar sem as fotos quando o arquivo passar disso.
- **Testes**: a exportação com e sem arquivos respondeu 200; a restauração do arquivo sem arquivos redirecionou para `?restaurado=1&arquivos=0` e manteve as contagens (13 usuários, 20 chamados, 27 equipamentos, log preservado). `npx tsc --noEmit` e `npx next build` sem erro.
- **Limite conhecido**: o backup com fotos e vídeos ainda não pode ser restaurado pelo site publicado. Isso passa a caber quando o token de gravação do Blob existir: aí o arquivo pode ir direto para o Blob e o sistema baixa pelo link.

### Rodada 153 — Exportar e restaurar backup funcionando no banco na nuvem

- **Causa**: `lib/backup.ts` copiava o arquivo `data/helpdesk.db` e, na restauração, trocava esse arquivo. Na Vercel não existe arquivo de banco, então exportar e restaurar falhavam.
- **Formato 2 do arquivo**: a exportação agora é um JSON com as linhas de cada tabela (44 tabelas; `schema_version` fica de fora), os arquivos em base64 — da pasta `data/uploads` e das URLs do Blob, baixadas — e a contagem do log geral. Arquivos no formato 1 (banco inteiro em base64) continuam aceitos na restauração.
- **Restauração por linhas**: dentro de uma transação, as tabelas são limpas e regravadas, sem trocar arquivo nenhum. O Turso não deixa desligar as chaves estrangeiras, então a restauração usa `PRAGMA defer_foreign_keys = ON`; se algo falhar, o `ROLLBACK` mantém o banco como estava. No fim, a versão do schema volta para a do sistema (`ensureSchemaVersion`).
- **Arquivos**: os arquivos do backup vão para o Blob quando há token de gravação e, sem token na máquina local, para `data/uploads`. Os caminhos em `photo_path` e `stored_name` são trocados pelo endereço novo.
- **Testes**: na máquina local, a exportação respondeu 200 com 272 KB (44 tabelas, 52 arquivos) e a restauração redirecionou para `?restaurado=1&arquivos=52`, com as mesmas contagens antes e depois. A ida e volta também passou no Turso (30 usuários, 82 equipamentos, 536 logs, `dashboard_blocks` 97) e a sessão continuou válida. `npx tsc --noEmit` e `npx next build` sem erro.
- **O que falta no site publicado**: publicar esta versão. Sem o token de gravação do Blob, a restauração na nuvem regrava o banco e deixa os arquivos de fora (a tela mostra 0 arquivo recuperado).

### Rodada 152 — Fotos e anexos no Vercel Blob (falta só o token de gravação)

- **`@vercel/blob` 2.9.0** instalado. `lib/uploads.ts` agora grava o arquivo no Blob Store quando existe token de gravação (`BLOB_READ_WRITE_TOKEN` no ambiente ou o token salvo na tela) e, sem token, continua gravando em `data/uploads` como antes. A pasta usada no Blob é `helpdesk/`.
- **Caminho público**: `stored_name` passa a guardar o caminho de uso — `/uploads/<arquivo>` na máquina local ou a URL do Blob em produção. `uploadPublicPath()` (em `lib/types.ts`) monta o link nas telas de chamado, confirmação e prévia de e-mail; a consulta do chamado e o envio pelo Microsoft Graph entendem os dois formatos; `removeUpload` apaga no Blob com `del`, sem travar a edição do cadastro.
- **Tela Banco de dados**: campo **Identificador do Blob Store** (`store_…`) e a linha **Blob Store** no quadro **O que muda na Vercel**; o valor `store_iUZpH4GSzzCD7rgf` ficou salvo em `data/db-connection.json`.
- **O que falta**: o identificador `store_…` não envia arquivo. O envio precisa do token de gravação `vercel_blob_rw_…`, criado no painel do Blob Store (aba **Tokens**). Sem ele, na Vercel o envio de fotos e anexos continua falhando, porque não há disco.
- **Teste**: com o token vazio, um anexo de teste foi gravado em `data/uploads`, recebeu o caminho `/uploads/<uuid>.pdf` e foi apagado; `npx tsc --noEmit` e `npx next build` sem erro. O envio real ao Blob não foi testado (sem token).

### Rodada 151 — Erro do login na Vercel reproduzido e motivo agora no formulário

- **Reprodução**: o POST do formulário do site publicado (`https://dbs-helpdesk.vercel.app/login`) devolveu **500** com o mesmo `digest` da tela de erro. Em produção o texto do erro não chega ao navegador: ele fica nos logs da Vercel.
- **Mensagem no formulário**: `loginAction` agora captura a falha do banco e devolve **Banco de dados indisponível: <motivo>** em vez de derrubar a ação. Com uma URL inválida de teste, a resposta foi `Banco de dados indisponível: Hrana(Api("status=404 Not Found, body=Host not found"))`.
- **O que isso indica**: o site publicado ainda não está usando o banco na nuvem (versão anterior à Rodada 150 ou sem `TURSO_DATABASE_URL` e `TURSO_AUTH_TOKEN` no projeto). Depois de publicar esta versão, o próprio formulário mostra o motivo se algo continuar faltando.
- Validação: `npx tsc --noEmit` e `npx next build` sem erro.

### Rodada 150 — Login na Vercel: o sistema passou a usar o Turso quando há variáveis de ambiente

- **Causa do erro no site publicado** (`db-helpdesk.vercel.app/login` → “A server error occurred”): a Vercel não guarda disco. O sistema abria o arquivo `data/helpdesk.db` com o `node:sqlite`, que não existe no servidor, e a ação do login quebrava ao consultar o usuário.
- **Escolha do banco em `lib/db.ts`**: com `TURSO_DATABASE_URL` e `TURSO_AUTH_TOKEN` no ambiente, o sistema abre o banco na nuvem com o cliente `libsql` — que tem a mesma API síncrona do `node:sqlite` (`prepare`, `get`, `all`, `run`, `exec`), então nenhuma outra camada mudou. Sem as duas variáveis, continua no SQLite em arquivo (máquina local). Na Vercel, sem elas, a mensagem de erro diz exatamente o que falta.
- **Versão do schema**: o Turso recusa `PRAGMA user_version = N` (“SQL not allowed statement”). A versão passou a ficar também na tabela `schema_version` (`schemaVersion()` e `markSchemaVersion()` em `lib/db.ts`); vale a maior das duas. A tela Banco de dados e o **Testar conexão** leem a tabela, e o quadro **Banco em uso agora** mostra **Turso (nuvem)** ou **SQLite local**.
- **Migração aplicada no Turso**: 40 → 49 dentro de uma transação, com cópia de segurança lógica antes (`data/turso-safety-2026-12-09T12-03-35-520Z.json`, 40 tabelas, 337 KB). Os 30 usuários continuam lá e a tabela `dashboard_blocks` foi criada (97 linhas de layout).
- **Testes reais**: uma segunda instância com as variáveis do Turso (porta 3002) respondeu 200 em `/login`, `/chamados` e `/admin/backup` com uma sessão gravada no banco da nuvem — o caminho completo do login (usuário, senha gravada, sessão) funciona contra o Turso. A instância da 3001, sem as variáveis, continua no SQLite local (schema 49). `npx tsc --noEmit` e `npx next build` sem erro.
- **O que falta para o site publicado**: publicar esta versão de novo na Vercel e conferir que o projeto tem `TURSO_DATABASE_URL` e `TURSO_AUTH_TOKEN` (a integração do Turso injeta as duas). O token de gravação do Blob (`BLOB_READ_WRITE_TOKEN`) continua pendente, então o envio de fotos e anexos ainda não funciona na nuvem.

### Rodada 149 — Endereço do Blob Store salvo na tela Banco de dados

- **Endereço público do Blob Store** informado pela Vercel (`https://iuzph4gszzcd7rgf.public.blob.vercel-storage.com`) gravado no `data/db-connection.json`, no campo `blobUrl`, e lido por `blobStoreUrl()` (a variável `BLOB_STORE_URL`, quando existir, vence o arquivo). O endereço não é segredo: ele aparece antes do nome de cada arquivo.
- **Tela Banco de dados**: campo **Endereço do Blob Store (arquivos)**, com validação `https://` (mensagem `erro=blob-url`), e o quadro **O que muda na Vercel** agora mostra o endereço salvo e o selo do token: **Configurado** ou **Pendente**.
- **Token de gravação ainda pendente**: o endereço público não envia arquivo. O envio usa o token `vercel_blob_rw_…`, que ainda não foi cadastrado; por isso o campo do token passou a pedir esse formato e os uploads continuam no disco local (`data/uploads`).
- Validação: `npx tsc --noEmit` e `npx next build` sem erro; `/admin/backup` na porta 3001 respondeu com o endereço do Blob Store e o selo **Pendente** no token.

### Rodada 148 — Credenciais reais do Turso gravadas e conexão conferida

- **Credenciais do Turso cadastradas** pela tela **Banco de dados** (`/admin/backup`): banco `helpdesk-filipewildes` na região `aws-sa-east-1`. O arquivo `data/db-connection.json` (modo 0600, fora do Git e fora do ZIP) guarda a URL e o token; a tela mostra o endereço completo e o token sempre mascarado (`eyJh…lFBw`).
- **Testar conexão** respondeu **Conexão feita. Schema na versão 40, 30 usuário(s) no banco.** em 903 ms, pela ação `testDatabaseConnectionAction` do próprio quadro. O banco do Turso já tem as tabelas do sistema, na versão 40 do schema; as migrações 41 a 49 rodam na primeira conexão da camada de dados migrada.
- **Banco em uso**: continua o SQLite local (`data/helpdesk.db`, schema 49). Esta rodada não muda a origem dos dados do sistema; ela confirma que as credenciais gravadas pela tela abrem o banco na nuvem.
- **Na Vercel**: as mesmas credenciais entram pelas variáveis `TURSO_DATABASE_URL` e `TURSO_AUTH_TOKEN` (e `BLOB_READ_WRITE_TOKEN` para os arquivos), que vencem o arquivo local. Ainda falta cadastrar o token do Blob.
- **Próxima etapa**: migrar a camada de dados para o cliente assíncrono do Turso — 35 arquivos, 203 chamadas de `getDb()`, 455 de `.prepare()` e 58 funções sem `async` — mantendo o banco local como referência de teste até a virada.
- Validação: `testTursoConnection` pelo módulo e pela ação da tela devolveram o mesmo resultado; `/admin/backup` respondeu 200 com o selo **Configurado**, a URL e o token mascarado.

### Rodada 147 — Credenciais do Turso e do Vercel Blob na tela Banco de dados

- **Tela Banco de dados** (`/admin/backup`, item **Banco de dados** do menu) ganhou dois quadros:
  - **Banco na nuvem (Turso)**: situação (Configurado/Não configurado), banco em uso, endereço salvo, origem de cada credencial e token mascarado; campos **URL do banco** (`libsql://…`), **Token de acesso** e **Token do Vercel Blob**, com os botões **Salvar**, **Testar conexão** e **Remover**.
  - **O que muda na Vercel**: explica que o Blob Store injeta `BLOB_READ_WRITE_TOKEN` e o Turso injeta `TURSO_DATABASE_URL` e `TURSO_AUTH_TOKEN`, que o Blob Store precisa ser público e que o banco em uso continua o SQLite local até a migração da camada de dados.
- **Credenciais fora do banco**: novo módulo `lib/db-connection.ts` lê primeiro as variáveis de ambiente e, se não houver, o arquivo `data/db-connection.json` (fora do Git, modo 0600), porque o sistema precisa do banco para ler as configurações. O token nunca volta para a tela: aparece só como `abcd…wxyz`.
- **Testar conexão** abre o cliente `@libsql/client` (nova dependência) e lê `PRAGMA user_version` e a contagem de usuários: a tela mostra a mensagem, a versão do schema e o tempo em ms. Sem URL ou sem token, a resposta é a mensagem do campo que falta.
- **Ações**: `lib/controllers/db-connection.ts` grava, testa e remove as credenciais, sempre com `requireAdmin` e registro no log geral (sem o valor do token).
- **Próxima etapa**: a camada de dados é síncrona (`node:sqlite`): 203 chamadas de `getDb()`, 455 de `.prepare()` e 58 funções sem `async`, em 35 arquivos. A migração para o cliente assíncrono do Turso é feita em etapas, com o banco local como referência de teste.
- Validação: `npx tsc --noEmit` e `npx next build` sem erros; `/admin/backup` respondeu 200 com o quadro novo, o selo **Configurado**, o endereço e o token mascarado; o teste do módulo de conexão devolveu as três mensagens de campo vazio/URL inválida, gravou e apagou o arquivo de credenciais.

### Rodada 146 — Largura das colunas do modelo, lista por marca e aviso do Teams

- **Modelo de requisição de insumo**: a largura escolhida ao arrastar a divisória da coluna deixou de voltar ao tamanho anterior. O editor já guardava a largura no HTML salvo, mas o ajuste para o Outlook (`fitItemsTable`, usado na prévia e no envio) apagava toda largura de célula e forçava a tabela a dividir o espaço em partes iguais. Agora
  - as larguras do `<colgroup>` gravadas pelo editor passam para a primeira linha da tabela, em `style` e no atributo `width` (o Word do Outlook lê o atributo);
  - o modelo antigo, com a largura só no `style` da célula, também é respeitado;
  - a tabela com largura escolhida usa `table-layout:fixed`, para as colunas ficarem exatamente como no editor, com quebra de texto;
  - sem largura definida, a tabela continua dividindo o espaço entre as colunas, como antes.
- **Equipamentos**: as listas por categoria (computadores, smartphones/tablets, TVs e monitores, rede e outros) ganharam o filtro **Marca** em **Filtros**, com as marcas cadastradas na categoria, e a coluna **Marca** passou a ordenar pelo nome da marca ao clicar no título. A coluna **Marca/Modelo** também ordena. Em **Impressoras**, a coluna **Marca** também ordena pelo nome.
- **Caixa de entrada do Teams**: entrou um aviso no topo da tela informando que o módulo está em desenvolvimento, com orientação para usar a caixa de entrada de e-mails enquanto a leitura dos chats não fica pronta.

### Rodada 145 — Relatórios em Excel, log nos relatórios e cabeçalho das listas

- **Novo e-mail**: saiu o texto “Cada prévia gerada fica em Rascunhos até o envio ou a exclusão.” do pé da tela.
- **Botão Exportar log** removido do log geral (`/admin/logs`). O download passou para **Relatórios → Relatório de log geral do sistema** (`/relatorios/logs`), com filtros de busca, tipo e período; o endereço antigo `/admin/logs/exportar` redireciona para o novo CSV.
- **Relatórios**: cada relatório (chamados, equipamentos, insumos e log geral) tem as duas opções no topo — **Gerar relatório** e **Exportar CSV**. O Excel é um `.xlsx` real, gerado sem dependência externa por `lib/xlsx.ts`, com a logo da empresa, cabeçalho indigo, quadros por categoria/status/setor e a lista detalhada; o CSV continua puro, com `;` e BOM.
- **Caixa de entrada de e-mails**: a barra de categorias vazia saiu. O botão **Verificar** (ou **Conectar conta Microsoft**) ficou no cabeçalho de **Últimas entradas analisadas**, alinhado à direita.
- **Listas**: o novo `ListHeader` (título, linha de apoio e contagem “N de N”) entrou no topo das listas de usuários, setores, chamados, chamados excluídos, rascunhos de chamado, equipamentos por categoria, impressoras, insumos, movimentações de insumos, movimentações de equipamentos e log geral.
- Validação: `npx tsc --noEmit` e `npx next build` sem erros; as telas responderam 200 e os quatro `.xlsx` baixados abriram como pacote OOXML válido (XML conferido e logo de 30.009 bytes).

### Rodada 144 — Ajustes de modais, caixas de entrada e listas

- **Edição de usuário**: o botão **Redefinir senha** saiu do rodapé separado e ficou na mesma linha de **Cancelar** e **Salvar**, alinhado à esquerda (o rodapé com linha divisória deixou de existir). O botão principal passou a se chamar **Salvar** nas duas janelas de edição (pela linha da tabela e por `?editar=`).
- **Equipamentos**: a linha **Campos técnicos exibidos** saiu da tela de cada categoria, então a caixa da lista ocupa o espaço restante.
- **Caixa de entrada de e-mails**: entrou uma barra de categorias vazia (mesmo padrão das listas) com o botão **Verificar** — ou **Conectar conta Microsoft** — alinhado à direita; o cabeçalho do quadro **Últimas entradas analisadas** ficou só com o título.
- **E-mails dispensados**: continuam fora de **Últimas entradas analisadas** e agora também nunca voltam como entrada nova nas leituras seguintes — inclusive depois de **Excluir definitivamente** na lixeira, que antes apagava o registro e deixava a mensagem ser relida. O registro do e-mail apagado fica guardado, fora das duas listas, só como marca de “já lido”; o aviso da exclusão foi ajustado para isso.
- **Novo e-mail · Requisição e Insumo**: ao marcar um insumo, a caixa de quantidade fica branca (`bg-white`) indicando que está editável; desmarcada, continua cinza e bloqueada.
- **Prévia do e-mail aberta dos rascunhos**: o botão **Salvar rascunho** saiu dessa janela, já que a prévia já está salva. As outras ações (editar, regerar, enviar, excluir) continuam.
- **Tabela de itens do e-mail**: o corpo deixa de forçar `width:1%` e `white-space:nowrap` nas células e a tabela passa a usar `width:100%`, com quebra de texto. Ao arrastar a divisória de uma coluna no editor a tabela não fica mais mais larga que a prévia, cortando as colunas da direita (era o que aparecia na imagem). A instrução enviada à IA foi atualizada para gerar a tabela assim.
- **Textos de seção removidos** para as listas ocuparem mais espaço: **Parque de impressoras** (com “11 em uso de 13 cadastradas”), **Estoque de insumos** (com “Saldo calculado pelas entradas e saídas registradas”), **Histórico de alterações** dos equipamentos (com o texto de apoio e o contador de registros) e **Histórico de movimentações** (com “As 200 mais recentes…”).
- **Insumos**: **Requisição de compra** (ou **Sair da seleção**) saiu do cabeçalho do quadro e ficou na barra de categorias, à esquerda de **+ Novo**.
- Verificado com `npx tsc --noEmit`, `npx next build` e as telas na instância 3001.

### Rodada 143 — Metade do padding nas barras de busca e de categorias

- O padding interno das duas barras caiu pela metade: `p-3` (12px) → `p-1.5` (6px) na `ListToolbar` (barra de busca, presente em todas as listas) e no `SectionPanel` (`variant="tabs"`) / `LixeiraTabs` (barras de categorias e abas das lixeiras). As bordas, o raio de 0,75rem, o `gap-2` entre os botões e o `mb-5` continuam iguais; as duas barras seguem com a mesma altura entre si.
- Verificado com `npx tsc --noEmit`, `npx next build` e o padding de 6px medido no navegador nas duas barras, na instância 3001.

### Rodada 142 — Uma única faixa de instruções ao personalizar o painel

- No modo **Personalizar painel**, o painel mostrava duas faixas de instruções, uma para os resumos e outra para os quadros, porque cada `DashboardGrid` trazia a própria faixa. Agora existe uma só, com o texto genérico: “Arraste os itens para reordenar. Clique em um item para ocultá-lo ou mostrá-lo; os ocultos continuam visíveis, apenas esmaecidos. Suas escolhas ficam salvas.”
- `DashboardGrid` ganhou a prop `showHint`: o painel inicial e o painel de insumos exibem a faixa na grade de resumos (que fica no topo) e desligam a repetição na grade de quadros. O comportamento de arrastar, ocultar e salvar não mudou.
- Verificado com `npx tsc --noEmit`, `npx next build` e a tela de personalização na instância 3001, com uma única faixa visível.

### Rodada 141 — Quadro de avisos sem dispensa

- O **Quadro de avisos** do painel deixou de ter o X de **Dispensar alerta** em cada linha. Os avisos ficam visíveis enquanto a situação existir (chamados não lidos, equipamentos em manutenção/defeito, insumos abaixo do mínimo e novas mensagens), sem clique que esconda a linha da sessão.
- A página inicial parou de filtrar os avisos dispensados (`dismissedAlertKeys` e o componente `AlertDismissalSync` saíram do painel), então nenhum cookie de dispensa antigo esconde avisos: o quadro e os quadros flutuantes usam a lista completa de avisos.
- Verificado com `npx tsc --noEmit`, `npx next build` e o painel na instância 3001, sem botão de dispensar nas linhas e com os avisos no quadro.

### Rodada 140 — Contorno amarelo e vermelho do quadro de avisos piscando sempre

- O contorno do **Quadro de avisos** já piscava (amarelo com 1–2 avisos, vermelho com 3 ou mais), mas um bloco `@media (prefers-reduced-motion: reduce)` desligava a animação com `animation: none` e deixava a cor fixa. Como o Windows do usuário está com “Mostrar animações” desligado, o navegador entrava nesse modo e o quadro ficava parado.
- O `animation: none` saiu para essas duas classes: o piscar agora vale também com movimento reduzido, alternando só a cor da borda e o brilho (sem deslocar conteúdo). O verde de “sem avisos” continua fixo.
- Verificado com `npx tsc --noEmit`, `npx next build` e a cor da borda lida no navegador em dois momentos da animação, na instância 3001.

### Rodada 139 — Botões de cadastro como “+ Novo”, barra de categorias no padrão da busca e sem Novo e-mail em Enviados

- **Botões de cadastro**: todos os botões que abriam formulário de criação passaram a mostrar apenas ícone de mais e a palavra **Novo** (“+ Novo”), sem o nome do item: chamado, e-mail, insumo, movimentação, equipamento (todas as categorias), impressora, usuário, setor, modelo de e-mail e quadro do Dashboard. O título da janela continua dizendo o que está sendo criado (ex.: **Novo chamado**, **Nova impressora**).
- **Barra de categorias igual à barra de busca**: `SectionPanel` (`variant="tabs"`) e `LixeiraTabs` passaram a usar as mesmas medidas da `ListToolbar`: `p-3`, `gap-2` entre os botões, borda `slate-200`, fundo branco, `shadow-sm` e `mb-5`. O espaçamento entre a busca e a barra de categorias ficou igual ao das demais listas.
- **E-mails enviados**: o botão **Novo e-mail** saiu do cabeçalho da tela; a criação continua em **E-mail → Novo e-mail** (menu e tela de modelos).
- Verificado com `npx tsc --noEmit`, `npx next build` e as telas na instância 3001.

### Rodada 138 — Novo chamado na barra de categorias e barras com cantos arredondados

- **Lista de chamados**: o botão **Novo chamado** saiu do cabeçalho da página e passou para a **barra de categorias**, alinhado à direita e separado das abas por uma linha vertical. A barra virou uma grade: as categorias ficam à esquerda (quebrando de linha quando não cabem) e a ação fica sempre à direita, dentro do mesmo quadro.
- **Cantos arredondados**: a regra global de cantos retos (que deixa o sistema todo reto) não abria exceção para as barras de categoria. As barras de **chamados**, **lixeira de chamados**, **lixeira de e-mail**, **equipamentos** e **insumos** ganharam a classe `section-panel` / `lixeira-tabs` e a mesma exceção da barra de pesquisa (`border-radius: 0.75rem`).
- Verificado com `npx tsc --noEmit`, `npx next build` e as telas na instância 3001.

### Rodada 137 — Cadastro separado na barra de categorias, um X só nas mensagens e amarelo no quadro de avisos

- **Insumos** e **Equipamentos** (incluindo **Impressoras**): o botão de cadastro (**Novo insumo**, **Novo Computador**, **Nova impressora** e demais categorias) fica dentro da barra de categorias, à direita de **Movimentações**, separado das abas por uma linha vertical. `SectionPanel` ganhou `rightDivider`, que desenha essa divisória junto das ações da linha.
- **Mensagens flutuantes**: o ícone de erro deixou de ser um X, então o único X do quadro é o botão de fechar. O X da esquerda, que não fazia nada, saiu; os erros passam a usar o ícone de alerta.
- **Quadro de avisos**: o contorno de 1 ou 2 avisos trocou o amarelo escuro (`#b45309`) pelo amarelo (`#f59e0b`), inclusive na versão sem animação para quem reduz movimento na tela.
- Verificado com `npx tsc --noEmit`, `npx next build` e as telas na instância 3001.

### Rodada 136 — Abas das lixeiras abaixo da busca e categorias em barra

- As abas da **Lixeira de chamados** (Chamados excluídos / Rascunhos) e da **Lixeira de e-mail** (Mensagens excluídas / E-mails dispensados) passaram para **abaixo da barra de pesquisa** e imediatamente acima da lista.
- **Equipamentos** e **Insumos**: os botões soltos que trocavam de categoria foram substituídos por uma **barra única de abas**, no mesmo desenho das lixeiras (container com borda, fundo branco, aba ativa em índigo), mantendo os botões de cadastro à direita. `SectionPanel` ganhou a variação `variant="tabs"`, usada nas categorias de equipamentos, impressoras, movimentações de equipamentos, informática e insumos de impressão; a lista de chamados continua com os botões no formato anterior.
- Verificado com `npx tsc --noEmit`, `npx next build` e as seis telas respondendo 200 na instância 3001, com a barra de abas depois da busca nos HTMLs.

### Rodada 135 — Altura dos quadros do Painel acompanha a tela

- Os quadros do Painel (Por status, Por setor, Insumos de impressão e demais) deixaram de ter altura fixa de 24rem: `.dashboard-card` usa `height: clamp(12rem, 30dvh, 24rem)`, ou seja, encolhe em telas baixas (30% da altura da janela) e mantém o máximo de 24rem em telas altas. O conteúdo longo continua rolando dentro do próprio quadro.
- Vale para os mesmos quadros do Painel usados em `components/dashboard-widgets.tsx`, sem mudar largura, colunas ou dados.
- Verificado com `npx tsc --noEmit`, `npx next build` (regra `clamp` presente no CSS gerado) e o Painel respondendo 200 na instância 3001.

### Rodada 134 — Conteúdo do banco e Restaurar backup com a mesma altura

- Em **Administração → Configurações → Banco de dados**, a grade dos quadros **Conteúdo do banco atual** e **Restaurar backup** passou de `items-start` para `items-stretch`, e os dois cartões usam `h-full` (o de restauração também é coluna flexível), ficando com a mesma altura do maior.
- Verificado com `npx tsc --noEmit`, `npx next build` e a tela respondendo 200 na instância 3001; classes conferidas no HTML.

### Rodada 133 — Prompt das análises e Variáveis do modelo em quadros horizontais

- Em **Administração → Configurações → E-mail**, os quadros **Prompt da análise dos e-mails** e **Variáveis do modelo** passaram a ocupar a linha inteira (`lg:col-span-2`), um abaixo do outro, em vez de dividir a grade em duas colunas.
- Os demais quadros da página continuam no mesmo padrão anterior. Verificado com `npx tsc --noEmit`, `npx next build` e a tela respondendo 200 na instância 3001.

### Rodada 132 — Contorno do quadro de avisos pela quantidade de avisos

- O **Quadro de avisos** do painel principal agora fica sempre visível e o contorno acompanha a quantidade de avisos:
  - **0 avisos**: contorno **verde fixo** (e o quadro mostra “Nenhum aviso no momento”).
  - **1 ou 2 avisos**: contorno **amarelo escuro piscando**.
  - **3 avisos ou mais**: contorno **vermelho piscando**.
- Regras em `app/globals.css` (`.notice-board-ok`, `.notice-board-attention`, `.notice-board-urgent` e as animações `notice-blink-attention` / `notice-blink-urgent`), com `prefers-reduced-motion` mantendo o contorno sólido sem piscar.
- O selo com a contagem no cabeçalho acompanha a cor (verde, âmbar ou vermelho).
- Verificado na instância 3001: o painel do `admin` com 1–2 avisos renderiza `notice-board-attention`; as três classes e o `Card` sempre presente foram conferidos no código e no HTML. `npx tsc --noEmit` e `npx next build` passaram.

### Rodada 131 — Escopo por papel dos quadros padrão do dashboard

- Verificação do escopo por função dos **quadros padrão** (`dashboard_blocks`): o catálogo define os grupos por papel em `metricGroupsFor` — `admin` vê Chamados, Equipamentos, Insumos e Atividades; `agente` vê Chamados, Equipamentos e Insumos (com recorte de filial); `solicitante` vê apenas Chamados, restritos aos próprios chamados.
- Problema encontrado: o seed da Rodada 129 gravava os 6 quadros padrão para **todos** os usuários. O filtro de leitura escondia os quadros sem permissão, mas as linhas ficavam no banco com posições furadas (ex.: solicitante com 6 linhas e só 2 visíveis).
- Correção: `defaultBlocksForRole` monta o padrão por papel e renumera as posições; `syncDefaultBlocksWithRole` remove, na troca de versão, apenas as linhas idênticas ao padrão (título + métrica) que saíram do escopo do papel — nunca quadros criados pelo usuário — e renumera o restante.
- `UI_DEFAULTS_VERSION` subiu para **2**, então a limpeza roda uma vez para os usuários existentes; contas novas já nascem com o padrão do próprio papel.
- Resultado verificado em cópia do banco e na instância 3001: `admin` 6 quadros, `agente` 4 (sem Atividades), `solicitante` 3 (Chamados em aberto, Cumprimento de SLA e Chamados por setor), posições sequenciais; o `/painel-2` do solicitante renderiza apenas esses 3.
- O recorte de dados continua no servidor: solicitante calcula somente os próprios chamados; técnico usa o escopo de filiais. `npx tsc --noEmit` e `npx next build` passaram.

### Rodada 130 — Lixeira unificada, segredo da Microsoft fora da tela e ajustes de painel

- **Lixeira de chamados** (`/chamados/excluidos`) passou a reunir **chamados excluídos** e **rascunhos** em abas com contador; o item Rascunhos saiu do menu lateral e os rascunhos continuam acessíveis pela aba.
- **Lixeira de e-mail** (`/admin/email/excluidos`) reuniu **mensagens excluídas** e **e-mails dispensados** em abas; os itens “E-mails dispensados” e “Rascunhos excluídos” viraram um único item **Lixeira** no menu do módulo.
- Menu lateral: o contador de **chamados não lidos** foi para ao lado de **Lista de Chamados**; os contadores de Rascunhos e Lixeira foram removidos.
- **Valor do segredo do cliente da Microsoft** não é mais enviado ao navegador: o campo abre vazio e só substitui o segredo quando um valor novo é digitado (mesmo tratamento da chave do Gemini).
- Quadro **Análise de chamados por IA** mostra apenas **Situação** e **Provedor**.
- Quadros de configuração lado a lado (I.A., E-mail e Teams) agora têm a mesma altura do maior, com `items-stretch` e `h-full`.
- Quadros do painel principal (Por status, Por setor etc.) voltaram a respeitar a altura do cartão (`min-h-0` na área de rolagem), sem estourar a tela.
- Caixa de entrada de e-mails: removidos os textos explicativos, o resumo “Chamados abertos / Aguardando chamado / E-mails lidos” e a contagem de entradas ao lado de Verificar.
- **Movimentações de equipamentos** passou a listar qualquer alteração registrada no equipamento (cadastro, edição, exclusão), com os campos alterados; a edição grava no log o antes e o depois de cada campo.
- Verificado com `npx tsc --noEmit` e `npx next build`.

### Rodada 129 — Padrões de colunas, painel e dashboard para todos os usuários

- Analisei o banco da instalação que roda na porta 3000 (usuário `admin`, id 1) e capturei o que ele tem configurado:
  - **Painéis** (`dashboard_widgets`, escopo `principal`): 19 widgets, com Por status, Por setor, Insumos de impressão, Insumos abaixo do mínimo, Equipamentos em atenção, Chamados em aberto e SLA violado visíveis; Prioridade, SLA, Usuário, Equipamento, Categoria, Fila, Canal, Categoria de equipamento, Total de equipamentos, Cumprimento de SLA, Sem responsável e Insumos ocultos.
  - **Dashboard** (`dashboard_blocks`): 6 quadros — Eventos nos últimos 7 dias, Chamados em aberto, Insumos abaixo do mínimo (indicadores), Cumprimento de SLA (medidor), Eventos por dia (linha) e Chamados por setor (ranking).
  - **Colunas das listas** (`table_column_prefs`): ordem, colunas ocultas e larguras de 12 listas (cidades, configurações de I.A., computadores, impressoras, smartphones, insumos de impressão, movimentações de impressão, informática, logs, setores, chamados e usuários).
  - `dashboard_mode` de todos os usuários da instalação já é `ambos` (o padrão do schema); `ticket_column_prefs` estava vazio, então as colunas do formulário de chamado continuam nas padrões por papel.
- Novo módulo `lib/ui-defaults.ts` guarda esses valores como **padrão do sistema**, com versão (`ui_defaults_version` em `app_settings`).
- **Usuários atuais**: `seedAllUserLayouts`, chamado na abertura do banco, aplica os padrões uma vez por versão a todos os usuários — preenchendo apenas o que cada um ainda não tem.
- **Contas novas**: `seedUserLayout` é chamado logo depois do cadastro em `lib/controllers/users.ts`, então a conta já nasce com os mesmos painéis, quadros e colunas.
- Quem já tem configuração própria continua com ela; o padrão só ocupa o que está vazio.
- Verificado na instância de teste (cópia do banco): 13 usuários × 19 widgets, 6 quadros por usuário e 12 listas por usuário, com a marca `ui_defaults_version = 1`; no servidor 3001 o banco ficou com 247 widgets, 78 quadros e 158 listas salvas. No navegador, `/painel-2` mostra os 6 quadros e `/chamados` aplica ordem e colunas ocultas do padrão para os usuários sem configuração própria (o `admin` da cópia de demonstração mantém a configuração que já tinha).

### Rodada 128 — Configurações de I.A., e-mail e Teams mais compactas

- As três telas de configuração passaram a usar a grade de duas colunas da página de **Banco de dados** (`grid items-start gap-3 lg:grid-cols-2`), com quadros curtos lado a lado e os quadros largos (listas, tabelas e formulários de provedores) ocupando a linha inteira (`lg:col-span-2`).
- **I.A.**: análise de chamados e conta Microsoft lado a lado; configurações de API, prioridade das I.As, legenda e triagem sem IA em linha inteira.
- **E-mail**: remetente de reserva e intervalo lado a lado; modelos de e-mail em linha inteira; prompt e variáveis do modelo lado a lado; “como a IA lê o modelo” e “se o envio falhar” lado a lado.
- **Teams**: conta Microsoft e intervalo lado a lado; prompt dos chats em linha inteira; “como a IA lê os chats” e “se a leitura falhar” lado a lado.
- Espaçamento interno das caixas reduzido (`p-6` → `p-4`) e textos de apoio menores (`text-sm` → `text-xs`), no mesmo tom da página de banco de dados.

### Rodada 127 — Colunas da tabela de itens do e-mail na largura do conteúdo

- **Prompt do corpo do e-mail**: a regra de largura deixou de valer só para a coluna Descrição. A IA agora recebe a instrução de ajustar **todas as colunas de qualquer tabela** ao item de maior largura daquela coluna, com `width:1%` e `white-space:nowrap` em todas as células (cabeçalho e linhas) e a tabela com `width:auto` — nunca `width:100%`, sem larguras iguais nem percentuais fixos e sem quebrar o texto da célula.
- **Corpo montado**: `nowrapItemsColumn` (prévia e envio) passou a aplicar largura mínima e uma linha só em **todas** as colunas da tabela de itens (identificada pela coluna Descrição) e a tabela fica com `width="auto"` e `style="width:auto"`, encolhida para o conteúdo. Sem o `width:100%` não sobra o espaço em branco entre o fim de uma coluna e o início da próxima. Tabelas sem a coluna Descrição não são alteradas.
- Testado numa rota temporária: a tabela de itens saiu com `width="auto"` e cada célula com `width:1%;white-space:nowrap`; a outra tabela do teste seguiu com `width="100%"`.

### Rodada 126 — Barra de busca, filtros e colunas em todas as listas

- **Chamados excluídos**: barra de busca (assunto, solicitante, filial, número), filtro de **Status** e seletor de colunas; as colunas ganharam chave própria para a configuração ser salva.
- **Rascunhos de chamados**: busca (assunto, solicitante, descrição, fila, canal), filtros de **Canal** e **Prioridade** e seletor de colunas.
- **E-mails dispensados**: seletor de colunas (a busca já existia).
- **Movimentações de equipamentos**: seletor de colunas e filtro de **Tipo** (entrada/saída).
- **Caixa de entrada de e-mails** e **Caixa de entrada do Teams**: barra de busca (assunto/remetente), filtro de **Situação** (com chamado aberto / aguardando chamado) e seletor de colunas. A busca e a situação passaram a filtrar no banco (até 200 entradas, em vez das 20 últimas).
- **Filas**, **Cidades e filiais**, **Setores** e **E-mails dispensados** ganharam filtros próprios: SLA de solução (filas), UF (cidades, aplicado também às filiais), filial (setores) e período de dispensa (e-mails dispensados).
- Listas que já tinham o padrão (chamados, usuários, logs, insumos, impressoras, caixas de e-mail enviados/excluídos/rascunhos) foram mantidas como estavam. Quadros de configuração (modelos de e-mail, chaves de I.A.) e relatórios seguem sem barra de busca por não serem listas de navegação.

### Rodada 125 — Barra de pesquisa nas movimentações de equipamentos

- **Movimentações de equipamentos** ganhou a barra de pesquisa padrão das listas, logo abaixo do título e acima das abas, igual à de **Movimentações de insumos**. A busca filtra por equipamento, insumo, solicitante, responsável e observação, mantém o termo na URL (`?q=`) e tem o link para limpar.

### Rodada 124 — Ações da lista de chamados excluídos no padrão das outras listas

- **Chamados excluídos**: **Restaurar** e **Excluir definitivamente** deixaram de ser links de texto e passaram a ser **botões de ícone** (32 × 32), no mesmo formato das caixas de e-mails: restaurar em verde (`voltar`) e excluir em vermelho (`excluir`), com título e rótulo acessível.
- O quadro de exclusão definitiva continua abrindo em modal com a confirmação e o aviso de que a ação não pode ser desfeita.

### Rodada 123 — Escolher o solicitante não fecha mais a confirmação

- Na confirmação do chamado, escolher o solicitante encerrava o modal em silêncio: o seletor enviava o formulário sozinho para `updateDraftRequesterAction`, que redirecionava a página e fechava a janela.
- O envio automático saiu. A pessoa escolhida fica no seletor e o `requester_id` viaja junto do botão **Enviar chamado** (o campo oculto pertence ao formulário da confirmação), então o chamado já é aberto para ela.
- `confirmTicketAction` passou a aplicar o solicitante escolhido na hora da abertura: atualiza nome e setor no rascunho usado para criar o chamado, antes de gravar.
- A linha **Solicitante** do resumo some quando o seletor está na tela, para não mostrar dois nomes diferentes.

### Rodada 122 — Quadro de avisos e chamados não lidos

- O quadro de avisos do painel anuncia os **chamados não lidos** com o mesmo nome do recorte da lista: **“N chamados não lidos”** (singular: **“1 chamado não lido”**), com o atalho **Ver não lidos** para `/chamados?leitura=nao_vistos&status=todos`.
- A dispensa de um aviso recorrente passou a valer para a **situação daquele momento**: a chave guarda o número (`unread-tickets:3`, `equipment-attention:2`, `low-stock:4`). Quem dispensou “3 chamados não lidos” volta a ser avisado quando chega outro chamado; o mesmo vale para equipamentos e insumos. A dispensa antiga é apagada quando a ocorrência deixa de existir.
- A regra de chaves aceitas na dispensa passou a usar padrões, para reconhecer as chaves com o número no fim.

### Rodada 121 — Avisos só nos quadros flutuantes

- As faixas **inline** de aviso não aparecem mais na página: o contêiner do sistema recebe `data-flash-toasts="on"` e o CSS oculta `.alert-inline` ali, inclusive antes da hidratação — antes a faixa aparecia no HTML e só sumia quando o JavaScript trocava por um quadro flutuante, o que dava a impressão de mensagem duplicada.
- O texto continua vindo do próprio HTML da faixa, que fica escondida; para o usuário só existe o **quadro flutuante** no canto superior direito, com X e um minuto de permanência.
- Avisos dentro de **modais** continuam no próprio formulário (erro de preenchimento, teste de IA), onde fazem sentido como parte da janela.
- Se a mesma faixa for reaproveitada com outro texto (volta de uma ação com outra mensagem), o quadro flutuante é atualizado em vez de ficar com o texto anterior.
- A tela de **login** fica fora desse contêiner e mantém o aviso junto do formulário.

### Rodada 120 — Caixa de entrada do Teams no padrão da caixa de entrada de e-mails

- A **caixa de entrada do Teams** perdeu o quadro **Verificação do Teams** (conta vinculada, última verificação e análise automática) e ficou igual à caixa de entrada de e-mails: título da página dentro da área de lista, avisos de erro da conta, uma linha compacta de números (chamados abertos, aguardando chamado e chats lidos) e o quadro **Últimas entradas analisadas** ocupando o restante da tela.
- O botão **Verificar** (e o **Conectar conta Microsoft**, sem conta vinculada) passou para o canto direito do cabeçalho da lista, ao lado da contagem de entradas, com o mesmo carregamento da verificação.
- A conta, a última verificação e o tempo da análise automática continuam disponíveis em **Administração → Configurações → I.A.** e em **Configurações do Teams**, como já acontecia com os e-mails.

### Rodada 119 — Todas as listas na densidade compacta dos rascunhos de e-mail

- As **etiquetas das listas** (status, prioridade, SLA, saldo, papel, tipo de movimentação, tempo de resposta e de solução) passaram de 32 px para **28 px de altura**, com largura de 6 rem e texto menor, no mesmo formato dos quadros de contagem da lista de **Rascunhos de e-mail**.
- As **miniaturas** de chamados, insumos, equipamentos, impressoras e usuários dentro das listas ficaram com **2 rem** (antes 3 rem), então a altura da linha deixa de ser puxada pela foto do cadastro.
- O espaçamento vertical de 4 px das células do corpo (Rodada 16) continua valendo para todas as tabelas de dados; o conjunto deixa todas as listas com a mesma densidade compacta, inclusive Chamados, Insumos, Equipamentos, Usuários, Filas, Movimentações e Logs.

### Rodada 118 — Quadro de avisos com altura fixa, rolagem e dispensa automática

- O **Quadro de avisos** do painel passou a ter **altura fixa** (10,5 rem) e **barra de rolagem** própria: o cabeçalho com o título e a contagem fica parado e os avisos rolam por dentro quando passam da área visível.
- **Dispensa automática ao resolver**: ao abrir o painel, o sistema informa quais avisos existem agora e esquece a dispensa daqueles que foram resolvidos (chamados lidos, equipamento consertado, estoque reposto). Se a mesma situação voltar a acontecer, o aviso reaparece no quadro em vez de continuar escondido por um clique de sessão anterior.
- A dispensa manual continua valendo só para a sessão de login atual, com o **X** de cada linha.

### Rodada 117 — Listas no tamanho da tela, Verificar à direita e prompt da coluna de itens

- **Caixa de entrada de e-mails**: o botão **Verificar** fica sempre alinhado à direita do cabeçalho de **Últimas entradas analisadas**, inclusive quando o texto de apoio quebra de linha.
- A página da **caixa de entrada de e-mails** passou a montar o título dentro da área de lista (como as demais listas), então o quadro da lista ocupa o restante da tela em vez de empurrar a página para baixo.
- **Chamados excluídos**: a altura fixa em pixels saiu; o quadro da lista agora se ajusta ao tamanho da tela e rola dentro dele, no mesmo padrão de Insumos e Equipamentos.
- **Rascunhos de e-mail**: o botão **Novo e-mail** saiu do cabeçalho da página; o modal continua abrindo pela coluna de ações e pela aba **Novo e-mail** do módulo.
- **Prompt de criação de e-mail da IA**: a instrução da coluna de itens da requisição ficou explícita — a coluna **Descrição** recebe `width:1%` e `white-space:nowrap`, ficando com a largura do material mais longo da lista, e o espaço restante vai para as outras colunas, sem `width:100%`.
- O teste de **Análise de chamados por IA** continua usando as configurações do quadro **Análise por I.A.** do serviço escolhido na caixa de seleção (**Chamados**, **E-mails** ou **Chats do Teams**), com a prioridade e o tempo de espera salvos para cada um.

### Rodada 116 — Caixa de entrada sem quadro de verificação e avisos também flutuantes

- Saiu a **barra de exibição** (Resumo / Dashboard / Os dois) do painel principal e dos painéis de insumos: as telas mostram sempre o resumo e os quadros.
- **Caixa de entrada de e-mails**: o quadro **Verificação de e-mails** foi removido. O botão **Verificar** ficou no canto superior direito do quadro **Últimas entradas analisadas**, e a lista passou a ocupar todo o espaço restante da tela, no mesmo padrão das listas de insumos. Sem conta vinculada, o mesmo canto mostra **Conectar conta Microsoft**.
- O botão **Verificar agora** passou a se chamar **Verificar** nas caixas de entrada de e-mails e do Teams.
- **Quadro de avisos**: os itens novos também aparecem como **quadros flutuantes** no canto superior direito, com o mesmo tempo de um minuto e o botão de fechar. A primeira visita grava a lista atual como base; a partir dela, só os avisos novos são anunciados.
- As demais mensagens continuam saindo das faixas inline e aparecendo como quadros flutuantes, inclusive avisos como **Conta Microsoft desconectada**.

### Rodada 115 — Confirmação por busca, leitura de e-mail, mensagens flutuantes e ajustes de painéis

- **Chamados abertos pela equipe** começam com o **Setor em branco**; o solicitante continua herdando o setor do próprio cadastro.
- **Primeira leitura de um chamado pela equipe** muda o status de **Aberto** para **Em andamento**, com registro no histórico.
- **Confirmação do chamado**: a caixa de **Solicitante** virou uma **caixa de pesquisa** por nome/login. Ela só aparece em chamados gerados pela **caixa de entrada de e-mails** quando o remetente não está cadastrado; remetente conhecido entra selecionado e sem a busca.
- **Editar chamado depois da análise**: o formulário reaberto troca **Novo chamado** por **Salvar** e atualiza o rascunho sem reenviar o texto à IA.
- **Canal Telefone** passou a **WhatsApp** (mesmo identificador interno).
- **Editar prévia / Salvar prévia** passaram a **Editar / Salvar**.
- **Novo e-mail**: o modal só abre pelo botão **Novo e-mail** da coluna de ações; clicar no título do modelo não abre mais o formulário.
- **Caixa de entrada de e-mails**: clicar no título abre um **modal de leitura** do e-mail analisado. As listas de **Últimas entradas analisadas** de e-mails e Teams ficaram um pouco maiores e o **Verificar agora** mostra o quadro de carregamento da análise.
- **Mensagens de aviso** saem do fluxo da página e viram quadros flutuantes no canto superior direito, com fechamento pelo X e desaparecimento automático em um minuto.
- **Modelos de e-mail**: coluna vazia removida. **Configurações do Teams**: botão **Caixa de entrada do Teams** removido do cabeçalho.
- **Equipamentos** ganhou a aba **Movimentações**, ao lado de **Outros**, com o histórico de movimentações de insumos vinculadas a equipamentos.
- **Dashboard** (antigo Painel 2): nome atualizado no menu e na tela; o **gráfico de barras** permite marcar **mais de uma informação**.
- **Insumos**: botão **Ver movimentações** ao lado de **Requisição de compra** removido.
- **Teste da análise por IA** usa a prioridade e os tempos configurados no quadro **Análise por I.A.** e permite escolher entre **Chamados**, **E-mails** e **Chats do Teams**.
- **Listas de excluídos** de chamados e de e-mails ficaram com altura fixa.
- **Prompt de criação de e-mail**: a coluna dos itens da requisição deve ter a largura do item mais largo da lista, sem esticar além dele.
- **Chaves de API** continuam apenas no servidor: a lista mostra só a versão mascarada e a edição não devolve o valor completo ao navegador.

### Rodada 114 — Caixa de solicitante abaixo da descrição na confirmação

- **Confirmação do chamado**: a caixa de seleção de **Solicitante** (disponível apenas para a equipe) passou a aparecer **abaixo da descrição**, antes dos detalhes do chamado.

### Rodada 113 — Caixas de entrada maiores, exportar log e confirmação do chamado revisada

- **Caixa de entrada de e-mails** e **caixa de entrada do Teams**: a lista **Últimas entradas analisadas** ganhou mais espaço na tela — o quadro **Resumo das entradas** deixou de ser um cartão separado e virou uma linha compacta de números (chamados abertos, aguardando chamado e lidos) acima da lista, e a leitura/verificação ficou um pouco mais baixa. Em 1440×900 a tabela passou de 1082 px para 1265 px de altura.
- **Log geral**: botão **Exportar log** no cabeçalho, ao lado de **Limpar log**, baixando `log-geral.csv` (CSV com `;`, BOM para o Excel) com **os mesmos filtros** aplicados na tela e até 5.000 eventos.
- **Menu lateral, módulo E-mail**: **E-mail dispensados** passou a **E-mails dispensados** e **Chamados excluídos** passou a **E-mails excluídos**.
- **E-mails dispensados**: a coluna Ações ganhou o botão de **excluir definitivamente**, em ícone e com confirmação, ao lado de **Restaurar**. A exclusão apaga a entrada dispensada do banco (ação `purgeDismissedIntakeItemAction`).
- **Apagar de vez** passou a se chamar **Excluir definitivamente** na confirmação da lixeira de e-mails.
- **Gerar chamado** e **Dispensar**, nas caixas de entrada, agora são **ícones lado a lado** (como nas demais listas), com o texto acessível no `title`/`aria-label`; o ícone de geração continua abrindo a tela de espera da I.A.
- **Confirmação do chamado**: o quadro **Análise da I.A.** foi para o **fim do modal, logo antes dos botões**; o aviso *“Confira o chamado. Nada foi enviado à equipe ainda.”* foi removido.
- **Salvar rascunho** saiu da confirmação: fechar o modal (X, **Cancelar** ou **Esc**) agora **salva o rascunho automaticamente** (ação `saveTicketDraftAction`, que volta para a tela de origem) e o chamado aparece em **Rascunhos**.
- **Confirmação do chamado**: nova **caixa de seleção de Solicitante**, no topo do modal, para a equipe trocar a pessoa na hora — a escolha atualiza nome, setor e o rascunho e reabre a revisão, sem passar por **Editar chamado** (ação `updateDraftRequesterAction`).

### Rodada 112 — Coluna Descrição do e-mail de requisição ajustada ao item mais largo

- No **corpo do e-mail de requisição**, a coluna **Descrição** da tabela de itens passou a ter a largura do item de maior largura da lista: cada nome de material fica em uma linha só (`white-space: nowrap`, também no atributo que o Outlook lê) e a coluna fica com a largura mínima necessária para o nome mais longo (`width: 1%`), de modo que o espaço restante vai para as colunas Item, Quantidade e Especificação/Marca.
- O ajuste vale para a **prévia** e para o **e-mail enviado**, tanto no corpo montado a partir do modelo quanto no corpo reescrito pela IA.
- A lista de itens exibida dentro do modal de requisição **ficou como estava**, sem mudança de largura.

### Rodada 111 — Tempo de espera compacto e bloqueado sem provedor

- No quadro **Análise por I.A.**, o campo de segundos de cada opção ficou **compacto** (caixa estreita, número centralizado e “segundos” ao lado), sem ocupar a largura da coluna do seletor.
- Quando a opção acima está em **Nenhuma** (2ª e 3ª opções), o campo de segundos fica **desabilitado** — com o seletor alterado na hora, sem recarregar a página. A 1ª opção vazia continua editável, porque significa **Automático (chave em uso)**.
- O valor guardado continua indo no envio do formulário: com a opção desabilitada, o tempo salvo é preservado e, sem valor, vale o padrão de 30 segundos.

### Rodada 110 — Análise da I.A. na confirmação e botão Editar chamado

- A tela de **Confirmar chamado** agora sempre mostra o quadro **Análise da I.A.**, com **qual I.A. respondeu** (`IA (Google Gemini)`, `IA (OpenAI)`, `IA (Microsoft 365 Copilot)` ou **Regras locais de palavras-chave**) e o enquadramento aplicado: categoria, criticidade, prioridade, fila, equipamento, filial, confiança e os motivos da análise. A análise é gravada no rascunho, então o quadro aparece tanto para chamados abertos pelo formulário quanto para os gerados a partir da entrada de e-mails e do Teams.
- O botão **Editar chamado** passou a existir **sempre** na confirmação, inclusive antes de o chamado ser salvo como rascunho: clicar nele volta ao formulário preenchido, e **Salvar rascunho** continua disponível ao lado para guardar sem enviar.
- Rascunhos criados antes desta rodada, sem a análise gravada, mostram o mesmo quadro com os dados do rascunho e o aviso de classificação registrada na abertura.

### Rodada 109 — Listas com altura fixa, espera de cada I.A. e confirmação do chamado

- **Todas as listas** passaram a ter **altura fixa com barra de rolagem própria**, como a lista de chamados: a área da tabela não cresce com o número de linhas. Entraram no padrão as caixas de entrada de e-mails e de chats do Teams, **Chamados excluídos** e **Rascunhos de chamados** — que agora ocupam a altura do monitor, com o cabeçalho de colunas preso no topo e a rolagem por dentro do quadro.
- **Análise por I.A.**: cada uma das três opções de I.A. de cada serviço ganhou um campo de **tempo de espera em segundos** ao lado do seletor de provedor. O padrão passou de 20 para **30 segundos**: esgotado o tempo, a análise passa para a próxima I.A. da fila e, no fim, para as regras locais — por isso a abertura de chamado deixou de cair no Gemini ou nas regras locais antes de tentar as anteriores. O tempo vale por serviço (chamados, e-mails e chats do Teams) e é salvo junto com a prioridade, com validação de 1 a 120 segundos.
- **Gerar chamado** na caixa de entrada de e-mails e de chats do Teams passou a abrir direto a tela de **confirmação do chamado**, com título, relato e enquadramento preenchidos pela análise da IA, e só entra no formulário de edição quando o administrador/técnico clica em **Editar chamado**. Nada é enviado à equipe antes do clique em **Enviar chamado**.

### Rodada 108 — Lista de itens com altura fixa e rolagem própria

- No modal **Novo e-mail · Requisição e Insumo**, a lista de itens do inventário passou a ter altura fixa (16 rem), com **barra de rolagem própria** dentro do quadro, em vez de crescer com o número de insumos.
- O cabeçalho de colunas (Item, Saldo, Mínimo, Qtd.) continua **preso no topo** da área rolável, alinhado às linhas, e o resto do formulário (tipo, prazo, anexos e botões) fica sempre visível sem rolar junto.
- A busca por nome, modelo ou categoria e a ordenação por Item/Saldo seguem funcionando dentro da lista rolável.

### Rodada 107 — Botões Gerar chamado e Dispensar padronizados

- Na caixa de entrada de e-mails, **Gerar chamado** e **Dispensar** passaram a ter o mesmo tamanho (mesma largura e altura, texto centralizado), um ao lado do outro na coluna Ações.
- **Gerar chamado** ficou verde (fundo `emerald`, borda e texto `emerald`) e **Dispensar** ficou vermelho (fundo `rose`, borda e texto `rose`), mantendo o ícone de cada ação e o estado de espera da I.A. no botão de geração.

### Rodada 106 — Configuração de colunas com bloqueio em todas as colunas

- O modal do editor de colunas passou a se chamar **Configuração de colunas** (antes, “Colunas em exibição”).
- Todas as colunas têm agora **Bloquear/Desbloquear**. Bloqueada, a coluna fica sempre visível e presa na posição: não pode ser ocultada, arrastada nem movida pelas setas. Desbloqueada, volta ao comportamento normal (reordenar e ocultar). **Nº** e **Ações** continuam com a trava especial de fábrica, presas às pontas da tabela.
- O bloqueio é por usuário e por lista, salvo junto da ordem e das colunas ocultas (`locked` no layout de `table_column_prefs`); configurações antigas continuam abrindo sem nenhuma coluna comum bloqueada.

### Rodada 105 — Modelo “Requisição e Insumo”

- O modelo de e-mail **Requisição de material** passou a se chamar **Requisição e Insumo** na lista de modelos, no título do modal e onde o nome do modelo aparece. O assunto de fábrica acompanhou o novo nome (**Requisição e Insumo · {{area}}**); o slug interno (`requisicao_material`), o corpo e os destinatários continuam os mesmos.
- Banco: migração **v47** (rótulo) e **v48** (assunto de fábrica), trocando cada um só quando ainda está no texto de fábrica; nome ou assunto personalizado pelo administrador não muda.

### Rodada 104 — Prompt de análise próprio para e-mail e para Teams

- O texto de fábrica do prompt deixou de ser genérico e passou a ser um para cada canal: **Prompt da análise dos e-mails** fala da caixa de entrada do Outlook, do assunto como pista, do histórico de respostas e encaminhamentos, da assinatura e do cadastro do remetente; **Prompt da análise dos chats** fala das conversas 1:1 do Teams, do chat lido do começo ao fim, das mensagens curtas e informais e do participante que pode não estar no cadastro.
- O prompt dos chats não usa mais o dos e-mails como padrão: `DEFAULT_TEAMS_INTAKE_INSTRUCTIONS` tem o próprio texto. Os dois continuam editáveis em Configurações de e-mail e Configurações do Teams, e o texto que o administrador já tiver salvo não muda.

### Rodada 103 — Intervalo entre análises

- O quadro **Tempo entre análises** passou a se chamar **Intervalo entre análises** em **Configurações de e-mail** e em **Configurações do Teams**, junto da mensagem de confirmação ao salvar. O campo e o funcionamento são os mesmos: com a análise automática ligada, cada canal roda uma leitura no máximo uma vez a cada intervalo escolhido.

### Rodada 102 — Requisição de material com todo o inventário e ordenação

- O modal **Novo e-mail · Requisição de material** passou a mostrar o inventário inteiro, das duas áreas (insumos de impressão e de informática), sem a caixa de rolagem interna que escondia a segunda área: a lista cresce e o próprio modal rola, com o cabeçalho das colunas fixo no topo.
- Os títulos **Item** e **Saldo** ordenam a lista inteira: o primeiro clique ordena em ordem crescente, o segundo inverte e o terceiro volta ao agrupamento por área. No modo ordenado as áreas não são agrupadas e a linha do topo mostra o critério, com o atalho **Agrupar por área**.
- A busca e os itens já marcados continuam valendo em qualquer ordenação; a requisição de compra aberta pela lista de insumos não muda (os itens já vêm fixos).

### Rodada 101 — Dispensar e-mail e caixa de e-mails dispensados

- **Dispensar**, ao lado de **Gerar chamado** na caixa de entrada de e-mails, tira a mensagem da lista sem abrir chamado e sem apagar nada: ela passa a aparecer em **E-mail dispensados**, no módulo E-mail, com **Restaurar** para voltar à caixa de entrada. O botão segue o padrão das listas (ícone, rótulo e cores dos quadros de insumos e equipamentos).
- A lista de dispensados segue o padrão das demais: Nº, busca, cabeçalho fixo, colunas ordenáveis e ação em ícone. As entradas dispensadas saem do resumo e da lista da caixa de entrada; o texto do e-mail continua no banco.
- A dispensa vale só para entrada ainda sem chamado: se o chamado já foi aberto, a linha mostra “Chamado aberto”.
- Menu lateral do módulo E-mail: **E-mail dispensados** entrou acima de **Chamados excluídos** (o antigo item **Excluídos**).
- Banco: migração **v46**, com `microsoft_intake_items.dismissed_at`.

### Rodada 100 — Títulos das colunas com quebra de texto

- Os títulos das colunas passaram a quebrar em mais de uma linha quando o espaço aperta, inclusive depois de estreitar a coluna pela alça de redimensionamento, em vez de ficarem cortados.
- Saiu o `white-space: nowrap` dos cabeçalhos ordenáveis e o `whitespace-nowrap` que ainda estava fixo em títulos como Data/hora, Desde, RAM, Armazenamento, Telefone e Última movimentação. As células de dados continuam como estavam.

### Rodada 99 — Prioridade de I.As por serviço

- O quadro **Análise por I.A.** passou a ter, para cada serviço (**Chamados**, **E-mails** e **Chats do Teams**), três seletores de prioridade (1ª, 2ª e 3ª opção). A análise tenta a primeira I.A. disponível; se ela falhar, a seguinte assume e, no fim, as regras locais de palavras-chave fazem a análise sem IA. A primeira opção vazia mantém o serviço em **Automático**, usando a chave em uso.
- A prioridade fica em `ai_provider`, `ai_provider_email` e `ai_provider_teams` como lista ordenada (JSON, até três provedores); um valor antigo de provedor único continua valendo como primeira opção.
- Cada provedor usa a própria chave: a chave em uso quando o formato é dele, outra chave salva do mesmo formato ou a variável de ambiente do provedor (`OPENAI_API_KEY`, `GEMINI_API_KEY`/`GOOGLE_API_KEY`, `ANTHROPIC_API_KEY`). O Copilot continua usando a conta Microsoft do administrador primário, sem chave.
- A classificação dos chamados, a revisão do relato, a leitura de e-mails/chats e o corpo dos e-mails do módulo passam pela mesma fila de prioridade, com a próxima I.A. assumindo quando a anterior não responde.
- Novo quadro **Legenda: qual I.A. analisa qual serviço**, com a matriz de provedores × serviços, o que cada uma precisa ter pronto (conta Microsoft vinculada ou chave do provedor) e a situação atual de cada uma, além da linha das regras locais (sem conexão, sempre disponível).

### Rodada 98 — Conta Microsoft sem o botão da análise automática

- Saiu do quadro **Conta Microsoft** (Administração → Configurações → I.A.) o botão **Desligar análise automática** / **Ligar análise automática**. O quadro continua com a conta vinculada, a última verificação, o último erro (quando houver), **Desconectar** e, sem vínculo, **Conectar conta Microsoft**.
- A verificação automática das entradas segue a preferência já gravada em `microsoft_accounts.auto_sync`; sem o botão, essa tela não altera mais a preferência.

### Rodada 97 — Chamado de e-mail e Teams só pelo botão “Gerar chamado”

- Saiu o botão **Configuração da I.A.** do quadro **Verificação de e-mails**; o quadro ficou só com a descrição, a conta, a última verificação, a análise automática e o botão **Verificar agora**.
- A verificação de e-mails e de chats do Teams deixou de abrir chamados: ela lê o que é novo desde a verificação anterior e registra cada mensagem em **Últimas entradas analisadas**. O resumo passou a mostrar **Chamados abertos**, **Aguardando chamado** e **E-mails lidos** / **Chats do Teams lidos**.
- O botão **Gerar chamado** (administrador e técnico) manda a IA ler a mensagem e o histórico da conversa e abre o **modal do chamado** já preenchido — título, relato, categoria, criticidade, prioridade, fila, equipamento, filial, solicitante e canal — com o quadro **Análise da I.A.** para conferência. O chamado só é criado ao enviar o modal.
- O cadastro de usuários ativos deixou de bloquear a abertura: remetente fora do cadastro (ou inativo) aparece como solicitante quando existe, e o técnico escolhe o solicitante no próprio modal; a origem e o remetente ficam no histórico do chamado.
- Banco: migração **v45**, com a coluna `microsoft_intake_items.analysis`, onde a análise preparada fica guardada até o envio do chamado.

### Rodada 95 — Caixa de entrada do Teams sem os atalhos de configuração

- Saíram da caixa de entrada do Teams o botão **Configurações de e-mail** (no cabeçalho da página) e o botão **Configuração da I.A.** (no quadro **Verificação do Teams**).
- O quadro continua mostrando **Conta**, **Última verificação**, **Análise automática** e o botão **Verificar agora**; sem conta vinculada, o atalho **Conectar conta Microsoft** permanece.

### Rodada 94 — Quadro de verificação na caixa de entrada de e-mails

- A caixa de entrada de e-mails ganhou o mesmo quadro **Verificação de e-mails** da caixa do Teams: descrição da leitura, botão **Configuração da I.A.** e a lista com **Conta**, **Última verificação** e **Análise automática** (com o intervalo definido em Configurações de e-mail).
- Sem conta vinculada, o quadro mostra **Conectar conta Microsoft**; com a conta vinculada, mostra o último erro (quando houver) e o botão **Verificar agora**, que substitui o antigo “Ler e-mails / Atualizar”.
- O quadro **Resumo das entradas** ficou só com os totais e a nota das configurações, no mesmo formato da tela do Teams.

### Rodada 93 — Motivo real ao gerar chamado de uma entrada

- O botão **Gerar chamado** da caixa de entrada de e-mails (e também a do Teams) deixou de mostrar sempre o aviso de conta Microsoft expirada. O motivo da falha agora vai na URL (`motivo`) e a tela explica o que aconteceu de fato:
  - **Remetente não cadastrado**: o e-mail de quem enviou não está no cadastro de usuários ativos — é preciso cadastrar o usuário com esse e-mail e gerar o chamado de novo.
  - **IA sem pedido de suporte**: a análise não identificou um pedido na mensagem; o motivo fica na linha da entrada e o prompt pode ser ajustado nas Configurações de e-mail/Teams.
  - **Entrada removida**: a linha não existe mais, basta atualizar a página.
  - **Conta Microsoft**: aí sim aparece o aviso de autorização expirada e de reconectar a conta.
- `analyzeIntakeItemNow` passou a devolver o campo `failure` (`conta`, `remetente`, `ia` ou `registro`) e `generateIntakeTicketAction` repassa esse valor no redirecionamento. O detalhe completo continua registrado no **Log geral**, junto da entrada.

### Rodada 92 — Qual I.A. foi usada no teste de análise

- A janela **Testar análise por IA** passou a mostrar, logo no topo e também no quadro de resultado, o provedor e o modelo que atenderam a chamada (ex.: **Google Gemini · gemini-flash-lite-latest**), com o nome amigável do provedor em vez do identificador interno.
- A rota `/api/ai-test` envia o campo `ai` no passo 1 (chave e configuração), então o nome aparece antes mesmo da resposta do provedor; no resultado ele entra como a primeira linha, **I.A. utilizada**. O texto do passo 1 também passou a usar o nome amigável do provedor.

### Rodada 91 — Divisória das colunas Nº e Ações igual às demais

- A linha que separa **Nº** e **Ações** deixou de ser um `box-shadow` em tom mais escuro (slate-200) desenhado ao lado da borda da célula, o que a deixava mais grossa e diferente das outras colunas.
- Agora **Nº** usa a própria borda direita padrão da tabela e **Ações** recebeu `border-left` de 1px em `#f1f5f9`, a mesma cor e espessura da divisória das demais colunas, em todas as listas. O desbloqueio das colunas fixas continua valendo (`data-unlocked`).

### Rodada 90 — Novo e-mail no topo do menu e colunas da lista de API

- No menu lateral, a cascata **E-mail** agora abre com **Novo e-mail** antes de **Caixa de entrada**.
- Na lista de **Configurações de API**, as colunas **Nome**, **Chave da API** e **Situação** e a célula de ações da linha da Microsoft ganharam chave própria (`data-column`), como nas demais listas. Antes, só Nº e Ações tinham chave: a linha da Microsoft ficava sem a chave de Ações e uma ordem/ocultação salva podia mover a célula de Ações para o meio da tabela, onde o `sticky` a sobrepunha às outras colunas — era o que desalinhava títulos e dados.
- Ao aplicar uma ordem salva, as colunas presas **Nº** e **Ações** são forçadas para as pontas, então uma preferência antiga não desloca mais as colunas do meio.

### Rodada 89 — Bloquear e desbloquear as colunas Nº e Ações

- No botão **Colunas** de todas as listas, as colunas **Nº** e **Ações** ganharam o botão **Bloquear/Desbloquear**. Bloqueadas (padrão), continuam presas à esquerda e à direita, sempre visíveis e com as setas de ordem desativadas.
- Desbloqueada, a coluna entra na ordem normal: pode ser movida, ocultada como qualquer outra e deixa de ficar presa na rolagem horizontal. Ao bloquear de novo, ela volta a aparecer e a ficar presa.
- O estado é salvo por usuário junto da ordem e das colunas ocultas (campo `unlocked` do layout em `table_column_prefs`); configurações antigas continuam abrindo com as duas bloqueadas. O CSS prende as colunas por `data-unlocked` na própria tabela, então só as bloqueadas ficam fixas.

### Rodada 88 — Nova movimentação na linha das categorias e Insumos abrindo em Informática

- Em **Movimentações** (o histórico único de Insumos, usado também nas telas de Informática e Impressão), o botão **Nova movimentação** saiu do cabeçalho da página e passou para a mesma linha dos botões **Informática**, **Impressão** e **Movimentações**, alinhado à direita (`SectionPanel` com a área `right`).
- O item **Insumos** do menu lateral agora abre **Informática** (`/admin/informatica/lista`), a primeira aba da seção, em vez de abrir em Impressão.

### Rodada 87 — Modal aberto da lista sem o cabeçalho por cima

- As janelas de edição, exclusão e cadastro abertas a partir das listas passaram a ser desenhadas no fim do `<body>` (portal do React em `components/modal-form.tsx`), em vez de dentro da célula **Ações** — que é presa na rolagem (`sticky`) e tem camada própria.
- Com isso o cabeçalho fixo da tabela e as colunas **Nº** e **Ações** não aparecem mais por cima do modal: o fundo escurecido cobre a lista inteira e a janela fica acima de tudo.

### Rodada 86 — Logos das marcas Brother, Elgin e Zebra

- Novas marcas na coluna **Marca** de equipamentos e impressoras: **Brother**, **Elgin** e **Zebra** passaram a ter logotipo próprio em `public/brand/logos` (`brother.png`, `elgin.png` e `zebra.png`, com o fundo transparente aparado).
- O componente `BrandLogo` reconhece as três marcas e usa a extensão certa do arquivo (`LOGO_EXTENSIONS`), mantendo as demais em SVG; marcas sem arquivo continuam com o selo de iniciais.

### Rodada 85 — Colunas Nº e Ações sempre visíveis

- Em todas as listas, a coluna **Nº** fica presa à esquerda e **Ações** à direita: elas acompanham a rolagem horizontal da tabela e continuam visíveis com qualquer largura de janela. O título de cada uma também fica preso, acima das demais células, com fundo próprio para nada passar por baixo.
- **Nº** e **Ações** não podem mais ser ocultadas no editor de colunas (`ColumnPicker`): aparecem como **Fixa** e uma configuração antiga que as escondia é ignorada ao aplicar a lista (`FIXED_COLUMN_KEYS` em `components/table-column-resize.tsx`).
- Os títulos de **Ações** que ainda não tinham chave de coluna entraram no padrão (`data-column="acoes"`): modelos de e-mail, chamados excluídos e lista de chaves de API.

### Rodada 84 — Chamados apenas como cascata no menu

- **Item Chamados** do menu lateral agora é só um botão de cascata: o clique abre e fecha **Lista de Chamados**, **Rascunhos** e **Lixeira**, sem navegar para outra tela.
- **Painel de chamados removido**: a rota `/chamados/painel` (resumo e dashboard próprios dos chamados) saiu do projeto, junto das revalidações dela. Os quadros de visão geral continuam no **Painel** e no **Painel 2**.
- O selo de destaque da cascata aparece quando a rota atual é de chamados e a cascata está recolhida.

### Rodada 83 — Prompts por canal, quadros reordenados e cadastro na linha das categorias

- **Conta Microsoft sem duplicidade**: na tela de **I.A.** saiu o quadro **Conta Microsoft** que ficava abaixo de **Configurações de API**; ficou só o de cima, antes da lista de configurações.
- **Tempo entre análises reposicionado**: em **Configurações de e-mail** o quadro desceu para logo abaixo de **E-mail remetente de reserva** e acima de **Modelos de e-mail**; em **Configurações do Teams** ficou abaixo de **Conta Microsoft** e acima do prompt.
- **Prompt separado por canal**: o texto de **Configurações do Teams** agora vale só para os chats 1:1 do Teams (chave `teams_intake_instructions`, com o prompt dos e-mails como padrão enquanto nunca for salvo) e o de **Configurações de e-mail** vale só para os e-mails (`microsoft_intake_instructions`). A análise automática e a geração manual de chamados usam o prompt do canal de origem; cada tela salva no próprio canal (`saveTeamsIntakeInstructionsAction` e `saveMicrosoftIntakeInstructionsAction`).
- **Cadastro na linha das categorias**: o painel `SectionPanel` ganhou a área `right`, usada para colocar **Novo Computador/Smartphone/TV-Monitor/Equipamento de rede/Outro**, **Nova impressora** e **Novo insumo** na mesma linha dos botões de categoria, alinhados à direita; os botões saíram do cabeçalho das telas.
- **Movimentações**: os botões **Informática**, **Impressão** e **Movimentações** voltaram a aparecer na tela de movimentações de insumos, com **Movimentações** destacado.

### Rodada 82 — Categorias abaixo da busca, quadros da I.A. e tempo do Teams

- **Painel de categorias padronizado**: em Equipamentos (inclusive **Impressoras**), em Insumos e na **Lista de Chamados** os botões de categoria ficam logo **abaixo da barra de pesquisa** e **acima da lista**, todos com o mesmo estilo (`SectionPanel`): borda cinza, item ativo em índigo. As impressoras ganharam o painel que faltava, e os recortes de chamados (Todos, Não lidos, Em andamento, Resolvidos, Cancelados; Ativos/Encerrados/Todos do solicitante) deixaram os botões azuis próprios.
- **Configurações do Teams** saíram do módulo Teams no menu e agora ficam em **Administração → Configurações → Teams**, ao lado de I.A., E-mail e Banco de dados.
- **Tela de I.A.** reorganizada: o quadro **Conta Microsoft** subiu para cima de **Configurações de API**; **Testar análise por IA** e **Ativar/Desativar análise por IA** entraram no quadro **Análise de chamados por IA**, que ficou mais compacto (resumo em duas colunas e rodapé com os botões); o botão **Nova chave** passou para o lugar onde ficava o **Desativar análise por IA**, no alto da lista de configurações de API; o ícone de carta saiu da linha **API Microsoft**.
- **Situação da chave**: a coluna mostra apenas **Em uso** ou fica vazia — o rótulo **Guardada** saiu.
- **Tempo entre análises por canal**: o tempo em Configurações de e-mail vale só para os e-mails (`microsoft_analysis_minutes`); os chats do Teams têm o próprio campo (`teams_analysis_minutes`), em Configurações do Teams, e cada canal roda a análise automática no seu ritmo (`microsoft_last_sync_at` e `microsoft_last_sync_teams_at`).
- **Retorno do login da Microsoft**: o callback redireciona para `/microsoft/conectado` com caminho relativo (`Location: /microsoft/conectado?...`). Antes ele montava a URL com o host interno (`localhost:3000`) e, atrás do túnel, a aba caía em `https://localhost:3000/...` sem resposta; agora o navegador resolve o caminho no endereço público (o `trycloudflare.com` cadastrado no Entra ID) e mostra **Conta Microsoft conectada**.

### Rodada 81 — APIs da I.A., configuração da Microsoft, entradas e menus

- **Análise por I.A.** oferece todas as APIs da lista de configurações de API: a configuração da Microsoft (`microsoftListed`) entra como **Microsoft 365 Copilot** junto das chaves do Gemini.
- Configuração da Microsoft: **Valor do segredo do cliente** aparece no campo (o olho alterna mostrar/ocultar), igual ao token do Gemini; a configuração ganhou **Nome** editável (`microsoft_config_label`), exibido na lista; a opção de **Endereço fixo** saiu (o login usa o host de cada acesso).
- Configurações de e-mail: a lista de **Modelos de e-mail** ficou logo abaixo de **E-mail remetente de reserva** (o prompt e o tempo entre análises vêm depois). A **whitelist de remetentes** foi removida do sistema.
- Caixa de entrada de e-mails: botão **Ler e-mails / Atualizar**, ativo só com as credenciais do Microsoft Graph cadastradas.
- Tabela das entradas: no lugar de **Permitir**, o botão **Gerar chamado** manda a IA ler a mensagem e todo o histórico de respostas e encaminhamentos da conversa (e todas as mensagens do chat 1:1 no Teams) e abrir o chamado.
- Equipamentos e Insumos abrem direto na lista, com um **painel horizontal** de categorias (Computadores, Smartphones, TVs e Monitores, Impressoras, Rede, Outros; Informática, Impressão, Movimentações). As cascatas saíram do menu e os painéis de resumo saíram das telas.
- Nova aba **Configurações do Teams** (`/admin/teams/configuracoes`), no modelo das Configurações de e-mail: conta Microsoft, prompt das análises e tempo entre análises.

### Rodada 80 — Tempo entre análises em Configurações de e-mail

- O quadro **Tempo entre análises** saiu do modal **Configuração da Microsoft** e agora fica em **Configurações de e-mail** (`/admin/email/configuracoes`), logo depois do **Prompt das análises das entradas** e antes dos **Modelos de e-mail**, com o mesmo campo e o botão **Salvar tempo**.
- A ação `setMicrosoftAnalysisMinutesAction` passou a voltar para Configurações de e-mail (`ok=intervalo`, ou `erro=intervalo` fora de 1 a 1.440 minutos), com as mensagens de sucesso e erro nessa tela.
- O modal **Configuração da Microsoft** ficou só com as credenciais do Microsoft Graph e o endereço fixo do login.
- Validação: `tsc --noEmit` e `next build` sem erros; `/admin/email/configuracoes` respondeu 200 com o quadro do tempo (campo `microsoft-analysis-minutes`) e `/admin/configuracoes/ia` respondeu 200 sem nenhuma ocorrência dele.

### Rodada 79 — Prompt das análises das entradas em Configurações de e-mail

- O quadro **Prompt das análises das entradas** saiu do modal **Configuração da Microsoft** e agora fica em **Configurações de e-mail** (`/admin/email/configuracoes`), entre o **E-mail remetente de reserva** e os **Modelos de e-mail**, com o mesmo campo de instruções e o botão **Salvar prompt**.
- Salvar o prompt volta para a própria tela de Configurações de e-mail (`ok=instrucoes`, ou `erro=instrucoes` quando o texto tem menos de 20 caracteres), e a configuração continua entrando na lista de configurações de API.
- O modal **Configuração da Microsoft** ficou com as credenciais do Microsoft Graph, o endereço fixo do login e o tempo entre análises.
- Validação: `tsc --noEmit` e `next build` sem erros; `/admin/email/configuracoes` respondeu 200 com o quadro do prompt (textarea `intake-instructions`) e `/admin/configuracoes/ia` respondeu 200 sem nenhuma ocorrência do prompt (nem no modal).

### Rodada 78 — Conta Microsoft fora do modal, na tela de I.A.

- O quadro **Conta Microsoft** (conta vinculada, última verificação, conta/erro, botões **Ligar/Desligar análise automática** e **Desconectar**, e o botão **Conectar conta Microsoft**) saiu do modal **Configuração da Microsoft** e agora fica na tela de Administração → Configurações → I.A., em um quadro próprio entre **Configurações de API** e **Análise por I.A.**
- O modal **Configuração da Microsoft** ficou com as credenciais do Microsoft Graph, o endereço fixo do login, o prompt das análises das entradas e o tempo entre análises.
- Validação: `tsc --noEmit` e `next build` sem erros; `/admin/configuracoes/ia` respondeu 200 com o quadro da Conta Microsoft na página (fora do modal, pelo código do componente e pela ordem das seções no HTML).

### Rodada 77 — E-mail remetente de reserva em Configurações de e-mail, liberado pelo Graph

- O campo **E-mail remetente de reserva** saiu do modal **Configuração da Microsoft** (Administração → Configurações → I.A.) e passou para **Configurações de e-mail** (`/admin/email/configuracoes`), no primeiro quadro da página, com o botão **Salvar remetente**. Somente o administrador primário altera o endereço; os demais administradores continuam enviando pelo e-mail do próprio cadastro.
- A opção só fica **habilitada com as credenciais do Microsoft Graph cadastradas e funcionando**: a tela autentica o login da Microsoft com o diretório, o aplicativo e o segredo salvos (resultado guardado por 5 minutos) e mostra o selo **Graph autenticando**; sem credenciais o selo é **Graph não configurado** e, se o login recusar, **Graph não autenticou** com o motivo. A ação `saveEmailSenderAction` recusa a gravação quando o Graph não autentica. Salvar as credenciais em I.A. descarta o resultado guardado, então a conferência roda de novo na próxima abertura.
- O quadro **Credenciais do Microsoft Graph** ficou só com diretório, aplicativo e segredo (o endereço remetente não é mais salvo por ele).
- Validação: `tsc --noEmit` e `next build` sem erros; `/admin/email/configuracoes` e `/admin/configuracoes/ia` responderam 200 com sessão, o HTML da primeira traz o quadro do remetente com o selo do Graph e o campo desabilitado (sem credenciais cadastradas nesta instalação), e o modal da Microsoft não traz mais o campo remetente.

### Rodada 76 — Quadro Análise por I.A. só com as APIs cadastradas

- O quadro **Análise por I.A.** deixou de oferecer uma lista fixa de provedores: cada seletor mostra **apenas as APIs cadastradas** — o provedor de cada chave da lista (pelo formato: `AIza…`/`AQ.…` Gemini, `sk-ant-…` Anthropic, `sk-…` OpenAI), a chave do ambiente quando não há chave salva e o **Microsoft 365 Copilot** só com a conta Microsoft vinculada. Sem nenhuma API cadastrada, o seletor dá lugar ao aviso **Nenhuma API cadastrada**.
- A opção **Automático (pela chave)** saiu dos seletores; o valor salvo de uma API que saiu da lista continua aparecendo como **… (não cadastrada)** até o administrador escolher outra, e o botão **Salvar escolhas** grava o que está no seletor.

### Rodada 75 — Quadro Análise por I.A. mais compacto

- Cada tarefa do quadro **Análise por I.A.** virou uma linha enxuta: o nome da tarefa e o provedor ficam na mesma linha, o texto de apoio (com os avisos em âmbar) vem logo abaixo em uma linha e o seletor de provedor ficou menor (`w-44`, texto menor). O respiro entre as linhas, o espaço do formulário e a legenda de rodapé também diminuíram.

### Rodada 74 — Configuração da Microsoft na lista de configurações de API

- **Nova chave** → modelo **API Microsoft** passou a ter o botão **Cadastrar chave**: ele adiciona a configuração da Microsoft à lista de configurações de API (`microsoft_config_listed`), depois de as credenciais do Graph serem salvas no próprio modal. Sem credenciais salvas, o botão volta para a tela com o aviso de configuração incompleta.
- O quadro solto **Configuração da Microsoft**, que ficava abaixo da lista, saiu da página: agora a configuração da Microsoft aparece **na própria lista de configurações de API**, junto das chaves do Gemini, com o selo **Configurada/Incompleta**, o botão **Editar** (abre o quadro completo em modal: credenciais do Graph, endereço fixo, conta Microsoft, prompt das entradas e tempo entre análises) e o botão de excluir (só remove da lista; o que está salvo continua guardado). A API do Gemini continua em cada linha com selecionar, editar e excluir.

### Rodada 73 — Chamados com a cascata enxuta e os recortes como filtros na lista

- A cascata **Chamados** do menu ficou só com **Lista de Chamados**, **Rascunhos** e **Lixeira**: os subitens **Não lidos**, **Em andamento / Aguardando resposta**, **Resolvidos** e **Cancelados** (e os contadores deles) saíram do menu. **Lista de Chamados** passou a ser um item direto, sem o botão de expandir os recortes.
- Os quatro recortes viraram filtros rápidos na própria **Lista de Chamados**: os botões **Todos**, **Não lidos** (`leitura=nao_vistos`), **Em andamento / Aguardando resposta** (`status=em_curso`), **Resolvidos** (`status=resolvido`) e **Cancelados** (`status=cancelado`) ficam acima da barra de filtros, com o mesmo destaque azul dos botões do solicitante. Os filtros de status e leitura da barra continuam funcionando do mesmo jeito.
- O layout do app deixou de calcular os contadores de não lidos, em andamento, resolvidos e cancelados que alimentavam esses subitens; os contadores de **Rascunhos** e **Lixeira** continuam no menu.
- Validação: `tsc --noEmit` e `next build` sem erros; `/chamados?status=todos` respondeu 200 com os links dos quatro filtros, e outra página com sessão não trouxe mais os rótulos dos recortes no menu.

### Rodada 72 — Caixa de entrada de e-mails sem o quadro de verificação e sem os atalhos

- O quadro **Verificação da caixa de entrada** saiu da caixa de entrada de e-mails (`/admin/email/entrada`): com ele saíram os botões **Configuração da I.A.**, **Conectar conta Microsoft** e **Verificar agora**, além da conta vinculada, da última verificação, do estado da análise automática e do último erro. A conferência continua no quadro **Conta Microsoft** de Administração → Configurações → I.A. e a leitura da caixa acontece pela análise automática.
- O botão **Configurações de e-mail** saiu do cabeçalho dessa tela; os resumos e as listas (**Resumo das entradas** e **Últimas entradas analisadas**) continuam iguais.
- Validação: `tsc --noEmit` e `next build` sem erros; `/admin/email/entrada` respondeu 200 com sessão e o HTML não traz mais **Verificação da caixa de entrada**, **Configuração da I.A.**, **Conectar conta Microsoft** nem o botão de configurações, mantendo os dois quadros restantes.

### Rodada 71 — Whitelist abaixo dos modelos e configuração da Microsoft de volta à lista

- O quadro **Whitelist de remetentes** saiu do topo da tela de Configurações de e-mail e ficou logo abaixo do quadro **Modelos de e-mail** (antes de **Variáveis do modelo**), com o mesmo cadastro e a mesma tabela.
- A configuração da Microsoft voltou a aparecer em **Configurações de API** quando já está salva no banco: banco restaurado de um backup anterior a esta lista (marca `microsoft_config_listed` ausente) mostra a configuração salva; se as credenciais ou a conta foram recuperadas no banco depois da remoção, ela também volta, porque a data da configuração fica mais nova que a da marca. A remoção pela lista continua valendo até a configuração ser salva de novo.
- Validação: `tsc --noEmit` e `next build` sem erros; com banco descartável, a ordem ficou Modelos → Whitelist → Variáveis, a configuração da Microsoft apareceu sem a marca, sumiu após a remoção pela lista e voltou ao recuperar as credenciais no banco.

### Rodada 51 — Larguras de coluna por resolução

- As larguras das colunas são salvas por **resolução** do dispositivo, além de por usuário e por lista: a chave em `table_column_prefs` passou a ser `rota#posição@largura x altura`, com a resolução arredondada para 100 px. O notebook e o celular do mesmo usuário mantêm ajustes próprios e cada aparelho reaplica o seu automaticamente ao abrir a lista.
- A ordem e as colunas ocultas continuam compartilhadas entre os dispositivos (mesma chave sem a resolução). Preferências salvas antes desta mudança continuam valendo como primeiro ajuste até o usuário redimensionar naquele aparelho.
- A janela reaplica as larguras da resolução atual quando é redimensionada (troca de monitor, rotação do tablet), com debounce de 250 ms.

### Rodada 50 — Quebra de texto nos modais de confirmação

- O aviso dos modais de confirmação passou a quebrar linha: a janela pode nascer dentro de uma célula da tabela com `whitespace-nowrap` e herdava esse `nowrap`, o que jogava o texto para fora da largura e criava barra de rolagem horizontal. O painel do modal agora força `whitespace-normal`, o aviso usa `break-words` e título/descrição também quebram palavras longas. Vale para todos os `ConfirmAction` e demais modais abertos de dentro de tabelas.

### Rodada 49 — Situação das impressoras igual à dos demais equipamentos

- As impressoras passaram a usar as mesmas categorias de situação de computadores e smartphones: **Em uso**, **Livre**, **Em manutenção**, **Com defeito** e **Descartado**. O formulário deixou de ter o checkbox **Impressora ativa** e ganhou o seletor **Situação**; a coluna e o filtro da lista mostram as mesmas opções, com as mesmas cores dos outros equipamentos. `printers.active` continua sendo derivado da situação (0 apenas para descartadas), então os formulários de movimentação seguem listando as impressoras não descartadas.

### Rodada 48 — DDR visível na coluna RAM

- A coluna **RAM** dos computadores passou a mostrar o tipo de memória junto da quantidade, com o prefixo **DDR** sempre visível: o campo **DDR** guardando apenas a geração ("3") aparece como **8 GB DDR 3**. Valores já completos ("DDR3", "DDR4") são mantidos, e uma RAM digitada já com o tipo ("8 GB DDR4") não duplica o DDR.

### Rodada 47 — Destino dos insumos de informática, avisos no topo e folga das logos

- **Movimentações de insumos de informática** passam a direcionar o item a um **setor**, um **usuário** e um **equipamento**: os campos aparecem na ação **Movimentar** da lista e no formulário do histórico, e o equipamento escolhido é gravado em `print_supply_movements.equipment_id` (schema v37). O histórico e a lista de movimentações de informática ganharam as colunas **Setor**, **Solicitante** e **Equipamento**, e o log geral registra o destino.
- O **Quadro de avisos** do painel passou a ficar no topo, logo abaixo da barra **Exibição**, antes dos quadros de resumo e dos dashboards.
- As **logos de marca** ganharam folga lateral: a distância até a borda da coluna é um quarto da folga do ícone de tipo (18,5 px → 4,5 px de padding), sem romper a altura da linha.

### Rodada 46 — Lista de relatórios, nova movimentação e redefinição de senha no modal

- **Novo chamado** deixou de aparecer para o **administrador** e para o **técnico** nos recortes **Não lidos**, **Em andamento / Aguardando resposta**, **Resolvidos** e **Cancelados** da lista; o botão continua no **Painel de chamados** e na lista geral (`/chamados`).
- **Movimentações** ganhou o botão **Nova movimentação** no cabeçalho: o formulário escolhe o insumo (com o saldo atual), o tipo, a quantidade, a impressora opcional e as observações, gravando no mesmo livro de entradas e saídas da lista de insumos. `createSupplyMovementAction` recebe `return_to=movimentacoes` e devolve o usuário ao histórico.
- O **modal de edição de usuário** passou a ter a seção **Redefinir senha**, com a nova senha digitada duas vezes e o mesmo `resetPasswordAction`, que encerra as sessões abertas. O ícone de redefinir na linha da tabela continua disponível.
- **Relatórios**: os quadros deram lugar a uma **lista** com os relatórios disponíveis, cada linha com descrição, **Abrir relatório** e **Baixar CSV**.

### Rodada 45 — Abrir chamado no painel de chamados, Lixeira e cancelamento sem exclusão

- **Novo chamado** saiu do painel inicial para administrador e técnico (o solicitante continua com o botão lá) e passou a ficar no cabeçalho do **Painel de chamados**, disponível para todos os perfis.
- O item **Excluídos** da lateral virou **Lixeira**, mantendo o contador e a mesma caixa por usuário em `/chamados/excluidos`.
- **Excluir** ficou restrito ao administrador em **Finalizar chamado**; o técnico vê apenas **Cancelado** e **Resolvido**.
- O **solicitante** deixou de excluir o próprio chamado: no lugar entrou **Cancelar chamado**, que encerra o chamado como cancelado. `finalizeTicketAction` aceita o solicitante apenas para `cancelado` e somente no próprio chamado.

### Rodada 44 — Usuários e setores para o técnico (por filial) e menu enxuto

- **Administração** deixou de ser exclusiva do administrador: o **técnico** abre a cascata e vê só **Cadastros → Usuários**, **Cadastros → Setores** e **Relatórios**, sempre com os dados das filiais pelas quais responde. **Filas e SLA**, **Cidades e filiais**, **Configurações** e **Log geral** continuam invisíveis e bloqueados para ele — a estrutura do painel é a mesma, apenas os itens sem acesso ficam ocultos.
- **Usuários**: a lista do técnico mostra apenas as pessoas vinculadas às filiais dele e nunca contas de administrador. A criação e a edição validam no servidor a filial e o setor escolhidos e recusam o papel **Administrador** e alvos de outra filial (`?erro=permissao`). O formulário já abre na filial do técnico, sem a opção **Sem filial** e sem o papel de administrador.
- **Setores**: a lista do técnico traz apenas setores das filiais dele; criar, editar e excluir exigem uma filial do escopo e setor de outra filial é recusado. Técnico sem filial vinculada recebe o aviso e não vê o botão **Novo setor**.
- **Relatórios** saiu do menu central e passou para o fim de **Administração**, logo abaixo de **Log geral**, para o administrador e para o técnico.
- A tabela de usuários continua sem o campo de filial na tela; o recorte é aplicado na consulta e nas ações.

### Rodada 43 — Filial nos setores

- O cadastro de **setores** ganhou o atributo **Filial** (opcional), escolhido entre as filiais cadastradas em **Cidades e filiais**. O setor pode ficar **Sem filial**.
- A lista de setores passou a mostrar a coluna **Filial** (ocultável pelo seletor de colunas) e a busca considera nome, filial e observações.
- Schema v29: `sectors.branch_id` com `ON DELETE SET NULL` — excluir a filial apenas desvincula o setor, sem apagar o cadastro. O log geral registra a filial nos eventos de cadastro e edição.

### Rodada 42 — Relatórios para técnicos com recorte de filial

- **Relatórios** passou a ser um item de menu da **equipe de TI** (na Rodada 44 ele foi movido para dentro de Administração, abaixo de Log geral): o técnico abre a central e os três relatórios. O solicitante continua sem acesso (`requireStaff`).
- **Relatório de chamados** e **CSV**: `getReport(days, { branchIds })` filtra os chamados pelas filiais do técnico; totais, quebras e prévia usam só esse recorte.
- **Relatório de insumos** e **CSV**: `getPrintingReport(days, { branchIds })` já aceitava o recorte; a tela e a exportação passaram a usá-lo.
- **Relatório de equipamentos**: o botão de voltar agora leva todos para **Relatórios** e o texto do cabeçalho/inventário indica o recorte da filial.
- Subtítulos das telas mostram “da sua filial” quando o usuário é técnico.

### Rodada 41 — Chamados novos em todos os modos de exibição

- O quadro **Chamados novos** do Painel de chamados deixou de ficar dentro do bloco de resumos: agora aparece também quando a barra **Exibição** está em **Dashboard** (e em **Os dois**), abaixo dos resumos e antes dos dashboards.
- Os cards de resumo continuam restritos ao modo **Resumo**.

### Rodada 40 — Solicitante do chamado editável pelo administrador

- **Editar propriedades** do chamado ganhou o campo **Solicitante** para o **administrador**, com caixa de pesquisa que filtra os usuários ativos por nome ou login e mostra o login e o setor/papel de cada um.
- A troca fica registrada no histórico do chamado (`Solicitante: antigo → novo`); usuário inativo é recusado com a mensagem própria (`?erro=solicitante`).
- Técnico continua sem alterar o solicitante; o campo só aparece para o administrador.

### Rodada 39 — Edição de usuário pelo login

- Corrigido o clique no **login** da lista de usuários: depois de abrir e fechar a edição de um usuário, clicar no login de outro (ou do mesmo) não abria mais o modal. O modal agora é remontado por usuário (`key`) e o fechamento devolve a lista pela URL, sem reaproveitar a instância fechada.
- Ao fechar pelo **X** ou por **Cancelar**, a lista volta com os filtros aplicados (busca, papel, setor e status), sem o `?editar=`.

### Rodada 38 — Chamado na filial e no nome de quem o abriu

- A **filial do chamado** passou a ser sempre a do usuário que o abriu (o solicitante escolhido no formulário), inclusive quando a equipe de TI abre o chamado. A triagem não sobrescreve mais a filial pela filial citada no relato; ela aparece apenas como sugestão no histórico.
- Corrigida a abertura por **técnico/administrador**: o campo **Solicitante** vinha pré-selecionado com o primeiro solicitante da lista, então o chamado aparecia no nome de outra pessoa. Agora o padrão é o próprio usuário que está abrindo, e técnicos e administradores também aparecem na lista de solicitantes.
- O **setor** padrão segue o cadastro de quem abre o chamado, e o seletor de **Filial** do formulário já vem preenchido com a filial do usuário e limitado às filiais do técnico.

### Rodada 37 — Nova ordem do Painel

- O painel inicial passou a seguir esta ordem, de cima para baixo: cabeçalho com **Novo chamado**, barra **Exibição** (Resumo / Dashboard / Os dois), **quadros de resumo** (e os três cards do solicitante), **Quadro de avisos** e, por fim, os **Dashboards**.
- Antes o Quadro de avisos vinha logo abaixo do cabeçalho e a barra Exibição ficava depois dos cards do solicitante. Os espaçamentos entre as faixas foram ajustados para a nova sequência.

### Rodada 36 — Filtro de filial apenas para o administrador

- O filtro **Filial** da lista de chamados passou a aparecer somente para o **administrador**. Técnico e solicitante não têm mais esse seletor, porque o recorte já é fixo: o técnico vê as filiais pelas quais responde e o solicitante vê apenas os próprios chamados.
- O parâmetro `?filial=` deixou de valer para técnico e solicitante; só o administrador consegue filtrar por filial na lista.

### Rodada 35 — Botões de filial removidos da lista de chamados

- Os botões **MAO - Hines**, **MAO - Distrito** e **CWB - Administrativo**, que ficavam acima da lista de chamados, foram removidos.
- O filtro por filial continua disponível no seletor **Filial** da barra de filtros (respeitando o recorte do técnico), e os atalhos que já apontavam para `?filial=` seguem funcionando.

### Rodada 34 — Recorte por filial para os técnicos

- O perfil **Técnico** passou a enxergar apenas o que pertence às filiais pelas quais responde (vínculos de **Cidades e filiais → Técnico responsável**, incluindo os adicionais).
- Novo módulo `lib/branch-scope.ts`: `branchScope(user)` devolve `null` para administrador e solicitante (sem recorte), `[]` para técnico sem filial (não vê nada) e a lista de filiais do técnico.
- **Chamados**: lista, contadores do menu, painel inicial, caixa de excluídos, alerta de respostas e painel de atendimento respeitam o recorte. Abrir, responder, editar, assumir, finalizar ou excluir chamado de outra filial volta para a lista (`?erro=permissao` quando a troca de filial é recusada). Chamado novo já nasce na filial do solicitante e o seletor de equipamentos só oferece itens das filiais do técnico.
- **Equipamentos**: painel, computadores, smartphones, impressoras, outros, relatório e CSV filtram por filial; cadastrar, editar, excluir e movimentar item de outra filial é recusado com o aviso “Este equipamento pertence a uma filial que não está sob sua responsabilidade.”
- **Insumos e impressoras**: lista, movimentações, painel de impressão, relatório e desfazer movimento seguem o mesmo recorte, com avisos próprios de permissão.
- Técnico sem filial vinculada vê as listas vazias e, em **Chamados**, uma faixa explicando que é preciso vinculá-lo a uma filial em **Cidades e filiais**. O **Administrador** continua vendo tudo e o **Solicitante** mantém o recorte próprio (chamados dele, equipamentos dele ou sem responsável).

- Validação em `npx next dev -p 3100`: com o técnico Lucas Martins vinculado à filial **MAO - Hines**, o painel mostrou 17 chamados, 10 equipamentos e 4 insumos (exatamente os totais da filial 1), a lista de chamados abriu com 17 linhas, `/chamados/3` (filial 3) redirecionou para a lista e **Computadores** mostrou os 4 itens da filial; o vínculo de teste foi removido depois.
- `npx tsc --noEmit` e `npm run build` aprovados.

### Rodada 33 — Vários técnicos responsáveis por filial

- Em **Administração → Cadastros → Cidades e filiais**, o formulário de filial (novo e editar) ganhou o botão **Adicionar técnico responsável** abaixo do primeiro seletor: cada clique habilita mais um campo, e os campos extras podem ser removidos pelo botão de X ao lado.
- Os técnicos já escolhidos ficam desabilitados nos demais seletores, evitando responsável repetido.
- O **primeiro** da lista continua sendo o responsável principal e é ele que recebe automaticamente os chamados da filial; os demais ficam como responsáveis adicionais e aparecem na coluna **Técnico responsável** separados por “ · ”.
- Nova tabela `branch_technicians` (schema v28), com migração que transforma o técnico já cadastrado no primeiro da lista; excluir a filial remove os vínculos junto.

### Rodada 32 — Equipamentos para os técnicos

- O menu **Equipamentos** passou a aparecer também para o perfil **Técnico** (agente), com o painel, **Computadores**, **Smartphones**, **Impressoras**, **Insumos de impressão** e **Outros**.
- Páginas e ações da área trocaram `requireAdmin` por `requireStaff`: cadastrar, editar e excluir equipamentos, impressoras, insumos e movimentações deixaram de exigir administrador.
- O relatório de equipamentos (tela e CSV) também abre para a equipe técnica; o botão de voltar leva o administrador para **Relatórios** e o técnico para o **painel de equipamentos**, já que o restante dos relatórios continua restrito ao administrador.
- Os avisos de equipamentos em manutenção e de insumos abaixo do mínimo, no painel inicial, agora levam o técnico direto para essas telas.

### Rodada 31 — Editar usuário pelo login

- Na lista de **Usuários**, o **login** virou link: clicar nele abre a janela de edição daquela pessoa, sem precisar passar pelo botão de ações.
- O link leva os filtros atuais (busca, papel, setor e status) junto com `?editar=`, então a lista continua filtrada atrás da janela. Fechar a janela limpa o `?editar=`, como nas demais edições por URL.

### Rodada 30 — Contadores para o solicitante

- O solicitante passou a ter contador em **Não lidos** também: o número conta os próprios chamados que ninguém abriu ainda (mesma regra do recorte da lista, sem marcação individual por pessoa), ignorando os que ele excluiu.
- Com isso, **Não lidos**, **Resolvidos**, **Cancelados**, **Rascunhos** e **Excluídos** mostram contador para todos os perfis, inclusive o solicitante; **Em andamento / Aguardando resposta** continua aparecendo só quando há chamados no recorte.

### Rodada 29 — Contadores nos recortes da lista

- O menu lateral passou a mostrar contador também em **Resolvidos**, **Cancelados**, **Rascunhos** e **Excluídos**, ao lado dos já existentes **Não lidos** e **Em andamento / Aguardando resposta**.
- Os contadores respeitam o escopo de cada pessoa: solicitante conta os próprios chamados; equipe e administrador contam todos. **Rascunhos** conta os rascunhos salvos de propósito do próprio usuário e **Excluídos** mostra a caixa da pessoa (o administrador, a de todos).
- Novas consultas `countTicketsWithStatus`, `countDeletedTickets` e `countTicketDrafts`, somadas ao retorno de `/api/sidebar-count`; os números são atualizados na navegação e no comando de atualização ao vivo, como os contadores anteriores.
- Esses quatro contadores aparecem **mesmo em zero** (em cinza), para o marcador existir sempre; **Não lidos** e **Em andamento** continuam aparecendo só quando há chamados.

### Rodada 28 — Botões de filial na lista de chamados

- As filiais passaram a ter o prefixo da cidade no nome: **MAO - Hines**, **MAO - Distrito** e **CWB - Administrativo** (vale para os botões, os seletores, os detalhes e os relatórios).
- O CSV do relatório de insumos (`/relatorios/insumos/exportar`) passou a trazer o **histórico completo** de movimentações, independente do período escolhido na tela (o filtro continua valendo para a prévia na página), para o arquivo nunca sair só com o cabeçalho.
- Os botões de filial da lista de chamados seguem a ordem Hines, Distrito e Administrativo e ganharam fundo branco, borda e leve sombra para ficarem evidentes como botões; a filial selecionada fica em índigo.

### Rodada 27 — Mão que fecha ao clicar

- As alças de arrastar passaram a usar os cursores de mão **padrão do navegador/sistema**, sem desenho próprio: mão aberta (`grab`) e mão fechada (`grabbing`) enquanto o botão do mouse está pressionado (`.drag-handle:active`). Esse cursor vale apenas para a **Personalização de painel**; nos demais lugares, como a janela de colunas das listas, o ponteiro continua o padrão.

### Rodada 26 — Caixa de excluídos por usuário

- Cada usuário passou a ter a própria caixa de **Chamados excluídos**: o item aparece no menu para todos (inclusive solicitantes), logo abaixo de **Rascunhos**; cada pessoa vê apenas o que ela mesma excluiu, e o administrador vê a de todos.
- Nova coluna `tickets.deleted_by` (schema v27, com preenchimento retroativo pelo solicitante) e coluna **Usuário** na caixa do administrador, indicando quem excluiu.
- O chamado excluído só abre no detalhe para quem o excluiu (inclusive o solicitante) ou para o administrador; os demais voltam para a lista.
- A exclusão pela equipe passou a valer para o técnico responsável pelo chamado (antes só o administrador conseguia excluir pelo quadro de finalização).

### Rodada 25 — Excluir chamado move para Excluídos

- O botão **Excluir** de **Finalizar chamado** passou a usar a ação de exclusão da equipe: o chamado fica fechado, marcado como excluído (`deleted_by_requester`) e aparece em **Chamados excluídos**, com redirecionamento para a caixa e aviso de confirmação.
- Antes ele apenas mudava o status para `excluido`, então não entrava na caixa de excluídos e o quadro de ações sumia na própria tela do chamado.
- A caixa de excluídos agora indica que reúne chamados excluídos pelo solicitante ou pela equipe.

### Rodada 24 — Cursor de arrastar em pixel art

- O cursor das alças de arrastar da **Personalização de painel** passou a ser o cursor de mão padrão do navegador (`grab`, aberta, e `grabbing`, fechada ao clicar); a imagem de referência enviada serviu só de exemplo e nenhum desenho próprio é usado.
- O cursor continua restrito a `.drag-handle`; botões, links e demais elementos seguem com o cursor padrão do navegador.

### Rodada 23 — Contador de em andamento no menu lateral

- O recorte **Em andamento / Aguardando resposta** passou a exibir a quantidade de chamados com status em andamento ou aguardando, ao lado do contador de **Não lidos**.
- O contador aparece no carregamento e se atualiza na navegação e quando `/api/live` avisa; para o solicitante, conta apenas os próprios chamados.

### Rodada 22 — Botões de filial na lista de chamados

- Os botões **Todos os chamados** e **Não visualizados** acima da busca deram lugar a um botão por filial cadastrada, para a equipe técnica; o cadastro de uma filial nova já cria o botão.
- Novo filtro **Filial** (com **Todas as filiais**) no painel de filtros da lista, e o parâmetro `filial` na consulta de chamados.

### Rodada 21 — Lista geral de equipamentos removida

- A aba **Lista de equipamentos** saiu da lateral e a página `/admin/equipamentos/lista` foi removida; o inventário de cada tipo fica nas abas de categoria (Computadores, Smartphones, Impressoras e Outros).
- Os atalhos que levavam à lista geral (painel inicial, painel de equipamentos e alertas) passaram a abrir o painel de equipamentos, e os quadros de situação, setor e tipo desse painel deixaram de ter link.

### Rodada 20 — Chave em uso como item normal da lista

- A chave em uso passou a ser sempre uma linha da lista de chaves de API, com edição e exclusão como as demais; a chave salva antes da lista existir entra nela já como ativa, e a chave do ambiente também entra uma vez, em vez de aparecer em linha somente leitura.
- Cadastrar uma nova chave não substitui mais a chave em uso: a ativa só muda pelo botão de selecionar ou quando a chave ativa é excluída.

### Rodada 19 — Colunas ajustáveis em Cidades e filiais

- As listas de **Cidades** e de **Filiais** passaram a participar do ajuste de largura de colunas do sistema (`data-columns-table` + `data-column`), com a medida salva por usuário como nas demais listas.

### Rodada 18 — Contador só em Não lidos

- O contador de chamados não lidos saiu do item **Chamados** e aparece apenas no recorte **Não lidos**, dentro de **Chamados → Lista de Chamados**.

### Rodada 17 — Resumos só nos painéis

- Os quadros de resumo (StatCard) ficaram restritos aos painéis: principal (`/`), painel de equipamentos, painel de insumos e painel de chamados.
- Saíram das páginas de relatórios (central e os três relatórios), das movimentações de insumos, das impressoras e das listas por categoria de equipamentos.

### Rodada 16 — Listas compactas

- Todas as tabelas de dados passaram a usar 4 px de espaçamento vertical nas células do corpo, aproximando uma linha da outra; o cabeçalho e a altura útil das listas continuam iguais.

### Rodada 15 — Faixa informativa, foto com prévia e ordem dos chamados

- Todas as faixas passaram a usar a cor informativa (indigo) da faixa de nova mensagem.
- Perfil: **Trocar foto** abre um modal com envio do arquivo e janela de pré-visualização com
  controle de tamanho (100%–300%) e arraste para enquadrar; ao salvar, a imagem vai quadrada
  em 512 × 512. A foto atual aparece na pré-visualização até a escolha de um novo arquivo, e a
  remoção continua disponível.
- Listagem de chamados ordenada do mais novo para o mais antigo por padrão.

### Rodada 14 — Alertas por sessão, edição do solicitante e quadros centralizados

- Faixas de alerta dispensadas ficam ocultas apenas na sessão de login atual; um novo login
  volta a mostrá-las. A dispensa é gravada em cookie de sessão e o servidor já renderiza a
  página sem a faixa, o que elimina a piscada de aparecer e desaparecer.
- Botão **Novo chamado** padronizado no painel, na lista vazia e no formulário de abertura.
- Página **Configurações** centralizada em `max-w-3xl`, com o aviso de ativação/desativação da IA
  dentro do mesmo quadro.
- Detalhe do chamado centralizado em `max-w-3xl`.
- O solicitante passou a ajustar categoria, prioridade, equipamento e setor no próprio chamado,
  com registro no histórico e no log; a prioridade recalcula o SLA quando o chamado tem fila.
- Modais com altura máxima da tela e rolagem interna no corpo, sem estourar o viewport.

### Rodada 13 — Rolagem do menu lateral

- Navegação do menu lateral com rolagem vertical própria no desktop, limitada à altura da tela.
- Perfil e botão **Sair** mantidos fixos no rodapé, com o mesmo fundo escuro.
- Barra de rolagem discreta, na cor do menu.

### Rodada 12 — Dependências sem vulnerabilidades

- `wrangler` atualizado de 4.148.0 para 4.164.0 e `@opennextjs/cloudflare` de 1.20.12 para 1.20.17, eliminando as falhas de `sharp` e `undici`.
- Toolchain de publicação no Cloudflare removido das dependências: as 10 falhas restantes vinham de `@opennextjs/aws → @node-minify → fast-glob → micromatch → picomatch`, com o `picomatch` sinalizado em todas as versões publicadas (sem correção upstream).
- Configs geradas pelo ambiente de publicação (`freebuff.open-next.config.ts` e `freebuff.wrangler.jsonc`, já fora do pacote entregue) removidas junto, para manter tipos e build consistentes.
- `npm audit`: de 9 vulnerabilidades (1 moderada, 8 altas) para **0**; instalação de 365 para 56 pacotes auditados.
- O sistema continua rodando com Next.js, React, Tailwind e TypeScript; publicar no Cloudflare exige reinstalar o toolchain à parte.

### Rodada 52 — Módulo E-mail (Microsoft 365)

- Nova aba **E-mail** em Administração, exclusiva do administrador, com cascata: **Novo e-mail**, **Rascunhos**, **Enviados**, **Excluídos** e **Configurações**.
- **Novo e-mail** começa pelo tipo de e-mail (`email_types`) e segue para a requisição de material: categorias de insumo em cascata e lista de insumos com quantidade.
- As categorias de insumo vêm da tabela `supply_areas` (impressão e informática hoje), então uma área futura (ex.: escritório) entra por cadastro, sem migração. `print_supplies.area` passou a referenciar essa tabela.
- **Configurações** guardam o remetente, o ID do diretório, o ID do aplicativo e o segredo do cliente (banco local; o segredo não é exibido nem registrado no log), além do modelo de assunto/corpo e dos destinatários de cada tipo de e-mail.
- O corpo é gerado pela IA já cadastrada a partir do modelo, com os itens, solicitante, setor, filial e data. Sem IA (ou em caso de falha), o modelo preenchido é usado, sem travar o envio.
- Toda geração abre uma **prévia** antes do envio, no mesmo espírito da revisão de chamados: assunto, corpo em HTML e destinatários podem ser ajustados; “Gerar novamente com IA” refaz o corpo e atualiza os destinatários do tipo.
- Envio pelo Microsoft Graph com credenciais de cliente (`Mail.Send` de aplicativo), sem SMTP. Erros 401/403/404 são traduzidos em orientação na própria tela, e a mensagem continua nos rascunhos.
- Caixas apoiadas em `email_messages`, com cópia dos destinatários (`email_message_recipients`) e dos itens (`email_message_items`): Rascunhos, Enviados e Excluídos, com restauração e exclusão definitiva.
- Variáveis do modelo: `{{itens}}`, `{{area}}`, `{{tipo}}`, `{{solicitante}}`, `{{setor}}`, `{{filial}}`, `{{data}}`, `{{remetente}}` e `{{remetente_email}}`.
- Variáveis de ambiente aceitas para as credenciais: `AZURE_TENANT_ID`, `AZURE_CLIENT_ID`, `AZURE_CLIENT_SECRET` e `EMAIL_SENDER` (a tela tem precedência).
- Schema **v38**: `supply_areas`, `email_types`, `email_recipients`, `email_messages`, `email_message_recipients` e `email_message_items`, com índices e verificação de chaves estrangeiras.
- Testado no navegador: categorias lidas do banco, seleção de insumo com quantidade, prévia com corpo gerado por IA (resposta JSON desembrulhada), destinatário cadastrado e reaproveitado na regeneração, edição de assunto/corpo, rascunho listado, exclusão, restauração e exclusão definitiva. Envio sem credenciais bloqueado com mensagem clara, sem tirar a mensagem dos rascunhos.
- O envio real não foi disparado: as credenciais do Microsoft 365 devem ser preenchidas em E-mail → Configurações, e o primeiro envio fica a cargo do administrador.
- Dados de teste removidos do banco ao fim das validações; `PRAGMA foreign_key_check` sem violações.

### Rodada 53 — E-mail: Cc, prazo, anexos, editor rico e padrão de listas

- A aba **Novo e-mail** passou a usar o padrão de **Filas e SLA**: cabeçalho com a ação principal, barra de pesquisa, seletor de colunas e o quadro que ocupa a altura disponível da tela (`.list-shell` + `.table-fill`). As caixas Rascunhos, Enviados e Excluídos seguem o mesmo padrão.
- O formulário do novo e-mail abre em **modal** (tipo, categoria, itens com quantidade, PRAZO/NECESSIDADE, anexos). A lista de insumos é compacta, rola dentro do próprio quadro e tem filtro por nome/modelo.
- **Configurações de e-mail** ficou no mesmo padrão de Configurações → I.A.: resumo na tela e quadros com a lista de **modelos** e de **destinatários**; os formulários de credenciais, modelo e novo destinatário abrem em modal. Destinatário pode ser editado (nome, e-mail e Para/Cc).
- O campo **segredo do cliente** ganhou o botão de mostrar/ocultar a chave e o placeholder do remetente passou a ser genérico (`ti@empresa.br`).
- O modelo do corpo usa um **editor rico**: negrito, itálico, sublinhado, título, listas, link, tabela 3×3 e imagem do computador (até 3 MB, embutida no corpo). Texto colado do Word/Excel preserva imagens e tabelas; a sanitização remove scripts, eventos e estilos externos, mantendo a formatação.
- **Prévia em modal**, aberta pelo olho nas caixas (`?ver=<id>`) e também na página inteira. Dentro do modal: resumo, corpo, anexos, itens em lista compacta e as ações editar, gerar novamente, salvar rascunho, enviar e excluir. O aviso da última ação aparece dentro do modal.
- **PRAZO/NECESSIDADE** (`needed_by`/`needed_date`): conforme disponibilidade, imediato ou data especificada. Entra no modelo pela variável `{{prazo}}`, no corpo gerado pela IA e na lista das caixas.
- **Cc**: `email_recipients.kind` e `email_message_recipients.kind` separam “Para” e “Cc”. A prévia mostra as duas listas, permite desmarcar e adicionar endereços em cópia; o Graph recebe `ccRecipients`.
- **Anexos**: `email_message_attachments` guarda nome, tipo e tamanho, com o arquivo em `data/uploads`. O anexo vai no `sendMail` (limite de 3 MB no envio direto) e o texto de PDFs e arquivos de texto é extraído e enviado como contexto para a IA. No modal de edição é possível anexar, remover e **regerar o texto com IA** considerando os anexos.
- **Tela de espera da IA** nos envios de e-mail: gerar prévia, regerar com IA e enviar mostram o mesmo cartão de carregamento dos chamados, com o logo DBS.
- Todas as ações do módulo ficam no log geral (`action = "E-mail"`): credenciais, modelo, destinatários (inclusão, edição e remoção), prévia gerada/editada/regerada, falha de envio, envio, exclusão, restauração e exclusão definitiva.
- Schema **v39**: colunas `kind` nas duas tabelas de destinatários, `needed_by`/`needed_date` em `email_messages` e a tabela `email_message_attachments` com índice. Migração aplicada no banco de demonstração (`user_version 39`, `foreign_key_check` sem violações).
- Testado no navegador: credenciais com olho do segredo, destinatário Para e Cc, geração de prévia com IA lendo um anexo de texto, prazo imediato, prévia em modal com rolagem, edição com negrito e imagem em data URL persistidos, regeneração com novo anexo, envio bloqueado por credenciais com aviso dentro do modal e falha registrada no log. Dados de teste removidos ao fim (mensagens, destinatários, anexos e logs do módulo).

### Rodada 54 — E-mail: remetente por usuário, assinatura preservada e modelos completos

- **Remetente pelo cadastro**: cada administrador envia com o e-mail do próprio cadastro (`users.email`). O campo “E-mail remetente de reserva” só é usado quando o cadastro não tem e-mail e o `sendMail` do Graph passou a receber o endereço da mensagem, não mais um valor fixo da tela.
- **Permissão do remetente**: apenas o administrador primário (`users.is_primary = 1`) altera o e-mail remetente; os demais administradores veem o campo em leitura e a ação recusa a troca (`erro=remetente-permissao`).
- **Assinatura intocada pela IA**: o corpo do modelo é dividido entre texto e assinatura (a partir de “Atenciosamente”). A IA recebe só o texto, é instruída a não escrever despedida e a assinatura cadastrada é recolocada no fim, com os tokens preenchidos.
- **Cadastro de modelo**: botão **Novo modelo** em Configurações de e-mail cria um tipo novo (nome, variável opcional, descrição, assunto e corpo), com validação de nome, variável duplicada, assunto e corpo.
- **Destinatários dentro do modelo**: o quadro separado de destinatários saiu; cada modelo edita os próprios Para e Cc dentro do modal do modelo (adicionar e remover), e a lista mostra a contagem “Para / Cc”.
- **Tela Novo e-mail**: sem busca, sem os botões de cabeçalho (Configurações e Novo e-mail). O e-mail é criado clicando no item da lista ou no botão **Novo e-mail** do próprio quadro.
- **Menu lateral**: E-mail virou item de primeiro nível (acima de Equipamentos) e as configurações do módulo ficaram em Administração → Configurações → E-mail.
- **Modelo antigo com prazo**: a migração **v40** insere a linha `Necessidade: {{prazo}}` nos modelos que ainda não usavam o token, antes da despedida.
- **ZIP**: o script de empacotamento passou a excluir o `.env` da entrega.
- `tsc --noEmit` aprovado após as mudanças.

### Rodada 55 — Insumos no menu, ações nos modelos e requisição de compra

- **Menu lateral**: **Insumos** saiu de dentro de Equipamentos e virou item de primeiro nível, logo abaixo de **Equipamentos**, com **Informática** (ícone de computador) e **Impressão** (ícone de impressora) no lugar dos marcadores redondos.
- **Novo e-mail**: o botão **Novo e-mail** ao lado de “Modelos de e-mail” saiu; a criação continua pelo clique na linha do modelo (que abre o formulário completo).
- **Modelos de e-mail**: a lista de Configurações de e-mail passou a usar os botões de ação em ícone do resto do sistema — **editar** (lápis) e **excluir** (lixeira, com confirmação em modal). A exclusão apaga o modelo e os destinatários dele e é recusada quando o modelo já foi usado em um e-mail gerado, para o histórico ser preservado (`erro=modelo-em-uso`).
- **Requisição de compra na lista de insumos**: o botão **Requisição de compra** entra no modo de seleção e habilita as caixas de marcação de cada linha; **Confirmar requisição** abre o modal de compra com a lista fixa, sem os seletores de tipo de e-mail e de categoria. No modal mudam apenas a quantidade, o PRAZO/NECESSIDADE e os anexos, e o modelo usado é o de compra (ou o primeiro cadastrado).
- **Categorias misturadas no mesmo e-mail**: a tela Novo e-mail lista os insumos de todas as categorias agrupados por área, sem perder a seleção ao filtrar; `previewEmailAction` busca os itens pelo id (`listSuppliesByIds`), grava `email_messages.area` somente quando todos são da mesma área e usa o rótulo combinado (ex.: “Insumos de impressão e Insumos de informática”) no assunto, no corpo e na IA. A regeneração da prévia usa o mesmo rótulo.
- **Quantidade com o padrão de cores**: a lista de insumos do formulário mostra o saldo em selo com as cores da lista de insumos (vermelho abaixo do mínimo, laranja no limite, verde acima).
- `tsc --noEmit` aprovado; telas de Novo e-mail, Configurações e Lista de insumos conferidas no navegador; prévia de teste com um item de impressão e um de informática gerada (assunto com as duas áreas, `area` nula e quantidades corretas) e removida em seguida.

### Rodada 56 — Tabela da IA e tela de espera

- **Tabela sem marca/especificação**: as instruções da IA passaram a exigir que a tabela de itens tenha somente as colunas **Material** e **Quantidade**, sem marca, modelo, especificação, saldo, preço ou colunas extras, repetindo os nomes dos materiais como recebidos.
- **Geração mais confiável**: `requestAiEmailBody` ganhou 60 segundos de limite (antes 20, herdados da triagem) e uma segunda tentativa automática. Uma falha momentânea do provedor deixa de cair no corpo do modelo na primeira geração, sem precisar clicar em **Gerar novamente**.
- **Espera centralizada**: o cartão de carregamento com a logo DBS passou a ser desenhado em portal no `body` (`components/pending-overlay.tsx`), usado pelo formulário de e-mail e pelo modal. Antes, dentro do modal com rolagem, o `position: fixed` era resolvido pelo ancestral com `backdrop-blur` e o cartão aparecia fora da área visível.
- Validação: geração real por IA pelo modal de rascunhos, tabela apenas com Material/Quantidade, cartão de espera medido no centro da janela (pai direto `body`) e rascunho de teste removido.

### Rodada 57 — Corpo do modelo como prompt: comandos `!- ... -!` para a IA

- **Comandos no corpo**: o corpo do modelo passou a funcionar como prompt. Tudo entre `!-` e `-!` é instrução para a IA; o restante é o texto real da mensagem e não é alterado por ela.
- **Como funciona**: `extractAiCommands` troca cada comando por um marcador e o corpo literal (com `{{itens}}`, `{{prazo}}` etc. já preenchidos) é preservado. Cada comando é enviado à IA individualmente, com os dados da requisição e o conteúdo dos anexos, e o trecho devolvido entra no lugar do marcador. Comandos sem resposta (IA inativa ou falha) saem do texto sem deixar marcador.
- **Texto literal intacto**: rótulos como `Justificativa:` continuam no e-mail e só o trecho depois do rótulo é gerado; a despedida e a assinatura continuam preservadas.
- **Modelos sem comandos**: mantêm o comportamento anterior (a IA reescreve o corpo seguindo o modelo e a assinatura cadastrada é recolocada).
- **Legendas**: o chip `!- comando -!` e a dica de uso entraram nos modais de novo modelo e de edição, e Configurações de e-mail ganhou o quadro **Comandos para a IA no corpo (!- … -!)** com exemplo de `Justificativa: !-...-!`.
- Validação: modelo com o comando de justificativa gerou o corpo com “Prezados”, tabela de itens, rótulo “Justificativa:” e assinatura intactos, sem `!-`, `-!` ou marcador no HTML final; modelo e rascunho de teste restaurados/removidos depois.

### Rodada 58 — Edição de tabelas no corpo do modelo

- **Barra Tabela contextual**: com o cursor dentro de uma célula, o editor mostra uma segunda barra para inserir linha acima e coluna à esquerda, excluir a linha e a coluna atuais, alternar a primeira linha entre `td` e `th` (cabeçalho) e voltar à largura automática (**Colunas iguais**).
- **Largura da coluna**: botões **− Largura** / **+ Largura** ajustam a coluna de 5 em 5% (de 5% a 90%) e o valor atual aparece entre eles. A tabela passa a `table-layout: fixed` com `width: 100%` e a largura é aplicada em todas as células da coluna, ficando no HTML salvo e no e-mail enviado.
- **Cursor preservado**: depois de inserir ou excluir linha/coluna o cursor volta para a célula vizinha, então a barra continua ativa para a próxima ação.
- **Correção do campo oculto**: o HTML do editor passou a ser espelhado em um campo controlado pelo estado. Com `defaultValue`, um novo render (como o da barra de tabela) devolvia o conteúdo inicial e a edição era perdida no envio do formulário.
- Validação: tabela 3×3 inserida no modal de novo modelo, coluna levada de 33% para 43%, linha adicionada, coluna excluída e modelo de teste salvo com `<table style="table-layout: fixed; width: 100%">` e `width` nas células; modelo e log de teste removidos.

### Rodada 59 — Banco de dados em coluna

- Os quadros **Conteúdo do banco atual** e **Restaurar backup** deixaram de ficar lado a lado: agora ficam um abaixo do outro (`space-y-4`), como no restante do sistema.
- Conferido no navegador: os dois quadros com a mesma coluna e alturas diferentes (empilhados).

### Rodada 60 — Correção do texto gerado pela IA nos modelos

- **Comando `!- … -!` não copia mais o e-mail**: o pedido ao provedor agora começa pelo comando, diz que o texto do e-mail é só contexto e proíbe repetir saudação, cabeçalho, setor, local de entrega, prazo, tabela/lista de itens, encerramento e assinatura. Para textos corridos, o limite é de três frases.
- **Limpeza do trecho devolvido**: antes de entrar no e-mail, o trecho passa por `cleanCommandSnippet`, que descarta saudação (“Prezados”, “Bom dia”, …) e qualquer frase que já exista no texto fixo do modelo. Era isso que fazia o mesmo parágrafo e o encerramento aparecerem duas vezes.
- **Tabela de itens sem cabeçalho duplicado**: quando o modelo já tem a tabela montada (cabeçalho e uma linha com `{{itens}}`), o marcador dentro da célula agora vira apenas as linhas dos itens (`expandItemsRow`), na mesma quantidade de colunas do cabeçalho. Antes era inserida uma tabela inteira dentro da célula, com um segundo cabeçalho.
- **Modelo sem comandos**: a instrução do corpo ganhou a regra de não repetir parágrafos, cabeçalho ou encerramento.
- Validação: modelo de teste com tabela e comando de justificativa gerou o e-mail com um único cabeçalho, uma linha por item, “Justificativa:” com duas frases baseadas nos materiais reais, um único encerramento e a assinatura cadastrada; sem `!-`, sem marcador e sem repetição. Modelos e rascunhos de teste removidos.

### Rodada 61 — Linha de divisão das colunas sempre visível

- A alça de redimensionar (`.col-resize-handle`) desenhava a linha só com o mouse em cima, então em várias listas não dava para ver onde pegar. Agora a divisão aparece sempre: 1 px em `#cbd5e1`, com 15% de respiro no topo e no pé do título.
- Ao passar o mouse ou arrastar, a linha engrossa para 2 px e fica índigo (`#6366f1`), mantendo o retorno visual do ajuste.
- As tabelas com cabeçalho dos relatórios de **Chamados**, **Equipamentos** e **Insumos** passaram a usar `data-columns-table`, então também mostram a divisão e aceitam ajuste de largura como as demais listas.
- Conferido no navegador: listas de Logs, Cidades/Filiais e relatório de chamados com a linha visível em todos os títulos (`rgb(203, 213, 225)`, 1 px) e uma alça por coluna.

### Rodada 62 — Editor do corpo do e-mail no TipTap

- O editor manual (`contenteditable` + `execCommand`) foi substituído pelo **TipTap 3** (núcleo MIT): `@tiptap/react`, `@tiptap/pm`, `@tiptap/starter-kit`, `@tiptap/extension-table`, `@tiptap/extension-image` e `@tiptap/extension-placeholder`.
- **Tabela redimensionável de verdade**: arrastar a divisória entre as colunas muda a largura (`resizable: true`); ao passar o mouse na borda a classe `resize-cursor` aparece e as alças (`column-resize-handle`) são desenhadas. A barra contextual **Tabela** ficou com inserir/excluir linha e coluna (antes e depois da atual), alternar cabeçalho, mesclar/dividir células e excluir a tabela.
- A barra principal ganhou **desfazer/refazer** e os botões ficam marcados quando o formato está ativo no trecho (negrito, itálico, sublinhado, título, listas, link).
- **Compatibilidade mantida**: as extensões de tabela foram estendidas para preservar o atributo `style` das tabelas já salvas, o HTML continua indo no mesmo campo oculto (`body_template` / `body_html`, controlado pelo estado) e as variáveis `{{prazo}}`, `{{itens}}` e os comandos `!- … -!` seguem como texto normal.
- Estilos do documento dentro do editor (parágrafos, listas, imagens, bordas da tabela, célula selecionada e divisória de redimensionamento) em `.email-editor`, no `globals.css`.
- Validação: `next build` concluído; tabela 3×3 inserida, linha e coluna adicionadas, cabeçalho alternado; hover na divisória ativou `resize-cursor` e as quatro alças, e o arraste alterou a largura da coluna (25 px → 68 px); modelo de teste salvo com `<table>`, `<colgroup>` e estilos inline e reaberto corretamente no editor, depois removido.
- **Atenção ao atualizar**: o ZIP não leva `node_modules`; rode `npm install` antes de `npm run dev` (seis pacotes novos do TipTap no `package.json`).

### Rodada 63 — Quantidade mínima, busca no inventário e IA lendo o corpo inteiro

- **Quantidade mínima na requisição**: o quadro de cada insumo em **Novo e-mail** mostra, abaixo do saldo, `mín. N unidade` (o mesmo valor que antes só aparecia no tooltip), tanto no formulário do modelo quanto na requisição de compra aberta pela lista de insumos.
- **Busca dentro da lista**: o filtro saiu do cabeçalho do quadro e virou uma barra de busca fixa no topo da lista de itens, com ícone, botão **Limpar** e o contador `N de M`. A busca percorre o inventário inteiro por nome, modelo, categoria (Toner, Papel A4, Mouse…) ou nome da área (Impressão, Informática), então qualquer item pode ser encontrado e marcado para a requisição.
- **Categoria visível**: a linha secundária de cada item passou a mostrar `Categoria · modelo · unidade`, para a busca e a conferência ficarem na mesma informação.
- **Fim dos comandos `!- … -!`**: a regra foi removida do código (`extractAiCommands`, `cleanCommandSnippet`, `INSTRUCOES_COMANDO` e o laço que gerava um trecho por comando). A IA agora recebe **o corpo inteiro do modelo já preenchido** (com `{{itens}}`, `{{prazo}}` e demais variáveis resolvidas e a tabela de itens montada) e reescreve o e-mail seguindo o texto — pedidos escritos no próprio corpo, como “Justificativa: explique em duas frases…”, orientam a redação e não aparecem no e-mail enviado.
- **Assinatura preservada**: o corte em “Atenciosamente” continua igual; a assinatura cadastrada não é enviada à IA e é recolocada no fim.
- **Tela de configurações**: o chip `!- comando -!` dos modais e o quadro **Comandos para a IA no corpo** saíram; no lugar ficou o resumo **Como a IA lê o modelo**.
- Validação: `tsc --noEmit` e `next build` aprovados; requisição gerada com um item para conferir a leitura do corpo inteiro e a ausência de instruções no e-mail.

### Rodada 64 — Mínimo como coluna e criador do Painel 2

- **Saldo mínimo em coluna**: na lista de itens de **Novo e-mail · Requisição de material**, o saldo e o mínimo deixaram de ser uma pilha no fim da linha e passaram a ocupar colunas próprias, com cabeçalho `Item · Saldo · Mínimo · Qtd.`. O cabeçalho é fixo dentro da área rolável, então continua alinhado às linhas quando a barra de rolagem aparece. A mesma estrutura vale para a requisição de compra aberta pela lista de insumos.
- **Painel 2**: novo item no menu, logo abaixo de **Painel**. É um criador de dashboard por usuário: **Novo quadro** pede título, tipo de quadro, informação, posição e largura; cada quadro pode ser editado, excluído e movido pelas setas.
- **Tipos de quadro**: indicador (número em destaque), medidor (percentual em anel), faixa de progresso (barra com meta opcional), ranking (lista com barra), gráfico de barras, gráfico de linha, gráfico de área e tabela.
- **Informações**: 52 relações ligadas ao banco atual, agrupadas em **Chamados** (volume, status, prioridade, SLA, setor, categoria, fila, canal, solicitante, responsável, equipamento, criados/resolvidos por dia), **Equipamentos** (total, em uso, livres, manutenção, defeito, descartados, sem responsável, taxa de atenção, por categoria/status/setor/tipo/filial), **Insumos** (itens, saldo, abaixo do mínimo, consumo/entradas/saídas em 30 dias, por categoria/área/filial, maior consumo, entradas e saídas, movimentações por dia, itens em reposição) e **Atividades** (eventos totais e em 7 dias, por tipo, por dia e últimas atividades).
- **Catálogo na tela**: um quadro recolhível lista os tipos de quadro com a descrição e todas as informações disponíveis com o formato de cada uma (número, percentual, lista, série ou tabela).
- **Escopo por papel**: o solicitante só vê informações de chamados (as próprias); o técnico vê chamados, equipamentos e insumos das filiais pelas quais responde; o log geral (**Atividades**) fica restrito ao administrador.
- **Banco**: tabela `dashboard_blocks` (migração v41) guarda usuário, título, tipo, informação, posição, largura e meta de cada quadro.
- Validação: `tsc --noEmit` e `next build` aprovados; no navegador, quadro de ranking (Chamados por setor, 2 colunas) e de área (Chamados por dia, largura total) criados, exibidos com os dados reais e excluídos pelo modal de confirmação; colunas `Saldo` e `Mínimo` medidas no formulário de e-mail com os mesmos limites das linhas (769/873/961 px no cabeçalho e nas linhas).

### Rodada 65 — Remetente configurado no envio do e-mail

- **Causa do 404**: o envio usava o e-mail do cadastro de quem estava enviando. No cadastro de exemplo (`admin@empresa.com`) esse endereço não é uma caixa do tenant, então o Graph respondia `404 — o remetente não foi encontrado no Exchange Online`, mesmo com o remetente configurado corretamente em **Administração → Configurações → E-mail**.
- **Remetente por papel**: `senderForUser` passou a decidir pelo cadastro de quem envia. O administrador primário (`users.is_primary = 1`) envia pelo e-mail remetente configurado na tela; os demais administradores enviam pelo e-mail do próprio cadastro. O endereço configurado entra só como reserva quando o cadastro não tem e-mail.
- **Permissão do campo**: o **E-mail remetente de reserva** continua editável apenas pelo administrador primário (`isPrimaryAdmin`); os demais administradores veem o campo em leitura e a ação recusa a troca (`erro=remetente-permissao`).
- **Acesso ao painel**: a tela de **Administração → Configurações → E-mail** usa `requireAdmin` e o item do menu só aparece para o papel administrador, então técnicos e solicitantes não chegam à configuração.
- **Registro da prévia**: o envio resolve o remetente na hora (não confia no valor gravado em prévias antigas) e a prévia e o log de atividades passam a mostrar o endereço que realmente enviou.
- **Tela de Configurações**: o texto sob o campo **E-mail remetente de reserva** passou a explicar a regra por papel; as credenciais continuam vindo do banco local (com `AZURE_TENANT_ID`, `AZURE_CLIENT_ID`, `AZURE_CLIENT_SECRET` e `EMAIL_SENDER` como alternativa) e o segredo continua sem ser exibido ou registrado no log.
- Validação: `tsc --noEmit` e `next build` aprovados. O envio real depende de a caixa usada como remetente estar licenciada no tenant; não foi disparado e-mail de teste com as credenciais do cliente.

---

### Rodada 66 — Layout do e-mail de requisição (e-mail de compra da DBS)

- **Modelo inicial novo**: a requisição de material passou a seguir o e-mail de compra da DBS — “Prezados”, parágrafo de solicitação, **SETOR SOLICITANTE**, **LOCAL DE ENTREGA**, **PRAZO/NECESSIDADE**, **ITENS SOLICITADOS** com a tabela, o texto sobre especificações, a **Justificativa**, o encerramento e “Atenciosamente” com a logo e a assinatura.
- **Tabela de itens**: as colunas agora são **Item** (01, 02, …), **Descrição**, **Quantidade** e **Especificação/Marca** (a unidade do material: Unidade, Resma, Rolo). `expandItemsRow` preenche a linha-modelo conforme o número de colunas do modelo e `itemsListHtml` gera a mesma tabela quando o modelo usa `{{itens}}` solto.
- **Tokens novos**: `{{local}}` (filial e cidade do local de entrega) e `{{area_min}}` (categoria de insumo em minúscula, para o meio da frase). A consulta de sessão passou a trazer `branch_id`/`branch_name`, então `{{filial}}` e `{{local}}` deixam de sair como “Não informada”.
- **Logo da assinatura**: o modelo usa `src="cid:dbs-logo"`; o envio anexa `public/brand/dbs-logo.png` embutido (`contentId`/`isInline`) e a prévia resolve o mesmo endereço para o arquivo local.
- **IA preservando o layout**: as instruções exigem manter os rótulos em caixa alta, a ordem dos blocos e as quatro colunas da tabela; se a resposta da IA vier sem a tabela do modelo, o corpo montado a partir do modelo é usado no lugar.
- **Migração v42**: o modelo `requisicao_material` que ainda está no texto de fábrica é trocado pelo novo layout; modelos personalizados pelo administrador ficam intactos.
- Validação: `tsc --noEmit` e `next build` aprovados. A prévia não foi aberta no navegador nesta rodada; o envio real continua dependendo das credenciais do Graph da instalação.

---

### Rodada 67 — Marca nas impressoras, logos redondas, remetente e tabela no Outlook

- **Tabela no envio**: a prévia abre no navegador e o destinatário abre no Outlook, cujo motor (Word) ignora `<thead>`/`<tbody>`, estiliza mal `<th>` e não desenha a grade quando ela existe só no CSS — por isso o e-mail chegava com a lista de itens fora da tabela. A nova `outlookEmailHtml` remove `<thead>`/`<tbody>`/`<tfoot>`, passa o cabeçalho para uma linha `<td>` em negrito e acrescenta borda, espaçamento e tamanho de fonte em cada célula, além de `border`, `cellspacing`, `cellpadding` e `width` no `<table>`. O mesmo ajuste vale para a prévia (`emailPreviewHtml`) e para o envio (`sendEmailAction`), então a prévia mostra o que é enviado.
- **Cabeçalho repetido pela IA**: quando a IA repetia o cabeçalho da tabela como um parágrafo de texto (“Item Descrição Quantidade Especificação/Marca”), `stripRepeatedItemsHeader` remove esse parágrafo, para o cabeçalho aparecer uma única vez, dentro da tabela.
- **Remetente por papel**: na tela **Administração → Configurações → E-mail**, o campo **E-mail remetente de reserva** deixa de ser clicável para quem não é o administrador primário — agora é `disabled` (antes era só leitura), com cursor de bloqueio; o valor continua indo pelo campo oculto e a ação segue recusando a troca.
- **Logos redondas menores**: em `BrandLogo`, as marcas com emblema circular (Motorola, Dell, HP, OnePlus e Xiaomi) passaram a usar um quadro de 36 px em vez de preencher a coluna inteira, ficando no mesmo tamanho das demais logos.
- **Impressoras com Marca e Modelo**: a lista de impressoras separou a coluna **Marca/Modelo** em **Marca** (com a logo da marca, igual às listas de Computadores e Smartphones) e **Modelo**; o seletor de colunas acompanhou a mudança.
- Validação: `tsc --noEmit` e `next build` aprovados; a transformação da tabela foi conferida no HTML do modelo salvo. O render do Outlook não foi testado em uma caixa real.

---

### Rodada 68 — Copilot na lista de I.A., conta Microsoft no perfil, entrada por e-mail e Teams

- **Copilot como provedor de I.A.**: a tela **Administração → Configurações → I.A.** passou a listar quatro provedores — **Microsoft 365 Copilot**, **Google Gemini**, **OpenAI** e **Anthropic** — com o botão **Usar** em cada um e o selo **Em uso** no escolhido (`ai_provider` em `app_settings`). O Copilot não usa chave: usa a conta Microsoft vinculada pelo administrador primário, com as permissões delegadas do Copilot no Entra ID, e chama `POST /beta/copilot/conversations` e `POST /beta/copilot/conversations/{id}/chat`. A **API do Copilot é beta** e a Microsoft não recomenda o uso em produção — se o tenant recusar, a abertura segue pelas regras locais, sem travar o solicitante.
- **Conta Microsoft no perfil**: **Meu perfil** ganhou o quadro **Conta Microsoft**, com **Conectar conta Microsoft** (login OAuth 2.0 delegado na própria Microsoft, sem a senha passar pelo sistema), a conta vinculada, a última verificação, o botão da análise automática e **Desconectar**. O retorno do login acontece em `/api/microsoft/callback`, que precisa estar cadastrado no Entra ID; as credenciais do aplicativo são as mesmas do módulo E-mail (ID do diretório, ID do aplicativo e segredo). Os tokens ficam em `microsoft_accounts`, no banco local do servidor, e não aparecem no log.
- **Entrada de chamados por e-mail e Teams**: existe o canal **Teams** ao lado de **E-mail** e a tela **Chamados → Entrada (e-mail e Teams)**. A leitura usa `GET /me/mailFolders/inbox/messages` e os chats 1:1 (`GET /me/chats?$expand=members` e as mensagens de cada chat), descarta as mensagens do próprio dono da conta e registra cada mensagem em `microsoft_intake_items` (origem + id), então a mesma mensagem nunca entra duas vezes na lista. A verificação não abre chamado: quando o administrador/técnico clica em **Gerar chamado**, a IA lê a mensagem e o histórico da conversa, grava a análise na entrada (`analysis`) e abre o modal do chamado preenchido — título, relato, categoria, criticidade, prioridade, fila, equipamento, filial, solicitante e canal —, que só cria o chamado ao ser enviado. O remetente não precisa estar no cadastro de usuários ativos: quando existe no cadastro (ativo ou não) entra como solicitante, e a equipe escolhe o solicitante no próprio modal.
- **Análise automática**: depois da resposta de cada página, o layout agenda a leitura das contas com a análise ligada, no máximo uma vez a cada 10 minutos e com limites pequenos (2 contas, 3 mensagens por conta), para não pesar na navegação. O botão **Verificar agora** faz a leitura na hora, e há botões só para e-mail e só para Teams.
- **Instruções da análise das entradas**: em **Configurações → I.A.**, o quadro **Análise das entradas de e-mail e Teams** guarda o campo de texto que a IA segue ao ler `microsoft_intake_items` — o que conta como pedido, o que ignorar e como preencher o chamado (`microsoft_intake_instructions`). O texto é enviado como regra, junto do catálogo de categorias, filas e equipamentos, e a IA responde `create: false` quando a mensagem não é um pedido; o modal avisa que a IA não reconheceu um pedido de suporte, mas quem decide abrir o chamado é o administrador/técnico.
- **Teste de leitura**: o botão **Testar leitura** na tela de entrada conta os e-mails e os chats 1:1 das últimas 48 horas, não grava nada e não abre chamado; a página mostra o resultado ou o motivo da falha. É o teste do caminho das entradas antes de deixar a análise automática rodar.
- **Aviso do provedor**: em **Configurações → I.A.**, o provedor escolhido que não consegue funcionar mostra o aviso na própria lista — Copilot sem conta vinculada, provedor de chave sem chave em uso e chave em uso que parece ser de outro provedor (formatos `sk-ant-…`, `AIza…`/`AQ.…` e `sk-…`).
- **Resumo na entrada**: a lista de entradas mostra, abaixo do chamado aberto, o começo da descrição gravada, para identificar a mensagem sem abrir o chamado.
- **Endereço de retorno do login**: o quadro **Conta Microsoft** mostra o Redirect URI exato que o sistema envia (o host de cada acesso, incluindo o túnel, ou o endereço fixo salvo pelo administrador primário em `microsoft_redirect_uri`). O login sempre falha com **AADSTS50011** enquanto esse mesmo endereço não estiver em Entra ID → Registros de aplicativo → **Autenticação → Adicionar plataforma → Web**. Como o túnel `trycloudflare` muda de nome a cada execução, o campo fixo evita recadastrar o URI toda vez.
- **Tela de entrada (rodada 69)**: um único botão **Verificar agora** faz a releitura completa (e-mails e chats 1:1, registrando as entradas sem abrir chamados); os botões de teste de leitura e de origem separada saíram. No menu, a tela saiu de Chamados e virou o subitem **Entrada (e-mail e Teams)** de Administração → Configurações → **E-mail** (abaixo de “Configurações de e-mail”). O administrador edita o **tempo de análise** (1 a 1.440 minutos, `microsoft_analysis_minutes`, padrão 10) direto no quadro **Conta Microsoft** — a análise automática usa esse intervalo.
- **Remetentes**: não há mais bloqueio por remetente. A tabela `microsoft_intake_allowlist` (migração **v44**) continua no banco, mas a verificação não a usa: qualquer mensagem lida entra na lista e o chamado é aberto só pelo clique em **Gerar chamado**.
- **Listas no padrão do sistema (insumos)**: as duas tabelas da entrada seguem o mesmo padrão do estoque de insumos — coluna **Nº**, cabeçalho em maiúsculas pequenas, células com divisórias, coluna **Ações** com botões de ícone e vazio padrão (“Nenhum…”).
- **Credenciais do Microsoft Graph**: o quadro saiu de **Configurações → E-mail** e ficou em **Configurações → I.A.**, com o resumo, “Editar credenciais” (remetente de reserva, diretório, aplicativo e segredo), e as mensagens de sucesso/erro passaram a voltar para a tela de I.A. A tela de e-mail continua com os modelos e aponta para lá; o envio e a leitura continuam usando as mesmas credenciais salvas (nada mudou no banco).
- **Banco**: migração **v43**, com `microsoft_accounts`, `microsoft_intake_items`, os índices e o canal `teams` em `form_options`; nada das tabelas antigas foi alterado.
- Validação: `tsc --noEmit` e `next build` aprovados; a migração conferida no banco (`user_version 43`, tabelas novas e canal `Teams`), as telas `/chamados/entrada`, `/perfil` e `/admin/configuracoes/ia` responderam 200 com sessão e mostraram os quadros novos, e o retorno inválido do login caiu em `/perfil` com a mensagem de autorização expirada. O caminho da IA foi testado de verdade: com o Copilot escolhido, `POST /api/ai-test` parou no passo 1 com a mensagem pedindo a conta Microsoft vinculada, e as chamadas do módulo (sincronização, teste de leitura e Copilot) devolveram o mesmo aviso sem lançar erro; o provedor foi restaurado depois do teste (nenhum escolhido). **O login real na Microsoft e a leitura de uma caixa de correio/Teams não foram testados**: o banco desta instalação não tem as credenciais do Graph nem conta vinculada.

---

### Rodada 70 — Módulo Teams, caixa de entrada de e-mails e whitelist nas configurações

- **Módulo Teams**: o menu ganhou a cascata **Teams**, logo abaixo de **E-mail**, com o subitem **Caixa de entrada** (`/admin/teams/entrada`). A tela mostra o resumo das entradas e as últimas mensagens dos chats 1:1 do Teams analisadas pela IA, e o botão **Verificar agora** lê só os chats (`origem=teams`).
- **Caixa de entrada de e-mails**: a antiga tela **Chamados → Entrada (e-mail e Teams)** virou o primeiro item do módulo **E-mail** — **Caixa de entrada** (`/admin/email/entrada`) —, com o resumo das entradas, as últimas mensagens analisadas e o botão **Verificar agora** lendo só os e-mails (`origem=email`). O endereço antigo `/chamados/entrada` redireciona para lá.
- **Whitelist e tempo de análise**: saíram das caixas de entrada e ficam em **Administração → Configurações → E-mail → Configurações de e-mail**, junto do quadro **Conta Microsoft e análise das entradas** (conta vinculada, última verificação, análise automática e o campo do tempo) e da tabela **Whitelist de remetentes**; as mensagens de sucesso e de erro dessas ações voltam para essa tela.
- **Configurações de API com a Microsoft**: o quadro **Chaves de API** virou **Configurações de API** e o botão **Nova chave** abre com a caixa de seleção **Modelo** — **API Gemini** ou **API Microsoft** —, trocando o formulário conforme o modelo escolhido. Em **API Gemini** o formulário pede nome e chave; em **API Microsoft** ele traz a conta Microsoft, o prompt das análises e as credenciais do Graph. Salvar qualquer um dos formulários da Microsoft inclui a configuração na própria lista (flag `microsoft_config_listed`, sem apagar nada). A entrada aparece com o selo **Configurada/Incompleta**, **Configurar** e **Remover da lista**; o **Configurar** abre em modal largo, na ordem de uso: **Credenciais do Microsoft Graph** (remetente de reserva, diretório, aplicativo e segredo), **Endereço fixo** (o Redirect URI em uso, o campo do endereço fixo e como cadastrar no Entra ID), **Conta Microsoft** (vínculo, última verificação e análise automática), **Prompt das análises das entradas** (o texto de instruções) e **Tempo entre análises** (1 a 1.440 minutos). Os quadros soltos de prompt e credenciais saíram da página e o quadro “Conta Microsoft e análise das entradas” saiu de Configurações de e-mail (a whitelist continua lá); os formulários do modal voltam para a página em que ele abriu (`return_path`).
- **Quadros da I.A. separados**: em **Administração → Configurações → I.A.**, o quadro **Análise de chamados por IA** (situação da preferência, chave em uso, provedor, modelo, aviso sem chave, **Testar análise por IA** e o botão de ativar/desativar) ficou separado do quadro **Chaves de API** (cadastro, lista, edição, seleção e exclusão das chaves), que antes ficava dentro dele.
- **Retorno do login em página própria**: o `/api/microsoft/callback` deixou de cair na tela de I.A. (e não vai mais para `/perfil`) e agora redireciona para `/microsoft/conectado?ok=1` — uma página simples, fora do sistema, com **Conta Microsoft conectada**, “Você já está logado. Pode fechar esta aba” e o botão **Fechar esta aba** (`window.close()`, com aviso para fechar no X se o navegador bloquear). A falha mostra **Não foi possível conectar a conta** e o motivo da Microsoft.
- **Status automático do vínculo**: enquanto a conta Microsoft não está vinculada, a tela de I.A. consulta `GET /api/microsoft/status` (sem cache, só o usuário logado) a cada 5 segundos e, quando o login termina em outra aba, chama `router.refresh()`; o selo **Vinculada/Configurada** e o bloco da conta mudam sem recarregar a página.
- **Ordem do modal da Microsoft**: a configuração da Microsoft passou a seguir a ordem de uso: **Credenciais do Microsoft Graph** → **Endereço fixo** (Redirect URI em uso + campo do endereço fixo) → **Conta Microsoft** (conectar/desconectar e análise automática) → **Prompt das análises das entradas** → **Tempo entre análises**. O “tempo de análise” saiu do meio da conta e ficou no fim.
- **Conectar conta Microsoft em outra aba**: o botão **Conectar conta Microsoft** da configuração da Microsoft virou um link para `GET /api/microsoft/connect` com `target="_blank"`; a rota inicia o OAuth e a Microsoft devolve a aba nova para a tela de **I.A.** (`/api/microsoft/callback`), sem trocar a página que estava aberta. A ação de servidor `connectMicrosoftAction` saiu (a tela atual não é mais redirecionada).
- **Provedor por tarefa**: a escolha de quem analisa saiu de dentro de **Configurações de API** e virou o quadro **Análise por I.A.**, abaixo dele, com um seletor por tarefa (**Chamados**, **E-mails**, **Chats do Teams**) e o botão **Salvar escolhas** (ação `setAiProvidersAction`, que grava as três de uma vez e usa **Automático** para limpar a escolha). A análise dos chamados (e o teste de IA) usa `ai_provider`; a leitura das entradas de e-mail e o corpo gerado no módulo usam `ai_provider_email`; a leitura dos chats 1:1 do Teams usa `ai_provider_teams`.
- **Provedor dentro de Configurações de API**: o quadro **Provedor de IA** saiu da tela e a escolha de quem analisa (**Usar** em Copilot/Gemini/OpenAI/Anthropic) ficou em **Configurações de API**, abaixo das chaves; o botão **Ativar/Desativar análise por IA** e o **Testar análise por IA** também saíram do quadro de análise e ficaram junto das chaves. O primeiro quadro ficou só com o resumo (situação, chave, provedor e modelo em uso) e a tela agora tem **Análise de chamados por IA**, **Configurações de API** e **Triagem sem IA**.
- **Conta Microsoft só na I.A.**: o quadro **Conta Microsoft** saiu de **Meu perfil**; a conta corporativa agora é vinculada e desconectada apenas na configuração da Microsoft, dentro de **Administração → Configurações → I.A.** (a análise automática, o tempo de análise e o endereço de retorno continuam lá). O login OAuth volta para a tela de I.A. (`/api/microsoft/callback`), que mostra as mensagens de conta vinculada/desconectada, e as caixas de entrada apontam para a configuração da I.A. em vez do perfil.
- **E-mail direto em Administração**: a cascata **E-mail → Configurações de e-mail** virou o item direto **E-mail** (`/admin/email/configuracoes`) dentro de Administração → Configurações; a tela de configurações de e-mail continua a mesma. O módulo E-mail (Caixa de entrada, Novo e-mail, Rascunhos, Enviados, Excluídos) segue no primeiro nível do menu.
- **Novo e-mail na lista de modelos**: na aba `/admin/email/novo`, o botão **Novo e-mail** de cada modelo deixou o link discreto e passou a usar o padrão do sistema (`variant="primary"`: fundo indigo/azul e texto branco).
- **Banco de dados compacto**: a tela `/admin/backup` voltou a mostrar **Conteúdo do banco atual** e **Restaurar backup** lado a lado (`grid … lg:grid-cols-2`), com os quadros mais compactos: `p-4`, títulos `text-sm`, descrições em `text-xs`, linhas do resumo com `py-1.5` e a lista “Como funciona” em `text-xs` abaixo, abaixo dos dois.
- **Movimentações unificadas**: as duas telas de movimentações (impressão e informática) viraram uma só em **Insumos → Movimentações** (`/admin/insumos/movimentacoes`), no mesmo nível de **Informática** e **Impressão** na cascata. O histórico reúne as duas áreas, com a coluna e o filtro **Área**, e o formulário **Nova movimentação** lista os insumos das duas áreas (com a área no nome de cada um), mostrando impressora, setor, usuário, equipamento e data conforme o insumo escolhido. Os endereços antigos `/admin/impressao/movimentacoes` e `/admin/informatica/movimentacoes` redirecionam (307) para a tela única, e os atalhos “Ver movimentações”, do painel e do painel de insumos, passaram a apontar para ela com o filtro de área.
- **Navegação**: **Chamados** deixou de ter a entrada; o menu ficou Painel, Painel 2, Chamados (Lista, Não lidos, Em andamento, Resolvidos, Cancelados, Rascunhos, Lixeira), **E-mail** (Caixa de entrada, Novo e-mail, Rascunhos, Enviados, Excluídos), **Teams** (Caixa de entrada), Equipamentos, Insumos (Informática — Lista de insumos; Impressão — Lista de insumos; **Movimentações**) e Administração → Configurações → **E-mail** (o item abre as configurações de e-mail).
- Validação: `tsc --noEmit` e `next build` aprovados; `/admin/email/entrada`, `/admin/teams/entrada` e `/admin/email/configuracoes` responderam 200 com sessão e mostraram os quadros novos; `/chamados/entrada` redirecionou (307) para `/admin/email/entrada`; os avisos `ok=whitelist`, `ok=whitelist-removido`, `ok=intervalo`, `erro=whitelist` e `erro=intervalo` apareceram na tela de configurações; o menu renderizado traz as cascatas **E-mail** e **Teams** e não traz mais “Entrada (e-mail e Teams)”. Em `/admin/backup`, o HTML mostra os dois quadros dentro de `grid items-start gap-3 lg:grid-cols-2` com `p-4`, e o CSS compilado tem `grid-cols-2` no media `min-width: 64rem`. Em `/admin/email/novo`, os botões **Novo e-mail** da lista saíram com a classe `bg-indigo-600 … text-white` do botão primário. Em `/admin/configuracoes/ia`, o HTML mostra o quadro **Análise de chamados por IA** (só resumo) antes do quadro **Configurações de API** (na ordem: Análise, Configurações de API com a ativação, **Análise por I.A.** com os seletores `provider_chamados`, `provider_email` e `provider_teams`, e Triagem); o `GET /api/microsoft/connect` sem sessão redireciona para `/login` e, com sessão e sem credenciais do Graph, volta para `/admin/configuracoes/ia?erro=microsoft-config`; o `/api/microsoft/callback` sem código redireciona para `/microsoft/conectado?motivo=...`, que responde 200 com **Não foi possível conectar a conta**, e `?ok=1` responde 200 com **Conta Microsoft conectada** e **Fechar esta aba**; o `GET /api/microsoft/status` sem sessão responde 307 e, com sessão, 200 com `{"connected":false,"account":null}` em `no-store`. Com o banco descartável e `microsoft_config_listed=1`, a lista mostrou o selo **Incompleta**, **Configurar**, **Remover da lista** e, no conteúdo do modal, as partes **Conta Microsoft**, **Endereço de retorno do login**, **Tempo de análise (min)**, **Prompt das análises das entradas** e **Credenciais do Microsoft Graph**; sem a flag, a lista não mostrou a entrada e o bundle do cliente trouxe o seletor `new-config-model` com **API Gemini** e **API Microsoft**, enquanto o payload do modal trouxe os dois formulários (**Cadastrar chave** e as partes da Microsoft). A tela unificada de movimentações foi testada com um banco descartável (`HELPDESK_DATA_DIR` em `%TEMP%`, com um insumo e uma movimentação de informática inseridos): sem filtro apareceram as linhas das duas áreas, `area=impressao` mostrou só o histórico de impressão, `area=informatica` mostrou só a movimentação do mouse e `tipo=saida&area=informatica` caiu no vazio padrão. A leitura real de e-mails e chats do Teams continua não testada (o banco não tem credenciais do Graph nem conta vinculada).

---

## 11. Validação e estado atual

### Build e tipos

- `npx tsc --noEmit`: aprovado.
- `npm run build`: aprovado.
- Next.js 16.4.5.
- Servidor de produção respondendo em `http://localhost:3000`.

### Validações funcionais realizadas ao longo do projeto

- Criação de chamado com vídeo WebM e redirecionamento para `?novo=1`.
- Ocultação das ações no chamado recém-criado.
- Edição de título/descrição e envio de mensagem.
- Filtros do solicitante retornando Todos/Encerrados/Ativos.
- Modais de foto e senha.
- Alertas com dados de teste.
- Editor de alertas nos três painéis.
- Ordem e ocultação de faixas respeitadas.
- Ação **Movimentar** na lista de insumos.
- Página de movimentações sem criação.
- 14 ações **Desfazer** observadas no histórico.
- Contêineres de rolagem e preenchimento de altura nas listas.
- Faixas de alerta renderizadas em azul (indigo).
- Botões de dispensar e de visibilidade de imagens presentes no HTML.
- Regras de cantos retos e das exceções arredondadas presentes no CSS compilado.
- Classificação do relato validada por script: título, categoria, criticidade, prioridade, fila e equipamento, com e sem IA.
- Provedor de IA simulado (compatível com OpenAI) devolvendo JSON: enquadramento da IA aplicado e validado contra o cadastro.
- Provedor indisponível: abertura mantida com as regras locais, sem erro para o usuário.
- Abertura real pelo formulário (POST progressivo) informando apenas o relato: HTTP 303 para `/chamados/{id}?novo=1`, título gerado, categoria **Impressoras**, prioridade/criticidade **Crítica**, fila **Suporte Nível 1** gravados e classificação registrada no histórico.
- Formulário renderizado com relato obrigatório, título sem obrigatoriedade e oito opções “Automático pela triagem”.
- Chamado de teste removido após a validação; base mantida com 20 chamados.
- Alternância da análise por IA pela ação do administrador: HTTP 303 para `?ok=desativada`/`?ok=ativada`, preferência gravada em `app_settings` e rótulos **Desativada/Ativada pelo administrador** no HTML.
- Triagem validada com provedor simulado: com a preferência desligada o resultado ficou `local`; religada, voltou a `ia`.
- Preferência e sessões de teste removidas ao fim das validações.
- Lista do solicitante ordenando **Ativos**, **Encerrados** e **Todos**, com a contagem inicial igual aos chamados ativos (1 de 3).
- Painel de chamados do solicitante com **Novo chamado** e sem **Gerar relatórios**.
- Perfil com **Trocar senha** dentro do quadro, entre o cabeçalho e os dados, antes de **Salvar foto**.
- CSS compilado contendo `div.modal-panel{border-radius:.75rem!important}`.
- `npm install` após a limpeza: 56 pacotes, sem avisos de `install scripts` do workerd/esbuild.
- `npm audit`: **0 vulnerabilidades** (antes: 9).
- `npx tsc --noEmit` e `npm run build` aprovados sem o toolchain de publicação, e servidor respondendo HTTP 200 em `/login`.

### Observações

- Não foi executada inspeção visual pixel a pixel em navegador nesta sessão.
- As validações de interface foram feitas por HTML renderizado, classes CSS compiladas e build.
- O banco de desenvolvimento contém os dados reais importados das planilhas (seção 7.7).
- Nada foi commitado no Git; o projeto está no diretório local de trabalho.

---

## 12. Limitações e próximos passos

### Limitações atuais

- SQLite local, sem replicação ou acesso concorrente de larga escala.
- Uploads no sistema de arquivos local.
- Notificações apenas em tela, sem e-mail.
- Sem paginação tradicional; listas usam limites e rolagem.
- Sem autenticação corporativa/SSO.
- Triagem com IA depende de chave e de conectividade com o provedor; sem isso, vale apenas a classificação por regras locais.
- O modelo escolhido pode variar de resposta e de custo; `AI_MODEL` permite trocar por um modelo mais barato ou mais preciso.
- Formulários fixos na interface, embora o backend ainda tenha ações de campos personalizados.
- Sem testes automatizados formais no repositório.
- Sem deploy de produção configurado.

### Próximos passos sugeridos

- Notificações por e-mail na abertura e nas respostas.
- Paginação e filtros salvos por usuário.
- Galeria de anexos com exclusão e download em lote.
- Base de conhecimento.
- Relatórios por setor e por responsável.
- Testes automatizados de fluxos críticos.
- Deploy com PostgreSQL ou D1 e autenticação corporativa.
- Revisão visual em navegador após as últimas mudanças de cantos e cores.

---

**Fim do documento.**
