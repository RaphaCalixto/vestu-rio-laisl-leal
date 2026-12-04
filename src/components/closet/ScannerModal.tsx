"use client";

import React, { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Camera, Check, ImagePlus, Link2, Ruler, Sparkles, Upload, X } from "lucide-react";
import {
  CLOTHING_CATEGORIES,
  EMPTY_MEASUREMENTS,
  MEASUREMENT_FIELDS,
  OCCASION_CHIPS,
  type ClothingCategory,
  type GarmentMeasurements,
} from "@/types/wardrobe";
import { prepareFastImage } from "@/lib/image-processing";

interface ScannerModalProps {
  open: boolean;
  onClose: () => void;
  onSaveItem: (payload: {
    name: string;
    brand: string;
    category: ClothingCategory;
    measurements_data: GarmentMeasurements;
    reference_link: string;
    occasions: string[];
    originalBlob: Blob;
  }) => Promise<void>;
}

function extractErrorMessage(err: unknown): string {
  if (err instanceof Error) return err.message;
  if (typeof err === "object" && err !== null && "message" in err) {
    const msg = (err as { message?: unknown }).message;
    if (typeof msg === "string" && msg.trim()) return msg;
  }
  return "Erro ao salvar peça no Supabase. Verifique sua conexão e sessão.";
}

