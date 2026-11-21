# Finanças — Controle financeiro pessoal, local e privado

Sistema pessoal de finanças (web + PWA) que roda 100% na sua máquina: nenhum
dado sai do seu computador, sem serviços em nuvem, sem login remoto.

**Stack:** Node.js + TypeScript + Fastify 4 · SQLite (`better-sqlite3`) · React 18 + Vite 5 + Tailwind CSS 3

> Status: **V1 completa** — estrutura + banco SQLite + API REST testada
> (`backend/test/api.test.ts`) + frontend React/Tailwind com PWA instalável.

---

## 1. Estrutura de diretórios

```
financas/
├── package.json                # workspaces npm + scripts de orquestração
├── .gitignore                  # ignora .env, node_modules, *.sqlite
│
├── backend/
│   ├── package.json
│   ├── tsconfig.json           # TS estrito, ESM (NodeNext)
│   ├── .env.example            # modelo de configuração
│   ├── .env                    # seu PIN e caminhos (não versionado)
│   ├── data/
│   │   └── financas.sqlite     # banco local (criado pela migração)
│   └── src/
│       ├── server.ts           # bootstrap: migra, escuta, shutdown gracioso
│       ├── app.ts              # factory do Fastify (CORS, erros, rotas)
│       ├── config/
│       │   └── env.ts          # ambiente tipado e validado (zod)
│       ├── db/
│       │   ├── connection.ts   # conexão única + PRAGMAs (WAL, FK)
│       │   ├── migrate.ts      # runner de migrações (PRAGMA user_version)
│       │   ├── migrate-cli.ts  # npm run db:migrate
│       │   └── migrations/
│       │       └── 001_init.sql
│       ├── middlewares/        # auth por token de sessão
│       ├── web/
│       │   └── frontend.ts     # serve frontend/dist (porta única) + cache
│       ├── routes/
│       │   └── health.routes.ts
│       ├── shared/
│       │   └── http-error.ts   # HttpError tipado
│       └── modules/            # um diretório por domínio
│           ├── auth/           # PIN -> token de sessão
│           ├── cards/          # cartões + parcelamento
│           ├── transactions/   # entradas/saídas gerais + recorrência
│           └── reports/        # consolidação mensal + CSV
│               └── (cada módulo: routes/ controllers/ services/ repositories/)
│
└── frontend/
    ├── package.json
    ├── vite.config.ts          # proxy /api -> backend (dev e preview), host: true
    ├── tailwind.config.js      # paleta neutra suave
    ├── index.html              # link do manifest + metas de app standalone
    ├── scripts/
    │   └── generate-icons.mjs  # gera os PNG do PWA sem dependências
    ├── public/
    │   ├── manifest.json       # display standalone, theme_color, ícones
    │   ├── sw.js               # service worker (app shell; API nunca em cache)
    │   └── icons/              # 192, 512, maskable, apple-touch e SVG
    └── src/
        ├── main.tsx            # monta o app + registra o SW (produção)
        ├── App.tsx             # splash → PIN → app (providers + navegação)
        ├── index.css           # Tailwind + classes base e animações
        ├── types/api.ts        # contratos da API
        ├── lib/                # money (máscara R$), dates (mês local), cn
        ├── services/           # api.ts (token + 401), auth, cards, transactions, reports
        ├── hooks/              # useAuth, useMonth, useToast, useApiResource
        ├── pages/              # LockPage, DashboardPage, CardsPage, ReportPage
        └── components/
            ├── layout/         # AppShell (menu inferior/lateral), MonthSelector
            ├── auth/           # PinPad
            ├── finance/        # SummaryCards, FlowFilterTabs, TransactionList,
            │                   # TransactionForm, CardTabs, CardForm, PurchaseForm,
            │                   # StatementList, CommitmentBar
            └── ui/             # Button, Surface, Sheet, MoneyInput, icons
```

**Fluxo em cada módulo do backend:** `route` (HTTP + validação) →
`controller` (traduz req/res) → `service` (regras de negócio) →
`repository` (SQL puro). Nenhuma regra de negócio em rotas, nenhum SQL em services.

---

