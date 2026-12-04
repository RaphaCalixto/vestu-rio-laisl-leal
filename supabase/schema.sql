-- ============================================================================
-- Vestuário Virtual — Lais Leal (Atelier Pink Glass)
-- Execute este script completo no SQL Editor do seu projeto Supabase:
-- https://supabase.com/dashboard/project/<SEU-PROJECT-ID>/sql/new
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- ============================================================================
-- 1. TABELAS DE APLICAÇÃO (Isolamento estrito por user_id)
-- ============================================================================

-- Perfis de usuários (login via username mapeado internamente para Supabase Auth)
CREATE TABLE IF NOT EXISTS public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  username TEXT NOT NULL UNIQUE,
  display_name TEXT NOT NULL DEFAULT 'Lais Leal',
  default_model_url TEXT NOT NULL DEFAULT '/models/lais-frontal.jpg',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Fotos de modelo personalizadas da usuária (além das fotos frontal e lateral padrão)
CREATE TABLE IF NOT EXISTS public.model_photos (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  label TEXT NOT NULL DEFAULT 'Minha Foto',
  image_path TEXT NOT NULL,
  is_default BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Peças do guarda-roupa escaneadas
CREATE TABLE IF NOT EXISTS public.wardrobe_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  brand TEXT DEFAULT '',
  category TEXT NOT NULL CHECK (
    category IN ('top', 'bottom', 'dress', 'shoes', 'outerwear', 'bag', 'accessory')
  ),
  color TEXT DEFAULT '',
  measurements TEXT NOT NULL DEFAULT '',
  occasions TEXT[] NOT NULL DEFAULT '{}',
  original_image_path TEXT NOT NULL,
  cutout_image_path TEXT,
  is_prettified BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Migração idempotente caso a tabela wardrobe_items já exista sem a coluna measurements
ALTER TABLE public.wardrobe_items
  ADD COLUMN IF NOT EXISTS measurements TEXT NOT NULL DEFAULT '';

-- Detalhes extras da peça: medidas individuais + link/texto vinculado
CREATE TABLE IF NOT EXISTS public.wardrobe_item_details (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  wardrobe_item_id UUID NOT NULL UNIQUE REFERENCES public.wardrobe_items(id) ON DELETE CASCADE,
  size TEXT NOT NULL DEFAULT '',
  bust TEXT NOT NULL DEFAULT '',
  waist TEXT NOT NULL DEFAULT '',
  hip TEXT NOT NULL DEFAULT '',
  length TEXT NOT NULL DEFAULT '',
  shoulder TEXT NOT NULL DEFAULT '',
  reference_link TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Looks montados e salvos com nome
CREATE TABLE IF NOT EXISTS public.looks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  occasion TEXT DEFAULT '',
  notes TEXT DEFAULT '',
  model_image_path TEXT NOT NULL DEFAULT '/models/lais-leal.jpg',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Camadas / peças posicionadas na colagem de cada look
CREATE TABLE IF NOT EXISTS public.look_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  look_id UUID NOT NULL REFERENCES public.looks(id) ON DELETE CASCADE,
  wardrobe_item_id UUID NOT NULL REFERENCES public.wardrobe_items(id) ON DELETE CASCADE,
  pos_x DOUBLE PRECISION NOT NULL DEFAULT 50,
  pos_y DOUBLE PRECISION NOT NULL DEFAULT 50,
  scale DOUBLE PRECISION NOT NULL DEFAULT 1,
  rotation DOUBLE PRECISION NOT NULL DEFAULT 0,
  z_index INTEGER NOT NULL DEFAULT 1,
  use_cutout BOOLEAN NOT NULL DEFAULT TRUE
);

-- Histórico do chat Personal Stylist IA
CREATE TABLE IF NOT EXISTS public.stylist_messages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  role TEXT NOT NULL CHECK (role IN ('user', 'assistant')),
  content TEXT NOT NULL,
  suggested_item_ids UUID[] NOT NULL DEFAULT '{}',
  occasion TEXT DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Índices para performance
CREATE INDEX IF NOT EXISTS idx_model_photos_user_id ON public.model_photos(user_id);
CREATE INDEX IF NOT EXISTS idx_wardrobe_items_user_id ON public.wardrobe_items(user_id);
CREATE INDEX IF NOT EXISTS idx_wardrobe_item_details_user_id ON public.wardrobe_item_details(user_id);
CREATE INDEX IF NOT EXISTS idx_wardrobe_item_details_item_id ON public.wardrobe_item_details(wardrobe_item_id);
CREATE INDEX IF NOT EXISTS idx_looks_user_id ON public.looks(user_id);
CREATE INDEX IF NOT EXISTS idx_look_items_look_id ON public.look_items(look_id);
CREATE INDEX IF NOT EXISTS idx_look_items_user_id ON public.look_items(user_id);
CREATE INDEX IF NOT EXISTS idx_stylist_messages_user_id ON public.stylist_messages(user_id);

-- ============================================================================
-- 2. ROW-LEVEL SECURITY (RLS) OBRIGATÓRIO EM TODAS AS TABELAS
-- ============================================================================

ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.model_photos ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.wardrobe_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.wardrobe_item_details ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.looks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.look_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.stylist_messages ENABLE ROW LEVEL SECURITY;

-- Policies: profiles
DROP POLICY IF EXISTS "Users can view own profile" ON public.profiles;
CREATE POLICY "Users can view own profile"
ON public.profiles FOR SELECT TO authenticated
USING (auth.uid() = id);

DROP POLICY IF EXISTS "Users can insert own profile" ON public.profiles;
CREATE POLICY "Users can insert own profile"
ON public.profiles FOR INSERT TO authenticated
WITH CHECK (auth.uid() = id);

DROP POLICY IF EXISTS "Users can update own profile" ON public.profiles;
CREATE POLICY "Users can update own profile"
ON public.profiles FOR UPDATE TO authenticated
USING (auth.uid() = id)
WITH CHECK (auth.uid() = id);

DROP POLICY IF EXISTS "Users can delete own profile" ON public.profiles;
CREATE POLICY "Users can delete own profile"
ON public.profiles FOR DELETE TO authenticated
USING (auth.uid() = id);

-- Policies: model_photos
DROP POLICY IF EXISTS "Users can view own model photos" ON public.model_photos;
CREATE POLICY "Users can view own model photos"
ON public.model_photos FOR SELECT TO authenticated
USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can insert own model photos" ON public.model_photos;
CREATE POLICY "Users can insert own model photos"
ON public.model_photos FOR INSERT TO authenticated
WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can update own model photos" ON public.model_photos;
CREATE POLICY "Users can update own model photos"
ON public.model_photos FOR UPDATE TO authenticated
USING (auth.uid() = user_id)
WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can delete own model photos" ON public.model_photos;
CREATE POLICY "Users can delete own model photos"
ON public.model_photos FOR DELETE TO authenticated
USING (auth.uid() = user_id);

-- Policies: wardrobe_items
DROP POLICY IF EXISTS "Users can view own wardrobe items" ON public.wardrobe_items;
CREATE POLICY "Users can view own wardrobe items"
ON public.wardrobe_items FOR SELECT TO authenticated
USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can insert own wardrobe items" ON public.wardrobe_items;
CREATE POLICY "Users can insert own wardrobe items"
ON public.wardrobe_items FOR INSERT TO authenticated
WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can update own wardrobe items" ON public.wardrobe_items;
CREATE POLICY "Users can update own wardrobe items"
ON public.wardrobe_items FOR UPDATE TO authenticated
USING (auth.uid() = user_id)
WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can delete own wardrobe items" ON public.wardrobe_items;
CREATE POLICY "Users can delete own wardrobe items"
ON public.wardrobe_items FOR DELETE TO authenticated
USING (auth.uid() = user_id);

-- Policies: wardrobe_item_details
DROP POLICY IF EXISTS "Users can view own wardrobe item details" ON public.wardrobe_item_details;
CREATE POLICY "Users can view own wardrobe item details"
ON public.wardrobe_item_details FOR SELECT TO authenticated
USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can insert own wardrobe item details" ON public.wardrobe_item_details;
CREATE POLICY "Users can insert own wardrobe item details"
ON public.wardrobe_item_details FOR INSERT TO authenticated
WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can update own wardrobe item details" ON public.wardrobe_item_details;
CREATE POLICY "Users can update own wardrobe item details"
ON public.wardrobe_item_details FOR UPDATE TO authenticated
USING (auth.uid() = user_id)
WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can delete own wardrobe item details" ON public.wardrobe_item_details;
CREATE POLICY "Users can delete own wardrobe item details"
ON public.wardrobe_item_details FOR DELETE TO authenticated
USING (auth.uid() = user_id);

-- Policies: looks
DROP POLICY IF EXISTS "Users can view own looks" ON public.looks;
CREATE POLICY "Users can view own looks"
ON public.looks FOR SELECT TO authenticated
USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can insert own looks" ON public.looks;
CREATE POLICY "Users can insert own looks"
ON public.looks FOR INSERT TO authenticated
WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can update own looks" ON public.looks;
CREATE POLICY "Users can update own looks"
ON public.looks FOR UPDATE TO authenticated
USING (auth.uid() = user_id)
WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can delete own looks" ON public.looks;
CREATE POLICY "Users can delete own looks"
ON public.looks FOR DELETE TO authenticated
USING (auth.uid() = user_id);

-- Policies: look_items (valida user_id e propriedade do look)
DROP POLICY IF EXISTS "Users can view own look items" ON public.look_items;
CREATE POLICY "Users can view own look items"
ON public.look_items FOR SELECT TO authenticated
USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can insert own look items" ON public.look_items;
CREATE POLICY "Users can insert own look items"
ON public.look_items FOR INSERT TO authenticated
WITH CHECK (
  auth.uid() = user_id
  AND EXISTS (
    SELECT 1 FROM public.looks l
    WHERE l.id = look_id AND l.user_id = auth.uid()
  )
);

DROP POLICY IF EXISTS "Users can update own look items" ON public.look_items;
CREATE POLICY "Users can update own look items"
ON public.look_items FOR UPDATE TO authenticated
USING (auth.uid() = user_id)
WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can delete own look items" ON public.look_items;
CREATE POLICY "Users can delete own look items"
ON public.look_items FOR DELETE TO authenticated
USING (auth.uid() = user_id);

-- Policies: stylist_messages
DROP POLICY IF EXISTS "Users can view own stylist messages" ON public.stylist_messages;
CREATE POLICY "Users can view own stylist messages"
ON public.stylist_messages FOR SELECT TO authenticated
USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can insert own stylist messages" ON public.stylist_messages;
CREATE POLICY "Users can insert own stylist messages"
ON public.stylist_messages FOR INSERT TO authenticated
WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can update own stylist messages" ON public.stylist_messages;
CREATE POLICY "Users can update own stylist messages"
ON public.stylist_messages FOR UPDATE TO authenticated
USING (auth.uid() = user_id)
WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can delete own stylist messages" ON public.stylist_messages;
CREATE POLICY "Users can delete own stylist messages"
ON public.stylist_messages FOR DELETE TO authenticated
USING (auth.uid() = user_id);

-- ============================================================================
-- 3. STORAGE BUCKETS PRIVADOS + RLS POR PASTA DO USUÁRIO (auth.uid())
-- ============================================================================

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES
  ('wardrobe-images', 'wardrobe-images', FALSE, 10485760, ARRAY['image/png', 'image/jpeg', 'image/jpg', 'image/webp', 'image/heic', 'image/heif']),
  ('model-photos', 'model-photos', FALSE, 10485760, ARRAY['image/png', 'image/jpeg', 'image/jpg', 'image/webp', 'image/heic', 'image/heif'])
ON CONFLICT (id) DO UPDATE SET
  public = EXCLUDED.public,
  file_size_limit = EXCLUDED.file_size_limit,
  allowed_mime_types = EXCLUDED.allowed_mime_types;

DROP POLICY IF EXISTS "Users can read own wardrobe images" ON storage.objects;
CREATE POLICY "Users can read own wardrobe images"
ON storage.objects FOR SELECT TO authenticated
USING (
  bucket_id IN ('wardrobe-images', 'model-photos')
  AND auth.uid()::text = (storage.foldername(name))[1]
);

DROP POLICY IF EXISTS "Users can upload own wardrobe images" ON storage.objects;
CREATE POLICY "Users can upload own wardrobe images"
ON storage.objects FOR INSERT TO authenticated
WITH CHECK (
  bucket_id IN ('wardrobe-images', 'model-photos')
  AND auth.uid()::text = (storage.foldername(name))[1]
);

DROP POLICY IF EXISTS "Users can update own wardrobe images" ON storage.objects;
CREATE POLICY "Users can update own wardrobe images"
ON storage.objects FOR UPDATE TO authenticated
USING (
  bucket_id IN ('wardrobe-images', 'model-photos')
  AND auth.uid()::text = (storage.foldername(name))[1]
)
WITH CHECK (
  bucket_id IN ('wardrobe-images', 'model-photos')
  AND auth.uid()::text = (storage.foldername(name))[1]
);

DROP POLICY IF EXISTS "Users can delete own wardrobe images" ON storage.objects;
CREATE POLICY "Users can delete own wardrobe images"
ON storage.objects FOR DELETE TO authenticated
USING (
  bucket_id IN ('wardrobe-images', 'model-photos')
  AND auth.uid()::text = (storage.foldername(name))[1]
);

-- ============================================================================
-- 4. TRIGGER AUTOMÁTICO DE PERFIL PARA NOVOS USUÁRIOS
-- ============================================================================

CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  derived_username TEXT;
BEGIN
  derived_username := COALESCE(
    NEW.raw_user_meta_data->>'username',
    split_part(NEW.email, '@', 1)
  );

  INSERT INTO public.profiles (id, username, display_name, default_model_url)
  VALUES (
    NEW.id,
    LOWER(derived_username),
    COALESCE(NEW.raw_user_meta_data->>'display_name', INITCAP(derived_username)),
    '/models/lais-frontal.jpg'
  )
  ON CONFLICT (id) DO NOTHING;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- ============================================================================
-- 5. SEED DO USUÁRIO PADRÃO: laisleal / senha: luna
-- ============================================================================

DO $$
DECLARE
  target_user_id UUID;
  synthetic_email CONSTANT TEXT := 'laisleal@atelier.laisleal.app';
BEGIN
  SELECT id INTO target_user_id
  FROM auth.users
  WHERE email = synthetic_email
  LIMIT 1;

  IF target_user_id IS NULL THEN
    target_user_id := gen_random_uuid();

    INSERT INTO auth.users (
      instance_id,
      id,
      aud,
      role,
      email,
      encrypted_password,
      email_confirmed_at,
      confirmation_token,
      recovery_token,
      email_change_token_new,
      email_change,
      raw_app_meta_data,
      raw_user_meta_data,
      created_at,
      updated_at
    )
    VALUES (
      '00000000-0000-0000-0000-000000000000',
      target_user_id,
      'authenticated',
      'authenticated',
      synthetic_email,
      crypt('luna', gen_salt('bf')),
      NOW(),
      '',
      '',
      '',
      '',
      '{"provider":"email","providers":["email"]}'::jsonb,
      '{"username":"laisleal","display_name":"Lais Leal"}'::jsonb,
      NOW(),
      NOW()
    );

    INSERT INTO auth.identities (
      id,
      user_id,
      identity_data,
      provider,
      provider_id,
      last_sign_in_at,
      created_at,
      updated_at
    )
    VALUES (
      gen_random_uuid(),
      target_user_id,
      jsonb_build_object('sub', target_user_id::text, 'email', synthetic_email),
      'email',
      target_user_id::text,
      NOW(),
      NOW(),
      NOW()
    );
  END IF;

  INSERT INTO public.profiles (id, username, display_name, default_model_url)
  VALUES (target_user_id, 'laisleal', 'Lais Leal', '/models/lais-frontal.jpg')
  ON CONFLICT (id) DO NOTHING;
END $$;