export function ScannerModal({ open, onClose, onSaveItem }: ScannerModalProps) {
  const [originalBlob, setOriginalBlob] = useState<Blob | null>(null);
  const [originalPreview, setOriginalPreview] = useState<string | null>(null);
  const previewUrlRef = useRef<string | null>(null);

  const [name, setName] = useState("");
  const [brand, setBrand] = useState("");
  const [category, setCategory] = useState<ClothingCategory>("top");
  const [measurementsData, setMeasurementsData] = useState<GarmentMeasurements>({
    ...EMPTY_MEASUREMENTS,
  });
  const [referenceLink, setReferenceLink] = useState("");
  const [occasions, setOccasions] = useState<string[]>([]);

  const [readingFile, setReadingFile] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    return () => {
      if (previewUrlRef.current) {
        URL.revokeObjectURL(previewUrlRef.current);
      }
    };
  }, []);

  const setManagedPreview = (nextUrl: string | null) => {
    if (previewUrlRef.current && previewUrlRef.current !== nextUrl) {
      URL.revokeObjectURL(previewUrlRef.current);
    }
    previewUrlRef.current = nextUrl;
    setOriginalPreview(nextUrl);
  };

  const resetForm = () => {
    setManagedPreview(null);
    setOriginalBlob(null);
    setName("");
    setBrand("");
    setCategory("top");
    setMeasurementsData({ ...EMPTY_MEASUREMENTS });
    setReferenceLink("");
    setOccasions([]);
    setReadingFile(false);
    setError(null);
  };

  const handleClose = () => {
    if (saving || readingFile) return;
    resetForm();
    onClose();
  };

  const handlePickFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const input = e.currentTarget;
    const file = input.files?.[0];
    if (!file) return;

    setError(null);
    setReadingFile(true);
    try {
      const { blob, previewUrl } = await prepareFastImage(file, 1024);
      setOriginalBlob(blob);
      setManagedPreview(previewUrl);

      if (!name) {
        const cleaned = file.name
          .replace(/\.[^.]+$/, "")
          .replace(/[-_]+/g, " ")
          .trim();
        if (cleaned && cleaned.length < 38) {
          setName(cleaned.charAt(0).toUpperCase() + cleaned.slice(1));
        }
      }
    } catch (err) {
      setError(
        err instanceof Error
          ? `Não foi possível ler essa foto (${err.message}).`
          : "Não foi possível ler essa imagem. Tente outra foto JPG ou PNG."
      );
    } finally {
      setReadingFile(false);
      input.value = "";
    }
  };

  const toggleOccasion = (occ: string) => {
    setOccasions((prev) =>
      prev.includes(occ) ? prev.filter((item) => item !== occ) : [...prev, occ]
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!originalBlob) {
      setError("Escolha ou tire uma foto da peça primeiro.");
      return;
    }
    if (!name.trim()) {
      setError("Dê um nome para a peça (ex: Vestido Cetim Rosa).");
      return;
    }

    setSaving(true);
    setError(null);
    try {
      await onSaveItem({
        name: name.trim(),
        brand: brand.trim(),
        category,
        measurements_data: measurementsData,
        reference_link: referenceLink.trim(),
        occasions,
        originalBlob,
      });
      resetForm();
      onClose();
    } catch (err) {
      setError(extractErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-50 flex items-end justify-center bg-[#3b0d23]/40 p-0 backdrop-blur-sm sm:items-center sm:p-4"
          onClick={handleClose}
        >
          <motion.div
            initial={{ y: 60, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: 60, opacity: 0 }}
            transition={{ type: "spring", stiffness: 340, damping: 30 }}
            onClick={(e) => e.stopPropagation()}
            className="glass-surface-strong scroll-contain safe-pb max-h-[92dvh] w-full max-w-lg overflow-y-auto rounded-t-[34px] p-5 sm:rounded-[34px] sm:p-7"
          >
            <div className="mb-5 flex items-center justify-between">
              <div>
                <span className="font-mono-tag text-[11px] font-semibold uppercase tracking-wider text-[#d6126b]">
                  Adicionar Peça
                </span>
                <h2 className="font-display text-2xl font-extrabold text-[#3b0d23]">
                  Nova Roupa no Closet
                </h2>
              </div>
              <button
                type="button"
                onClick={handleClose}
                className="flex h-10 w-10 items-center justify-center rounded-full bg-white/80 text-[#7d3b59] transition active:scale-95"
                aria-label="Fechar"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4">
              {!originalPreview ? (
                <div className="rounded-[28px] border-2 border-dashed border-pink-300/90 bg-white/55 p-6 text-center">
                  <div className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-[#ff66b2] to-[#d6126b] text-white shadow-lg shadow-pink-500/30">
                    {readingFile ? (
                      <Sparkles className="h-7 w-7 animate-spin" />
                    ) : (
                      <ImagePlus className="h-7 w-7" />
                    )}
                  </div>
                  <p className="text-sm font-bold text-[#3b0d23]">
                    {readingFile
                      ? "Preparando foto..."
                      : "Envie a foto da sua peça"}
                  </p>
                  <p className="mt-1 text-xs text-[#7d3b59]">
                    Cadastre rapidinho e depois use <strong>Remover fundo</strong> direto no card do closet.
                  </p>

                  <div className="mt-4 flex flex-wrap justify-center gap-2.5">
                    <div className="barbie-gradient-btn relative inline-flex cursor-pointer items-center gap-2 overflow-hidden rounded-full px-4 py-2.5 text-xs font-bold">
                      <Upload className="h-4 w-4" />
                      <span>Escolher Foto</span>
                      <input
                        type="file"
                        accept="image/*,.heic,.heif"
                        onChange={handlePickFile}
                        disabled={readingFile}
                        aria-label="Escolher foto dos arquivos"
                        className="absolute inset-0 z-10 h-full w-full cursor-pointer opacity-0"
                      />
                    </div>

                    <div className="glass-pill relative inline-flex cursor-pointer items-center gap-2 overflow-hidden rounded-full px-4 py-2.5 text-xs font-bold text-[#d6126b]">
                      <Camera className="h-4 w-4" />
                      <span>Tirar Foto</span>
                      <input
                        type="file"
                        accept="image/*"
                        capture="environment"
                        onChange={handlePickFile}
                        disabled={readingFile}
                        aria-label="Tirar foto com a câmera"
                        className="absolute inset-0 z-10 h-full w-full cursor-pointer opacity-0"
                      />
                    </div>
                  </div>
                </div>
              ) : (
                <div className="rounded-[26px] border border-white/90 bg-white/65 p-4 shadow-sm">
                  <div className="flex items-center gap-3.5">
                    <div className="relative aspect-square w-24 shrink-0 overflow-hidden rounded-[20px] border border-white bg-white/75">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={originalPreview}
                        alt="Pré-visualização da peça"
                        className="h-full w-full object-cover"
                      />
                      {readingFile && (
                        <div className="absolute inset-0 flex items-center justify-center bg-[#3b0d23]/55 text-white backdrop-blur-sm">
                          <Sparkles className="h-5 w-5 animate-spin text-pink-200" />
                        </div>
                      )}
                    </div>

                    <div className="flex flex-1 flex-col gap-2">
                      <div>
                        <p className="text-xs font-bold text-[#3b0d23]">
                          Foto carregada!
                        </p>
                        <p className="mt-0.5 text-[11px] text-[#7d3b59]">
                          Salve no closet agora — você poderá remover o fundo depois direto no card.
                        </p>
                      </div>

                      <div className="flex flex-wrap gap-2">
                        <div className="relative cursor-pointer overflow-hidden rounded-full bg-white/85 px-3 py-1.5 text-xs font-semibold text-[#7d3b59]">
                          <span>Trocar Foto</span>
                          <input
                            type="file"
                            accept="image/*,.heic,.heif"
                            onChange={handlePickFile}
                            disabled={readingFile}
                            aria-label="Trocar foto da peça"
                            className="absolute inset-0 z-10 h-full w-full cursor-pointer opacity-0"
                          />
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* Campos da Peça */}
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-bold text-[#7d3b59]">
                    Nome da peça *
                  </label>
                  <input
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Ex: Vestido Midi Cetim"
                    className="w-full rounded-2xl border border-white/85 bg-white/75 px-3.5 py-2.5 text-base text-[#3b0d23] placeholder:text-[#b47492] focus:border-[#ff2e8b] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold text-[#7d3b59]">
                    Marca (opcional)
                  </label>
                  <input
                    type="text"
                    value={brand}
                    onChange={(e) => setBrand(e.target.value)}
                    placeholder="Ex: Zara, Farm..."
                    className="w-full rounded-2xl border border-white/85 bg-white/75 px-3.5 py-2.5 text-base text-[#3b0d23] placeholder:text-[#b47492] focus:border-[#ff2e8b] focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-bold text-[#7d3b59]">
                  Categoria
                </label>
                <div className="flex flex-wrap gap-1.5">
                  {CLOTHING_CATEGORIES.map((cat) => (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => setCategory(cat.id)}
                      className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-bold transition active:scale-95 ${
                        category === cat.id
                          ? "bg-[#ff2e8b] text-white shadow-sm"
                          : "bg-white/75 text-[#3b0d23]"
                      }`}
                    >
                      <span>{cat.emoji}</span>
                      <span>{cat.label}</span>
                    </button>
                  ))}
                </div>
              </div>

              {/* Medidas individuais */}
              <div className="rounded-2xl border border-white/85 bg-white/55 p-3.5">
                <div className="mb-2 flex items-center gap-1.5 text-xs font-bold text-[#7d3b59]">
                  <Ruler className="h-3.5 w-3.5 text-[#d6126b]" />
                  <span>Medidas (opcional)</span>
                </div>
                <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
                  {MEASUREMENT_FIELDS.map((field) => (
                    <div key={field.key}>
                      <label className="mb-1 block text-[11px] font-bold text-[#7d3b59]">
                        {field.label}
                      </label>
                      <input
                        type="text"
                        value={measurementsData[field.key]}
                        onChange={(e) =>
                          setMeasurementsData((prev) => ({
                            ...prev,
                            [field.key]: e.target.value,
                          }))
                        }
                        placeholder={field.placeholder}
                        className="w-full rounded-xl border border-white/90 bg-white/85 px-3 py-2 text-base text-[#3b0d23] placeholder:text-[#b47492] focus:border-[#ff2e8b] focus:outline-none"
                      />
                    </div>
                  ))}
                </div>
              </div>

              {/* Vincular Link ou Texto */}
              <div>
                <label className="mb-1 flex items-center gap-1.5 text-xs font-bold text-[#7d3b59]">
                  <Link2 className="h-3.5 w-3.5 text-[#d6126b]" />
                  <span>Vincular Link ou Texto (opcional)</span>
                </label>
                <input
                  type="text"
                  value={referenceLink}
                  onChange={(e) => setReferenceLink(e.target.value)}
                  placeholder="Ex: https://loja.com/peca ou onde comprou / anotação..."
                  className="w-full rounded-2xl border border-white/85 bg-white/75 px-3.5 py-2.5 text-base text-[#3b0d23] placeholder:text-[#b47492] focus:border-[#ff2e8b] focus:outline-none"
                />
                <p className="mt-1 text-[11px] text-[#7d3b59]">
                  Aparece automaticamente embaixo do nome dos looks que usarem esta peça.
                </p>
              </div>

              {/* Ocasiões */}
              <div>
                <label className="mb-1 block text-xs font-bold text-[#7d3b59]">
                  Ocasiões
                </label>
                <div className="flex flex-wrap gap-1.5">
                  {OCCASION_CHIPS.map((occ) => {
                    const active = occasions.includes(occ);
                    return (
                      <button
                        key={occ}
                        type="button"
                        onClick={() => toggleOccasion(occ)}
                        className={`rounded-full px-2.5 py-1 text-[11px] font-semibold transition active:scale-95 ${
                          active
                            ? "bg-[#3b0d23] text-white"
                            : "bg-white/75 text-[#7d3b59]"
                        }`}
                      >
                        {occ}
                      </button>
                    );
                  })}
                </div>
              </div>

              {error && (
                <div className="rounded-2xl border border-rose-300 bg-rose-50 px-4 py-2.5 text-xs font-medium text-rose-800">
                  {error}
                </div>
              )}

              <button
                type="submit"
                disabled={saving || readingFile || !originalBlob}
                className="barbie-gradient-btn flex w-full items-center justify-center gap-2 rounded-full py-3.5 text-sm font-bold disabled:opacity-50"
              >
                <Check className="h-4 w-4" />
                {saving ? "Enviando para o Closet..." : "Adicionar ao Meu Closet"}
              </button>
            </form>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
