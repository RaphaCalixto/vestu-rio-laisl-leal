# Task Plan: Vestuário Virtual — Lais Leal (Atelier Pink Glass PWA)

## Goal

Construir uma aplicação web PWA completa em Next.js + Supabase para o vestuário virtual da Lais Leal, com scanner de peças e remoção de fundo ("Prettify"), estúdio de colagem livre sobre a foto da modelo, salvamento de looks, personal stylist com IA, login exclusivo por usuário/senha com RLS obrigatório, estética Material Expressive + Barbie Rose Glass e atualização automática em deploys na Vercel (especialmente iPhone/iOS).

## Next Step

Validar visualmente a aplicação rodando localmente (tela de login, modal PWA de instalação e manifesto) e concluir entrega final.

## Current Phase

Phase 6

## Phases

### Phase 1: Planning, Scaffold & Security Setup

- [x] Coletar requisitos e confirmar Blueprint via `ask_question`
- [x] Configurar `.gitignore`, `.env.example` e `.env.local` seguro
- [x] Inicializar projeto Next.js (App Router, TypeScript, Tailwind CSS) e dependências
- **Status:** complete

### Phase 2: Supabase Schema, RLS & Storage SQL

- [x] Criar `supabase/schema.sql` com tabelas (`profiles`, `wardrobe_items`, `looks`, `look_items`, `stylist_messages`)
- [x] Ativar RLS obrigatório e políticas CRUD granulares por `auth.uid()` em todas as tabelas e Storage buckets
- [x] Incluir bloco de criação/seed seguro para o usuário `laisleal` (senha `luna`) e instruções de execução no Supabase
- **Status:** complete

### Phase 3: Auth (Username/Password), PWA & Auto-Update iOS

- [x] Implementar autenticação apenas com usuário e senha mapeada para Supabase Auth (`auth.uid()`)
- [x] Configurar PWA completo (`manifest.ts`, ícones Apple Touch 180px / 192px / 512px, `viewport-fit=cover`, safe-areas iOS, regras `mobile-native`)
- [x] Criar botão de Download/Instalar App direto na tela de login (prompt nativo + modal visual passo-a-passo para iPhone Safari)
- [x] Configurar Service Worker (`public/sw.js`) + headers anti-cache para atualização automática em novos deploys na Vercel
- **Status:** complete

### Phase 4: Closet Scanner, Cards & "Prettify" Background Removal

- [x] Copiar imagem da modelo enviada para `public/models/lais-leal.jpg` e suportar upload de novas fotos de modelo
- [x] Criar tela de Meu Closet com upload/câmera, marca, categoria, cor e ocasião
- [x] Criar card de peça inspirado na referência com botão **✨ Prettify** usando `@imgly/background-removal` no navegador e upload do PNG recortado no Supabase Storage
- **Status:** complete

### Phase 5: Collage Studio, Saved Looks & AI Stylist

- [x] Construir Estúdio de Colagem interativo sobre a foto da modelo (arrastar, redimensionar, rotacionar, ordenar camadas, salvar look com nome e ocasião)
- [x] Construir galeria de Looks Salvos (visualizar composição, reabrir no estúdio, excluir)
- [x] Construir rota `/api/stylist` (server-side) e interface de Chat IA que lê o guarda-roupa real e sugere looks com botão "Experimentar na Modelo"
- **Status:** complete

### Phase 6: Verification & Delivery

- [x] Executar `npm.cmd run lint` e `npm.cmd run build` sem erros
- [x] Verificar fluxo visualmente (desktop e viewport iPhone) no servidor local / browser subagent
- [x] Entregar SQL completo, instruções de configuração no Supabase e guia de deploy GitHub + Vercel
- **Status:** complete

### Phase 7: Luna Mascot & GitHub Repository Push

- [x] Salvar fotos limpas da Luna em `public/mascot/` (sem expor dados pessoais do cartão)
- [x] Criar componente `LunaMascot` com 45+ frases reativas ao montar/salvar looks
- [x] Validar `npm.cmd run lint` e `npm.cmd run build`
- [x] Inicializar Git, verificar `.gitignore` (sem `.env.local`), commitar e fazer push para `https://github.com/RaphaCalixto/vestu-rio-laisl-leal.git`
- **Status:** complete

## Key Questions

1. Stack escolhida: Next.js App Router + TypeScript + Tailwind CSS (Confirmado).
2. Escopo escolhido: Aplicação Completa (MVP Funcional Avançado) com PWA iOS auto-atualizável (Confirmado).
3. Auth & Banco: Supabase Auth (username/password mapeado internamente para `auth.uid()`) + PostgreSQL com RLS + Storage + `@imgly/background-removal` + `/api/stylist` server-side (Confirmado).
4. Estética: Barbie Rose Glass (Claro/Luminoso) + Google Material Expressive + colagem livre (Confirmado).

## Decisions Made

| Decision | Rationale |
|----------|-----------|
| Mapeamento interno `username -> username@atelier.laisleal.app` no Supabase Auth | Permite login apenas com usuário (`laisleal`) e senha (`luna`) na UI enquanto preserva `auth.uid()` nativo do Supabase para RLS estrito e Storage policies |
| `next.config.ts` com `Cache-Control: no-store` em `/sw.js` e `/manifest.webmanifest` + `skipWaiting()`/`clients.claim()` + auto-reload on `controllerchange` | Garante que atualizações publicadas no GitHub/Vercel atualizem automaticamente o PWA no iPhone sem o usuário precisar reinstalar |
| `@imgly/background-removal` via dynamic import no cliente | Remoção de fundo gratuita sem expor API keys externas nem exigir assinatura paga |
| Paleta Barbie Rose Glass + fontes `Syne`, `Plus Jakarta Sans`, `JetBrains Mono` | Atende ao pedido de tons de rosa Barbie + Material moderno com efeito vidro, evitando clichês genéricos de IA |

## Errors Encountered

| Error | Attempt | Resolution |
|-------|---------|------------|
| `npm.ps1` bloqueado por ExecutionPolicy no PowerShell | 1 | Usar `npm.cmd` e `npx.cmd` em chamadas de linha de comando |
| `BookmarkHeart` não exportado no `lucide-react` | 1 | Substituído por `BookHeart` |
| `eslint.config.mjs` ausente fazia `next lint` abrir prompt interativo | 1 | Criado `eslint.config.mjs` via `FlatCompat` com `next/core-web-vitals` e `next/typescript` |

## Notes

- Nunca commitar `.env`, `.env.local` ou chaves secretas; usar `.env.example`.
- Seguir todas as regras `mobile-native` (inputs >= 16px no iOS, `100dvh`, `viewport-fit=cover`, `safe-area-inset-*`, `-webkit-tap-highlight-color: transparent`, hover apenas em `@media (hover: hover) and (pointer: fine)`).
