"use client";

import React, { useState } from "react";
import { motion } from "framer-motion";
import { Calendar, Check, Link2, Pencil, Sparkles, Trash2, Wand2, X } from "lucide-react";
import type { SavedLook, WardrobeItem } from "@/types/wardrobe";
import { LinkedText } from "@/components/shared/LinkedText";

interface SavedLooksGalleryProps {
  looks: SavedLook[];
  items: WardrobeItem[];
  onLoadLookInStudio: (look: SavedLook) => void;
  onRenameLook: (lookId: string, newName: string) => Promise<void>;
  onDeleteLook: (lookId: string) => Promise<void>;
}

export function SavedLooksGallery({
  looks,
  items,
  onLoadLookInStudio,
  onRenameLook,
  onDeleteLook,
}: SavedLooksGalleryProps) {
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draftName, setDraftName] = useState("");
  const [savingId, setSavingId] = useState<string | null>(null);
  const itemMap = new Map(items.map((i) => [i.id, i]));

  const startEditing = (look: SavedLook) => {
    setEditingId(look.id);
    setDraftName(look.name);
  };

  const cancelEditing = () => {
    setEditingId(null);
    setDraftName("");
  };

  const handleSaveName = async (look: SavedLook) => {
    const trimmed = draftName.trim();
    if (!trimmed) return;
    if (trimmed === look.name) {
      cancelEditing();
      return;
    }
    setSavingId(look.id);
    try {
      await onRenameLook(look.id, trimmed);
      setEditingId(null);
      setDraftName("");
    } finally {
      setSavingId(null);
    }
  };

  const handleDelete = async (id: string) => {
    setDeletingId(id);
    try {
      await onDeleteLook(id);
    } finally {
      setDeletingId(null);
    }
  };

  if (looks.length === 0) {
    return (
      <div className="glass-surface rounded-[32px] p-10 text-center">
        <div className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-[#ff66b2] to-[#d6126b] text-white shadow-lg shadow-pink-500/25">
          <Sparkles className="h-7 w-7" />
        </div>
        <h3 className="font-display text-xl font-extrabold text-[#3b0d23]">
          Nenhum look salvo ainda
        </h3>
        <p className="mx-auto mt-1.5 max-w-md text-sm text-[#7d3b59]">
          Monte uma combinação no <strong>Estúdio na Modelo</strong> e toque em{" "}
          <strong>Salvar Look com Nome</strong> para montar o seu Lookbook.
        </p>
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {looks.map((look) => (
        <motion.article
          key={look.id}
          layout
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          className="glass-surface flex flex-col overflow-hidden rounded-[30px] p-3.5"
        >
          {/* Mini prévia da colagem sobre a modelo */}
          <div className="relative mb-3 aspect-[3/4] w-full overflow-hidden rounded-[22px] border border-white/85 bg-[#ffeaf3]">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={look.resolved_model_url || "/models/lais-frontal.jpg"}
              alt={look.name}
              className="h-full w-full object-cover object-top"
            />
            {!look.model_image_path.includes("tryon-") &&
              [...(look.look_items || [])]
                .sort((a, b) => a.z_index - b.z_index)
                .map((layer) => {
                  const garment = itemMap.get(layer.wardrobe_item_id);
                  if (!garment) return null;
                  const src =
                    layer.use_cutout && garment.cutout_url
                      ? garment.cutout_url
                      : garment.original_url;
                  if (!src) return null;
                  return (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      key={layer.id}
                      src={src}
                      alt={garment.name}
                      style={{
                        left: `${layer.pos_x}%`,
                        top: `${layer.pos_y}%`,
                        zIndex: layer.z_index,
                        transform: `translate(-50%, -50%) scale(${layer.scale}) rotate(${layer.rotation}deg)`,
                      }}
                      className="pointer-events-none absolute w-28 object-contain drop-shadow-[0_6px_12px_rgba(59,13,35,0.28)] sm:w-32"
                    />
                  );
                })}

            {look.occasion && (
              <span className="glass-pill absolute top-2.5 left-2.5 rounded-full px-3 py-1 text-[11px] font-bold text-[#d6126b]">
                {look.occasion}
              </span>
            )}
          </div>

          <div className="flex flex-1 flex-col justify-between gap-3 px-1">
            <div>
              {editingId === look.id ? (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    void handleSaveName(look);
                  }}
                  className="flex items-center gap-1.5"
                >
                  <input
                    type="text"
                    value={draftName}
                    onChange={(e) => setDraftName(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Escape") cancelEditing();
                    }}
                    placeholder="Nome do look"
                    autoFocus
                    maxLength={80}
                    className="min-w-0 flex-1 rounded-full border border-[#ff7ab8]/60 bg-white/90 px-3.5 py-1.5 text-base font-bold text-[#3b0d23] shadow-inner focus:border-[#ff2e8b] focus:outline-none"
                  />
                  <button
                    type="submit"
                    disabled={savingId === look.id || !draftName.trim()}
                    aria-label="Salvar nome do look"
                    className="barbie-gradient-btn flex h-9 w-9 shrink-0 items-center justify-center rounded-full disabled:opacity-50"
                  >
                    <Check className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={cancelEditing}
                    disabled={savingId === look.id}
                    aria-label="Cancelar edição"
                    className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white/80 text-[#7d3b59] active:scale-95"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </form>
              ) : (
                <h3 className="font-display text-lg font-extrabold text-[#3b0d23]">
                  {look.name}
                </h3>
              )}
              <p className="mt-0.5 flex items-center gap-1.5 text-xs text-[#7d3b59]">
                <Calendar className="h-3.5 w-3.5" />
                {new Date(look.created_at).toLocaleDateString("pt-BR")} •{" "}
                {look.look_items?.length || 0} peça(s)
              </p>

              {(() => {
                const seen = new Set<string>();
                const linkedGarments: WardrobeItem[] = [];
                for (const layer of look.look_items || []) {
                  if (seen.has(layer.wardrobe_item_id)) continue;
                  seen.add(layer.wardrobe_item_id);
                  const garment = itemMap.get(layer.wardrobe_item_id);
                  if (garment?.reference_link?.trim()) {
                    linkedGarments.push(garment);
                  }
                }
                if (linkedGarments.length === 0) return null;
                return (
                  <div className="mt-2 space-y-1.5 rounded-2xl border border-pink-200/75 bg-white/75 p-2.5">
                    {linkedGarments.map((garment) => (
                      <div
                        key={garment.id}
                        className="flex items-start gap-1.5 text-xs leading-snug text-[#5e2340]"
                      >
                        <Link2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#d6126b]" />
                        <div className="min-w-0 flex-1 break-words">
                          <span className="font-bold text-[#3b0d23]">
                            {garment.name}:
                          </span>{" "}
                          <LinkedText text={garment.reference_link} />
                        </div>
                      </div>
                    ))}
                  </div>
                );
              })()}

              {look.notes && (
                <p className="mt-1.5 line-clamp-2 text-xs text-[#7d3b59]">
                  {look.notes}
                </p>
              )}
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => onLoadLookInStudio(look)}
                className="barbie-gradient-btn flex flex-1 items-center justify-center gap-1.5 rounded-full py-2.5 text-xs font-bold"
              >
                <Wand2 className="h-3.5 w-3.5" />
                Abrir na Modelo
              </button>
              <button
                type="button"
                onClick={() =>
                  editingId === look.id ? cancelEditing() : startEditing(look)
                }
                aria-label={`Editar nome do look ${look.name}`}
                title="Editar nome"
                className={`flex h-10 w-10 items-center justify-center rounded-full transition active:scale-90 ${
                  editingId === look.id
                    ? "bg-[#ffe1ef] text-[#d6126b]"
                    : "bg-white/75 text-[#7d3b59]"
                }`}
              >
                <Pencil className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => void handleDelete(look.id)}
                disabled={deletingId === look.id}
                aria-label={`Excluir look ${look.name}`}
                className="flex h-10 w-10 items-center justify-center rounded-full bg-white/75 text-[#9a4b6e] transition active:scale-90 disabled:opacity-50"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </div>
          </div>
        </motion.article>
      ))}
    </div>
  );
}
