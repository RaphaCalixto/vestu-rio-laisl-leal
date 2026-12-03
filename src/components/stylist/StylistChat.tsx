"use client";

import React, { useEffect, useRef, useState } from "react";
import { Send, Sparkles, Wand2 } from "lucide-react";
import type { StylistMessage, WardrobeItem } from "@/types/wardrobe";

interface StylistChatProps {
  items: WardrobeItem[];
  messages: StylistMessage[];
  onSendMessage: (prompt: string) => Promise<void>;
  onTrySuggestedLook: (itemIds: string[]) => void;
}

const QUICK_PROMPTS = [
  "Look para um jantar romântico ✨",
  "Sugestão para brunch com as amigas 🥂",
  "Visual casual chic bem Barbie 💖",
  "Look elegante para festa à noite 🌙",
];

export function StylistChat({
  items,
  messages,
  onSendMessage,
  onTrySuggestedLook,
}: StylistChatProps) {
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const bottomRef = useRef<HTMLDivElement>(null);

  const itemMap = new Map(items.map((i) => [i.id, i]));

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages.length, sending]);

  const handleSubmit = async (textToSend?: string) => {
    const prompt = (textToSend ?? input).trim();
    if (!prompt || sending) return;
    if (!textToSend) setInput("");
    setSending(true);
    try {
      await onSendMessage(prompt);
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="glass-surface-strong flex h-[calc(100dvh-230px)] min-h-[480px] flex-col overflow-hidden rounded-[32px]">
      {/* Cabeçalho do Chat */}
      <div className="flex items-center justify-between border-b border-white/75 px-5 py-4">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-gradient-to-br from-[#ff5fa8] to-[#d6126b] text-white shadow-md shadow-pink-500/25">
            <Sparkles className="h-5 w-5" />
          </div>
          <div>
            <h2 className="font-display text-base font-extrabold text-[#3b0d23]">
              Personal Stylist IA
            </h2>
            <p className="text-xs text-[#7d3b59]">
              Analisa suas {items.length} peça(s) e sugere combinações
            </p>
          </div>
        </div>
      </div>

      {/* Área de Mensagens */}
      <div className="scroll-contain flex-1 space-y-4 overflow-y-auto px-4 py-4 sm:px-5">
        {messages.length === 0 && (
          <div className="rounded-[26px] border border-white/85 bg-white/60 p-5 text-center">
            <p className="font-display text-base font-extrabold text-[#3b0d23]">
              Oi Lais! Para qual ocasião vamos montar seu look hoje?
            </p>
            <p className="mt-1 text-xs text-[#7d3b59]">
              Diga onde você vai (jantar romântico, brunch, festa, trabalho...) e eu combino as peças do seu closet.
            </p>
            <div className="mt-4 flex flex-wrap justify-center gap-2">
              {QUICK_PROMPTS.map((q) => (
                <button
                  key={q}
                  type="button"
                  onClick={() => void handleSubmit(q)}
                  className="glass-pill rounded-full px-3.5 py-2 text-xs font-bold text-[#d6126b] active:scale-95"
                >
                  {q}
                </button>
              ))}
            </div>
          </div>
        )}

        {messages.map((msg) => {
          const isUser = msg.role === "user";
          const suggestedGarments = (msg.suggested_item_ids || [])
            .map((id) => itemMap.get(id))
            .filter((g): g is WardrobeItem => Boolean(g));

          return (
            <div
              key={msg.id}
              className={`flex ${isUser ? "justify-end" : "justify-start"}`}
            >
              <div
                className={`max-w-[88%] rounded-[24px] px-4 py-3 text-sm leading-relaxed sm:max-w-[78%] ${
                  isUser
                    ? "barbie-gradient-btn rounded-br-md text-white shadow-md"
                    : "border border-white/90 bg-white/80 text-[#3b0d23] shadow-sm rounded-bl-md"
                }`}
              >
                <p className="whitespace-pre-line">{msg.content}</p>

                {suggestedGarments.length > 0 && (
                  <div className="mt-3 space-y-2.5 border-t border-pink-200/70 pt-3">
                    <div className="flex flex-wrap gap-2">
                      {suggestedGarments.map((g) => (
                        <div
                          key={g.id}
                          className="flex items-center gap-2 rounded-2xl bg-pink-50/90 p-1.5 pr-3"
                        >
                          {g.display_url && (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img
                              src={g.display_url}
                              alt={g.name}
                              className="h-9 w-9 rounded-xl bg-white object-contain p-0.5"
                            />
                          )}
                          <span className="text-xs font-bold text-[#3b0d23]">
                            {g.name}
                          </span>
                        </div>
                      ))}
                    </div>

                    <button
                      type="button"
                      onClick={() =>
                        onTrySuggestedLook(suggestedGarments.map((g) => g.id))
                      }
                      className="barbie-gradient-btn inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-bold"
                    >
                      <Wand2 className="h-3.5 w-3.5" />
                      Experimentar na Modelo
                    </button>
                  </div>
                )}
              </div>
            </div>
          );
        })}

        {sending && (
          <div className="flex justify-start">
            <div className="rounded-[24px] rounded-bl-md border border-white/90 bg-white/80 px-4 py-3 text-xs font-semibold text-[#d6126b]">
              <span className="inline-flex items-center gap-2">
                <Sparkles className="h-3.5 w-3.5 animate-spin" />
                Combinando peças do seu closet...
              </span>
            </div>
          </div>
        )}
        <div ref={bottomRef} />
      </div>

      {/* Sugestões rápidas + Input */}
      <div className="border-t border-white/75 bg-white/45 p-3">
        {messages.length > 0 && (
          <div className="mb-2 flex gap-1.5 overflow-x-auto pb-1">
            {QUICK_PROMPTS.map((q) => (
              <button
                key={q}
                type="button"
                onClick={() => void handleSubmit(q)}
                className="shrink-0 rounded-full bg-white/80 px-3 py-1 text-[11px] font-bold text-[#d6126b]"
              >
                {q}
              </button>
            ))}
          </div>
        )}

        <form
          onSubmit={(e) => {
            e.preventDefault();
            void handleSubmit();
          }}
          className="flex items-center gap-2 rounded-full border border-white bg-white/85 p-1.5 pl-4 shadow-sm"
        >
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Ex: Jantar romântico hoje à noite..."
            enterKeyHint="send"
            className="w-full bg-transparent text-base text-[#3b0d23] placeholder:text-[#b47492] focus:outline-none"
          />
          <button
            type="submit"
            disabled={sending || !input.trim()}
            aria-label="Enviar mensagem"
            className="barbie-gradient-btn flex h-10 w-10 shrink-0 items-center justify-center rounded-full disabled:opacity-45"
          >
            <Send className="h-4 w-4" />
          </button>
        </form>
      </div>
    </div>
  );
}
