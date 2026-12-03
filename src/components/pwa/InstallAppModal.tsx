"use client";

import React from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  CheckCircle2,
  PlusSquare,
  Share,
  Smartphone,
  Sparkles,
  X,
} from "lucide-react";
import { usePwa } from "./PwaProvider";

export function InstallAppModal() {
  const { showIosGuide, setShowIosGuide, isIos } = usePwa();

  return (
    <AnimatePresence>
      {showIosGuide && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-50 flex items-end justify-center bg-[#3b0d23]/35 p-3 backdrop-blur-sm sm:items-center"
          onClick={() => setShowIosGuide(false)}
        >
          <motion.div
            initial={{ y: 48, opacity: 0, scale: 0.97 }}
            animate={{ y: 0, opacity: 1, scale: 1 }}
            exit={{ y: 48, opacity: 0, scale: 0.97 }}
            transition={{ type: "spring", stiffness: 360, damping: 28 }}
            onClick={(e) => e.stopPropagation()}
            className="glass-surface-strong safe-pb w-full max-w-md rounded-[32px] p-6 text-[#3b0d23]"
          >
            <div className="mb-4 flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-[#ff66b2] to-[#d8116b] text-white shadow-lg shadow-pink-500/30">
                  <Smartphone className="h-6 w-6" />
                </div>
                <div>
                  <span className="font-mono-tag text-[11px] font-semibold uppercase tracking-wider text-[#d6126b]">
                    PWA • iPhone & Android
                  </span>
                  <h3 className="font-display text-xl font-bold leading-tight">
                    Instalar Atelier Lais
                  </h3>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowIosGuide(false)}
                className="flex h-9 w-9 items-center justify-center rounded-full bg-white/70 text-[#7d3b59] transition active:scale-95"
                aria-label="Fechar guia de instalação"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <p className="mb-4 text-sm leading-relaxed text-[#7d3b59]">
              {isIos
                ? "No iPhone, basta adicionar à Tela de Início pelo Safari uma única vez. Todas as novidades enviadas ao GitHub/Vercel atualizam sozinhas!"
                : "Adicione o aplicativo à tela inicial do seu celular ou computador. Ele se mantém atualizado automaticamente sem precisar baixar de novo."}
            </p>

            <div className="space-y-3">
              <div className="flex items-center gap-3 rounded-2xl bg-white/70 p-3.5">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-pink-100 text-[#ff2e8b]">
                  <Share className="h-4 w-4" />
                </div>
                <div className="text-sm">
                  <p className="font-semibold text-[#3b0d23]">
                    1. Toque em Compartilhar
                  </p>
                  <p className="text-xs text-[#7d3b59]">
                    {isIos
                      ? "Ícone de quadrado com seta para cima na barra do Safari."
                      : "Menu do navegador (⋮) ou ícone de instalar na barra de endereço."}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-3 rounded-2xl bg-white/70 p-3.5">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-pink-100 text-[#ff2e8b]">
                  <PlusSquare className="h-4 w-4" />
                </div>
                <div className="text-sm">
                  <p className="font-semibold text-[#3b0d23]">
                    2. Escolha &ldquo;Adicionar à Tela de Início&rdquo;
                  </p>
                  <p className="text-xs text-[#7d3b59]">
                    Role as opções para baixo se precisar e toque para confirmar.
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-3 rounded-2xl bg-white/70 p-3.5">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-pink-100 text-[#ff2e8b]">
                  <CheckCircle2 className="h-4 w-4" />
                </div>
                <div className="text-sm">
                  <p className="font-semibold text-[#3b0d23]">
                    3. Atualizações Automáticas
                  </p>
                  <p className="text-xs text-[#7d3b59]">
                    Ao abrir o ícone na tela inicial, o app busca as últimas mudanças da Vercel sozinho.
                  </p>
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setShowIosGuide(false)}
              className="barbie-gradient-btn mt-5 flex w-full items-center justify-center gap-2 rounded-full py-3.5 text-sm font-bold"
            >
              <Sparkles className="h-4 w-4" />
              Entendi, vamos lá!
            </button>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
