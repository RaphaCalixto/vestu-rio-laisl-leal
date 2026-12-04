import fs from "fs/promises";
import path from "path";
import { NextResponse } from "next/server";
import { Client } from "@gradio/client";
import { createServerSupabase } from "@/lib/supabase/server";

export const maxDuration = 60;

interface TryOnGarmentInput {
  id: string;
  name: string;
  category: string;
  color?: string;
  imageUrl: string;
}

interface GalleryImageEntry {
  image?: { url?: string };
}

async function resolveImageToBlob(urlOrPath: string): Promise<Blob> {
  if (urlOrPath.startsWith("/")) {
    const cleanRel = urlOrPath.replace(/^\/+/, "");
    const absPath = path.join(process.cwd(), "public", cleanRel);
    const buffer = await fs.readFile(absPath);
    const ext = path.extname(absPath).toLowerCase();
    const mime =
      ext === ".png"
        ? "image/png"
        : ext === ".webp"
        ? "image/webp"
        : "image/jpeg";
    return new Blob([buffer], { type: mime });
  }

  const res = await fetch(urlOrPath);
  if (!res.ok) {
    throw new Error("Não foi possível carregar a imagem para o provador.");
  }
  return await res.blob();
}

async function blobToBase64(
  blob: Blob
): Promise<{ base64: string; mime: string }> {
  const buf = Buffer.from(await blob.arrayBuffer());
  return {
    base64: buf.toString("base64"),
    mime: blob.type || "image/jpeg",
  };
}

/**
 * Inspeciona visualmente a peça + categoria usando Gemini 3.5 Flash Lite (ou fallback local)
 * para descrever o tecido, corte e detalhes exatos no prompt de geração.
 */
async function describeGarment(
  garment: { meta: TryOnGarmentInput; blob: Blob },
  geminiKey?: string
): Promise<string> {
  const categoryFallback: Record<string, string> = {
    top: `waist-length ${garment.meta.color || ""} shirt/blouse/cropped top (${garment.meta.name}), ending at the waist, NOT a dress`,
    outerwear: `${garment.meta.color || ""} jacket/blazer (${garment.meta.name})`,
    bottom: `${garment.meta.color || ""} shorts/skirt/pants (${garment.meta.name})`,
    dress: `${garment.meta.color || ""} dress (${garment.meta.name})`,
    shoes: `${garment.meta.color || ""} shoes (${garment.meta.name})`,
    bag: `${garment.meta.color || ""} handbag/purse (${garment.meta.name})`,
    accessory: `${garment.meta.color || ""} fashion accessory (${garment.meta.name})`,
  };

  const fallback =
    categoryFallback[garment.meta.category] ||
    `${garment.meta.color || ""} ${garment.meta.name}`;

  if (!geminiKey) return fallback;

  try {
    const enc = await blobToBase64(garment.blob);
    const res = await fetch(
      "https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent",
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-goog-api-key": geminiKey,
        },
        body: JSON.stringify({
          contents: [
            {
              role: "user",
              parts: [
                {
                  text: `Describe this fashion item in ONE concise English phrase (max 18 words) for an AI fashion photo edit. Declared category: "${garment.meta.category}", name: "${garment.meta.name}". Include exact garment type, length/cut, color, print/details, and fabric. If category is "top", explicitly state it is a waist-length top/shirt (NOT a dress). If category is "bag", state it is a handbag accessory. Output only the description.`,
                },
                {
                  inlineData: {
                    mimeType: enc.mime,
                    data: enc.base64,
                  },
                },
              ],
            },
          ],
        }),
      }
    );

    if (!res.ok) return fallback;
    const json = await res.json();
    const text = json?.candidates?.[0]?.content?.parts?.[0]?.text?.trim();
    return text || fallback;
  } catch {
    return fallback;
  }
}

