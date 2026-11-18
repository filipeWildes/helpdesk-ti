# HelpDesk TI — Documentação do Sistema

**Versão do sistema:** 0.1.0  
**Versão do schema:** 14  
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
- Relatórios operacionais e exportação em CSV.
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
| Relatórios | CSV gerado no servidor |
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

Primeiro administrador:

| Usuário | Senha |
|---|---|
| `admin` | `admin123` |

Os usuários de demonstração usam `Helpdesk@2026`, exceto quando a senha for alterada.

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
- Vê a aba **Não visualizados**.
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
| `/chamados/painel` | Autenticado | Painel de chamados | Resumo, dashboard e alertas próprios |
| `/filas` | Administrador | Filas e SLA | Criação, edição e prazos-base |
| `/usuarios` | Administrador | Usuários | Cadastro, edição, senha, status e exclusão |
| `/perfil` | Autenticado | Meu perfil | Foto, dados e troca de senha |
| `/admin/equipamentos` | Administrador | Painel de equipamentos | Resumo, dashboard e personalização |
| `/admin/equipamentos/lista` | Administrador | Lista geral de equipamentos | Quatro categorias, filtros e ações |
| `/admin/equipamentos/computadores` | Administrador | Computadores | Notebooks e desktops |
| `/admin/equipamentos/smartphones` | Administrador | Smartphones | Celulares e tablets |
| `/admin/equipamentos/impressoras` | Administrador | Impressoras | Parque, resumo e cadastro |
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
| `/api/notifications` | Autenticado | Feed de notificações | Consulta periódica de novos chamados |
| `/api/admin/backup/export` | Administrador | API de backup | Exportação JSON |
| `/api/admin/backup/import` | Administrador | API de backup | Importação JSON |

### 4.2 Navegação lateral

- **Painel**
- **Chamados**
  - Painel de chamados
  - Lista de chamados
- **Filas e SLA** (admin)
- **Usuários** (admin)
- **Equipamentos** (admin, cascata)
  - Painel de equipamentos
  - Lista de equipamentos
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
  - Setores
  - Log geral
  - Banco de dados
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
- O solicitante digita apenas o **relato** (descrição, mínimo de 10 caracteres); é o único campo obrigatório da classificação.
- O **título** é gerado a partir do relato; o campo de assunto é opcional e, em branco, usa a sugestão. A prévia do título aparece abaixo do campo enquanto se digita.
- **Enquadramento automático** de categoria, criticidade, prioridade, fila e equipamento a partir do texto:
  - título curto (até 90 caracteres), sem saudações como “bom dia” ou “prezados”;
  - categoria por termos do relato (impressora, e-mail, VPN, DBS, senha, notebook…);
  - criticidade por termos de urgência e impacto, aplicada como prioridade e fator de SLA;
  - fila sugerida pela categoria e, quando houver, pela fila vinculada à categoria;
  - equipamento citado por nome, modelo ou patrimônio (exige mais de uma coincidência ou o patrimônio exato, para não vincular item errado).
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
- Permite revisar título e descrição em **Editar chamado**.
- Permite escrever uma mensagem.
- As ações voltam no próximo acesso sem `?novo=1`.

### Atendimento

- Conversa pública entre solicitante e equipe.
- Notas internas visíveis somente para administrador e agente.
- Histórico de alterações com autor, data e detalhe.
- Marcação de leitura por técnico/administrador na primeira abertura.
- Aba **Não visualizados** exclusiva da equipe técnica.
- Filtros por status, prioridade, fila, responsável; administrador também filtra setor e equipamento.
- Busca por assunto, descrição ou número.
- Ordenação por clique em qualquer coluna de dados.
- Colunas configuráveis, arrastáveis e ocultáveis.
- Miniatura do primeiro print anexado na lista; sem imagem, um X.
- Para solicitante: atalhos **Ativos**, **Encerrados** e **Todos**, nesta ordem, com a lista abrindo em **Ativos**.

