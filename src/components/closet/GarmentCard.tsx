"use client";

import React, { useState } from "react";
import { motion } from "framer-motion";
import { Check, Link2, Pencil, Plus, Ruler, Sparkles, Trash2, X } from "lucide-react";
import {
  CLOTHING_CATEGORIES,
  EMPTY_MEASUREMENTS,
  MEASUREMENT_FIELDS,
  OCCASION_CHIPS,
  type ClothingCategory,
  type GarmentMeasurements,
  type WardrobeItem,
} from "@/types/wardrobe";
import { LinkedText } from "@/components/shared/LinkedText";

interface GarmentCardProps {
  item: WardrobeItem;
  isOnCanvas?: boolean;
  onPrettify: (item: WardrobeItem) => Promise<void>;
  onAddToCollage: (item: WardrobeItem) => void;
  onUpdateMeta: (
    itemId: string,
    patch: Partial<
      Pick<
        WardrobeItem,
        | "name"
        | "brand"
        | "category"
        | "measurements_data"
        | "reference_link"
        | "occasions"
      >
    >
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
  const [savingEdit, setSavingEdit] = useState(false);

  const [draftName, setDraftName] = useState(item.name);
  const [draftBrand, setDraftBrand] = useState(item.brand || "");
  const [draftCategory, setDraftCategory] = useState<ClothingCategory>(
    item.category
  );
  const [draftMeasurements, setDraftMeasurements] =
    useState<GarmentMeasurements>({
      ...EMPTY_MEASUREMENTS,
      ...(item.measurements_data || {}),
    });
  const [draftReferenceLink, setDraftReferenceLink] = useState(
    item.reference_link || ""
  );
  const [draftOccasions, setDraftOccasions] = useState<string[]>(
    item.occasions || []
  );
  const [deleting, setDeleting] = useState(false);

  const categoryMeta =
    CLOTHING_CATEGORIES.find((c) => c.id === item.category) ||
    CLOTHING_CATEGORIES[0];

  const filledMeasurements = MEASUREMENT_FIELDS.filter((field) =>
    Boolean(item.measurements_data?.[field.key]?.trim())
  );

  const activeImageUrl =
    showOriginal || !item.cutout_url ? item.original_url : item.cutout_url;

  const openEditor = () => {
    setDraftName(item.name);
    setDraftBrand(item.brand || "");
    setDraftCategory(item.category);
    setDraftMeasurements({
      ...EMPTY_MEASUREMENTS,
      ...(item.measurements_data || {}),
    });
    setDraftReferenceLink(item.reference_link || "");
    setDraftOccasions(item.occasions || []);
    setEditing(true);
  };

  const toggleDraftOccasion = (occ: string) => {
    setDraftOccasions((prev) =>
      prev.includes(occ) ? prev.filter((o) => o !== occ) : [...prev, occ]
    );
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (savingEdit) return;
    setSavingEdit(true);
    try {
      await onUpdateMeta(item.id, {
        name: draftName.trim() || item.name,
        brand: draftBrand.trim(),
        category: draftCategory,
        measurements_data: draftMeasurements,
        reference_link: draftReferenceLink.trim(),
        occasions: draftOccasions,
      });
      setEditing(false);
    } finally {
      setSavingEdit(false);
    }
  };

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
      {/* Cabeçalho do card */}
      <div className="mb-3 flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => (editing ? setEditing(false) : openEditor())}
          className="flex min-w-0 flex-1 items-center gap-1.5 text-left"
          title="Editar nome, categoria, marca, medidas e ocasiões"
        >
          <h3 className="truncate text-base font-bold text-[#3b0d23]">
            {item.name}
          </h3>
          <Pencil className="h-3.5 w-3.5 shrink-0 text-[#b06285]" />
        </button>

        <div className="flex shrink-0 items-center gap-1">
          <button
            type="button"
            onClick={() => (editing ? setEditing(false) : openEditor())}
            aria-label={`Editar ${item.name}`}
            className="flex h-8 w-8 items-center justify-center rounded-full bg-white/70 text-[#d6126b] transition active:scale-90"
          >
            {editing ? <X className="h-4 w-4" /> : <Pencil className="h-3.5 w-3.5" />}
          </button>
          <button
            type="button"
            onClick={() => void handleDeleteClick()}
            disabled={deleting}
            aria-label={`Excluir ${item.name}`}
            className="flex h-8 w-8 items-center justify-center rounded-full bg-white/65 text-[#9a4b6e] transition active:scale-90 disabled:opacity-50"
          >
            <Trash2 className="h-4 w-4" />
          </button>
        </div>
      </div>

      {editing ? (
        <form onSubmit={handleSaveEdit} className="space-y-3">
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-[11px] font-bold text-[#7d3b59]">
                Nome *
              </label>
              <input
                type="text"
                value={draftName}
                onChange={(e) => setDraftName(e.target.value)}
                required
                className="w-full rounded-xl border border-pink-200 bg-white/85 px-3 py-2 text-base font-medium text-[#3b0d23] focus:border-[#ff2e8b] focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-bold text-[#7d3b59]">
                Marca
              </label>
              <input
                type="text"
                value={draftBrand}
                onChange={(e) => setDraftBrand(e.target.value)}
                placeholder="Ex: Zara, Farm..."
                className="w-full rounded-xl border border-pink-200 bg-white/85 px-3 py-2 text-base font-medium text-[#3b0d23] focus:border-[#ff2e8b] focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label className="mb-1.5 block text-[11px] font-bold text-[#7d3b59]">
              Categoria (essencial para o Provador IA)
            </label>
            <div className="flex flex-wrap gap-1.5">
              {CLOTHING_CATEGORIES.map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setDraftCategory(cat.id)}
                  className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-bold transition active:scale-95 ${
                    draftCategory === cat.id
                      ? "bg-[#ff2e8b] text-white shadow-sm"
                      : "bg-white/80 text-[#3b0d23]"
                  }`}
                >
                  <span>{cat.emoji}</span>
                  <span>{cat.label}</span>
                </button>
              ))}
            </div>
          </div>

          <div className="rounded-xl border border-pink-200/70 bg-white/55 p-2.5">
            <div className="mb-1.5 flex items-center gap-1 text-[11px] font-bold text-[#7d3b59]">
              <Ruler className="h-3.5 w-3.5 text-[#d6126b]" />
              <span>Medidas (opcional)</span>
            </div>
            <div className="grid grid-cols-2 gap-2">
              {MEASUREMENT_FIELDS.map((field) => (
                <div key={field.key}>
                  <label className="mb-0.5 block text-[10px] font-bold text-[#7d3b59]">
                    {field.label}
                  </label>
                  <input
                    type="text"
                    value={draftMeasurements[field.key]}
                    onChange={(e) =>
                      setDraftMeasurements((prev) => ({
                        ...prev,
                        [field.key]: e.target.value,
                      }))
                    }
                    placeholder={field.placeholder}
                    className="w-full rounded-xl border border-pink-200 bg-white/90 px-2.5 py-1.5 text-base font-medium text-[#3b0d23] focus:border-[#ff2e8b] focus:outline-none"
                  />
                </div>
              ))}
            </div>
          </div>

          <div>
            <label className="mb-1 flex items-center gap-1 text-[11px] font-bold text-[#7d3b59]">
              <Link2 className="h-3.5 w-3.5 text-[#d6126b]" />
              <span>Vincular Link ou Texto (opcional)</span>
            </label>
            <input
              type="text"
              value={draftReferenceLink}
              onChange={(e) => setDraftReferenceLink(e.target.value)}
              placeholder="Ex: https://loja.com/peca ou anotação..."
              className="w-full rounded-xl border border-pink-200 bg-white/85 px-3 py-2 text-base font-medium text-[#3b0d23] focus:border-[#ff2e8b] focus:outline-none"
            />
          </div>

          <div>
            <label className="mb-1 block text-[11px] font-bold text-[#7d3b59]">
              Ocasiões
            </label>
            <div className="flex flex-wrap gap-1">
              {OCCASION_CHIPS.map((occ) => {
                const active = draftOccasions.includes(occ);
                return (
                  <button
                    key={occ}
                    type="button"
                    onClick={() => toggleDraftOccasion(occ)}
                    className={`rounded-full px-2.5 py-1 text-[10px] font-bold transition ${
                      active
                        ? "bg-[#3b0d23] text-white"
                        : "bg-white/80 text-[#7d3b59]"
                    }`}
                  >
                    {occ}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex items-center gap-2 pt-1">
            <button
              type="button"
              onClick={() => setEditing(false)}
              className="glass-pill flex-1 rounded-full py-2 text-xs font-bold text-[#7d3b59]"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={savingEdit}
              className="barbie-gradient-btn flex flex-1 items-center justify-center gap-1 rounded-full py-2 text-xs font-bold disabled:opacity-60"
            >
              <Check className="h-3.5 w-3.5" />
              {savingEdit ? "Salvando..." : "Salvar"}
            </button>
          </div>
        </form>
      ) : (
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
                  Removendo...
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
              <button
                type="button"
                onClick={openEditor}
                className="block w-full truncate border-b border-pink-200/70 pb-1 text-left text-xs font-medium text-[#7d3b59]"
              >
                {item.brand || "Adicionar marca..."}
              </button>

              <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                <button
                  type="button"
                  onClick={openEditor}
                  className="inline-flex items-center gap-1 rounded-full bg-white/75 px-2.5 py-0.5 text-xs font-semibold text-[#3b0d23]"
                >
                  <span>{categoryMeta.emoji}</span>
                  <span>{categoryMeta.label}</span>
                </button>
                {filledMeasurements.map((field) => (
                  <span
                    key={field.key}
                    className="font-mono-tag rounded-full bg-pink-500/10 px-2 py-0.5 text-[10px] font-semibold text-[#d6126b]"
                  >
                    {field.shortLabel}: {item.measurements_data[field.key]}
                  </span>
                ))}
              </div>

              {item.reference_link && (
                <div className="flex items-start gap-1.5 rounded-xl bg-white/65 px-2.5 py-1.5 text-[11px] text-[#5e2340]">
                  <Link2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#d6126b]" />
                  <LinkedText text={item.reference_link} className="line-clamp-2" />
                </div>
              )}
            </div>

            {/* Botões em pílula: Remover fundo + Provar */}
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
      )}
    </motion.article>
  );
}
