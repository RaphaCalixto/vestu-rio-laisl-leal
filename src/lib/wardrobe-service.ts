"use client";

import { createClient } from "@/lib/supabase/client";
import {
  EMPTY_MEASUREMENTS,
  type ClothingCategory,
  type CollageLayer,
  type GarmentMeasurements,
  type ModelPhotoOption,
  type SavedLook,
  type StylistMessage,
  type UserProfile,
  type WardrobeItem,
} from "@/types/wardrobe";

function sanitizeMeasurements(
  input?: Partial<GarmentMeasurements> | null
): GarmentMeasurements {
  return {
    size: (input?.size || "").trim(),
    bust: (input?.bust || "").trim(),
    waist: (input?.waist || "").trim(),
    hip: (input?.hip || "").trim(),
    length: (input?.length || "").trim(),
    shoulder: (input?.shoulder || "").trim(),
  };
}

function hasAnyDetail(
  measurements: GarmentMeasurements,
  referenceLink: string
): boolean {
  return Boolean(
    referenceLink.trim() ||
      measurements.size ||
      measurements.bust ||
      measurements.waist ||
      measurements.hip ||
      measurements.length ||
      measurements.shoulder
  );
}

const WARDROBE_BUCKET = "wardrobe-images";
const MODEL_BUCKET = "model-photos";

/**
 * Garante que existe uma sessão autenticada válida antes de gravar no Storage/DB.
 * Evita falhas de RLS ("new row violates row-level security policy") quando o token expirou.
 */
async function ensureVerifiedUserId(): Promise<string> {
  const supabase = createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (user?.id) return user.id;

  const { data: refreshed } = await supabase.auth.refreshSession();
  if (refreshed.session?.user?.id) {
    return refreshed.session.user.id;
  }

  throw new Error(
    "Sua sessão expirou. Toque no ícone de sair no topo e entre novamente com seu usuário e senha."
  );
}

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

  let resolvedModel = data.default_model_url || "/models/lais-frontal.jpg";
  if (!resolvedModel.startsWith("/") && !resolvedModel.startsWith("http")) {
    const signed = await resolveBucketPaths(MODEL_BUCKET, [resolvedModel]);
    resolvedModel = signed.get(resolvedModel) || "/models/lais-frontal.jpg";
  }

  return {
    ...data,
    resolved_model_url: resolvedModel,
  };
}

export async function fetchCustomModelPhotos(
  userId: string
): Promise<ModelPhotoOption[]> {
  const supabase = createClient();
  const { data, error } = await supabase
    .from("model_photos")
    .select("*")
    .eq("user_id", userId)
    .order("created_at", { ascending: false });

  if (error || !data || data.length === 0) return [];

  const paths = data.map((row) => row.image_path).filter(Boolean) as string[];
  const signedMap = await resolveBucketPaths(MODEL_BUCKET, paths);

  return data.map((row) => ({
    id: row.id,
    label: row.label || "Minha Foto",
    image_path: row.image_path,
    resolved_url: signedMap.get(row.image_path) || row.image_path,
    is_builtin: false,
  }));
}

export async function addCustomModelPhoto(
  blob: Blob,
  label = "Minha Foto"
): Promise<ModelPhotoOption> {
  const supabase = createClient();
  const verifiedUserId = await ensureVerifiedUserId();
  const path = `${verifiedUserId}/model-${crypto.randomUUID()}.jpg`;

  const { error: uploadErr } = await supabase.storage
    .from(MODEL_BUCKET)
    .upload(path, blob, { contentType: "image/jpeg", upsert: false });

  if (uploadErr) {
    throw new Error(`Erro ao enviar foto da modelo: ${uploadErr.message}`);
  }

  const { data: inserted, error: dbErr } = await supabase
    .from("model_photos")
    .insert({
      user_id: verifiedUserId,
      label,
      image_path: path,
      is_default: false,
    })
    .select("*")
    .single();

  if (dbErr) {
    // Fallback se a tabela model_photos ainda não foi criada no SQL Editor
    await supabase
      .from("profiles")
      .update({ default_model_url: path, updated_at: new Date().toISOString() })
      .eq("id", verifiedUserId);

    const signed = await resolveBucketPaths(MODEL_BUCKET, [path]);
    return {
      id: `temp-${Date.now()}`,
      label,
      image_path: path,
      resolved_url: signed.get(path) || URL.createObjectURL(blob),
      is_builtin: false,
    };
  }

  const signed = await resolveBucketPaths(MODEL_BUCKET, [path]);
  return {
    id: inserted.id,
    label: inserted.label || label,
    image_path: inserted.image_path,
    resolved_url: signed.get(path) || URL.createObjectURL(blob),
    is_builtin: false,
  };
}

