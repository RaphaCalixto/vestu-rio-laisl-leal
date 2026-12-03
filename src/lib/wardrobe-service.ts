"use client";

import { createClient } from "@/lib/supabase/client";
import type {
  ClothingCategory,
  CollageLayer,
  SavedLook,
  StylistMessage,
  UserProfile,
  WardrobeItem,
} from "@/types/wardrobe";

const WARDROBE_BUCKET = "wardrobe-images";
const MODEL_BUCKET = "model-photos";

async function resolveBucketPaths(
  bucket: string,
  paths: string[]
): Promise<Map<string, string>> {
  const map = new Map<string, string>();
  const storagePaths = Array.from(
    new Set(paths.filter((p) => p && !p.startsWith("/") && !p.startsWith("http")))
  );
  if (storagePaths.length === 0) return map;

  const supabase = createClient();
  const { data } = await supabase.storage
    .from(bucket)
    .createSignedUrls(storagePaths, 3600);

  if (data) {
    for (const entry of data) {
      if (entry.path && entry.signedUrl) {
        map.set(entry.path, entry.signedUrl);
      }
    }
  }
  return map;
}

export async function fetchUserProfile(userId: string): Promise<UserProfile | null> {
  const supabase = createClient();
  const { data, error } = await supabase
    .from("profiles")
    .select("*")
    .eq("id", userId)
    .single();

  if (error || !data) return null;

  let resolvedModel = data.default_model_url || "/models/lais-leal.jpg";
  if (!resolvedModel.startsWith("/") && !resolvedModel.startsWith("http")) {
    const signed = await resolveBucketPaths(MODEL_BUCKET, [resolvedModel]);
    resolvedModel = signed.get(resolvedModel) || "/models/lais-leal.jpg";
  }

  return {
    ...data,
    resolved_model_url: resolvedModel,
  };
}

export async function uploadModelPhoto(
  userId: string,
  blob: Blob
): Promise<{ path: string; signedUrl: string }> {
  const supabase = createClient();
  const path = `${userId}/model-${crypto.randomUUID()}.jpg`;

  const { error: uploadErr } = await supabase.storage
    .from(MODEL_BUCKET)
    .upload(path, blob, { contentType: "image/jpeg", upsert: true });

  if (uploadErr) throw uploadErr;

  const { error: profileErr } = await supabase
    .from("profiles")
    .update({ default_model_url: path, updated_at: new Date().toISOString() })
    .eq("id", userId);

  if (profileErr) throw profileErr;

  const signed = await resolveBucketPaths(MODEL_BUCKET, [path]);
  return {
    path,
    signedUrl: signed.get(path) || "/models/lais-leal.jpg",
  };
}

export async function resetDefaultModelPhoto(userId: string): Promise<void> {
  const supabase = createClient();
  const { error } = await supabase
    .from("profiles")
    .update({
      default_model_url: "/models/lais-leal.jpg",
      updated_at: new Date().toISOString(),
    })
    .eq("id", userId);

  if (error) throw error;
}

export async function fetchWardrobeItems(userId: string): Promise<WardrobeItem[]> {
  const supabase = createClient();
  const { data, error } = await supabase
    .from("wardrobe_items")
    .select("*")
    .eq("user_id", userId)
    .order("created_at", { ascending: false });

  if (error || !data) return [];

  const allPaths = data.flatMap((item) =>
    [item.original_image_path, item.cutout_image_path].filter(Boolean) as string[]
  );
  const signedMap = await resolveBucketPaths(WARDROBE_BUCKET, allPaths);

  return data.map((item) => {
    const originalUrl =
      signedMap.get(item.original_image_path) || item.original_image_path;
    const cutoutUrl = item.cutout_image_path
      ? signedMap.get(item.cutout_image_path) || item.cutout_image_path
      : null;

    return {
      ...item,
      original_url: originalUrl,
      cutout_url: cutoutUrl,
      display_url: cutoutUrl || originalUrl,
    };
  });
}