## 2. Schema SQLite (v1)

Arquivo: `backend/src/db/migrations/001_init.sql`

Convenções aplicadas em todas as tabelas:

- **Dinheiro em centavos** (`INTEGER`), nunca `FLOAT` — evita erro de arredondamento.
- Datas em ISO: `occurred_on`/`purchase_on` = `YYYY-MM-DD`; `billing_month` = `YYYY-MM`.
- `status` ∈ `('paid', 'pending')`; `is_fixed`/`is_archived` ∈ `(0,1)`.
- `created_at`/`updated_at` em UTC (`YYYY-MM-DDTHH:MM:SS.SSSZ`).
- `ON DELETE CASCADE` para que apagar um cartão apague compras e parcelas dele.

### `cards` — cartões de crédito

| coluna | tipo | notas |
|---|---|---|
| `id` | INTEGER PK | |
| `name` | TEXT NOT NULL | ex.: "Itaú", "Nubank" — único (case-insensitive) |
| `brand` | TEXT | bandeira: Visa, Master, Elo… |
| `color` | TEXT NOT NULL | cor de identificação (`#6366F1`) |
| `closing_day` | INTEGER NOT NULL | dia de fechamento (1–31, CHECK) |
| `due_day` | INTEGER NOT NULL | dia de vencimento (1–31, CHECK) |
| `credit_limit_cents` | INTEGER NULL | limite opcional |
| `is_archived` | INTEGER NOT NULL | arquivar sem apagar histórico |

### `transactions` — entradas e saídas gerais (fora do cartão)

| coluna | tipo | notas |
|---|---|---|
| `id` | INTEGER PK | |
| `type` | TEXT | `'income'` \| `'expense'` |
| `description` | TEXT NOT NULL | |
| `category` | TEXT | ex.: Faculdade, Luz, Água, Salário |
| `amount_cents` | INTEGER | `> 0` (sinal vem do `type`) |
| `occurred_on` | TEXT | `YYYY-MM-DD` |
| `month_ref` | TEXT **gerada** | `substr(occurred_on,1,7)`, armazenada e indexada |
| `status` | TEXT | `'paid'` \| `'pending'` |
| `is_fixed` | INTEGER | despesa fixa (recorrente) |
| `fixed_group_id` | INTEGER | liga a despesa fixa entre meses (origem + clones) |
| `notes` | TEXT | |

> Gastos de cartão **não** entram aqui: isso garante que nenhum cartão apareça
> somado nas "saídas gerais" nem no total de outro cartão.

### `card_purchases` — registro "mãe" da compra

| coluna | tipo | notas |
|---|---|---|
| `id` | INTEGER PK | |
| `card_id` | INTEGER FK → `cards` CASCADE | dono da compra |
| `description`, `category` | TEXT | |
| `purchase_on` | TEXT | data real da compra |
| `first_billing_month` | TEXT | `YYYY-MM` da 1ª fatura |
| `total_cents` | INTEGER | valor total da compra |
| `installments_count` | INTEGER | 1–48 (CHECK) |
| `notes` | TEXT | |

### `card_installments` — um lançamento por mês de fatura

| coluna | tipo | notas |
|---|---|---|
| `id` | INTEGER PK | |
| `purchase_id` | FK → `card_purchases` CASCADE | |
| `card_id` | FK → `cards` CASCADE | redundante de propósito: garante isolamento sem JOIN |
| `installment_number` | INTEGER | 1..N — `UNIQUE(purchase_id, installment_number)` |
| `installments_total` | INTEGER | ex.: 12 |
| `amount_cents` | INTEGER | valor daquela parcela |
| `billing_month` | TEXT | mês da fatura (`YYYY-MM`) |
| `due_on` | TEXT | vencimento daquela parcela |
| `status` | TEXT | `'pending'` \| `'paid'` |

Compra à vista = `installments_count = 1` → 1 linha aqui. A aba de um cartão é,
literalmente, `WHERE card_id = ? AND billing_month = ?` — isolamento por construção.

### `sessions` — tokens emitidos após validar o PIN

