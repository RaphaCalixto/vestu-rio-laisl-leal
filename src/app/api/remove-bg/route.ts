import { NextResponse } from "next/server";
import { Client } from "@gradio/client";
import { createServerSupabase } from "@/lib/supabase/server";

export const maxDuration = 60;

interface GradioFileOutput {
  url?: string;
  path?: string;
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

    const formData = await req.formData();
    const file = formData.get("image");
    if (!(file instanceof Blob)) {
      return NextResponse.json(
        { error: "Nenhuma imagem enviada." },
        { status: 400 }
      );
    }

    const hfToken = process.env.HF_TOKEN?.trim();
    const clientOptions = hfToken
      ? { token: hfToken as `hf_${string}` }
      : undefined;

    // Principal: BRIA RMBG (not-lain/background-removal) — rápido e preciso para roupas
    try {
      const app = await Client.connect(
        "not-lain/background-removal",
        clientOptions
      );
      const result = await app.predict("/png", { f: file });
      const data = result.data as GradioFileOutput[];
      const outUrl = data?.[0]?.url;

      if (outUrl) {
        const pngRes = await fetch(outUrl);
        if (pngRes.ok) {
          const buf = await pngRes.arrayBuffer();
          return new NextResponse(buf, {
            status: 200,
            headers: {
              "Content-Type": "image/png",
              "Cache-Control": "no-store",
            },
          });
        }
      }
    } catch {
      // Tenta fallback abaixo
    }

    // Fallback: BiRefNet (ZhengPeng7/BiRefNet_demo)
    const biRefApp = await Client.connect(
      "ZhengPeng7/BiRefNet_demo",
      clientOptions
    );
    const biRes = await biRefApp.predict("/image", {
      images: file,
      resolution: "",
      weights_file: "General",
    });
    const biData = biRes.data as [GradioFileOutput | null, GradioFileOutput | null];
    const biUrl = biData?.[0]?.url;

    if (!biUrl) {
      return NextResponse.json(
        { error: "Serviço de recorte ocupado no momento." },
        { status: 502 }
      );
    }

    const pngRes = await fetch(biUrl);
    if (!pngRes.ok) {
      return NextResponse.json(
        { error: "Falha ao baixar imagem recortada." },
        { status: 502 }
      );
    }

    const buf = await pngRes.arrayBuffer();
    return new NextResponse(buf, {
      status: 200,
      headers: {
        "Content-Type": "image/png",
        "Cache-Control": "no-store",
      },
    });
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "Erro ao remover o fundo da imagem.",
      },
      { status: 500 }
    );
  }
}
