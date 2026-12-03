"use client";

import React from "react";
import { Check, Download, Smartphone } from "lucide-react";
import { usePwa } from "./PwaProvider";

interface InstallAppButtonProps {
  variant?: "hero" | "compact";
}

export function InstallAppButton({ variant = "hero" }: InstallAppButtonProps) {
  const { isStandalone, isIos, canNativeInstall, triggerInstall } = usePwa();

  if (isStandalone) {
    if (variant === "compact") return null;
    return (
      <div className="glass-pill inline-flex w-full items-center justify-center gap-2 rounded-full px-4 py-2.5 text-xs font-semibold text-[#d6126b]">
        <Check className="h-4 w-4" />
        App instalado no dispositivo • Atualização automática ativa
      </div>
    );
  }

  if (variant === "compact") {
    return (
      <button
        type="button"
        onClick={() => void triggerInstall()}
        className="glass-pill inline-flex items-center gap-1.5 rounded-full px-3.5 py-2 text-xs font-semibold text-[#d6126b] transition active:scale-95"
      >
        <Download className="h-3.5 w-3.5" />
        <span>Baixar App</span>
      </button>
    );
  }

  return (
    <button
      type="button"
      onClick={() => void triggerInstall()}
      className="glass-pill flex w-full items-center justify-between gap-3 rounded-2xl px-4 py-3 text-left transition active:scale-[0.98]"
    >
      <div className="flex items-center gap-3">
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#ff5fa8] to-[#d6126b] text-white shadow-md shadow-pink-500/25">
          {isIos ? (
            <Smartphone className="h-5 w-5" />
          ) : (
            <Download className="h-5 w-5" />
          )}
        </div>
        <div>
          <p className="text-sm font-bold text-[#3b0d23]">
            {canNativeInstall
              ? "Baixar App no Celular"
              : "Baixar App para iPhone / Celular"}
          </p>
          <p className="text-xs text-[#7d3b59]">
            Instale na Tela de Início • Atualiza sozinho a cada deploy
          </p>
        </div>
      </div>
      <span className="rounded-full bg-pink-500/15 px-3 py-1 text-xs font-bold text-[#d6126b]">
        Instalar
      </span>
    </button>
  );
}