export async function deleteCustomModelPhoto(
  photo: ModelPhotoOption
): Promise<void> {
  if (photo.is_builtin) return;
  const supabase = createClient();
  const verifiedUserId = await ensureVerifiedUserId();

  if (
    photo.image_path &&
    !photo.image_path.startsWith("/") &&
    !photo.image_path.startsWith("http")
  ) {
    await supabase.storage.from(MODEL_BUCKET).remove([photo.image_path]);
  }

  await supabase
    .from("model_photos")
    .delete()
    .eq("id", photo.id)
    .eq("user_id", verifiedUserId);
}

export async function fetchWardrobeItems(userId: string): Promise<WardrobeItem[]> {
  const supabase = createClient();
  const [{ data, error }, { data: detailsData }] = await Promise.all([
    supabase
      .from("wardrobe_items")
      .select("*")
      .eq("user_id", userId)
      .order("created_at", { ascending: false }),
    supabase
      .from("wardrobe_item_details")
      .select("*")
      .eq("user_id", userId),
  ]);

  if (error || !data) return [];

  const detailsMap = new Map<
    string,
    { measurements_data: GarmentMeasurements; reference_link: string }
  >();
  if (detailsData) {
    for (const row of detailsData) {
      detailsMap.set(row.wardrobe_item_id, {
        measurements_data: sanitizeMeasurements({
          size: row.size,
          bust: row.bust,
          waist: row.waist,
          hip: row.hip,
          length: row.length,
          shoulder: row.shoulder,
        }),
        reference_link: (row.reference_link || "").trim(),
      });
    }
  }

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
    const detail = detailsMap.get(item.id);

    return {
      ...item,
      measurements: item.measurements || "",
      measurements_data: detail?.measurements_data || { ...EMPTY_MEASUREMENTS },
      reference_link: detail?.reference_link || "",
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
  measurements_data: GarmentMeasurements;
  reference_link: string;
  occasions: string[];
  originalBlob: Blob;
  cutoutBlob?: Blob | null;
}): Promise<WardrobeItem> {
  const supabase = createClient();
  const verifiedUserId = await ensureVerifiedUserId();
  const baseId = crypto.randomUUID();
  const origPath = `${verifiedUserId}/${baseId}-orig.jpg`;

  const rawMime = (params.originalBlob.type || "").toLowerCase();
  const origType =
    rawMime === "image/jpg"
      ? "image/jpeg"
      : rawMime.startsWith("image/")
      ? rawMime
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
    cutoutPath = `${verifiedUserId}/${baseId}-cutout.png`;
    const { error: cutErr } = await supabase.storage
      .from(WARDROBE_BUCKET)
      .upload(cutoutPath, params.cutoutBlob, {
        contentType: "image/png",
        upsert: false,
      });
    if (cutErr) {
      throw new Error(`Erro ao enviar recorte: ${cutErr.message}`);
    }
  }

  const cleanMeasurements = sanitizeMeasurements(params.measurements_data);
  const cleanLink = params.reference_link.trim();

  const { data, error } = await supabase
    .from("wardrobe_items")
    .insert({
      user_id: verifiedUserId,
      name: params.name.trim(),
      brand: params.brand.trim(),
      category: params.category,
      occasions: params.occasions,
      original_image_path: origPath,
      cutout_image_path: cutoutPath,
      is_prettified: Boolean(cutoutPath),
    })
    .select("*")
    .single();

  if (error || !data) {
    throw new Error(error?.message || "Erro ao salvar peça no banco.");
  }

  if (hasAnyDetail(cleanMeasurements, cleanLink)) {
    const { error: detailErr } = await supabase
      .from("wardrobe_item_details")
      .upsert(
        {
          user_id: verifiedUserId,
          wardrobe_item_id: data.id,
          size: cleanMeasurements.size,
          bust: cleanMeasurements.bust,
          waist: cleanMeasurements.waist,
          hip: cleanMeasurements.hip,
          length: cleanMeasurements.length,
          shoulder: cleanMeasurements.shoulder,
          reference_link: cleanLink,
          updated_at: new Date().toISOString(),
        },
        { onConflict: "wardrobe_item_id" }
      );
    if (detailErr) {
      throw new Error(
        `Peça salva, mas erro ao salvar medidas/link (rode o SQL da tabela wardrobe_item_details no Supabase): ${detailErr.message}`
      );
    }
  }

  const { data: signedOrig } = await supabase.storage
    .from(WARDROBE_BUCKET)
    .createSignedUrl(origPath, 3600);

  let cutoutUrl: string | null = null;
  if (cutoutPath) {
    const { data: signedCut } = await supabase.storage
      .from(WARDROBE_BUCKET)
      .createSignedUrl(cutoutPath, 3600);
    cutoutUrl = signedCut?.signedUrl || null;
  }

  const originalUrl =
    signedOrig?.signedUrl || URL.createObjectURL(params.originalBlob);

  return {
    ...data,
    measurements: data.measurements || "",
    measurements_data: cleanMeasurements,
    reference_link: cleanLink,
    original_url: originalUrl,
    cutout_url: cutoutUrl,
    display_url: cutoutUrl || originalUrl,
  };
}