| coluna | tipo | notas |
|---|---|---|
| `id` | TEXT PK (uuid) | |
| `token_hash` | TEXT NOT NULL UNIQUE | SHA-256 do token; o token em claro nunca é gravado |
| `expires_at` | TEXT NOT NULL | `now + SESSION_TTL_HOURS` |
| `last_used_at`, `revoked_at`, `user_agent` | TEXT | renovação e revogação |

### `app_meta` + views

- `app_meta(key, value)` — metadados gerais.
- `v_card_month_totals` — total/pago/pendente por **cartão + mês** (base da aba
  e do relatório), já isolado por `card_id`.

### Relacionamentos

```
cards 1 ── N card_purchases 1 ── N card_installments
  └──────────────(card_id)──────────────┘
transactions            (independente; fixed_group_id agrupa clones mensais)
sessions                (independente; geradas pelo PIN)
```

Migrações são versionadas por `PRAGMA user_version`: um novo arquivo
`002_xxx.sql` é aplicado automaticamente na próxima execução, dentro de transação.

---

## 3. API REST (Etapa 2)

Tudo sob `/api`. Todas as rotas exigem `Authorization: Bearer <token>`, exceto
`POST /api/auth/login` e `GET /api/health`. Valores monetários sempre em
centavos (`totalCents`, `amountCents`).

| Método | Rota | Descrição |
|---|---|---|
| `POST` | `/api/auth/login` | `{ pin }` → `{ token, expiresAt }` |
| `GET` | `/api/auth/session` | valida o token atual |
| `POST` | `/api/auth/logout` | revoga a sessão |
| `GET` | `/api/cards?includeArchived=true` | lista cartões |
| `POST` | `/api/cards` | `{ name, brand, color, closingDay, dueDay, creditLimitCents }` |
| `GET/PUT/DELETE` | `/api/cards/:id` | detalhe, edição, exclusão (cascata) |
| `GET` | `/api/cards/:id/statement?month=YYYY-MM` | fatura daquele cartão no mês |
| `POST` | `/api/cards/:id/purchases` | `{ description, purchasedOn, totalCents, installments, firstBillingMonth? }` |
| `DELETE` | `/api/cards/:id/purchases/:purchaseId` | remove a compra e todas as parcelas |
| `PATCH` | `/api/cards/:id/purchases/:purchaseId/installments/:installmentId` | `{ status }` (paid/pending) |
| `GET` | `/api/transactions?month=&type=&status=` | entradas/saídas gerais + resumo |
| `POST/PUT/DELETE` | `/api/transactions[/:id]` | CRUD de lançamentos |
| `POST` | `/api/transactions/import-fixed` | `{ toMonth, fromMonth? }` → `{ created, skipped, items }` |
| `GET` | `/api/reports/monthly?month=` | consolidação do mês (totais por cartão, saldo, % da renda) |
| `GET` | `/api/reports/monthly/csv?month=` | download do relatório em CSV |
| `GET` | `/api/reports/evolution?month=&months=` | janela de N meses (padrão 6) com entradas, saídas gerais, cartões e saldo |
| `GET` | `/api/reports/categories?month=` | gastos do mês por categoria (geral + cartões), maior primeiro |
| `GET` | `/api/budgets?month=` | metas cadastradas com o consumo real do mês (geral + cartões) |
| `GET` | `/api/budgets/categories` | categorias do histórico, para sugerir no formulário |
| `PUT` | `/api/budgets` | cria/atualiza a meta da categoria (upsert idempotente) |
| `DELETE` | `/api/budgets/:id` | remove só o teto; os lançamentos da categoria ficam |

### As três regras de negócio nos services

1. **Regra do resto** (`shared/money.ts → splitCents`): divisão inteira e todo o
   resto na 1ª parcela. `10000 / 3` → `[3334, 3333, 3333]`. O service
   `createCardPurchase` confere que a soma é exatamente `totalCents` e falha com
   500 se não for (invariante, não deveria acontecer).
2. **Virada de fechamento** (`shared/dates.ts → resolveFirstBillingMonth`):
   `dia da compra >= closing_day` → mês seguinte; senão, mês atual.
   `firstBillingMonth` explícito sobrescreve; a resposta traz
   `billing.reason` = `closing_day` | `current_month` | `manual_override`.
