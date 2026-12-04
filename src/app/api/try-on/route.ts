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
 * Usa Gemini 3.5 Flash Lite (multimodal) para ler visualmente a peça + categoria
 * e gerar uma descrição cirúrgica em inglês para guiar os modelos de imagem.
 */
async function describeGarmentWithGemini(
  garment: { meta: TryOnGarmentInput; blob: Blob },
  apiKey?: string
): Promise<string> {
  const categoryFallback: Record<string, string> = {
    top: `waist-length ${garment.meta.color || ""} shirt/blouse (${garment.meta.name}), NOT a dress`,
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
                  text: `Describe this fashion item in ONE concise English phrase (max 18 words) for an AI fashion photoshoot. Declared category: "${garment.meta.category}", name: "${garment.meta.name}". Include exact garment type, length/cut, color, print/details, and fabric. If category is "top", explicitly specify waist-length top/t-shirt (NOT a dress). Output only the description.`,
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
    ? "The outfit centers on a DRESS. Completely remove her original red dress and dress her in this exact reference dress with its true neckline, silhouette, and hemline."
    : hasTop && hasBottom
    ? "The outfit is a TWO-PIECE look (TOP + BOTTOM). Completely remove her original red dress. Fit the top ending naturally at the waist/hips (NEVER stretch a shirt into a dress) and dress her lower body in the selected bottom starting cleanly at the waistline."
    : hasTop
    ? "CRITICAL: The user selected a TOP/SHIRT (NOT a dress). Completely remove her original red dress. Fit the shirt ending naturally at the waist/hips (NEVER elongate a t-shirt/blouse into a dress) and pair her lower body naturally with fitted casual denim shorts or jeans."
    : hasBottom
    ? "The user selected a LOWER-BODY garment (shorts/skirt/pants). Replace the lower half from the waist down with this exact bottom and pair her upper body with a clean minimal fitted white top."
    : "Style her naturally with the selected fashion accessories.";

  const poseRule = [
    "POSE & BODY FREEDOM: You have FULL creative freedom to naturally re-pose her arms, hands, shoulders, and body stance so the entire outfit looks like a real, coherent editorial lookbook photograph (do NOT keep her arms stiffly straight down if the look calls for a natural pose!).",
    hasBag
      ? "HANDBAG POSE: Naturally bend her arm, elbow, or hand to hold the handbag by its handles, rest it on her forearm, or carry it over her shoulder realistically — NEVER float or paste a bag awkwardly over straight arms."
      : "",
    hasShoes
      ? "FRAMING: Show a clean full-body framing so the shoes are clearly visible and grounded naturally on the floor."
      : "FRAMING: Clean three-quarter or full-body fashion lookbook framing.",
  ]
    .filter(Boolean)
    .join(" ");

  const itemsList = garments
    .map(
      (g, idx) =>
        `- Reference Image ${idx + 2} [CATEGORY: ${g.meta.category.toUpperCase()}]: ${g.visualDesc}`
    )
    .join("\n");

  return `Create a photorealistic fashion lookbook photo of the woman from Reference Image 1 (keep her face, smile, long dark hair, and identity recognizable).
${outfitRule}
${poseRule}
Include ALL items accurately by their category and visual details:
${itemsList}
Soft studio/editorial lighting, crisp fabric texture, natural shadows, coherent body anatomy. Output ONLY the final photograph.`;
}

/**
 * 1. Qwen-Image-Edit-2509 (IA dedicada de edição multi-imagem capaz de reposicionar braços,
 * segurar bolsas e vestir múltiplos itens coerentemente em uma única passada).
 */
async function runQwenMultiImageEdit(
  personBlob: Blob,
  garments: { meta: TryOnGarmentInput; blob: Blob; visualDesc: string }[],
  prompt: string,
  clientOptions?: { token: `hf_${string}` }
): Promise<Blob | null> {
  const app = await Client.connect("Qwen/Qwen-Image-Edit-2509", clientOptions);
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
  return await imgRes.blob();
}

/**
 * 2. Gemini Image (tenta tanto Vertex AI Express Mode para chaves AQ. quanto AI Studio).
 */
async function runGeminiImageTryOn(
  personBlob: Blob,
  garments: { meta: TryOnGarmentInput; blob: Blob; visualDesc: string }[],
  prompt: string,
  apiKey: string
): Promise<{
  imageDataUrl?: string;
  quotaExceeded?: boolean;
  billingRequired?: boolean;
}> {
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
      "https://aiplatform.googleapis.com/v1/publishers/google/models/gemini-2.5-flash-image:generateContent",
      "https://aiplatform.googleapis.com/v1/publishers/google/models/gemini-2.5-flash-image-preview:generateContent"
    );
  }
  endpoints.push(
    "https://generativelanguage.googleapis.com/v1beta/models/gemini-3.1-flash-image:generateContent",
    "https://generativelanguage.googleapis.com/v1beta/models/gemini-3.1-flash-lite-image:generateContent",
    "https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash-image:generateContent"
  );

  let sawQuota = false;
  let sawBillingRequired = false;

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

      if (res.status === 429) {
        sawQuota = true;
        continue;
      }
      if (res.status === 403 && url.includes("aiplatform.googleapis.com")) {
        sawBillingRequired = true;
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
      // tenta próximo endpoint
    }
  }

  return { quotaExceeded: sawQuota, billingRequired: sawBillingRequired };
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

  const gallery = (res.data as [GalleryImageEntry[]])?.[0];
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

    const editorialPrompt = buildFashionEditorialPrompt(loadedGarments);

    // Se pediu Gemini Direto
    if (engine === "gemini") {
      if (!geminiKey) {
        return NextResponse.json(
          { error: "Variável GEMINI_API_KEY não configurada na Vercel." },
          { status: 400 }
        );
      }
      const gem = await runGeminiImageTryOn(
        personBlob,
        loadedGarments,
        editorialPrompt,
        geminiKey
      );
      if (gem.imageDataUrl) {
        return NextResponse.json({
          imageDataUrl: gem.imageDataUrl,
          provider: "gemini",
        });
      }
      if (gem.billingRequired || gem.quotaExceeded) {
        return NextResponse.json(
          {
            error:
              "A API Vertex AI já está ativa, mas falta vincular o faturamento (Billing) no projeto do Google Cloud para gerar imagens com Gemini/Vertex. Ative o Billing e tente novamente!",
          },
          { status: 402 }
        );
      }
    }

    // 1. IA dedicada gratuita multi-imagem com liberdade de pose/braços/bolsas: Qwen-Image-Edit-2509
    try {
      const qwenBlob = await runQwenMultiImageEdit(
        personBlob,
        loadedGarments,
        editorialPrompt,
        clientOptions
      );
      if (qwenBlob) {
        const encoded = await blobToBase64(qwenBlob);
        return NextResponse.json({
          imageDataUrl: `data:${encoded.mime};base64,${encoded.base64}`,
          provider: "qwen-edit",
        });
      }
    } catch {
      // Se atingir limite ZeroGPU ou estiver sem HF_TOKEN, passa para Gemini e demais fallbacks
    }

    // 2. Fallback para Gemini Image (mesmo motor editorial do Google Doppl / Vertex AI)
    if (geminiKey) {
      const gem = await runGeminiImageTryOn(
        personBlob,
        loadedGarments,
        editorialPrompt,
        geminiKey
      );
      if (gem.imageDataUrl) {
        return NextResponse.json({
          imageDataUrl: gem.imageDataUrl,
          provider: "gemini",
        });
      }
    }

    // 3. Fallback OOTDiffusion por categoria explícita (apenas roupas: Upper-body / Lower-body / Dress)
    const dressItem = loadedGarments.find((g) => g.meta.category === "dress");
    const topItem = loadedGarments.find(
      (g) => g.meta.category === "top" || g.meta.category === "outerwear"
    );
    const bottomItem = loadedGarments.find((g) => g.meta.category === "bottom");
    const hasAccessories = loadedGarments.some((g) =>
      ["bag", "shoes", "accessory"].includes(g.meta.category)
    );

    const stepsToRun: {
      item: { meta: TryOnGarmentInput; blob: Blob; visualDesc: string };
      category: OotdCategory;
    }[] = [];

    if (dressItem) {
      stepsToRun.push({ item: dressItem, category: "Dress" });
    } else {
      if (topItem) stepsToRun.push({ item: topItem, category: "Upper-body" });
      if (bottomItem) stepsToRun.push({ item: bottomItem, category: "Lower-body" });
    }

    if (stepsToRun.length > 0) {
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
            warning: hasAccessories
              ? "Motor gratuito (OOTD) aplicou a roupa, mas não altera braços para bolsas/calçados. Ative o Billing do Gemini/Vertex (ou adicione HF_TOKEN gratuito para o Qwen) para looks completos com bolsa e pose natural."
              : undefined,
          });
        }
      } catch {
        // Fallback IDM-VTON
      }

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
          warning: hasAccessories
            ? "Motor gratuito aplicou a roupa, mas bolsas e reposicionamento de braços exigem Billing ativo no Gemini/Vertex ou HF_TOKEN no Qwen."
            : undefined,
        });
      }
    }

    return NextResponse.json(
      {
        error:
          "Para vestir bolsas/acessórios ou gerar looks editoriais com mudança de pose, ative o faturamento (Billing) no projeto Google Cloud da sua chave Gemini ou adicione um HF_TOKEN gratuito na Vercel.",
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
