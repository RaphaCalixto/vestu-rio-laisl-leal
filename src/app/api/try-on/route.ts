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

interface OotdGalleryEntry {
  image?: { url?: string };
}

interface GradioFileOutput {
  url?: string;
}

type OotdCategory = "Upper-body" | "Lower-body" | "Dress";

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
 * Usa Gemini 3.5 Flash Lite (multimodal) para inspecionar visualmente a peça + categoria
 * e gerar uma descrição cirúrgica em inglês que guia os modelos de Virtual Try-On.
 */
async function describeGarmentWithGemini(
  garment: { meta: TryOnGarmentInput; blob: Blob },
  apiKey?: string
): Promise<string> {
  const categoryFallback: Record<string, string> = {
    top: `short waist-length ${garment.meta.color || ""} shirt/blouse (${garment.meta.name}), ending at the waist, not a dress`,
    outerwear: `waist-length ${garment.meta.color || ""} jacket/blazer (${garment.meta.name})`,
    bottom: `${garment.meta.color || ""} shorts/skirt/pants (${garment.meta.name})`,
    dress: `${garment.meta.color || ""} dress (${garment.meta.name})`,
    shoes: `${garment.meta.color || ""} shoes (${garment.meta.name})`,
    bag: `${garment.meta.color || ""} handbag (${garment.meta.name})`,
    accessory: `${garment.meta.color || ""} fashion accessory (${garment.meta.name})`,
  };

  const fallback =
    categoryFallback[garment.meta.category] ||
    `${garment.meta.color || ""} ${garment.meta.name}`;

  if (!apiKey) return fallback;

  try {
    const enc = await blobToBase64(garment.blob);
    const res = await fetch(
      "https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent",
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-goog-api-key": apiKey,
        },
        body: JSON.stringify({
          contents: [
            {
              role: "user",
              parts: [
                {
                  text: `Describe this clothing/fashion item in ONE concise English phrase (max 18 words) for a Virtual Try-On AI. Declared category: "${garment.meta.category}", name: "${garment.meta.name}". Mention exact type, cut/length, color, print/pattern, and fabric. If category is "top", explicitly state it is a waist-length top/t-shirt (NOT a dress). Output only the description phrase.`,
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

async function runGeminiImageTryOn(
  personBlob: Blob,
  garments: { meta: TryOnGarmentInput; blob: Blob; visualDesc: string }[],
  apiKey: string
): Promise<{ imageDataUrl?: string; quotaExceeded?: boolean }> {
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

  const hasDress = garments.some((g) => g.meta.category === "dress");
  const hasTop = garments.some(
    (g) => g.meta.category === "top" || g.meta.category === "outerwear"
  );
  const hasBottom = garments.some((g) => g.meta.category === "bottom");

  const anatomyRule = hasDress
    ? "The outfit uses a DRESS. Completely replace her current clothing with this exact dress preserving its true cut, neckline, fabric, and hemline."
    : hasTop && hasBottom
    ? "The outfit is a TWO-PIECE look (TOP + BOTTOM). Completely replace her current red dress with the selected waist-length top AND the selected bottom starting cleanly at her waistline. NEVER merge a shirt into a dress."
    : hasTop
    ? "CRITICAL: The user selected an UPPER-BODY TOP/SHIRT (NOT a dress). Completely replace her red dress: fit this exact shirt ending naturally at the waist/hips (NEVER stretch a t-shirt/blouse into a dress!) and pair the lower half cleanly with casual blue denim shorts or fitted jeans."
    : hasBottom
    ? "The user selected a LOWER-BODY garment (shorts/skirt/pants). Replace the lower part from the waist down with this exact bottom and pair the upper torso with a clean fitted basic white tank top."
    : "Integrate the selected fashion item(s) (bag/shoes/accessories) naturally into the model's photo while keeping her pose and body realistic.";

  const garmentListText = garments
    .map(
      (g, idx) =>
        `Reference Image ${idx + 2} [CATEGORY: ${g.meta.category.toUpperCase()}]: ${g.visualDesc}`
    )
    .join("\n");

  const prompt = `High-fashion Virtual Try-On photo edit:
Reference Image 1 is the model (Lais Leal). Keep her exact face, smile, hair, skin tone, arms, pose, lighting, and wall/fairy-lights background completely faithful.
${anatomyRule}
Apply ALL items below accurately by their category and visual details (prints, logos, textures, straps, colors):
${garmentListText}
Return ONLY the photorealistic edited photograph of Lais wearing the outfit.`;

  const modelsToTry = [
    "gemini-3.1-flash-image",
    "gemini-3.1-flash-lite-image",
    "gemini-2.5-flash-image",
  ];

  let sawQuota = false;

  for (const model of modelsToTry) {
    try {
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "x-goog-api-key": apiKey,
          },
          body: JSON.stringify({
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
          }),
        }
      );

      if (res.status === 429) {
        sawQuota = true;
        continue;
      }
      if (!res.ok) continue;

      const json = await res.json();
      const parts = json?.candidates?.[0]?.content?.parts || [];
      for (const part of parts) {
        if (part?.inlineData?.data) {
          const mime = part.inlineData.mimeType || "image/png";
          return { imageDataUrl: `data:${mime};base64,${part.inlineData.data}` };
        }
      }
    } catch {
      // tenta próximo modelo
    }
  }

  return { quotaExceeded: sawQuota };
}

function mapToOotdCategory(category: string): OotdCategory {
  if (category === "dress") return "Dress";
  if (category === "bottom") return "Lower-body";
  return "Upper-body";
}

async function runOotDiffusionStep(
  personBlob: Blob,
  garmentBlob: Blob,
  category: OotdCategory,
  clientOptions?: { token: `hf_${string}` }
): Promise<Blob | null> {
  const app = await Client.connect("levihsu/OOTDiffusion", clientOptions);
  const res = await app.predict("/process_dc", {
    vton_img: personBlob,
    garm_img: garmentBlob,
    category,
    n_samples: 1,
    n_steps: 24,
    image_scale: 2.2,
    seed: 42,
  });

  const gallery = (res.data as [OotdGalleryEntry[]])?.[0];
  const outUrl = gallery?.[0]?.image?.url;
  if (!outUrl) return null;

  const imgRes = await fetch(outUrl);
  if (!imgRes.ok) return null;
  return await imgRes.blob();
}

async function runIdmVtonFallback(
  personBlob: Blob,
  garmentBlob: Blob,
  description: string,
  clientOptions?: { token: `hf_${string}` }
): Promise<Blob | null> {
  for (const space of ["Nymbo/Virtual-Try-On", "yisol/IDM-VTON"]) {
    try {
      const app = await Client.connect(space, clientOptions);
      const res = await app.predict("/tryon", {
        dict: {
          background: personBlob,
          layers: [],
          composite: null,
        },
        garm_img: garmentBlob,
        garment_des: description,
        is_checked: true,
        is_checked_crop: false,
        denoise_steps: 26,
        seed: 42,
      });
      const data = res.data as GradioFileOutput[];
      const url = data?.[0]?.url;
      if (url) {
        const imgRes = await fetch(url);
        if (imgRes.ok) return await imgRes.blob();
      }
    } catch {
      // tenta próximo espaço
    }
  }
  return null;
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
      engine?: "auto" | "gemini";
    };

    const personUrl = body.personImageUrl || "/models/lais-frontal.jpg";
    const garments = body.garments || [];
    const engine = body.engine || "auto";

    if (garments.length === 0) {
      return NextResponse.json(
        { error: "Selecione pelo menos uma peça para vestir na Lais." },
        { status: 400 }
      );
    }

    const geminiKey = process.env.GEMINI_API_KEY?.trim();
    const hfToken = process.env.HF_TOKEN?.trim();
    const clientOptions = hfToken
      ? { token: hfToken as `hf_${string}` }
      : undefined;

    const personBlob = await resolveImageToBlob(personUrl);
    const loadedGarments = await Promise.all(
      garments.slice(0, 5).map(async (g) => {
        const blob = await resolveImageToBlob(g.imageUrl);
        const visualDesc = await describeGarmentWithGemini(
          { meta: g, blob },
          geminiKey
        );
        return { meta: g, blob, visualDesc };
      })
    );

    const hasNonClothingOnly = loadedGarments.every((g) =>
      ["bag", "shoes", "accessory"].includes(g.meta.category)
    );

    // Se o usuário escolheu Gemini direto (ou selecionou só bolsa/calçado/acessório), tenta Gemini primeiro
    if ((engine === "gemini" || hasNonClothingOnly) && geminiKey) {
      const gem = await runGeminiImageTryOn(
        personBlob,
        loadedGarments,
        geminiKey
      );
      if (gem.imageDataUrl) {
        return NextResponse.json({
          imageDataUrl: gem.imageDataUrl,
          provider: "gemini",
        });
      }
      if (engine === "gemini" && gem.quotaExceeded) {
        return NextResponse.json(
          {
            error:
              "Sua chave Gemini está no plano gratuito sem cota de geração de imagem (erro 429). Ative o faturamento no Google AI Studio ou use o modo 'Auto (IA Grátis → Gemini)'.",
          },
          { status: 429 }
        );
      }
    }

    // 1. IA dedicada de imagem Virtual Try-On (gratuita): OOTDiffusion por categoria + fallback IDM-VTON
    const dressItem = loadedGarments.find((g) => g.meta.category === "dress");
    const topItem = loadedGarments.find(
      (g) => g.meta.category === "top" || g.meta.category === "outerwear"
    );
    const bottomItem = loadedGarments.find((g) => g.meta.category === "bottom");

    const stepsToRun: {
      item: { meta: TryOnGarmentInput; blob: Blob; visualDesc: string };
      category: OotdCategory;
    }[] = [];

    if (dressItem) {
      stepsToRun.push({ item: dressItem, category: "Dress" });
    } else {
      if (topItem) stepsToRun.push({ item: topItem, category: "Upper-body" });
      if (bottomItem) stepsToRun.push({ item: bottomItem, category: "Lower-body" });
      if (stepsToRun.length === 0) {
        stepsToRun.push({
          item: loadedGarments[0],
          category: mapToOotdCategory(loadedGarments[0].meta.category),
        });
      }
    }

    // Passo A: OOTDiffusion com categoria explícita (Upper-body / Lower-body / Dress)
    try {
      let currentPerson = personBlob;
      let ranAtLeastOne = false;

      for (const step of stepsToRun) {
        const nextBlob = await runOotDiffusionStep(
          currentPerson,
          step.item.blob,
          step.category,
          clientOptions
        );
        if (nextBlob) {
          currentPerson = nextBlob;
          ranAtLeastOne = true;
        }
      }

      if (ranAtLeastOne) {
        const encoded = await blobToBase64(currentPerson);
        return NextResponse.json({
          imageDataUrl: `data:${encoded.mime};base64,${encoded.base64}`,
          provider: "ootdiffusion",
        });
      }
    } catch {
      // Passa para próxima IA dedicada ou Gemini
    }

    // Passo B: Fallback para Gemini Image (quando a IA gratuita atingiu limite ou falhou)
    if (geminiKey) {
      const gem = await runGeminiImageTryOn(
        personBlob,
        loadedGarments,
        geminiKey
      );
      if (gem.imageDataUrl) {
        return NextResponse.json({
          imageDataUrl: gem.imageDataUrl,
          provider: "gemini",
        });
      }
    }

    // Passo C: Fallback dedicado IDM-VTON / Nymbo usando a descrição visual gerada pelo Gemini
    const primary = stepsToRun[0].item;
    const idmBlob = await runIdmVtonFallback(
      personBlob,
      primary.blob,
      primary.visualDesc,
      clientOptions
    );

    if (idmBlob) {
      const encoded = await blobToBase64(idmBlob);
      return NextResponse.json({
        imageDataUrl: `data:${encoded.mime};base64,${encoded.base64}`,
        provider: "idm-vton",
      });
    }

    return NextResponse.json(
      {
        error:
          "As IAs gratuitas de provador estão ocupadas no momento e a geração de imagem do Gemini precisa de faturamento ativo no Google AI Studio.",
      },
      { status: 503 }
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
