"use client";

import React from "react";
import { AnimatePresence, motion } from "framer-motion";
import { RefreshCw, X } from "lucide-react";
import { LUNA_PHOTOS } from "@/lib/luna-phrases";

interface LunaMascotProps {
  visible: boolean;
  phrase: string;
  photoIndex: number;
  onNextPhrase: () => void;
  onDismiss: () => void;
  variant?: "inline-nav" | "mobile-bar";
}

export function LunaMascot({
  visible,
  phrase,
  photoIndex,
  onNextPhrase,
  onDismiss,
  variant = "inline-nav",
}: LunaMascotProps) {
  const avatarSrc = LUNA_PHOTOS[photoIndex % LUNA_PHOTOS.length];

  if (variant === "mobile-bar") {
    return (
      <AnimatePresence>
        {visible && (
          <motion.div
            initial={{ opacity: 0, y: -8, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -8, scale: 0.98 }}
            transition={{ duration: 0.22 }}
            className="glass-surface-strong mx-auto mt-2 flex max-w-6xl items-start gap-2.5 rounded-[24px] px-3 py-2.5 md:hidden"
          >
            <button
              type="button"
              onClick={onNextPhrase}
              aria-label="Trocar frase da Luna"
              className="mt-0.5 h-10 w-10 shrink-0 overflow-hidden rounded-full border-2 border-white shadow-sm active:scale-95"
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={avatarSrc}
                alt="Luna"
                className="h-full w-full object-cover"
              />
            </button>
            <div className="min-w-0 flex-1">
              <p className="whitespace-normal break-words text-xs font-semibold leading-snug text-[#3b0d23]">
                <span className="mr-1 font-bold text-[#d6126b]">Luna 🐾:</span>
                &ldquo;{phrase}&rdquo;
              </p>
            </div>
            <div className="flex shrink-0 items-center gap-1">
              <button
                type="button"
                onClick={onNextPhrase}
                aria-label="Outro comentário da Luna"
                className="flex h-7 w-7 items-center justify-center rounded-full bg-white/80 text-[#d6126b] active:scale-90"
              >
                <RefreshCw className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={onDismiss}
                aria-label="Fechar comentário da Luna"
                className="flex h-7 w-7 items-center justify-center rounded-full bg-white/80 text-[#7d3b59] active:scale-90"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    );
  }

  return (
    <AnimatePresence>
      {visible && (
        <motion.div
          initial={{ opacity: 0, scale: 0.95, x: -6 }}
          animate={{ opacity: 1, scale: 1, x: 0 }}
          exit={{ opacity: 0, scale: 0.95, x: -6 }}
          transition={{ duration: 0.2 }}
          className="hidden max-w-[330px] items-center gap-2 rounded-[24px] bg-white/75 px-2.5 py-1.5 ring-1 ring-white/90 md:inline-flex"
        >
          <button
            type="button"
            onClick={onNextPhrase}
            title="Clique na Luna para outro comentário"
            className="h-9 w-9 shrink-0 overflow-hidden rounded-full border-2 border-white shadow-sm transition active:scale-90"
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={avatarSrc}
              alt="Luna, a gatinha mascote"
              className="h-full w-full object-cover"
            />
          </button>

          <motion.p
            key={phrase}
            initial={{ opacity: 0, y: 2 }}
            animate={{ opacity: 1, y: 0 }}
            className="whitespace-normal break-words text-[11px] font-semibold leading-snug text-[#3b0d23]"
          >
            &ldquo;{phrase}&rdquo;
          </motion.p>

          <div className="flex shrink-0 items-center gap-1">
            <button
              type="button"
              onClick={onNextPhrase}
              aria-label="Outro comentário da Luna"
              title="Outro comentário da Luna"
              className="flex h-6 w-6 items-center justify-center rounded-full bg-pink-500/12 text-[#d6126b] transition active:scale-90"
            >
              <RefreshCw className="h-3 w-3" />
            </button>
            <button
              type="button"
              onClick={onDismiss}
              aria-label="Fechar comentário da Luna"
              title="Fechar"
              className="flex h-6 w-6 items-center justify-center rounded-full bg-white/80 text-[#7d3b59] transition active:scale-90"
            >
              <X className="h-3 w-3" />
            </button>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
