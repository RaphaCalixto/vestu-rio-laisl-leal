"use client";

function loadHtmlImage(blob: Blob): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(blob);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("Formato de imagem não decodificado nativamente."));
    };
    img.src = url;
  });
}

async function convertHeicLazy(blob: Blob): Promise<Blob> {
  const mod = await import("heic2any");
  const heic2any = mod.default;
  const converted = await heic2any({
    blob,
    toType: "image/jpeg",
    quality: 0.78,
  });
  return Array.isArray(converted) ? converted[0] : converted;
}

/**
 * Redimensiona rapidamente uma imagem (ex: fotos 12MP/50MP de celular) para ~100-250KB JPEG,
 * acelerando o upload no mobile sem travar a interface.
 */
export async function resizeImageToBlob(
  file: Blob,
  maxDimension = 1024,
  outputType: "image/jpeg" | "image/png" = "image/jpeg",
  quality = 0.82
): Promise<Blob> {
  let workingBlob: Blob = file;
  let drawSource: CanvasImageSource | null = null;
  let width = 0;
  let height = 0;
  let bitmapToClose: ImageBitmap | null = null;

  try {
    if (typeof createImageBitmap === "function") {
      const bitmap = await createImageBitmap(workingBlob);
      width = bitmap.width;
      height = bitmap.height;
      drawSource = bitmap;
      bitmapToClose = bitmap;
    }
  } catch {
    // Fallback abaixo
  }

  if (!drawSource) {
    try {
      const img = await loadHtmlImage(workingBlob);
      width = img.naturalWidth || img.width;
      height = img.naturalHeight || img.height;
      drawSource = img;
    } catch {
      // Somente recorre ao heic2any quando o navegador realmente não suporta o arquivo (ex: HEIC no Chrome)
      workingBlob = await convertHeicLazy(workingBlob);
      // Se já converteu para JPEG leve, retorna direto sem segunda passada pesada
      if (outputType === "image/jpeg" && workingBlob.size <= 1_400_000) {
        return workingBlob;
      }
      const img = await loadHtmlImage(workingBlob);
      width = img.naturalWidth || img.width;
      height = img.naturalHeight || img.height;
      drawSource = img;
    }
  }

  try {
    if (!width || !height || !drawSource) {
      return workingBlob;
    }

    const scale = Math.min(1, maxDimension / Math.max(width, height));
    const targetW = Math.max(1, Math.round(width * scale));
    const targetH = Math.max(1, Math.round(height * scale));

    const canvas = document.createElement("canvas");
    canvas.width = targetW;
    canvas.height = targetH;

    const ctx = canvas.getContext("2d");
    if (!ctx) return workingBlob;

    ctx.drawImage(drawSource, 0, 0, targetW, targetH);

    return await new Promise<Blob>((resolve) => {
      canvas.toBlob(
        (blob) => resolve(blob || workingBlob),
        outputType,
        quality
      );
    });
  } finally {
    bitmapToClose?.close();
  }
}

/**
 * Fluxo ultra-rápido para cadastrar foto no closet:
 * - Fotos JPG/PNG/WebP leves (< 900KB) vão direto sem re-encodar (0ms)
 * - Fotos grandes de celular são reduzidas para ~1024px JPEG (~150KB) para upload instantâneo
 */
export async function prepareFastImage(
  file: Blob,
  maxDimension = 1024
): Promise<{ blob: Blob; previewUrl: string }> {
  const mime = (file.type || "").toLowerCase();
  const isNativeWebImage =
    mime === "image/jpeg" ||
    mime === "image/jpg" ||
    mime === "image/png" ||
    mime === "image/webp";

  if (isNativeWebImage && file.size > 0 && file.size <= 900_000) {
    return {
      blob: file,
      previewUrl: URL.createObjectURL(file),
    };
  }

  const blob = await resizeImageToBlob(file, maxDimension, "image/jpeg", 0.82);
  return {
    blob,
    previewUrl: URL.createObjectURL(blob),
  };
}

/**
 * Remoção de fundo consistente e gratuita (usada após cadastrar a peça, no card do closet):
 * 1. Usa /api/remove-bg (BRIA RMBG / BiRefNet em GPU no Hugging Face)
 * 2. Fallback local via @huggingface/transformers (briaai/RMBG-1.4) se offline
 */
export async function removeBackgroundClean(
  source: Blob | string,
  onProgress?: (percent: number) => void
): Promise<Blob> {
  let inputBlob: Blob;

  if (typeof source === "string") {
    const res = await fetch(source);
    if (!res.ok) {
      throw new Error("Não foi possível carregar a imagem para recortar.");
    }
    inputBlob = await res.blob();
  } else {
    inputBlob = source;
  }

  if (onProgress) onProgress(15);
  const prepared = await resizeImageToBlob(inputBlob, 1024, "image/png", 0.92);
  if (onProgress) onProgress(30);

  // 1. Endpoint servidor BRIA RMBG / BiRefNet
  try {
    const form = new FormData();
    form.append("image", prepared, "garment.png");

    const res = await fetch("/api/remove-bg", {
      method: "POST",
      body: form,
    });

    if (res.ok) {
      const pngBlob = await res.blob();
      if (pngBlob.size > 0) {
        if (onProgress) onProgress(100);
        return pngBlob;
      }
    }
  } catch {
    // Fallback local abaixo
  }

  // 2. Fallback no navegador via @huggingface/transformers (briaai/RMBG-1.4)
  if (onProgress) onProgress(45);
  const { pipeline, env } = await import("@huggingface/transformers");
  env.allowLocalModels = false;

  const segmenter = await pipeline("background-removal", "briaai/RMBG-1.4");
  if (onProgress) onProgress(75);

  const url = URL.createObjectURL(prepared);
  try {
    const output = await segmenter(url);
    const pngBlob = (await output.toBlob("image/png")) as Blob;
    if (onProgress) onProgress(100);
    return pngBlob;
  } finally {
    URL.revokeObjectURL(url);
  }
}
