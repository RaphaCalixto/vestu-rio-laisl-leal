"use client";

import React from "react";
import { motion } from "framer-motion";
import { RefreshCw } from "lucide-react";
import { LUNA_PHOTOS } from "@/lib/luna-phrases";

interface LunaMascotProps {
  phrase: string;
  photoIndex: number;
  onNextPhrase: () => void;
  variant?: "inline-nav" | "mobile-bar";
}

export function LunaMascot({
  phrase,
  photoIndex,
  onNextPhrase,
  variant = "inline-nav",
}: LunaMascotProps) {
  const avatarSrc = LUNA_PHOTOS[photoIndex % LUNA_PHOTOS.length];

  if (variant === "mobile-bar") {
    return (
      <div className="glass-surface mx-auto mt-2 flex max-w-6xl items-center gap-2.5 rounded-full px-3 py-1.5 md:hidden">
        <button
          type="button"
          onClick={onNextPhrase}
          aria-label="Trocar frase da Luna"
          className="h-9 w-9 shrink-0 overflow-hidden rounded-full border-2 border-white shadow-sm active:scale-95"
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={avatarSrc}
            alt="Luna"
            className="h-full w-full object-cover"
          />
        </button>
        <div className="min-w-0 flex-1">
          <p className="truncate text-xs font-semibold text-[#3b0d23]">
            <span className="mr-1 font-bold text-[#d6126b]">Luna:</span>
            &ldquo;{phrase}&rdquo;
          </p>
        </div>
        <button
          type="button"
          onClick={onNextPhrase}
          aria-label="Outro comentário da Luna"
          className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-white/80 text-[#d6126b] active:scale-90"
        >
          <RefreshCw className="h-3.5 w-3.5" />
        </button>
      </div>
    );
  }

  return (
    <div className="hidden items-center gap-2 rounded-full bg-white/70 py-1 pr-2.5 pl-1.5 ring-1 ring-white/90 md:inline-flex">
      <button
        type="button"
        onClick={onNextPhrase}
        title="Clique na Luna para outro comentário"
        className="h-8 w-8 shrink-0 overflow-hidden rounded-full border-2 border-white shadow-sm transition active:scale-90"
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={avatarSrc}
          alt="Luna, a gatinha mascote"
          className="h-full w-full object-cover"
        />
      </button>

      <motion.span
        key={phrase}
        initial={{ opacity: 0, y: 2 }}
        animate={{ opacity: 1, y: 0 }}
        className="max-w-[230px] truncate text-xs font-semibold text-[#3b0d23] lg:max-w-[290px]"
        title={phrase}
      >
        &ldquo;{phrase}&rdquo;
      </motion.span>

      <button
        type="button"
        onClick={onNextPhrase}
        aria-label="Outro comentário da Luna"
        title="Outro comentário da Luna"
        className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-pink-500/12 text-[#d6126b] transition active:scale-90"
      >
        <RefreshCw className="h-3 w-3" />
      </button>
    </div>
  );
}