### Propriedades e atribuição

- Técnico assume o chamado com confirmação em modal.
- Antes de assumir, técnico apenas acompanha.
- Administrador pode delegar ou deixar sem responsável.
- Alterações de responsável, fila, categoria, prioridade, equipamento, setor e status são registradas no histórico.
- Somente administrador altera atribuição de terceiros.

### Finalização

- Ação **Finalizar chamado** em modal.
- Opções: **Resolvido**, **Fechado** e **Cancelar chamado**.
- Status `Cancelado` disponível em filtros e histórico.
- Encerramento registra datas de resolução/fechamento e cumprimento de SLA.

### Status

- `Aberto`
- `Em andamento`
- `Aguardando solicitante`
- `Resolvido`
- `Fechado`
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

### Alertas horizontais

- Chamados não visualizados.
- Equipamentos em manutenção ou com defeito.
- Insumos abaixo do mínimo.
- No painel principal, manutenção e defeito aparecem em uma única faixa com a soma do quadro correspondente.
- Todas as faixas usam destaque vermelho.
- Cada faixa tem botão **Dispensar alerta**; a dispensa fica no navegador, é separada por usuário e a faixa volta quando a contagem ou os itens da condição mudam.
- As faixas têm cantos arredondados.
- As faixas podem ser arrastadas para mudar a ordem e ocultadas/mostradas no modo **Personalizar painel**.
- A ordem e a visibilidade ficam salvas por usuário em `dashboard_widgets`, seção `alerts`.

### Alertas automáticos de novos chamados

- Feed autenticado consultado a cada 5 segundos.
- Administradores recebem aviso de qualquer chamado novo.
- Técnicos recebem aviso apenas de chamados atribuídos a eles.
- Aviso flutuante vermelho com prioridade, link para o chamado e botão de dispensar.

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
- Unidades: unidade, caixa, pacote, rolo e resma.
- Campos: nome, categoria, unidade, estoque mínimo, observações e foto.
- Saldo não é editável: calculado por entradas menos saídas.
- Alerta quando saldo é menor ou igual ao mínimo.
- Lista com busca, filtros de categoria e situação de estoque.
- Ação **Movimentar** em cada item.

### Movimentações

- Entrada ou saída de estoque.
- Insumo, tipo, quantidade, impressora opcional e observações.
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
- Campos: tipo, ação, autor, usuário afetado, chamado, equipamento, fila, prioridade, resumo, detalhe e data.
- Filtros por tipo, ação, autor, usuário afetado, equipamento, fila, prioridade, período e texto livre.
- Registros independentes das tabelas de origem para preservar auditoria.
- Lista com rolagem interna e cabeçalho fixo.

## 5.10 Relatórios

### Chamados

- Períodos: 7, 30, 90 dias, 12 meses ou todo o histórico.
- Totais, cumprimento de SLA, tempo médio de primeira resposta e resolução.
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

- Página exclusiva do administrador em `/admin/configuracoes`.
- Liga e desliga a **análise de chamados por IA** sem reiniciar o sistema.
- Mostra a situação da preferência, o provedor e o modelo em uso.
- Sem chave no ambiente, informa as variáveis necessárias (`AI_API_KEY`, `AI_PROVIDER`, `AI_MODEL`, `AI_BASE_URL`).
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
23. **Alertas horizontais** podem ser reordenados/ocultados por usuário e dispensados individualmente.
24. **Faixas de alerta** usam destaque vermelho e cantos arredondados.
25. **Cantos retos** em cards, tabelas, modais, campos e badges; o menu lateral é totalmente quadrado.
26. **Barra de pesquisa, faixas de alerta e seletor de exibição** têm cantos arredondados.
27. **Botões, links e controles clicáveis** mantêm arredondamento, exceto dentro do menu lateral.
28. **Listas** ocupam a altura disponível do monitor, com rolagem interna e cabeçalho fixo.

---

