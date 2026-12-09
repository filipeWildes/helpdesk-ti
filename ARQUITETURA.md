# Arquitetura do HelpDesk TI

O sistema usa **Next.js (App Router)** com **SQLite** (`node:sqlite`) e segue uma separação em
camadas inspirada em **MVC**: o modelo concentra leitura e persistência, os controllers concentram
as ações do usuário (server actions) e as views são as páginas e componentes de interface.

```
app/                     VIEW  — rotas, páginas e layouts (renderização no servidor)
components/              VIEW  — componentes de interface (client e server)
lib/controllers/         CONTROLLER — server actions por domínio
lib/models/              MODEL — consultas de leitura por domínio
lib/services/            SERVIÇO — regras de domínio reutilizáveis
lib/db.ts                MODEL/INFRA — schema, migrações e conexão SQLite
lib/types.ts             MODEL — tipos compartilhados (linhas, enums, rótulos)
lib/actions.ts           Fachada de importação dos controllers
lib/queries.ts           Fachada de importação dos models
```

## Camadas

### View (`app/`, `components/`)

- Páginas são **server components**: leem parâmetros de rota, chamam os models/controllers e
  montam a tela. Não acessam o banco diretamente.
- Só há `"use client"` onde é indispensável (interação, estado local, drag-and-drop, modais).
- Componentes clientes importam a server action **do seu domínio** (`@/lib/controllers/<domínio>`),
  não da fachada, para manter o grafo de dependências enxuto.
- Nenhuma regra de negócio mora na view: ela apenas apresenta dados e dispara ações.

### Controller (`lib/controllers/`)

Cada arquivo é um módulo de **server actions** (`"use server"`) de um domínio:

| Arquivo | Responsabilidade |
| --- | --- |
| `auth.ts` | entrar, sair |
| `tickets.ts` | abertura, revisão, mensagens, atendimento, exclusão e rascunhos |
| `teams.ts` | filas de atendimento |
| `users.ts` | usuários, senha e foto de perfil |
| `equipment.ts` | equipamentos |
| `sectors.ts` | setores |
| `dashboard.ts` | painéis, colunas e preferências de tabela |
| `form-fields.ts` | formulário personalizável |
| `printing.ts` | impressoras, insumos e movimentações de estoque |
| `settings.ts` | configurações (triagem por IA) |

Regras dos controllers:

1. Toda action começa pela autorização (`requireUser`, `requireStaff`, `requireAdmin`).
2. Validam a entrada e **redirecionam** para a tela certa (com `?ok=` ou `?erro=`), reaproveitando
   `lib/routes.ts` e `lib/return-path.ts`.
3. Chamam models, serviços e `lib/db.ts`; nunca renderizam JSX.
4. Um arquivo `"use server"` só pode exportar funções assíncronas — por isso os apoios síncronos
   compartilhados ficam em `controllers/support.ts`.

### Model (`lib/models/`)

- `tickets.ts`, `catalog.ts`, `equipment.ts`, `printing.ts`, `dashboard.ts`, `reports.ts`,
  `form-fields.ts` e `shared.ts`.
- Contêm apenas leitura (`list*`, `get*`, `count*`) e projeções usadas pelas telas; a escrita fica
  nos controllers (ações) ou em serviços de domínio.
- Dependem de `lib/db.ts` e `lib/types.ts`; **nenhum model importa controller ou componente React**.
- `shared.ts` guarda as peças comuns (ex.: `Breakdown`/`tally`) para evitar duplicação.

### Serviços e infraestrutura (`lib/`)

- Serviços de domínio: `services/identity.ts`, `ticket-intake.ts`, `triage.ts`, `ai-triage.ts`,
  `sla.ts`, `dashboard.ts`, `activity.ts`, `ticket-drafts.ts`, `uploads.ts`, `settings.ts`,
  `backup.ts`, `timeline.ts`, `ticket-columns.ts`.
- Infra transversal: `db.ts`, `auth.ts`, `routes.ts`, `return-path.ts`, `request-host.ts`,
  `alert-actions.ts`, `alert-dismissal.ts`, `image-preferences.ts`, `live.ts`,
  `dashboard-links.ts`.

## Regra de dependência

```
view ──▶ controller ──▶ service / model ──▶ db
  │                          │
  └──────────▶ model ◀───────┘
```

- A seta aponta sempre para a camada de baixo; não existe dependência de baixo para cima
  (model não conhece controller; service não conhece view).
- `lib/actions.ts` e `lib/queries.ts` são **fachadas**: reexportam as camadas para imports estáveis
  (`@/lib/actions`, `@/lib/queries`). Código novo deve importar o módulo do domínio.

## Convenções

- Server action: verbo no infinitivo + `Action` (`createTicketAction`, `saveDashboardModeAction`).
- Leitura: `list*` (coleções), `get*` (um registro/agregado), `count*`, `viewed*`.
- Tipos de banco: `*Row` (linha crua), `*ListItem`/`*Detail` (projeções de tela), `*Filters` (entrada).
- Rotas e caminhos de retorno ficam em `lib/routes.ts` e `lib/return-path.ts`; nunca repetir strings
  de navegação dentro de componentes.
- Schema e migrações sempre em `lib/db.ts` (`SCHEMA_VERSION` + `upgradeToV<n>`), com guardas de
  coluna para bancos já existentes.

## Como adicionar uma funcionalidade

1. **Model**: se precisar de dados novos, crie/estenda a consulta em `lib/models/<domínio>.ts`.
2. **Serviço**: regras que valem para mais de uma tela vão para `lib/services/` (ou no serviço do
   domínio já existente).
3. **Controller**: crie a server action em `lib/controllers/<domínio>.ts` com autorização,
   validação e redirect.
4. **View**: use a consulta direto na página (server component) e a action no formulário/modal.
5. **Documentação**: registre a regra em `DOCUMENTACAO.md`.

## Verificação

Antes de entregar qualquer mudança:

```bash
npx tsc --noEmit
npm run build
```

O `build` também valida os módulos `"use server"` e as rotas geradas.