function buildFashionEditorialPrompt(
  garments: { meta: TryOnGarmentInput; visualDesc: string }[]
): string {
  const hasDress = garments.some((g) => g.meta.category === "dress");
  const hasTop = garments.some(
    (g) => g.meta.category === "top" || g.meta.category === "outerwear"
  );
  const hasBottom = garments.some((g) => g.meta.category === "bottom");
  const hasBag = garments.some((g) => g.meta.category === "bag");
  const hasShoes = garments.some((g) => g.meta.category === "shoes");

  const outfitRule = hasDress
    ? "The outfit centers on a DRESS. Completely remove her original red dress and dress her in this exact reference dress, preserving its exact color, neckline, straps/sleeves, fabric texture, and hemline."
    : hasTop && hasBottom
    ? "The outfit is a TWO-PIECE look (TOP + BOTTOM). Completely remove her original red dress. Fit the top ending naturally at the waist/hips (NEVER stretch a shirt/cropped top into a dress) and dress her lower body in the selected bottom starting cleanly at her waistline."
    : hasTop
    ? "CRITICAL: The user selected an UPPER-BODY TOP/SHIRT/CROPPED (NOT a dress). Completely remove her original red dress. Fit the shirt ending naturally at the waist/hips (NEVER elongate a shirt into a dress) and pair her lower body cleanly with fitted neutral shorts or denim."
    : hasBottom
    ? "The user selected a LOWER-BODY garment (shorts/skirt/pants). Completely replace her red dress from the waist down with this exact bottom, and pair her upper body with a clean fitted neutral white top."
    : "Keep her outfit clean and style her naturally with the selected fashion accessories.";

  const poseRule = [
    "NATURAL POSE & COHERENCE: You have FULL freedom to naturally adjust her arm positions, hand gestures, shoulders, and stance so the outfit looks 100% real and cohesive.",
    hasBag
      ? "BAG ACCESSORY: Treat the bag strictly as an accessory (NOT clothing on her torso!). Naturally bend one arm or hand so she holds the bag by its handles, rests it on her forearm, or carries it on her shoulder realistically."
      : "",
    hasShoes
      ? "SHOES: Show full-body framing so the selected shoes are worn naturally on her feet."
      : "FRAMING: Clean portrait fashion lookbook framing preserving her exact face, warm smile, long dark hair, skin tone, and soft background lighting.",
  ]
    .filter(Boolean)
    .join(" ");

  const itemsList = garments
    .map(
      (g, idx) =>
        `- Reference Image ${idx + 2} [CATEGORY: ${g.meta.category.toUpperCase()}]: ${g.visualDesc}`
    )
    .join("\n");

  return `Create a photorealistic Virtual Try-On fashion photo of the woman from Reference Image 1 (keep her face, smile, hair, and identity clearly recognizable as Lais Leal).
${outfitRule}
${poseRule}
Items to apply strictly according to their category and reference images:
${itemsList}
Photorealistic photography, natural fabric drape and shadows, crisp details, zero artifacts or leftover traces of the original red dress.`;
}

/**
 * Motor Principal: OpenAI GPT-Image (/v1/images/edits) com suporte nativo multi-imagem.
 */