## 7. Banco de dados

### 7.1 Visão geral

- Arquivo: `data/helpdesk.db`
- Driver: `node:sqlite`
- Modo WAL, `synchronous = NORMAL`, `busy_timeout = 5000`, FKs ativas.
- Versão atual: `PRAGMA user_version = 14`.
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
| `sectors` | Setores da empresa | nome, observações | — |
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
| Usuários | 13 |
| Chamados | 20 |
| Mensagens | 14 |
| Eventos de chamado | 35 |
| Anexos | 6 |
| Equipamentos | 29 |
| Setores | 8 |
| Filas | 3 |
| Categorias | 14 |
| Insumos | 9 |
| Movimentações | 14 |
| Logs | 63 |
| Campos de formulário | 33 |
| Opções de campo | 0 |
| Preferências de layout | 27 |

A base inclui os dados de demonstração originais e **2 equipamentos + 2 insumos de teste** criados para validar os alertas:

- Notebook de teste · Em manutenção
- Monitor de teste · Com defeito
- Toner de teste · Estoque baixo
- Papel de teste · Estoque baixo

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
- Migrações internas `upgradeToV2` até `upgradeToV14`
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
- `setAiTriageAction` (em `lib/actions.ts`): alterna a preferência, registra no log e revalida as páginas.
- `lib/ai-triage.ts`
  - `aiTriageConfig`: lê `AI_PROVIDER`, `AI_API_KEY`, `AI_MODEL` e `AI_BASE_URL`; sem chave, retorna `null`.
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

### 9.1 Componentes principais

- Sidebar com cascatas e item ativo.
- Cards de painel e cartões de resumo.
- `AlertBanner` para faixas horizontais.
- `PanelAlerts` e `PanelAlertItem`.
- `lib/alert-dismissal.ts` (dispensa por sessão) e `lib/alert-actions.ts`.
- `DashboardGrid` para personalização de resumos, quadros e alertas.
- `DashboardEditor`.
- `ModalForm` para cadastros e edições em modal.
- `ConfirmAction` para exclusões e ações destrutivas.
- `ListToolbar` com busca, filtros em modal e seletor de colunas.
- `ColumnPicker` com arrastar, reordenar e ocultar.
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
- Faixas de alerta em vermelho e com cantos arredondados.
- Barra de pesquisa, seletor de exibição e **janelas modal** com cantos arredondados.
- Menu lateral totalmente quadrado, com rolagem interna no desktop.
- Rodapé do menu (perfil e **Sair**) fixo, sem sair da área escura quando a navegação rola.
- Cantos retos em cards, tabelas, modais, campos e badges.
- Botões, links clicáveis e `role="button"` mantêm arredondamento.
- Botão **Imagens visíveis** restaura ou oculta as miniaturas das listas.
- Tabelas com cabeçalho fixo, rolagem interna e ordenação.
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

- Página **Configurações** em `/admin/configuracoes` com a chave `app_settings` (schema v15) e a alternância da análise por IA.
- Preferência `ai_triage_enabled` respeitada na abertura de chamados e no rótulo do formulário.
- Lista de chamados do solicitante reordenada para **Ativos**, **Encerrados** e **Todos**, abrindo em **Ativos**.
- **Novo chamado** no canto direito do painel de chamados do solicitante.
- **Gerar relatórios** removido do painel para o solicitante.
- Janelas modal com bordas arredondadas.
- **Trocar senha** movido para o topo do quadro do perfil, alinhado à direita ao lado da foto.

### Rodada 15 — Faixa informativa, foto com prévia e ordem dos chamados

- Na visualização de não visualizados (`/chamados?leitura=nao_vistos`) a faixa usa a cor
  informativa (indigo), em vez do vermelho de alerta; as demais faixas seguem vermelhas.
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
- Faixas de alerta renderizadas em vermelho.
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
- O banco de desenvolvimento contém dados de demonstração e dados de teste de alertas.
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
