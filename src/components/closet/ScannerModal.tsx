"use client";

import React, { useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Camera, Check, ImagePlus, Sparkles, Upload, X } from "lucide-react";
import {
  CLOTHING_CATEGORIES,
  OCCASION_CHIPS,
  type ClothingCategory,
} from "@/types/wardrobe";
import {
  blobToDataUrl,
  prepareFastImage,
  removeBackgroundClean,
} from "@/lib/image-processing";

interface ScannerModalProps {
  open: boolean;
  onClose: () => void;
  onSaveItem: (payload: {
    name: string;
    brand: string;
    category: ClothingCategory;
    color: string;
    occasions: string[];
    originalBlob: Blob;
    cutoutBlob: Blob | null;
  }) => Promise<void>;
}

function extractErrorMessage(err: unknown): string {
  if (err instanceof Error) return err.message;
  if (typeof err === "object" && err !== null && "message" in err) {
    const msg = (err as { message?: unknown }).message;
    if (typeof msg === "string" && msg.trim()) return msg;
  }
  return "Erro ao salvar peça no Supabase. Verifique se o SQL (schema.sql) foi executado.";
}

export function ScannerModal({ open, onClose, onSaveItem }: ScannerModalProps) {
  const [originalBlob, setOriginalBlob] = useState<Blob | null>(null);
  const [originalPreview, setOriginalPreview] = useState<string | null>(null);
  const [cutoutBlob, setCutoutBlob] = useState<Blob | null>(null);
  const [cutoutPreview, setCutoutPreview] = useState<string | null>(null);

  const [name, setName] = useState("");
  const [brand, setBrand] = useState("");
  const [category, setCategory] = useState<ClothingCategory>("top");
  const [color, setColor] = useState("");
  const [occasions, setOccasions] = useState<string[]>([]);

  const [readingFile, setReadingFile] = useState(false);
  const [prettifying, setPrettifying] = useState(false);
  const [progress, setProgress] = useState(0);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const resetForm = () => {
    setOriginalBlob(null);
    setOriginalPreview(null);
    setCutoutBlob(null);
    setCutoutPreview(null);
    setName("");
    setBrand("");
    setCategory("top");
    setColor("");
    setOccasions([]);
    setReadingFile(false);
    setPrettifying(false);
    setProgress(0);
    setError(null);
  };

  const handleClose = () => {
    if (saving || prettifying) return;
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
      const { blob, previewUrl } = await prepareFastImage(file, 1200);
      setOriginalBlob(blob);
      setOriginalPreview(previewUrl);
      setCutoutBlob(null);
      setCutoutPreview(null);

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
          ? `Não foi possível ler essa foto (${err.message}). Tente outra imagem JPG ou PNG.`
          : "Não foi possível ler essa imagem. Tente outra foto JPG ou PNG."
      );
    } finally {
      setReadingFile(false);
      input.value = "";
    }
  };

  const handleRemoveBg = async () => {
    if (!originalBlob || prettifying) return;
    setError(null);
    setPrettifying(true);
    setProgress(5);
    try {
      const pngBlob = await removeBackgroundClean(originalBlob, setProgress);
      const pngDataUrl = await blobToDataUrl(pngBlob);
      setCutoutBlob(pngBlob);
      setCutoutPreview(pngDataUrl);
    } catch {
      setError(
        "Falha ao remover fundo automaticamente neste navegador. Você ainda pode salvar a peça normalmente."
      );
    } finally {
      setPrettifying(false);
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
        color: color.trim(),
        occasions,
        originalBlob,
        cutoutBlob,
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
                  Scanner de Peça
                </span>
                <h2 className="font-display text-2xl font-extrabold text-[#3b0d23]">
                  Escanear Nova Roupa
                </h2>
              </div>
              <button
                type="button"
                onClick={handleClose}
                className="flex h-10 w-10 items-center justify-center rounded-full bg-white/80 text-[#7d3b59] transition active:scale-95"
                aria-label="Fechar scanner"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4">
              {/* Área de Scan + Card estilo referência */}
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
                      ? "Carregando foto..."
                      : "Envie a foto da sua peça"}
                  </p>
                  <p className="mt-1 text-xs text-[#7d3b59]">
                    Escolha ou tire a foto e salve na hora — você pode usar <strong>Remover fundo</strong> agora ou depois no card.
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
                  <div className="flex items-stretch gap-3.5">
                    <div
                      className={`relative aspect-square w-28 shrink-0 overflow-hidden rounded-[20px] border border-white ${
                        cutoutPreview ? "cutout-checker bg-white/45" : "bg-white/75"
                      }`}
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={cutoutPreview || originalPreview}
                        alt="Pré-visualização da peça"
                        className={`h-full w-full ${
                          cutoutPreview ? "object-contain p-1.5" : "object-cover"
                        }`}
                      />
                      {(prettifying || readingFile) && (
                        <div className="absolute inset-0 flex flex-col items-center justify-center bg-[#3b0d23]/55 text-white backdrop-blur-sm">
                          <Sparkles className="h-5 w-5 animate-spin text-pink-200" />
                          <span className="font-mono-tag mt-1 text-[10px] font-bold">
                            {readingFile ? "Lendo..." : `${progress}%`}
                          </span>
                        </div>
                      )}
                    </div>

                    <div className="flex flex-1 flex-col justify-between gap-2">
                      <div>
                        <p className="text-xs font-bold text-[#3b0d23]">
                          {cutoutPreview
                            ? "Fundo removido com sucesso!"
                            : "Foto pronta para salvar!"}
                        </p>
                        <p className="mt-0.5 text-[11px] text-[#7d3b59]">
                          {cutoutPreview
                            ? "Recorte PNG limpo pronto para o provador."
                            : "Você já pode adicionar ao closet ou clicar em Remover fundo."}
                        </p>
                      </div>

                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          onClick={() => void handleRemoveBg()}
                          disabled={prettifying || readingFile}
                          className="inline-flex items-center gap-1.5 rounded-full bg-[#3b0d23] px-3.5 py-2 text-xs font-bold text-white transition active:scale-95 disabled:opacity-60"
                        >
                          <Sparkles className="h-3.5 w-3.5 text-pink-300" />
                          {prettifying
                            ? `Removendo ${progress}%`
                            : cutoutPreview
                            ? "Refazer recorte"
                            : "Remover fundo"}
                        </button>
                        <div className="relative cursor-pointer overflow-hidden rounded-full bg-white/80 px-3 py-2 text-xs font-semibold text-[#7d3b59]">
                          <span>Trocar Foto</span>
                          <input
                            type="file"
                            accept="image/*,.heic,.heif"
                            onChange={handlePickFile}
                            disabled={readingFile || prettifying}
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

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-bold text-[#7d3b59]">
                    Cor predominante
                  </label>
                  <input
                    type="text"
                    value={color}
                    onChange={(e) => setColor(e.target.value)}
                    placeholder="Ex: Rosa Chiclete, Preto..."
                    className="w-full rounded-2xl border border-white/85 bg-white/75 px-3.5 py-2.5 text-base text-[#3b0d23] placeholder:text-[#b47492] focus:border-[#ff2e8b] focus:outline-none"
                  />
                </div>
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
              </div>

              {error && (
                <div className="rounded-2xl border border-rose-300 bg-rose-50 px-4 py-2.5 text-xs font-medium text-rose-800">
                  {error}
                </div>
              )}

              <button
                type="submit"
                disabled={saving || prettifying || readingFile || !originalBlob}
                className="barbie-gradient-btn flex w-full items-center justify-center gap-2 rounded-full py-3.5 text-sm font-bold disabled:opacity-50"
              >
                <Check className="h-4 w-4" />
                {saving ? "Salvando no Closet..." : "Adicionar ao Meu Closet"}
              </button>
            </form>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
