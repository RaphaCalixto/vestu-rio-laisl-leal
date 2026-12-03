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

  const garmentListText = garments
    .map(
      (g, idx) =>
        `Image ${idx + 2}: ${g.meta.category} - "${g.meta.name}"${
          g.meta.color ? ` (${g.meta.color})` : ""
        }`
    )
    .join("\n");

  const prompt = `Virtual Try-On fashion photo editing task:
Image 1 is the model (Lais Leal). Keep her exact face, smile, hair, skin tone, body proportions, pose, and background completely faithful.
Dress her naturally and photorealistically in ALL of the garments shown in the reference images below, replacing her current outfit so the clothes wrap, drape, and fit naturally onto her body with realistic shadows and fabric folds:
${garmentListText}
Output ONLY the resulting photorealistic full image of the model wearing the outfit.`;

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

    const personUrl = body.personImageUrl || "/models/lais-leal.jpg";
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

    // 1. Se houver GEMINI_API_KEY, veste todas as peças juntas com fidelidade máxima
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

    // 2. Gratuito sem chave: IDM-VTON (e encadeamento opcional com Leffa se houver bottom + top)
    const hfToken = process.env.HF_TOKEN?.trim();
    const clientOptions = hfToken
      ? { token: hfToken as `hf_${string}` }
      : undefined;

    const primary =
      loadedGarments.find((g) => g.meta.category === "dress") ||
      loadedGarments.find((g) => g.meta.category === "top") ||
      loadedGarments.find((g) => g.meta.category === "outerwear") ||
      loadedGarments.find((g) => g.meta.category === "bottom") ||
      loadedGarments[0];

    const categoryDescMap: Record<string, string> = {
      dress: "dress",
      top: "top shirt blouse",
      bottom: "pants skirt shorts",
      outerwear: "jacket coat blazer",
      shoes: "outfit",
      bag: "outfit",
      accessory: "outfit",
    };

    const desc = `A ${primary.meta.color || "stylish"} ${
      categoryDescMap[primary.meta.category] || "clothing"
    } (${primary.meta.name})`;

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
    let resultUrl = idmData?.[0]?.url;

    if (!resultUrl) {
      return NextResponse.json(
        { error: "Não foi possível gerar o provador agora. Tente novamente." },
        { status: 502 }
      );
    }

    let finalBlob = await (await fetch(resultUrl)).blob();

    // Se selecionou também uma parte de baixo junto com blusa, tenta encadear no Leffa
    const secondaryBottom = loadedGarments.find(
      (g) => g.meta.category === "bottom" && g.meta.id !== primary.meta.id
    );
    if (secondaryBottom) {
      try {
        const leffaApp = await Client.connect("franciszzj/Leffa", clientOptions);
        const leffaRes = await leffaApp.predict("/leffa_predict_vt", {
          src_image_path: finalBlob,
          ref_image_path: secondaryBottom.blob,
          ref_acceleration: false,
          step: 30,
          scale: 2.5,
          seed: 42,
          vt_model_type: "dress_code",
          vt_garment_type: "lower_body",
          vt_repaint: false,
        });
        const leffaData = leffaRes.data as GradioFileOutput[];
        if (leffaData?.[0]?.url) {
          resultUrl = leffaData[0].url;
          finalBlob = await (await fetch(resultUrl)).blob();
        }
      } catch {
        // Mantém resultado da peça principal caso ZeroGPU limite a segunda etapa
      }
    }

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
