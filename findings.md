# Findings: Vestuário Virtual — Lais Leal

## Environment & Tooling
- OS: Windows
- Node.js: `v24.15.0`
- npm: `11.12.1` (usar `npm.cmd` / `npx.cmd` porque `npm.ps1` é bloqueado pela ExecutionPolicy do PowerShell)
- Git: `2.53.0.windows.2`

## User-Provided Assets & Credentials
- Supabase URL & Publishable Key: configurados exclusivamente em `.env.local` (não versionado no Git).
- Default credentials requested: username `laisleal`, password `luna`
- Model photo uploaded: `C:/Users/NaoDr/.gemini/antigravity/brain/77ccdf60-8897-4242-a032-ed683255e60e/.user_uploaded/media_1796335131565_3ceb5351.jpg`
- Reference card image uploaded: `C:/Users/NaoDr/.gemini/antigravity/brain/77ccdf60-8897-4242-a032-ed683255e60e/.user_uploaded/media_1796335071688_c8d6ef56.png`
  - Reference card layout observed: Thumbnail à esquerda, título no topo com botão editar/lixeira, campo de marca ("Enter brand"), tag de categoria com ícone ("Shoes"), e dois botões em pílula abaixo: `✨ Prettify` (remoção de fundo) e `✓ Add` (salvar/adicionar ao closet).

## Security & Architecture Notes
- RLS obrigatório em todas as tabelas (`profiles`, `wardrobe_items`, `looks`, `look_items`, `stylist_messages`) e buckets de Storage (`wardrobe-images`, `model-photos`).
- Nunca usar `USING (true)` em dados de usuário; restringir sempre com `auth.uid() = user_id` (ou ownership via `looks.user_id` em `look_items`).
- Nenhuma chave secreta (`GEMINI_API_KEY`, `OPENAI_API_KEY`, `SUPABASE_SERVICE_ROLE_KEY`) pode ter prefixo `NEXT_PUBLIC_`.
- Note on Supabase publishable key: funciona como chave pública anon no `@supabase/supabase-js` v2.
- Para iOS PWA:
  - Safari exige `apple-touch-icon` PNG 180x180, `<meta name="apple-mobile-web-app-capable" content="yes" />`, `apple-mobile-web-app-status-bar-style` e modal instrutivo ("Compartilhar -> Adicionar à Tela de Início") no botão de download porque o Safari iOS não dispara `beforeinstallprompt`.
  - Auto-update sem reinstalar: Service Worker com estratégia Network-First para documentos HTML/rotas e bypass total de cache para `/api/*` e Supabase; `skipWaiting()` + `clients.claim()` + verificação automática de update ao abrir/focar o app + recarregamento suave quando um novo Service Worker assume o controle.