3. **Clonagem idempotente** (`transactions.service → importFixedExpenses`): cada
   despesa fixa tem um `fixed_group_id`; se já existe linha com o mesmo grupo no
   mês destino, ela é ignorada (`skipped`). Reforçado por índice único parcial
   (`ux_transactions_fixed_group_month`, migração 002).

### Testes

```bash
npm test   # node --test + app.inject, banco SQLite temporário
```

Cobre: login via PIN (e token revogado), regra do resto, virada de fechamento
(incluindo override), clonagem idempotente (clique duplo não duplica) e
isolamento de soma entre dois cartões distintos — além do cálculo do relatório
mensal, exportação CSV e CRUD.

## 4. Como rodar

Requisitos: **Node.js ≥ 18.19** e npm.

```bash
# 1. instalar dependências (raiz, workspaces)
npm install

# (opcional) regenerar os ícones do PWA
npm run icons -w frontend

# 2. configurar o ambiente
cp backend/.env.example backend/.env
#    edite ACCESS_PIN (4 a 6 dígitos) e, se for usar no celular, CORS_ORIGIN

# 3. criar/atualizar o banco (backend/data/financas.sqlite)
npm run db:migrate

# 4. subir backend (porta 8000) + frontend (porta 5173) juntos
npm run dev
```

Acesse `http://localhost:5173`.

### Scripts

| comando | o que faz |
|---|---|
| `npm run dev` | API + Vite em paralelo |
| `npm run dev:api` | só a API (`tsx watch`, recarrega ao salvar) |
| `npm run dev:web` | só o frontend |
| `npm run db:migrate` | aplica migrações pendentes |
| `npm run db:reset` | apaga o `.sqlite` e recria do zero |
| `npm test` | suíte de testes da API |
| `npm run typecheck` | checagem de tipos dos dois lados |
| `npm run build` | compila backend (`dist/`) e frontend (`dist/`) |
| `npm run start` | roda o backend compilado |

### Endpoint de verificação

```bash
curl http://localhost:8000/api/health
# {"status":"ok","database":"connected","schemaVersion":1,...}
```

### Acessar pelo celular

1. Descubra o IP local: `hostname -I` (ex.: `192.168.0.10`).
2. `backend/.env` → `CORS_ORIGIN=http://localhost:5173,http://192.168.0.10:5173`
3. `frontend/vite.config.ts` já usa `host: true`: abra `http://192.168.0.10:5173`.
4. Instalação como PWA (tela cheia/standalone) entra na Etapa 3.

### Variáveis de ambiente (`backend/.env`)

| variável | padrão | descrição |
|---|---|---|
| `APP_HOST` | `0.0.0.0` | interface de escuta (0.0.0.0 = acessível na rede local) |
| `APP_PORT` | `8000` | porta da API |
| `DATABASE_PATH` | `./data/financas.sqlite` | caminho do banco |
| `ACCESS_PIN` | — | **obrigatório**, 4 a 6 dígitos |
| `SESSION_TTL_HOURS` | `168` | validade do token (7 dias) |
| `CORS_ORIGIN` | `http://localhost:5173` | origens permitidas, separadas por vírgula |

> As variáveis do servidor usam o prefixo `APP_` de propósito: variáveis genéricas
> como `PORT`/`HOST` são frequentemente definidas pelo sistema e sobrescreveriam o `.env`.

---

## 5. Produção local: porta única (sem os dois servidores)

Em produção o backend serve o app React compilado, então **tudo vive em
`http://<IP>:8000`** — não é preciso subir Vite nem uma segunda porta.

```bash
npm run build      # compila backend/dist e frontend/dist
npm run start      # Fastify na porta 8000: API + app + PWA
```

Como funciona (`backend/src/app.ts` + `backend/src/web/frontend.ts`):

- `/api/*` → rotas da API, sempre JSON.
- Todo o resto → `frontend/dist` via `@fastify/static`.
- `GET` desconhecido fora de `/api` devolve `index.html` (SPA fallback), então
  abrir/atualizar `/cartoes` ou `/relatorio` funciona.
