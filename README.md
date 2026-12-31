# Boteco Kabanas Beer — Gestão de Restaurante & Cardápio Digital

Sistema web completo para a operação do **Boteco Kabanas Beer**, integrando cardápio digital para clientes, checkout e acompanhamento de pedidos, gestão de mesas, ponto de venda (PDV), painel de cozinha (KDS), controle de caixa, estoque/inventário, precificação, relatórios e um agente local de impressão de comandas em Electron.

- **Cardápio em produção:** [kabanasbeer.webpulseservicos.com/cardapio/kabanas](https://kabanasbeer.webpulseservicos.com/cardapio/kabanas)

## Stack

- **Front-end & API:** Next.js 16 (App Router), React 18, TypeScript, Tailwind CSS, Framer Motion, Zustand, Recharts
- **Banco de dados & Autenticação:** Supabase (`@supabase/supabase-js`, `@supabase/ssr`) com PostgreSQL, Auth e Realtime
- **Impressão local (`print-agent/`):** Node.js + Electron + instalador Windows (`electron-builder` / Inno Setup)
- **Testes:** Node.js built-in test runner (`node --test`) para regras de estoque, relatórios e agente de impressão

## Principais módulos e rotas

| Rota | Descrição |
| --- | --- |
| `/cardapio/[slug]` | Cardápio digital público com categorias e montagem de pedidos |
| `/checkout` e `/pedido/[id]` | Finalização e acompanhamento do status do pedido |
| `/entrar` | Autenticação da equipe |
| `/admin/pdv` e `/admin/mesas` | Ponto de venda e controle de mesas/comandas |
| `/admin/kds` e `/admin/pedidos` | Painel de cozinha (KDS) e gestão de pedidos em tempo real |
| `/admin/cardapio` e `/admin/produtos` | Cadastro de produtos, categorias e cardápio |
| `/admin/estoque`, `/admin/inventario` e `/admin/cotacao` | Controle de estoque, inventário e cotação de insumos |
| `/admin/caixa`, `/admin/despesas`, `/admin/vendas` e `/admin/relatorios` | Fluxo financeiro, vendas e gráficos gerenciais |
| `/admin/precificacao`, `/admin/horarios`, `/admin/impressao` e `/admin/configuracoes` | Precificação, horários de funcionamento e fila de impressão |
| `/api/print-agent/*` | Endpoints consumidos pelo agente local de impressão |

## Estrutura do projeto

```text
├── src/
│   ├── app/              # Rotas App Router (cardápio, checkout, admin e API do print-agent)
│   ├── components/       # Componentes de cliente, restaurante, painel admin e UI
│   ├── hooks/            # Hooks customizados
│   └── lib/              # Regras de negócio (auth, estoque, precificação, vendas, impressão, Supabase)
├── supabase/             # Migrações SQL e configurações do banco
├── print-agent/          # Aplicativo Electron/CLI para impressão térmica local de comandas
└── scripts/              # Scripts utilitários e testes automatizados
```

## Como rodar localmente

### 1. Instalar dependências

```bash
npm install
```

### 2. Configurar variáveis de ambiente

Copie `.env.example` para `.env.local` e preencha os valores do seu projeto Supabase:

```env
NEXT_PUBLIC_SUPABASE_URL=https://seu-projeto.supabase.co
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=sua-chave-publica
SUPABASE_SERVICE_ROLE_KEY=sua-chave-service-role
NEXT_PUBLIC_STORE_SLUG=kabanas
NEXT_PUBLIC_APP_URL=http://localhost:3000
```

> Nunca exponha `SUPABASE_SERVICE_ROLE_KEY` no front-end nem versione arquivos `.env.local`.

### 3. Executar em desenvolvimento

```bash
npm run dev
```

Acesse `http://localhost:3000/cardapio/kabanas` para visualizar o cardápio público ou `/entrar` para o painel administrativo.

## Scripts disponíveis

```bash
npm run dev              # Servidor de desenvolvimento (webpack)
npm run dev:turbo        # Servidor de desenvolvimento (Turbopack)
npm run build            # Build de produção
npm run typecheck        # Verificação de tipos TypeScript (tsc --noEmit)
npm run test:inventory   # Testes automatizados de estoque/inventário
npm run test:reports     # Testes automatizados de relatórios
```

### Agente de impressão (`print-agent/`)

```bash
cd print-agent
npm install
npm test                 # Testes do agente e do atualizador
npm start                # Executa a interface Electron localmente
```