async function runOpenAiImageTryOn(
  personBlob: Blob,
  garments: { meta: TryOnGarmentInput; blob: Blob; visualDesc: string }[],
  prompt: string,
  apiKey: string
): Promise<{
  imageDataUrl?: string;
  modelNotAllowed?: string;
  errorMessage?: string;
}> {
  const modelsToTry = ["gpt-image-2.6-flare", "gpt-image-2.6-sunburst"];
  let lastNotAllowed: string | undefined;
  let lastError: string | undefined;

  for (const model of modelsToTry) {
    try {
      const form = new FormData();
      form.append("model", model);
      form.append("image[]", personBlob, "model.jpg");
      garments.slice(0, 4).forEach((g, idx) => {
        const ext = g.blob.type === "image/png" ? "png" : "jpg";
        form.append("image[]", g.blob, `garment-${idx + 1}.${ext}`);
      });
      form.append("prompt", prompt);
      form.append("size", "1024x1536");
      form.append("quality", "medium");

      const res = await fetch("https://api.openai.com/v1/images/edits", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${apiKey}`,
        },
        body: form,
      });

      const json = (await res.json()) as {
        data?: { b64_json?: string; url?: string }[];
        error?: { message?: string; code?: string };
      };

      if (!res.ok) {
        const msg = json?.error?.message || `Erro OpenAI (${res.status})`;
        if (
          res.status === 403 ||
          msg.includes("does not have access to model")
        ) {
          lastNotAllowed = msg;
          continue;
        }
        lastError = msg;
        continue;
      }

      const first = json?.data?.[0];
      if (first?.b64_json) {
        return { imageDataUrl: `data:image/png;base64,${first.b64_json}` };
      }
      if (first?.url) {
        const imgRes = await fetch(first.url);
        if (imgRes.ok) {
          const enc = await blobToBase64(await imgRes.blob());
          return { imageDataUrl: `data:${enc.mime};base64,${enc.base64}` };
        }
      }
    } catch (err) {
      lastError = err instanceof Error ? err.message : "Erro de rede na OpenAI";
    }
  }

  return { modelNotAllowed: lastNotAllowed, errorMessage: lastError };
}

/**
 * Fallback 1 (caso configurado com billing): Gemini Image (Vertex AI Express / AI Studio).
 */
async function runGeminiImageTryOn(
  personBlob: Blob,
  garments: { meta: TryOnGarmentInput; blob: Blob; visualDesc: string }[],
  prompt: string,
  apiKey: string
): Promise<string | null> {
  const personEncoded = await blobToBase64(personBlob);
  const garmentParts = await Promise.all(
    garments.map(async (g) => {
      const enc = await blobToBase64(g.blob);
      return {
        inlineData: {
          mimeType: enc.mime,
          data: enc.base64,
        },
      };
    })
  );

  const payload = JSON.stringify({
    contents: [
      {
        role: "user",
        parts: [
          { text: prompt },
          {
            inlineData: {
              mimeType: personEncoded.mime,
              data: personEncoded.base64,
            },
          },
          ...garmentParts,
        ],
      },
    ],
    generationConfig: {
      responseModalities: ["IMAGE", "TEXT"],
    },
  });

  const endpoints: string[] = [];
  if (apiKey.startsWith("AQ.")) {
    endpoints.push(
      "https://aiplatform.googleapis.com/v1/publishers/google/models/gemini-3.1-flash-image:generateContent",
      "https://aiplatform.googleapis.com/v1/publishers/google/models/gemini-2.5-flash-image:generateContent"
    );
  }
  endpoints.push(
    "https://generativelanguage.googleapis.com/v1beta/models/gemini-3.1-flash-image:generateContent",
    "https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash-image:generateContent"
  );

  for (const url of endpoints) {
    try {
      const res = await fetch(url, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-goog-api-key": apiKey,
        },
        body: payload,
      });

      if (!res.ok) continue;
      const json = await res.json();
      const parts = json?.candidates?.[0]?.content?.parts || [];
      for (const part of parts) {
        if (part?.inlineData?.data) {
          const mime = part.inlineData.mimeType || "image/png";
          return `data:${mime};base64,${part.inlineData.data}`;
        }
      }
    } catch {
      // tenta próximo endpoint
    }
  }

  return null;
}

/**
 * Fallback 2 (se HF_TOKEN tiver cota ZeroGPU): Qwen-Image-Edit-2509 multi-imagem.
 */
async function runQwenMultiImageEdit(
  personBlob: Blob,
  garments: { meta: TryOnGarmentInput; blob: Blob; visualDesc: string }[],
  prompt: string,
  hfToken?: string
): Promise<string | null> {
  try {
    const app = await Client.connect(
      "Qwen/Qwen-Image-Edit-2509",
      hfToken ? { token: hfToken as `hf_${string}` } : undefined
    );
    const galleryInputs = [
      { image: personBlob, caption: "model" },
      ...garments.slice(0, 3).map((g) => ({
        image: g.blob,
        caption: g.meta.category,
      })),
    ];

    const res = await app.predict("/infer", {
      images: galleryInputs,
      prompt,
      seed: 42,
      randomize_seed: true,
      true_guidance_scale: 4,
      num_inference_steps: 28,
      height: 1024,
      width: 768,
      rewrite_prompt: true,
    });

    const gallery = (res.data as [GalleryImageEntry[]])?.[0];
    const outUrl = gallery?.[0]?.image?.url;
    if (!outUrl) return null;

    const imgRes = await fetch(outUrl);
    if (!imgRes.ok) return null;
    const enc = await blobToBase64(await imgRes.blob());
    return `data:${enc.mime};base64,${enc.base64}`;
  } catch {
    return null;
  }
}

export async function POST(req: Request) {
  try {
    const supabase = await createServerSupabase();
    const {
      data: { user },
      error: authErr,
    } = await supabase.auth.getUser();

    if (authErr || !user) {
      return NextResponse.json({ error: "Não autorizado." }, { status: 401 });
    }

    const body = (await req.json()) as {
      personImageUrl?: string;
      garments?: TryOnGarmentInput[];
    };

    const personUrl = body.personImageUrl || "/models/lais-frontal.jpg";
    const garments = body.garments || [];

    if (garments.length === 0) {
      return NextResponse.json(
        { error: "Selecione pelo menos uma peça para vestir na Lais." },
        { status: 400 }
      );
    }

    const openAiKey = process.env.OPENAI_API_KEY?.trim();
    const geminiKey = process.env.GEMINI_API_KEY?.trim();
    const hfToken = process.env.HF_TOKEN?.trim();

    const personBlob = await resolveImageToBlob(personUrl);
    const loadedGarments = await Promise.all(
      garments.slice(0, 4).map(async (g) => {
        const blob = await resolveImageToBlob(g.imageUrl);
        const visualDesc = await describeGarment({ meta: g, blob }, geminiKey);
        return { meta: g, blob, visualDesc };
      })
    );

    const editorialPrompt = buildFashionEditorialPrompt(loadedGarments);

    // 1. Principal: OpenAI GPT-Image (multi-imagem realista — sem OOTDiffusion distorcido!)
    let openAiBlockedMsg: string | undefined;
    if (openAiKey) {
      const openAiRes = await runOpenAiImageTryOn(
        personBlob,
        loadedGarments,
        editorialPrompt,
        openAiKey
      );
      if (openAiRes.imageDataUrl) {
        return NextResponse.json({
          imageDataUrl: openAiRes.imageDataUrl,
          provider: "openai",
        });
      }
      if (openAiRes.modelNotAllowed) {
        openAiBlockedMsg =
          "Sua chave OpenAI está ativa, mas o projeto ainda bloqueia os modelos de imagem (gpt-image-2.6-flare / gpt-image-2.6-sunburst). Libere-os em OpenAI Platform → Settings → Limits → Allowed models.";
      } else if (openAiRes.errorMessage) {
        openAiBlockedMsg = `OpenAI: ${openAiRes.errorMessage}`;
      }
    }

    // 2. Fallback: Gemini Image (caso faturamento esteja ativo)
    if (geminiKey) {
      const geminiUrl = await runGeminiImageTryOn(
        personBlob,
        loadedGarments,
        editorialPrompt,
        geminiKey
      );
      if (geminiUrl) {
        return NextResponse.json({
          imageDataUrl: geminiUrl,
          provider: "gemini",
        });
      }
    }

    // 3. Fallback: Qwen-Image-Edit-2509 (multi-imagem com pose natural)
    const qwenUrl = await runQwenMultiImageEdit(
      personBlob,
      loadedGarments,
      editorialPrompt,
      hfToken
    );
    if (qwenUrl) {
      return NextResponse.json({
        imageDataUrl: qwenUrl,
        provider: "qwen-edit",
      });
    }

    return NextResponse.json(
      {
        error:
          openAiBlockedMsg ||
          "Adicione sua OPENAI_API_KEY nas variáveis de ambiente da Vercel (com o modelo gpt-image-2.6-flare liberado no projeto da OpenAI) para gerar looks realistas.",
      },
      { status: openAiBlockedMsg ? 403 : 503 }
    );
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "Erro ao vestir o look na modelo.",
      },
      { status: 500 }
    );
  }
}