export async function createWardrobeItem(params: {
  userId: string;
  name: string;
  brand: string;
  category: ClothingCategory;
  color: string;
  occasions: string[];
  originalBlob: Blob;
  cutoutBlob?: Blob | null;
}): Promise<WardrobeItem> {
  const supabase = createClient();
  const baseId = crypto.randomUUID();
  const origPath = `${params.userId}/${baseId}-orig.jpg`;

  const origType =
    params.originalBlob.type && params.originalBlob.type.startsWith("image/")
      ? params.originalBlob.type
      : "image/jpeg";

  const { error: origErr } = await supabase.storage
    .from(WARDROBE_BUCKET)
    .upload(origPath, params.originalBlob, {
      contentType: origType,
      upsert: false,
    });
  if (origErr) {
    throw new Error(
      `Erro ao enviar imagem para o Storage: ${origErr.message}`
    );
  }

  let cutoutPath: string | null = null;
  if (params.cutoutBlob) {
    cutoutPath = `${params.userId}/${baseId}-cutout.png`;
    const { error: cutErr } = await supabase.storage
      .from(WARDROBE_BUCKET)
      .upload(cutoutPath, params.cutoutBlob, {
        contentType: "image/png",
        upsert: false,
      });
    if (cutErr) throw cutErr;
  }

  const { data, error } = await supabase
    .from("wardrobe_items")
    .insert({
      user_id: params.userId,
      name: params.name.trim(),
      brand: params.brand.trim(),
      category: params.category,
      color: params.color.trim(),
      occasions: params.occasions,
      original_image_path: origPath,
      cutout_image_path: cutoutPath,
      is_prettified: Boolean(cutoutPath),
    })
    .select("*")
    .single();

  if (error || !data) throw error || new Error("Erro ao salvar peça.");

  const signed = await resolveBucketPaths(
    WARDROBE_BUCKET,
    [origPath, cutoutPath].filter(Boolean) as string[]
  );

  const originalUrl = signed.get(origPath) || origPath;
  const cutoutUrl = cutoutPath ? signed.get(cutoutPath) || cutoutPath : null;

  return {
    ...data,
    original_url: originalUrl,
    cutout_url: cutoutUrl,
    display_url: cutoutUrl || originalUrl,
  };
}

export async function saveItemCutout(
  userId: string,
  itemId: string,
  cutoutBlob: Blob
): Promise<{ cutoutPath: string; cutoutUrl: string }> {
  const supabase = createClient();
  const cutoutPath = `${userId}/${itemId}-${Date.now()}-cutout.png`;

  const { error: upErr } = await supabase.storage
    .from(WARDROBE_BUCKET)
    .upload(cutoutPath, cutoutBlob, {
      contentType: "image/png",
      upsert: true,
    });
  if (upErr) throw upErr;

  const { error: dbErr } = await supabase
    .from("wardrobe_items")
    .update({
      cutout_image_path: cutoutPath,
      is_prettified: true,
    })
    .eq("id", itemId)
    .eq("user_id", userId);

  if (dbErr) throw dbErr;

  const signed = await resolveBucketPaths(WARDROBE_BUCKET, [cutoutPath]);
  return {
    cutoutPath,
    cutoutUrl: signed.get(cutoutPath) || cutoutPath,
  };
}

export async function updateWardrobeItemMeta(
  userId: string,
  itemId: string,
  patch: Partial<Pick<WardrobeItem, "name" | "brand" | "category" | "color" | "occasions">>
): Promise<void> {
  const supabase = createClient();
  const { error } = await supabase
    .from("wardrobe_items")
    .update(patch)
    .eq("id", itemId)
    .eq("user_id", userId);

  if (error) throw error;
}

export async function deleteWardrobeItem(
  userId: string,
  item: WardrobeItem
): Promise<void> {
  const supabase = createClient();
  const toRemove = [item.original_image_path, item.cutout_image_path].filter(
    (p): p is string => Boolean(p && !p.startsWith("/") && !p.startsWith("http"))
  );

  if (toRemove.length > 0) {
    await supabase.storage.from(WARDROBE_BUCKET).remove(toRemove);
  }

  const { error } = await supabase
    .from("wardrobe_items")
    .delete()
    .eq("id", item.id)
    .eq("user_id", userId);

  if (error) throw error;
}

