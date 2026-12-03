# Atelier Lais Leal — Vestuário Virtual (PWA)

Aplicação web e **PWA instalável no iPhone (iOS) e Android** para gerenciar o guarda-roupa digital da **Lais Leal**, remover fundos das peças (**Prettify**), montar colagens livres sobre a foto da modelo, salvar looks e conversar com uma **Personal Stylist com IA**.

---

## 1. Configuração do Banco de Dados (Supabase)

1. Acesse o **SQL Editor** do seu projeto Supabase.
2. Copie e execute todo o conteúdo de [`supabase/schema.sql`](supabase/schema.sql).
   - Cria as tabelas `profiles`, `wardrobe_items`, `looks`, `look_items` e `stylist_messages`.
   - Ativa **Row-Level Security (RLS)** obrigatório em todas as tabelas (isolamento estrito por `auth.uid()`).
   - Cria os buckets privados `wardrobe-images` e `model-photos` com políticas por pasta de usuário.
   - Cria o usuário inicial:
     - **Usuário**: `laisleal`
     - **Senha**: `luna`
3. Em **Authentication → Providers → Email**, mantenha **Confirm email** desativado se desejar criar novos usuários diretamente apenas com nome de usuário e senha.

---

## 2. Variáveis de Ambiente

Copie `.env.example` para `.env.local` (já configurado localmente e protegido no `.gitignore`):

```env
NEXT_PUBLIC_SUPABASE_URL="https://seu-projeto.supabase.co"
NEXT_PUBLIC_SUPABASE_ANON_KEY="sua-publishable-ou-anon-key"

# Opcional (apenas servidor):
GEMINI_API_KEY=""
OPENAI_API_KEY=""
HF_TOKEN=""
```

> **Nota:** Caso `GEMINI_API_KEY` e `OPENAI_API_KEY` não sejam preenchidas, o chat `/api/stylist` continua funcionando com o motor inteligente local que analisa as peças reais do closet.

---

## 3. Deploy no GitHub + Vercel e Atualização Automática do PWA

1. Suba este repositório para o **GitHub** (o `.gitignore` já protege `.env.local`).
2. Importe o repositório na **Vercel** e adicione as mesmas variáveis de ambiente em *Settings → Environment Variables*.
3. No **iPhone (Safari)**, abra a URL da Vercel, toque em **Baixar App** na tela de login e siga o guia (*Compartilhar → Adicionar à Tela de Início*).
4. A cada novo `git push` publicado pela Vercel, o **Service Worker** (`/sw.js` servido com `Cache-Control: no-store`) verifica atualizações automaticamente e recarrega o app para a versão mais recente sem precisar reinstalar.
