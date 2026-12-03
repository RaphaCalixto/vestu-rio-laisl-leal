"use client";

import React, { useState } from "react";
import { motion } from "framer-motion";
import { Check, Pencil, Plus, Sparkles, Trash2 } from "lucide-react";
import { CLOTHING_CATEGORIES, type WardrobeItem } from "@/types/wardrobe";

interface GarmentCardProps {
  item: WardrobeItem;
  isOnCanvas?: boolean;
  onPrettify: (item: WardrobeItem) => Promise<void>;
  onAddToCollage: (item: WardrobeItem) => void;
  onUpdateMeta: (
    itemId: string,
    patch: { name?: string; brand?: string }
  ) => Promise<void>;
  onDelete: (item: WardrobeItem) => Promise<void>;
}

export function GarmentCard({
  item,
  isOnCanvas = false,
  onPrettify,
  onAddToCollage,
  onUpdateMeta,
  onDelete,
}: GarmentCardProps) {
  const [prettifying, setPrettifying] = useState(false);
  const [showOriginal, setShowOriginal] = useState(false);
  const [editing, setEditing] = useState(false);
  const [draftName, setDraftName] = useState(item.name);
  const [draftBrand, setDraftBrand] = useState(item.brand || "");
  const [deleting, setDeleting] = useState(false);

  const categoryMeta =
    CLOTHING_CATEGORIES.find((c) => c.id === item.category) ||
    CLOTHING_CATEGORIES[0];

  const activeImageUrl =
    showOriginal || !item.cutout_url ? item.original_url : item.cutout_url;

  const handlePrettifyClick = async () => {
    if (prettifying) return;
    setPrettifying(true);
    try {
      await onPrettify(item);
      setShowOriginal(false);
    } finally {
      setPrettifying(false);
    }
  };

  const handleSaveEdit = async () => {
    setEditing(false);
    if (
      draftName.trim() !== item.name ||
      draftBrand.trim() !== (item.brand || "")
    ) {
      await onUpdateMeta(item.id, {
        name: draftName.trim() || item.name,
        brand: draftBrand.trim(),
      });
    }
  };

  const handleDeleteClick = async () => {
    if (deleting) return;
    setDeleting(true);
    try {
      await onDelete(item);
    } finally {
      setDeleting(false);
    }
  };

  return (
    <motion.article
      layout
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, scale: 0.96 }}
      transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
      className="glass-surface group relative rounded-[28px] p-4 transition-shadow"
    >
      {/* Linha superior: Nome + editar + lixeira (inspirado no card de referência) */}
      <div className="mb-3 flex items-center justify-between gap-2">
        <div className="flex min-w-0 flex-1 items-center gap-1.5">
          {editing ? (
            <input
              type="text"
              value={draftName}
              onChange={(e) => setDraftName(e.target.value)}
              onBlur={() => void handleSaveEdit()}
              onKeyDown={(e) => {
                if (e.key === "Enter") void handleSaveEdit();
              }}
              autoFocus
              className="w-full rounded-xl border border-pink-300 bg-white/85 px-2.5 py-1 text-base font-bold text-[#3b0d23] focus:outline-none"
            />
          ) : (
            <button
              type="button"
              onClick={() => setEditing(true)}
              className="flex min-w-0 items-center gap-1.5 text-left"
              title="Editar nome e marca"
            >
              <h3 className="truncate text-base font-bold text-[#3b0d23]">
                {item.name}
              </h3>
              <Pencil className="h-3.5 w-3.5 shrink-0 text-[#b06285]" />
            </button>
          )}
        </div>

        <button
          type="button"
          onClick={() => void handleDeleteClick()}
          disabled={deleting}
          aria-label={`Excluir ${item.name}`}
          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-white/65 text-[#9a4b6e] transition active:scale-90 disabled:opacity-50"
        >
          <Trash2 className="h-4 w-4" />
        </button>
      </div>

      {/* Corpo do card: Thumbnail à esquerda + Metadados e botões à direita */}
      <div className="flex items-stretch gap-3.5">
        <div
          onClick={() => {
            if (item.cutout_url) setShowOriginal((v) => !v);
          }}
          className={`relative aspect-square w-28 shrink-0 overflow-hidden rounded-[22px] border border-white/85 sm:w-32 ${
            item.cutout_url && !showOriginal
              ? "cutout-checker bg-white/45"
              : "bg-white/60"
          }`}
        >
          {activeImageUrl && (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={activeImageUrl}
              alt={item.name}
              className={`h-full w-full transition duration-300 ${
                item.cutout_url && !showOriginal
                  ? "object-contain p-1.5 drop-shadow-[0_6px_12px_rgba(214,18,107,0.18)]"
                  : "object-cover"
              }`}
            />
          )}

          {prettifying && (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-1.5 bg-[#3b0d23]/45 text-white backdrop-blur-sm">
              <Sparkles className="h-5 w-5 animate-spin text-pink-200" />
              <span className="font-mono-tag text-[10px] font-semibold">
                Recortando...
              </span>
            </div>
          )}

          {item.is_prettified && !prettifying && (
            <span className="font-mono-tag absolute bottom-1.5 left-1.5 rounded-full bg-white/85 px-2 py-0.5 text-[9px] font-bold text-[#d6126b] shadow-sm">
              {showOriginal ? "ORIGINAL" : "SEM FUNDO"}
            </span>
          )}
        </div>

        {/* Coluna direita */}
        <div className="flex min-w-0 flex-1 flex-col justify-between gap-2.5">
          <div className="space-y-1.5">
            {editing ? (
              <input
                type="text"
                value={draftBrand}
                onChange={(e) => setDraftBrand(e.target.value)}
                onBlur={() => void handleSaveEdit()}
                onKeyDown={(e) => {
                  if (e.key === "Enter") void handleSaveEdit();
                }}
                placeholder="Digite a marca..."
                className="w-full border-b border-pink-300 bg-transparent pb-1 text-base font-medium text-[#7d3b59] placeholder:text-[#b87b97] focus:outline-none"
              />
            ) : (
              <button
                type="button"
                onClick={() => setEditing(true)}
                className="block w-full truncate border-b border-pink-200/70 pb-1 text-left text-xs font-medium text-[#7d3b59]"
              >
                {item.brand || "Adicionar marca..."}
              </button>
            )}

            <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
              <span className="inline-flex items-center gap-1 rounded-full bg-white/75 px-2.5 py-0.5 text-xs font-semibold text-[#3b0d23]">
                <span>{categoryMeta.emoji}</span>
                <span>{categoryMeta.label}</span>
              </span>
              {item.color && (
                <span className="font-mono-tag rounded-full bg-pink-500/10 px-2 py-0.5 text-[10px] font-semibold text-[#d6126b]">
                  {item.color}
                </span>
              )}
            </div>
          </div>

          {/* Botões em pílula: Prettify + Usar na Modelo */}
          <div className="flex flex-wrap items-center gap-2 pt-1">
            <button
              type="button"
              onClick={() => void handlePrettifyClick()}
              disabled={prettifying}
              className={`inline-flex flex-1 items-center justify-center gap-1.5 rounded-full px-3 py-2 text-xs font-bold transition active:scale-95 disabled:opacity-60 ${
                item.is_prettified
                  ? "bg-white/80 text-[#d6126b] ring-1 ring-pink-300/70"
                  : "bg-[#3b0d23] text-white shadow-sm"
              }`}
            >
              <Sparkles className="h-3.5 w-3.5" />
              <span>
                {prettifying
                  ? "Removendo..."
                  : item.is_prettified
                  ? "Refazer fundo"
                  : "Remover fundo"}
              </span>
            </button>

            <button
              type="button"
              onClick={() => onAddToCollage(item)}
              className={`inline-flex flex-1 items-center justify-center gap-1 rounded-full px-3 py-2 text-xs font-bold transition active:scale-95 ${
                isOnCanvas
                  ? "bg-pink-500/18 text-[#d6126b] ring-1 ring-[#ff2e8b]/40"
                  : "barbie-gradient-btn"
              }`}
            >
              {isOnCanvas ? (
                <>
                  <Check className="h-3.5 w-3.5" />
                  <span>Na Modelo</span>
                </>
              ) : (
                <>
                  <Plus className="h-3.5 w-3.5" />
                  <span>Provar</span>
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </motion.article>
  );
}