export async function fetchSavedLooks(userId: string): Promise<SavedLook[]> {
  const supabase = createClient();
  const { data, error } = await supabase
    .from("looks")
    .select("*, look_items(*)")
    .eq("user_id", userId)
    .order("created_at", { ascending: false });

  if (error || !data) return [];

  const modelPaths = data.map((l) => l.model_image_path).filter(Boolean);
  const signedModels = await resolveBucketPaths(MODEL_BUCKET, modelPaths);

  return data.map((look) => ({
    ...look,
    look_items: look.look_items || [],
    resolved_model_url:
      signedModels.get(look.model_image_path) ||
      look.model_image_path ||
      "/models/lais-leal.jpg",
  }));
}

export async function saveLookToDatabase(params: {
  userId: string;
  name: string;
  occasion: string;
  notes?: string;
  modelImagePath: string;
  tryOnDataUrl?: string | null;
  layers: CollageLayer[];
}): Promise<SavedLook> {
  const supabase = createClient();

  let storedModelPath = params.modelImagePath || "/models/lais-leal.jpg";

  if (params.tryOnDataUrl && params.tryOnDataUrl.startsWith("data:image/")) {
    const res = await fetch(params.tryOnDataUrl);
    const tryOnBlob = await res.blob();
    const ext = tryOnBlob.type === "image/png" ? "png" : "jpg";
    const uploadPath = `${params.userId}/tryon-${crypto.randomUUID()}.${ext}`;
    const { error: upErr } = await supabase.storage
      .from(MODEL_BUCKET)
      .upload(uploadPath, tryOnBlob, {
        contentType: tryOnBlob.type || "image/png",
        upsert: false,
      });
    if (!upErr) {
      storedModelPath = uploadPath;
    }
  }

  const { data: lookData, error: lookErr } = await supabase
    .from("looks")
    .insert({
      user_id: params.userId,
      name: params.name.trim(),
      occasion: params.occasion.trim(),
      notes: params.notes?.trim() || "",
      model_image_path: storedModelPath,
    })
    .select("*")
    .single();

  if (lookErr || !lookData) throw lookErr || new Error("Erro ao salvar look.");

  const rows = params.layers.map((layer) => ({
    user_id: params.userId,
    look_id: lookData.id,
    wardrobe_item_id: layer.wardrobe_item_id,
    pos_x: layer.pos_x,
    pos_y: layer.pos_y,
    scale: layer.scale,
    rotation: layer.rotation,
    z_index: layer.z_index,
    use_cutout: layer.use_cutout,
  }));

  let savedItems = [];
  if (rows.length > 0) {
    const { data: itemsData, error: itemsErr } = await supabase
      .from("look_items")
      .insert(rows)
      .select("*");
    if (itemsErr) throw itemsErr;
    savedItems = itemsData || [];
  }

  const signedModels = await resolveBucketPaths(MODEL_BUCKET, [
    lookData.model_image_path,
  ]);

  return {
    ...lookData,
    look_items: savedItems,
    resolved_model_url:
      signedModels.get(lookData.model_image_path) ||
      lookData.model_image_path ||
      "/models/lais-leal.jpg",
  };
}

export async function deleteSavedLook(userId: string, lookId: string): Promise<void> {
  const supabase = createClient();
  const { error } = await supabase
    .from("looks")
    .delete()
    .eq("id", lookId)
    .eq("user_id", userId);

  if (error) throw error;
}

export async function fetchStylistMessages(
  userId: string
): Promise<StylistMessage[]> {
  const supabase = createClient();
  const { data, error } = await supabase
    .from("stylist_messages")
    .select("*")
    .eq("user_id", userId)
    .order("created_at", { ascending: true })
    .limit(40);

  if (error || !data) return [];
  return data;
}

export async function insertStylistMessage(params: {
  userId: string;
  role: "user" | "assistant";
  content: string;
  suggested_item_ids?: string[];
  occasion?: string;
}): Promise<StylistMessage | null> {
  const supabase = createClient();
  const { data } = await supabase
    .from("stylist_messages")
    .insert({
      user_id: params.userId,
      role: params.role,
      content: params.content,
      suggested_item_ids: params.suggested_item_ids || [],
      occasion: params.occasion || "",
    })
    .select("*")
    .single();

  return data || null;
}
