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

async function blobToBase64(blob: Blob): Promise<{ base64: string; mime: string }> {
  const buf = Buffer.from(await blob.arrayBuffer());
  return {
    base64: buf.toString("base64"),
    mime: blob.type || "image/jpeg",
  };
}

async function runGeminiTryOn(
  personBlob: Blob,
  garments: { meta: TryOnGarmentInput; blob: Blob }[],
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

  const hasDress = garments.some((g) => g.meta.category === "dress");
  const hasTop = garments.some(
    (g) => g.meta.category === "top" || g.meta.category === "outerwear"
  );
  const hasBottom = garments.some((g) => g.meta.category === "bottom");

  const anatomyRule = hasDress
    ? "The user selected a DRESS. Replace her current outfit with this full dress respecting its exact length and silhouette."
    : hasTop && hasBottom
    ? "The user selected BOTH an UPPER-BODY TOP and a LOWER-BODY BOTTOM. Completely remove her original dress and dress her in a natural TWO-PIECE outfit: the top MUST end naturally at the waist/hips (NEVER stretch a shirt/t-shirt into a dress!) and the bottom starts cleanly at her waist."
    : hasTop
    ? "CRITICAL RULE: The user selected an UPPER-BODY SHIRT/TOP (NOT a dress!). NEVER stretch or elongate the shirt into a dress! The shirt MUST keep its authentic waist/hip-length proportions and hemline, and below the waist pair it cleanly with simple neutral denim shorts or fitted jeans so the red dress is completely gone."
    : hasBottom
    ? "The user selected a LOWER-BODY garment (shorts/skirt/pants). Replace only the lower portion from the waist down with this bottom, paired cleanly with a neutral fitted top."
    : "Fit the selected fashion item(s) naturally onto the model.";

  const garmentListText = garments
    .map(
      (g, idx) =>
        `Image ${idx + 2}: category="${g.meta.category}", name="${g.meta.name}"${
          g.meta.color ? `, color="${g.meta.color}"` : ""
        }`
    )
    .join("\n");

  const prompt = `Photorealistic Virtual Try-On task:
Image 1 is the model (Lais Leal). Preserve her exact face, smile, hair, skin tone, body proportions, pose, and background.
${anatomyRule}
Reference garments:
${garmentListText}
Output ONLY the resulting photorealistic image of the model wearing the fitted outfit with realistic fabric folds, shadows, and true garment proportions.`;

  const modelsToTry = [
    "gemini-2.5-flash-image",
    "gemini-2.0-flash-exp-image-generation",
  ];

  for (const model of modelsToTry) {
    try {
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(
          apiKey
        )}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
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
      // tenta próximo modelo
    }
  }

  return null;
}

type OotdCategory = "Upper-body" | "Lower-body" | "Dress";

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
    n_steps: 20,
    image_scale: 2,
    seed: 42,
  });

  const gallery = (res.data as [OotdGalleryEntry[]])?.[0];
  const outUrl = gallery?.[0]?.image?.url;
  if (!outUrl) return null;

  const imgRes = await fetch(outUrl);
  if (!imgRes.ok) return null;
  return await imgRes.blob();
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

    const personBlob = await resolveImageToBlob(personUrl);
    const loadedGarments = await Promise.all(
      garments.slice(0, 5).map(async (g) => ({
        meta: g,
        blob: await resolveImageToBlob(g.imageUrl),
      }))
    );

    // 1. Se houver GEMINI_API_KEY, veste todas as peças juntas com fidelidade anatômica
    const geminiKey = process.env.GEMINI_API_KEY?.trim();
    if (geminiKey) {
      const geminiResult = await runGeminiTryOn(
        personBlob,
        loadedGarments,
        geminiKey
      );
      if (geminiResult) {
        return NextResponse.json({
          imageDataUrl: geminiResult,
          provider: "gemini",
        });
      }
    }

    const hfToken = process.env.HF_TOKEN?.trim();
    const clientOptions = hfToken
      ? { token: hfToken as `hf_${string}` }
      : undefined;

    // 2. Principal gratuito: OOTDiffusion (/process_dc) com categoria explícita
    // (evita transformar camisa/blusa em vestido!)
    const dressItem = loadedGarments.find((g) => g.meta.category === "dress");
    const topItem = loadedGarments.find(
      (g) => g.meta.category === "top" || g.meta.category === "outerwear"
    );
    const bottomItem = loadedGarments.find((g) => g.meta.category === "bottom");

    const stepsToRun: {
      item: { meta: TryOnGarmentInput; blob: Blob };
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
      // Fallback para IDM-VTON abaixo
    }

    // 3. Fallback: IDM-VTON com descrição explícita do caimento
    const primary = stepsToRun[0].item;
    const isTopOnly =
      primary.meta.category === "top" || primary.meta.category === "outerwear";
    const desc = isTopOnly
      ? `Short waist-length ${primary.meta.color || ""} t-shirt top (${primary.meta.name}) ending strictly at the waist, not a dress`
      : primary.meta.category === "bottom"
      ? `${primary.meta.color || ""} shorts/skirt/pants (${primary.meta.name})`
      : `${primary.meta.color || ""} dress (${primary.meta.name})`;

    const idmApp = await Client.connect("yisol/IDM-VTON", clientOptions);
    const idmRes = await idmApp.predict("/tryon", {
      dict: {
        background: personBlob,
        layers: [],
        composite: null,
      },
      garm_img: primary.blob,
      garment_des: desc,
      is_checked: true,
      is_checked_crop: false,
      denoise_steps: 24,
      seed: 42,
    });

    const idmData = idmRes.data as GradioFileOutput[];
    const resultUrl = idmData?.[0]?.url;

    if (!resultUrl) {
      return NextResponse.json(
        { error: "Não foi possível gerar o provador agora. Tente novamente." },
        { status: 502 }
      );
    }

    const finalBlob = await (await fetch(resultUrl)).blob();
    const encoded = await blobToBase64(finalBlob);
    return NextResponse.json({
      imageDataUrl: `data:${encoded.mime};base64,${encoded.base64}`,
      provider: "idm-vton",
    });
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
