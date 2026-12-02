# Finance Control — Ecossistema Financeiro Soberano (Local-First)

> **Controle financeiro pessoal, terminal global de mercado ao vivo, copiloto tributário com IA e aplicativo Android nativo — rodando sob sua total soberania de dados, sem depender de nuvem de terceiros.**

![Stack](https://img.shields.io/badge/Stack-Node.js%20%7C%20TypeScript%20%7C%20Fastify%20%7C%20React-1E2229?style=for-the-badge&logo=typescript&logoColor=D4AF37)
![Database](https://img.shields.io/badge/Database-SQLite%20WAL%20(Schema%20v8)-1E2229?style=for-the-badge&logo=sqlite&logoColor=E3D9CC)
![Mobile](https://img.shields.io/badge/Mobile-PWA%20%2B%20Android%20APK%20(Capacitor)-1E2229?style=for-the-badge&logo=android&logoColor=10B981)
![Security](https://img.shields.io/badge/Security-OWASP%20Hardened%20%7C%20Tailscale%20%7C%20Cloudflare-1E2229?style=for-the-badge&logo=cloudflare&logoColor=D4AF37)

---

## Visão Geral & Filosofia

O **Finance Control** foi projetado sob o princípio **Sovereign / Local-First**: seus lançamentos, faturas e metas ficam armazenados localmente em um banco **SQLite** de alta performance (`WAL mode`), enquanto o sistema consulta cotações reais, notícias e legislação tributária em tempo real sem custo de APIs pagas.

* **Privacidade Absoluta:** Nenhum dado financeiro é enviado para servidores de terceiros; acesso remoto blindado via **Tailscale VPN** ou **Cloudflare Tunnel**.
* **Design System *Graphite Mirror Glass* / *Âmbar Elegante*:** Superfícies translúcidas com `backdrop-blur` (`75%` de opacidade), tipografia de alto contraste com `tabular-nums` e destaques em âmbar/ouro.
* **Multiplataforma Real:** Funciona no desktop Linux/Windows, como **PWA Offline-First** (com fila de sincronização em IndexedDB e `X-Idempotency-Key`) e como **APK Android nativo** empacotado via Capacitor + GitHub Actions.

---

## Principais Funcionalidades

### 1. Gestão Financeira & Checklist Diário (`00:01–23:59`)
* **Visão Geral Executiva:** Saldo líquido, entradas, saídas, orçamentos por categoria e lançamentos recorrentes com valores armazenados em centavos inteiros (zero erro de ponto flutuante).
* **Checklist de Gastos Diários:** Registro rápido de gastos do dia (Pix, Débito, Dinheiro ou Crédito vinculado a cartão) com **consolidação atômica (`db.transaction`)** na virada da meia-noite (`America/Sao_Paulo`) e *catch-up* automático no boot.
* **Cartões & Faturas:** Controle de limite, fechamento, vencimento e compras parceladas (com regra do resto na 1ª parcela e virada automática de fechamento).

### 2. Terminal Global de Mercado & Simulador Panorâmico (Zero Custo de API)
* **Letreiro Global Ao Vivo:** Monitoramento contínuo de **15 praças mundiais** (Brasil, EUA, Europa, Ásia, Uruguai e Paraguai) com pausa ao passar o mouse e gráfico histórico no duplo clique.
* **B3, Wall Street & Câmbio:** Cotações de `WIN`, `WDO`, `S&P 500`, `Nasdaq`, `Dow Jones`, Dólar/Euro com máxima e mínima do dia e integração direta com **Banco Central (BCB)** e **Tesouro Direto**.
* **Simulador Panorâmico:** Comparação simultânea de rentabilidade líquida entre **CDB, LCI/LCA, Tesouro Selic, Poupança e Cesta de FIIs**.

### 3. Radar de Notícias & IA Multi-Agentes (**Aureus IA**)
* **Briefing Semanal Automático:** Parser RSS nativo em TypeScript que agrega economia, geopolítica, tecnologia e mercado, sintetizando os últimos 7 dias com IA.
* **Pipeline de 4 Agentes Especialistas:** Análise sequencial da carteira (Organizador de Dívidas → Tendência 3M → Estrategista → Revisor) com fallback determinístico.
* **Copiloto Aureus com Pesquisa Web Ao Vivo:** Consulta paralela em Google News RSS e DuckDuckGo antes de responder dúvidas financeiras e tributárias, citando fontes atualizadas e protegido contra *Indirect Prompt Injection*.

---

## Arquitetura & Stack Tecnológica

| Camada | Tecnologias |
| :--- | :--- |
| **Backend** | Node.js 22+, TypeScript, Fastify (`@fastify/cors`, `@fastify/rate-limit`, `@fastify/static`) |
| **Banco de Dados** | SQLite (`better-sqlite3`), `journal_mode = WAL`, `busy_timeout = 10000ms`, Migrations versionadas (`001`–`008`) |
| **Frontend** | React, TypeScript, Vite, Tailwind CSS, Service Worker Offline-First + IndexedDB `syncQueue` |
| **Mobile Nativo** | Capacitor (`@capacitor/android`) + Pipeline automático de build APK no GitHub Actions |
| **Segurança (AppSec)** | Autenticação por PIN + Rate Limit (`429`), `X-Idempotency-Key`, CSP/Headers OWASP, `sanitizeHttpsUrl`, delimitação `<untrusted_web_data>` |

---

## Estrutura do Projeto

```text
financas/
├── .github/workflows/
│   └── build-android-apk.yml     # CI/CD: compila o APK Android automaticamente na nuvem
├── backend/
│   ├── scripts/
│   │   └── backup-db.sh          # Snapshot consistente (.backup) com rotação semanal
│   ├── src/
│   │   ├── config/               # Validação de variáveis de ambiente (.env)
│   │   ├── db/
│   │   │   ├── migrations/       # Schema SQLite versionado (001 a 008)
│   │   │   ├── connection.ts     # Configuração WAL, pragmas e pool local
│   │   │   └── seed-demo.ts      # Gerador isolado de dados fictícios (financas-demo.sqlite)
│   │   ├── modules/              # Arquitetura routes → controllers → services → repositories
│   │   └── app.ts                # Fastify, CORS, Rate Limit, Headers OWASP e SPA Fallback
│   └── .env.example
└── frontend/
    ├── android/                  # Projeto nativo Android gerado pelo Capacitor
    ├── public/                   # Manifest PWA, Service Worker e assets estáticos
    ├── src/
    │   ├── components/           # Cards translúcidos, AureusChatDrawer, Checklist Diário
    │   ├── pages/                # Visão Geral, Cartões, Relatório, Investimentos, Notícias
    │   └── services/             # Cliente HTTP com suporte a Web e APK (VITE_API_BASE_URL)
    └── capacitor.config.ts
```

> **Fluxo em cada módulo do backend:** `route` (HTTP + validação Zod) → `controller` (req/res) → `service` (regras de negócio) → `repository` (SQL puro).

---

## Como Rodar Localmente

**Pré-requisitos:** Node.js **22+** e npm.

```bash
# 1. Instalar dependências (raiz e workspaces)
npm install

# 2. Configurar variáveis de ambiente
cp backend/.env.example backend/.env
# Edite backend/.env: defina ACCESS_PIN (4 a 6 dígitos), CORS_ORIGINS e chaves opcionais de IA

# 3. Aplicar migrações do banco SQLite (001 a 008)
npm run db:migrate

# 4. Desenvolvimento (API na porta 8000 + Vite na porta 5173)
npm run dev
```

### Scripts Principais

| Comando | Descrição |
| :--- | :--- |
| `npm run dev` | Sobe backend (`8000`) e frontend Vite (`5173`) em paralelo |
| `npm run build` | Compila `backend/dist` e `frontend/dist` para produção |
| `npm run start` | Inicia o servidor único em `http://127.0.0.1:8000` (API + SPA + PWA) |
| `npm run typecheck` | Verificação de tipos TypeScript no backend e frontend |
| `npm test` | Executa a suíte de testes da API com SQLite temporário |
| `npm run db:migrate` | Aplica migrações pendentes no banco SQLite |
| `npm run db:backup` | Cria snapshot consistente online do banco com `PRAGMA integrity_check` |

### Variáveis de Ambiente (`backend/.env`)

| Variável | Padrão | Descrição |
| :--- | :--- | :--- |
| `APP_HOST` | `127.0.0.1` | Interface de escuta do servidor |
| `APP_PORT` | `8000` | Porta HTTP única (API + Frontend) |
| `DATABASE_PATH` / `DB_PATH` | `./data/financas.sqlite` | Caminho do banco SQLite |
| `ACCESS_PIN` | — | **Obrigatório**, 4 a 6 dígitos numéricos |
| `SESSION_TTL_HOURS` | `168` | Validade do token de sessão (em horas) |
| `CORS_ORIGINS` | — | Origens extras permitidas (separadas por vírgula; Capacitor e localhost já são permitidos por padrão) |
| `LLM_API_KEY` / `LLM_BASE_URL` / `LLM_MODEL` | — | Credenciais opcionais para o Aureus IA e briefings |

### Verificação de Saúde

```bash
curl http://127.0.0.1:8000/api/health
# {"status":"ok","database":"connected","schemaVersion":8,...}
```

---

## Produção Local, Acesso Remoto & Mobile (APK)

### 1. Serviço `systemd` (Linux — inicia automaticamente)

```bash
mkdir -p ~/.config/systemd/user
PROJECT_DIR="$(pwd | sed 's/ /\\x20/g')"
sed "s|__PROJECT_DIR__|$PROJECT_DIR|g; s|__NODE_BIN__|$(command -v node)|g" \
  deploy/financas.service.example > ~/.config/systemd/user/financas.service

systemctl --user daemon-reload
systemctl --user enable --now financas.service
systemctl --user status financas.service
```

Após atualizar código ou `.env`:

```bash
npm run build && systemctl --user restart financas.service
```

### 2. Acesso Seguro pelo Celular (Tailscale ou Cloudflare Tunnel)
* **Tailscale:** publique a porta `8000` apenas na sua tailnet via `tailscale serve --bg 8000` e adicione o domínio `https://<maquina>.<tailnet>.ts.net` em `CORS_ORIGINS`.
* **Cloudflare Tunnel:** aponte seu subdomínio HTTPS para `http://127.0.0.1:8000` e adicione-o em `CORS_ORIGINS`.

### 3. Build Automático do APK Android (GitHub Actions + Capacitor)
1. Em **Settings → Secrets and variables → Actions → Variables** no GitHub, defina `VITE_API_BASE_URL` com a URL HTTPS pública da sua API (ex.: `https://financas.seudominio.com`).
2. Faça `git push` para a branch `main` (ou dispare manualmente em **Actions → Build Android APK → Run workflow**).
3. Ao término do workflow, baixe o artefato **`Finance-Control-Android-APK`** e instale o `app-debug.apk` no seu aparelho Android.

---

## Backup & Banco de Demonstração

* **Backup online consistente:** `npm run db:backup` (ou `backend/scripts/backup-db.sh`) usa a API online de backup do SQLite e valida integridade com `PRAGMA integrity_check`. Os backups ficam em `backend/backups/` (ignorado pelo Git).
* **Banco Demo isolado:** `backend/src/db/seed-demo.ts` gera dados fictícios exclusivamente em `backend/data/financas-demo.sqlite`, com trava de segurança para nunca tocar no banco real.