export async function saveItemCutout(
  _userId: string,
  itemId: string,
  cutoutBlob: Blob
): Promise<{ cutoutPath: string; cutoutUrl: string }> {
  const supabase = createClient();
  const verifiedUserId = await ensureVerifiedUserId();
  const cutoutPath = `${verifiedUserId}/${itemId}-${Date.now()}-cutout.png`;

  const { error: upErr } = await supabase.storage
    .from(WARDROBE_BUCKET)
    .upload(cutoutPath, cutoutBlob, {
      contentType: "image/png",
      upsert: true,
    });
  if (upErr) {
    throw new Error(`Erro ao salvar imagem sem fundo: ${upErr.message}`);
  }

  const { error: dbErr } = await supabase
    .from("wardrobe_items")
    .update({
      cutout_image_path: cutoutPath,
      is_prettified: true,
    })
    .eq("id", itemId)
    .eq("user_id", verifiedUserId);

  if (dbErr) throw new Error(dbErr.message);

  const { data: signedCut } = await supabase.storage
    .from(WARDROBE_BUCKET)
    .createSignedUrl(cutoutPath, 3600);

  return {
    cutoutPath,
    cutoutUrl: signedCut?.signedUrl || URL.createObjectURL(cutoutBlob),
  };
}

export async function updateWardrobeItemMeta(
  _userId: string,
  itemId: string,
  patch: Partial<
    Pick<
      WardrobeItem,
      | "name"
      | "brand"
      | "category"
      | "occasions"
      | "measurements_data"
      | "reference_link"
    >
  >
): Promise<void> {
  const supabase = createClient();
  const verifiedUserId = await ensureVerifiedUserId();

  const basePatch: Record<string, unknown> = {};
  if (patch.name !== undefined) basePatch.name = patch.name;
  if (patch.brand !== undefined) basePatch.brand = patch.brand;
  if (patch.category !== undefined) basePatch.category = patch.category;
  if (patch.occasions !== undefined) basePatch.occasions = patch.occasions;

  if (Object.keys(basePatch).length > 0) {
    const { error } = await supabase
      .from("wardrobe_items")
      .update(basePatch)
      .eq("id", itemId)
      .eq("user_id", verifiedUserId);

    if (error) throw error;
  }

  if (
    patch.measurements_data !== undefined ||
    patch.reference_link !== undefined
  ) {
    const cleanMeasurements = sanitizeMeasurements(patch.measurements_data);
    const cleanLink = (patch.reference_link ?? "").trim();

    const { error: detailErr } = await supabase
      .from("wardrobe_item_details")
      .upsert(
        {
          user_id: verifiedUserId,
          wardrobe_item_id: itemId,
          size: cleanMeasurements.size,
          bust: cleanMeasurements.bust,
          waist: cleanMeasurements.waist,
          hip: cleanMeasurements.hip,
          length: cleanMeasurements.length,
          shoulder: cleanMeasurements.shoulder,
          reference_link: cleanLink,
          updated_at: new Date().toISOString(),
        },
        { onConflict: "wardrobe_item_id" }
      );

    if (detailErr) throw detailErr;
  }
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
  const verifiedUserId = await ensureVerifiedUserId();

  let storedModelPath = params.modelImagePath || "/models/lais-leal.jpg";

  if (params.tryOnDataUrl && params.tryOnDataUrl.startsWith("data:image/")) {
    const res = await fetch(params.tryOnDataUrl);
    const tryOnBlob = await res.blob();
    const ext = tryOnBlob.type === "image/png" ? "png" : "jpg";
    const uploadPath = `${verifiedUserId}/tryon-${crypto.randomUUID()}.${ext}`;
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
      user_id: verifiedUserId,
      name: params.name.trim(),
      occasion: params.occasion.trim(),
      notes: params.notes?.trim() || "",
      model_image_path: storedModelPath,
    })
    .select("*")
    .single();

  if (lookErr || !lookData) throw lookErr || new Error("Erro ao salvar look.");

  const rows = params.layers.map((layer) => ({
    user_id: verifiedUserId,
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

export async function updateSavedLookName(
  _userId: string,
  lookId: string,
  name: string
): Promise<void> {
  const trimmed = name.trim();
  if (!trimmed) return;
  const supabase = createClient();
  const verifiedUserId = await ensureVerifiedUserId();
  const { error } = await supabase
    .from("looks")
    .update({ name: trimmed })
    .eq("id", lookId)
    .eq("user_id", verifiedUserId);

  if (error) throw error;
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
