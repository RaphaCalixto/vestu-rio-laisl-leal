import { NextResponse } from "next/server";
import { createServerSupabase } from "@/lib/supabase/server";
import type { WardrobeItem } from "@/types/wardrobe";

interface StylistResponsePayload {
  reply: string;
  occasion: string;
  suggestedItemIds: string[];
  mode: "gemini" | "openai" | "local-smart";
}

function smartLocalStylist(
  prompt: string,
  items: WardrobeItem[]
): StylistResponsePayload {
  const lower = prompt.toLowerCase();

  let detectedOccasion = "Casual Chic";
  if (lower.includes("jantar") || lower.includes("romant") || lower.includes("date")) {
    detectedOccasion = "Jantar Romântico";
  } else if (lower.includes("brunch") || lower.includes("almo") || lower.includes("cafe") || lower.includes("café")) {
    detectedOccasion = "Brunch";
  } else if (lower.includes("festa") || lower.includes("balada") || lower.includes("noite")) {
    detectedOccasion = "Festa / Balada";
  } else if (lower.includes("trabalh") || lower.includes("reuni") || lower.includes("escrit")) {
    detectedOccasion = "Trabalho";
  } else if (lower.includes("praia") || lower.includes("piscina") || lower.includes("verao") || lower.includes("verão")) {
    detectedOccasion = "Praia / Resort";
  }

  if (items.length === 0) {
    return {
      reply:
        `Para um look de ${detectedOccasion}, seu closet ainda está vazio! Vá na aba "Meu Closet", escaneie suas primeiras peças (vestido, camisa, short ou sapato) e clique em Prettify para eu montar combinações perfeitas com as suas roupas.`,
      occasion: detectedOccasion,
      suggestedItemIds: [],
      mode: "local-smart",
    };
  }

  const scoreItem = (item: WardrobeItem): number => {
    let score = 0;
    const text = `${item.name} ${item.brand} ${item.measurements || ""} ${item.occasions.join(" ")}`.toLowerCase();
    if (item.occasions.some((o) => o.toLowerCase().includes(detectedOccasion.split(" ")[0].toLowerCase()))) {
      score += 5;
    }
    for (const word of lower.split(/\s+/)) {
      if (word.length > 3 && text.includes(word)) score += 3;
    }
    if (item.is_prettified) score += 1;
    return score;
  };

  const sorted = [...items].sort((a, b) => scoreItem(b) - scoreItem(a));

  const dresses = sorted.filter((i) => i.category === "dress");
  const tops = sorted.filter((i) => i.category === "top");
  const bottoms = sorted.filter((i) => i.category === "bottom");
  const outerwear = sorted.filter((i) => i.category === "outerwear");
  const shoes = sorted.filter((i) => i.category === "shoes");
  const bags = sorted.filter((i) => i.category === "bag");
  const accessories = sorted.filter((i) => i.category === "accessory");

  const chosen: WardrobeItem[] = [];

  const preferDress =
    (detectedOccasion === "Jantar Romântico" || detectedOccasion === "Festa / Balada" || lower.includes("vestido")) &&
    dresses.length > 0;

  if (preferDress || (dresses.length > 0 && (tops.length === 0 || bottoms.length === 0))) {
    chosen.push(dresses[0]);
  } else {
    if (tops[0]) chosen.push(tops[0]);
    if (bottoms[0]) chosen.push(bottoms[0]);
    if (chosen.length === 0 && sorted[0]) chosen.push(sorted[0]);
  }

  if (outerwear[0] && (detectedOccasion === "Trabalho" || detectedOccasion === "Jantar Romântico" || lower.includes("frio"))) {
    chosen.push(outerwear[0]);
  }
  if (shoes[0]) chosen.push(shoes[0]);
  if (bags[0]) chosen.push(bags[0]);
  if (accessories[0]) chosen.push(accessories[0]);

  const uniqueChosen = Array.from(new Map(chosen.map((c) => [c.id, c])).values());
  const namesList = uniqueChosen.map((c) => `**${c.name}**`).join(" + ");

  const tipsByOccasion: Record<string, string> = {
    "Jantar Romântico":
      "Aposte em textura fluida ou silhueta marcada com acessórios delicados para valorizar a produção.",
    Brunch:
      "Leveza e frescor! Essa combinação equilibra conforto diurno com um toque bem fashionista.",
    "Festa / Balada":
      "Combinação com presença e movimento — destaque os sapatos e finalize com uma bolsa compacta.",
    Trabalho:
      "Visual polido e elegante na medida certa, mantendo sofisticação sem perder personalidade.",
    "Praia / Resort":
      "Peças leves e descomplicadas para aproveitar a luz natural com muito estilo.",
    "Casual Chic":
      "Equilíbrio perfeito entre peças práticas e um acabamento super alinhado.",
  };

  return {
    reply: `Para **${detectedOccasion}**, selecionei do seu closet: ${namesList}. ${tipsByOccasion[detectedOccasion] || ""}\n\nToque em "Experimentar na Modelo" abaixo para já abrir essa colagem na foto da Lais!`,
    occasion: detectedOccasion,
    suggestedItemIds: uniqueChosen.map((c) => c.id),
    mode: "local-smart",
  };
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

    const body = (await req.json()) as { prompt?: string };
    const prompt = (body.prompt || "").trim();
    if (!prompt) {
      return NextResponse.json(
        { error: "Envie uma mensagem para a stylist." },
        { status: 400 }
      );
    }

    // Busca estritamente as peças do usuário autenticado
    const { data: itemsData } = await supabase
      .from("wardrobe_items")
      .select("*")
      .eq("user_id", user.id)
      .order("created_at", { ascending: false });

    const items = (itemsData || []) as WardrobeItem[];

    const catalogSummary = items.map((item) => ({
      id: item.id,
      name: item.name,
      brand: item.brand,
      category: item.category,
      measurements: item.measurements || "",
      occasions: item.occasions,
    }));

    const systemInstruction = `Você é a Personal Stylist do Atelier Lais Leal. Responda sempre em português do Brasil, com tom fashion, acolhedor e objetivo.
Analise o pedido da usuária e escolha uma combinação coerente usando APENAS os IDs reais do catálogo abaixo.
Se escolher vestido ('dress'), normalmente não combine com 'top' ou 'bottom', mas pode incluir 'outerwear', 'shoes', 'bag' e 'accessory'.
Retorne ESTRITAMENTE um JSON válido com as chaves:
{
  "reply": "texto explicando o look sugerido e dicas de styling",
  "occasion": "nome curto da ocasião",
  "suggestedItemIds": ["uuid-1", "uuid-2"]
}
Catálogo disponível: ${JSON.stringify(catalogSummary)}`;

    const geminiKey = process.env.GEMINI_API_KEY?.trim();
    const openAiKey = process.env.OPENAI_API_KEY?.trim();

    if (geminiKey && items.length > 0) {
      try {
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
                  parts: [{ text: `${systemInstruction}\n\nPedido da Lais: ${prompt}` }],
                },
              ],
              generationConfig: {
                responseMimeType: "application/json",
                temperature: 0.7,
              },
            }),
          }
        );

        if (res.ok) {
          const json = await res.json();
          const rawText = json?.candidates?.[0]?.content?.parts?.[0]?.text;
          if (rawText) {
            const parsed = JSON.parse(rawText) as {
              reply?: string;
              occasion?: string;
              suggestedItemIds?: string[];
            };
            const validIds = new Set(items.map((i) => i.id));
            return NextResponse.json({
              reply: parsed.reply || "Aqui está uma sugestão especial do seu closet!",
              occasion: parsed.occasion || "Look Personalizado",
              suggestedItemIds: (parsed.suggestedItemIds || []).filter((id) =>
                validIds.has(id)
              ),
              mode: "gemini",
            } satisfies StylistResponsePayload);
          }
        }
      } catch {
        // Fallback para motor local caso haja instabilidade na API externa
      }
    }

    if (openAiKey && items.length > 0) {
      try {
        const res = await fetch("https://api.openai.com/v1/chat/completions", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${openAiKey}`,
          },
          body: JSON.stringify({
            model: "gpt-5-mini",
            response_format: { type: "json_object" },
            messages: [
              { role: "system", content: systemInstruction },
              { role: "user", content: prompt },
            ],
          }),
        });

        if (res.ok) {
          const json = await res.json();
          const rawText = json?.choices?.[0]?.message?.content;
          if (rawText) {
            const parsed = JSON.parse(rawText) as {
              reply?: string;
              occasion?: string;
              suggestedItemIds?: string[];
            };
            const validIds = new Set(items.map((i) => i.id));
            return NextResponse.json({
              reply: parsed.reply || "Aqui está uma sugestão especial do seu closet!",
              occasion: parsed.occasion || "Look Personalizado",
              suggestedItemIds: (parsed.suggestedItemIds || []).filter((id) =>
                validIds.has(id)
              ),
              mode: "openai",
            } satisfies StylistResponsePayload);
          }
        }
      } catch {
        // Fallback para motor local
      }
    }

    return NextResponse.json(smartLocalStylist(prompt, items));
  } catch {
    return NextResponse.json(
      { error: "Erro ao consultar a Personal Stylist." },
      { status: 500 }
    );
  }
}