- Cache: `assets/*` (com hash no nome) imutável por 1 ano; todo o resto
  (`index.html`, `sw.js`, `manifest.json`, ícones) com `no-cache`, para o app
  atualizar assim que você rebuildar. Sem dist, o servidor inicia só com a API
  e avisa no log.

Acesse pelo celular em `http://<IP-da-máquina>:8000` e use "Adicionar à tela inicial".

### Acesso privado pelo celular (Tailscale)

Para abrir o app **fora do Wi-Fi de casa** e com **HTTPS** (obrigatório para o
PWA instalar como app independente), use o `tailscale serve`: ele publica a
porta 8000 apenas dentro da sua tailnet, com certificado TLS válido.

```bash
# 1. instalar (uma única vez) — https://tailscale.com/download/linux
curl -fsSL https://tailscale.com/install.sh | sh

# 2. autenticar (uma única vez)
sudo tailscale up

# 3. publicar a porta 8000 via HTTPS na tailnet
tailscale serve --bg 8000
tailscale serve status      # mostra a URL https://<maquina>.<tailnet>.ts.net
```

Abra no celular a URL `https://<maquina>.<tailnet>.ts.net` e use
"Adicionar à tela inicial". Nada é exposto para a internet: só dispositivos
logados na sua tailnet enxergam a porta.

Se já existir um `tailscale serve` antigo apontando para outra porta, remova
antes com `tailscale serve reset` e publique de novo na 8000.

## 6. Backup do banco

```bash
npm run db:backup
# [backup] OK: backend/backups/financas-2026-11-16_181500.sqlite (86.0 kB)
# [backup] integrity_check: ok · lançamentos: 12 · cartões: 3 · ...
```

Usa a API de backup **online** do SQLite (`db.backup()` do better-sqlite3, o
mesmo mecanismo do `.backup` do CLI): o banco pode estar em WAL e em uso, e a
cópia sai consistente — nunca um arquivo copiado no meio de uma escrita. A cópia
é aberta em modo somente-leitura e passa por `PRAGMA integrity_check` antes de o
script reportar sucesso. Cada execução gera um arquivo novo (data + hora), sem
sobrescrever os anteriores.

`backend/backups/` está no `.gitignore`.

## 7. Serviço systemd (inicia com o computador)

Pré-requisitos: `npm install`, `npm run build` e **`ACCESS_PIN` trocado** em
`backend/.env` (o valor de exemplo `1234` não deve ir para produção).

```bash
# 1. da raiz do projeto: grava a unit com os caminhos reais
mkdir -p ~/.config/systemd/user
PROJECT_DIR="$(pwd | sed 's/ /\\x20/g')"
sed "s|__PROJECT_DIR__|$PROJECT_DIR|g; s|__NODE_BIN__|$(command -v node)|g" \
  deploy/financas.service.example > ~/.config/systemd/user/financas.service

# 2. ativa agora e no boot
systemctl --user daemon-reload
systemctl --user enable --now financas.service
systemctl --user status financas.service

# 3. logs
journalctl --user -u financas.service -f
```

A unit (`deploy/financas.service.example`) já traz `Restart=on-failure` com
`RestartSec=3`, `EnvironmentFile` apontando para `backend/.env`, fixa a porta
`8000`, aceita caminhos de instalação com espaços, `TimeoutStopSec=15` (tempo
para o Fastify fechar o SQLite) e roda `node dist/server.js`.

**Para subir ao ligar o computador sem precisar fazer login** (o `systemd --user`
só inicia em sessão ativa), habilite o linger — único passo que pede
privilégio de administrador:

```bash
loginctl enable-linger "$USER"    # execute com elevação (sudo), uma única vez
```

Depois de mudar código ou `.env`, reinicie o serviço:

```bash
npm run build && systemctl --user restart financas.service
```

> Se você usa `nvm`, `command -v node` aponta para a versão ativa; atualizar ou
> remover essa versão do Node quebra a unit. Nesse caso, reinstale a unit depois do
> upgrade (`systemctl --user daemon-reload && systemctl --user restart financas.service`).
