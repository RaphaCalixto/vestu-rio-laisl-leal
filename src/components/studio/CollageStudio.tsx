"use client";

import React, { useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowDown,
  ArrowUp,
  BookmarkCheck,
  Camera,
  Check,
  ChevronLeft,
  ChevronRight,
  Eraser,
  Layers,
  Link2,
  Plus,
  RotateCcw,
  RotateCw,
  Scissors,
  Sparkles,
  Trash2,
  Wand2,
  X,
} from "lucide-react";
import {
  CLOTHING_CATEGORIES,
  OCCASION_CHIPS,
  type CollageLayer,
  type ModelPhotoOption,
  type WardrobeItem,
} from "@/types/wardrobe";
import { LinkedText } from "@/components/shared/LinkedText";

interface CollageStudioProps {
  items: WardrobeItem[];
  layers: CollageLayer[];
  setLayers: React.Dispatch<React.SetStateAction<CollageLayer[]>>;
  modelPhotos: ModelPhotoOption[];
  activeModelIndex: number;
  setActiveModelIndex: React.Dispatch<React.SetStateAction<number>>;
  tryOnResultUrl: string | null;
  setTryOnResultUrl: React.Dispatch<React.SetStateAction<string | null>>;
  onAddModelPhoto: (file: File) => Promise<void>;
  onDeleteModelPhoto: (photo: ModelPhotoOption) => Promise<void>;
  onTryOnSuccess: () => void;
  onSaveLook: (payload: {
    name: string;
    occasion: string;
    notes: string;
    tryOnDataUrl: string | null;
    modelImagePath: string;
  }) => Promise<void>;
  onOpenScanner: () => void;
}

export function CollageStudio({
  items,
  layers,
  setLayers,
  modelPhotos,
  activeModelIndex,
  setActiveModelIndex,
  tryOnResultUrl,
  setTryOnResultUrl,
  onAddModelPhoto,
  onDeleteModelPhoto,
  onTryOnSuccess,
  onSaveLook,
  onOpenScanner,
}: CollageStudioProps) {
  const modelCardRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLDivElement>(null);

  const [studioMode, setStudioMode] = useState<"ai" | "manual">("ai");
  const [generatingTryOn, setGeneratingTryOn] = useState(false);
  const [tryOnError, setTryOnError] = useState<string | null>(null);
  const [tryOnProvider, setTryOnProvider] = useState<string | null>(null);
  const [resultModalOpen, setResultModalOpen] = useState(false);

  const [selectedLocalId, setSelectedLocalId] = useState<string | null>(null);
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const dragOriginRef = useRef<{
    pointerX: number;
    pointerY: number;
    startX: number;
    startY: number;
  } | null>(null);

  const [saveOpen, setSaveOpen] = useState(false);
  const [lookName, setLookName] = useState("");
  const [lookOccasion, setLookOccasion] = useState("");
  const [lookNotes, setLookNotes] = useState("");
  const [savingLook, setSavingLook] = useState(false);
  const [uploadingModel, setUploadingModel] = useState(false);

  const activeModel =
    modelPhotos[activeModelIndex] ||
    modelPhotos[0] || {
      id: "builtin-frontal",
      label: "Lais • Frontal",
      image_path: "/models/lais-frontal.jpg",
      resolved_url: "/models/lais-frontal.jpg",
      is_builtin: true,
    };

  const handleCycleModel = (delta: number) => {
    if (modelPhotos.length <= 1) return;
    setTryOnResultUrl(null);
    setActiveModelIndex(
      (prev) => (prev + delta + modelPhotos.length) % modelPhotos.length
    );
  };

  const itemMap = new Map(items.map((i) => [i.id, i]));
  const selectedLayer = layers.find((l) => l.localId === selectedLocalId) || null;

  const selectedGarments = layers
    .map((layer) => ({
      layer,
      garment: itemMap.get(layer.wardrobe_item_id),
    }))
    .filter((entry): entry is { layer: CollageLayer; garment: WardrobeItem } =>
      Boolean(entry.garment)
    );

  const toggleItemInLook = (item: WardrobeItem) => {
    const existing = layers.find((l) => l.wardrobe_item_id === item.id);
    if (existing) {
      setLayers((prev) => prev.filter((l) => l.wardrobe_item_id !== item.id));
      if (selectedLocalId === existing.localId) setSelectedLocalId(null);
      return;
    }

    const meta =
      CLOTHING_CATEGORIES.find((c) => c.id === item.category) ||
      CLOTHING_CATEGORIES[0];
    const maxZ = layers.reduce((acc, l) => Math.max(acc, l.z_index), 0);
    const localId = `${item.id}-${Date.now()}`;

    const newLayer: CollageLayer = {
      localId,
      wardrobe_item_id: item.id,
      pos_x: meta.defaultPos.x,
      pos_y: meta.defaultPos.y,
      scale: meta.defaultPos.scale,
      rotation: 0,
      z_index: Math.max(meta.defaultPos.zIndex, maxZ + 1),
      use_cutout: Boolean(item.cutout_url),
    };

    setLayers((prev) => [...prev, newLayer]);
    setSelectedLocalId(localId);
    setTryOnError(null);
  };

  const updateLayer = (localId: string, patch: Partial<CollageLayer>) => {
    setLayers((prev) =>
      prev.map((layer) =>
        layer.localId === localId ? { ...layer, ...patch } : layer
      )
    );
  };

  const removeLayer = (localId: string) => {
    setLayers((prev) => prev.filter((l) => l.localId !== localId));
    if (selectedLocalId === localId) setSelectedLocalId(null);
  };

  const handleGenerateTryOn = async () => {
    if (selectedGarments.length === 0 || generatingTryOn) return;
    setGeneratingTryOn(true);
    setTryOnError(null);
    setStudioMode("ai");
    setResultModalOpen(true);

    try {
      const payloadGarments = selectedGarments.map(({ garment, layer }) => ({
        id: garment.id,
        name: garment.name,
        category: garment.category,
        color: garment.color,
        imageUrl:
          layer.use_cutout && garment.cutout_url
            ? garment.cutout_url
            : garment.original_url || garment.display_url || "",
      }));

      const res = await fetch("/api/try-on", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          personImageUrl: activeModel.resolved_url || "/models/lais-frontal.jpg",
          garments: payloadGarments,
        }),
      });

      const data = (await res.json()) as {
        imageDataUrl?: string;
        provider?: string;
        error?: string;
      };

      if (!res.ok || !data.imageDataUrl) {
        throw new Error(
          data.error || "Não foi possível vestir esse look na Lais agora."
        );
      }

      setTryOnResultUrl(data.imageDataUrl);
      setTryOnProvider(data.provider || null);
      onTryOnSuccess();
    } catch (err) {
      setTryOnError(
        err instanceof Error
          ? err.message
          : "Erro ao gerar provador virtual na Lais."
      );
    } finally {
      setGeneratingTryOn(false);
    }
  };

  const handlePointerDownLayer = (
    e: React.PointerEvent<HTMLDivElement>,
    layer: CollageLayer
  ) => {
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    setSelectedLocalId(layer.localId);
    setDraggingId(layer.localId);
    dragOriginRef.current = {
      pointerX: e.clientX,
      pointerY: e.clientY,
      startX: layer.pos_x,
      startY: layer.pos_y,
    };
  };

  const handlePointerMoveLayer = (
    e: React.PointerEvent<HTMLDivElement>,
    localId: string
  ) => {
    if (draggingId !== localId || !dragOriginRef.current || !canvasRef.current) {
      return;
    }
    const rect = canvasRef.current.getBoundingClientRect();
    const dxPercent = ((e.clientX - dragOriginRef.current.pointerX) / rect.width) * 100;
    const dyPercent = ((e.clientY - dragOriginRef.current.pointerY) / rect.height) * 100;

    const nextX = Math.max(6, Math.min(94, dragOriginRef.current.startX + dxPercent));
    const nextY = Math.max(6, Math.min(94, dragOriginRef.current.startY + dyPercent));
    updateLayer(localId, { pos_x: nextX, pos_y: nextY });
  };

  const handlePointerUpLayer = () => {
    setDraggingId(null);
    dragOriginRef.current = null;
  };

  const handleModelFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const input = e.currentTarget;
    const file = input.files?.[0];
    if (!file) return;
    setUploadingModel(true);
    try {
      await onAddModelPhoto(file);
      setTryOnResultUrl(null);
    } finally {
      setUploadingModel(false);
      input.value = "";
    }
  };

  const handleSaveSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!lookName.trim() || layers.length === 0) return;
    setSavingLook(true);
    try {
      await onSaveLook({
        name: lookName.trim(),
        occasion: lookOccasion.trim(),
        notes: lookNotes.trim(),
        tryOnDataUrl: tryOnResultUrl,
        modelImagePath: activeModel.image_path,
      });
      setSaveOpen(false);
      setLookName("");
      setLookOccasion("");
      setLookNotes("");
    } finally {
      setSavingLook(false);
    }
  };

  const providerLabel =
    tryOnProvider === "openai"
      ? "GPT IMAGE"
      : tryOnProvider === "gemini"
      ? "GEMINI"
      : tryOnProvider === "qwen-edit"
      ? "QWEN IA"
      : "IA";

  return (
    <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,440px)_1fr] lg:items-start">
      {/* Card 1: Modelo Lais Leal (sempre visível no topo no celular) */}
      <div ref={modelCardRef} className="scroll-mt-24 space-y-3">
        <div className="glass-surface-strong rounded-[32px] p-3.5 sm:p-4">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div>
              <span className="font-mono-tag text-[10px] font-bold uppercase tracking-wider text-[#d6126b]">
                Provador Realista
              </span>
              <h2 className="font-display text-lg font-extrabold text-[#3b0d23]">
                Modelo: Lais Leal
              </h2>
            </div>

            <div className="flex items-center gap-1.5">
              <div className="flex rounded-full bg-white/65 p-0.5 text-[11px] font-bold">
                <button
                  type="button"
                  onClick={() => setStudioMode("ai")}
                  className={`rounded-full px-3 py-1 transition ${
                    studioMode === "ai"
                      ? "bg-[#ff2e8b] text-white"
                      : "text-[#7d3b59]"
                  }`}
                >
                  Provador IA
                </button>
                <button
                  type="button"
                  onClick={() => setStudioMode("manual")}
                  className={`rounded-full px-3 py-1 transition ${
                    studioMode === "manual"
                      ? "bg-[#ff2e8b] text-white"
                      : "text-[#7d3b59]"
                  }`}
                >
                  Manual
                </button>
              </div>

              <div className="glass-pill relative inline-flex cursor-pointer items-center gap-1 overflow-hidden rounded-full px-3 py-1.5 text-xs font-bold text-[#3b0d23] active:scale-95">
                <Camera className="h-3.5 w-3.5 text-[#ff2e8b]" />
                <span>{uploadingModel ? "..." : "+ Foto"}</span>
                <input
                  type="file"
                  accept="image/*,.heic,.heif"
                  onChange={handleModelFile}
                  disabled={uploadingModel}
                  aria-label="Adicionar nova foto de modelo"
                  className="absolute inset-0 z-10 h-full w-full cursor-pointer opacity-0"
                />
              </div>

              {!activeModel.is_builtin && (
                <button
                  type="button"
                  onClick={() => {
                    setTryOnResultUrl(null);
                    void onDeleteModelPhoto(activeModel);
                  }}
                  title="Remover esta foto de modelo"
                  className="glass-pill flex h-8 w-8 items-center justify-center rounded-full text-rose-600 active:scale-95"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          </div>

          {/* Canvas da Modelo + Seletor Lateral de Fotos */}
          <div
            ref={canvasRef}
            onClick={() => setSelectedLocalId(null)}
            className="relative aspect-[3/4] w-full overflow-hidden rounded-[26px] border-2 border-white/90 bg-[#ffeaf3] shadow-inner"
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={
                studioMode === "ai" && tryOnResultUrl
                  ? tryOnResultUrl
                  : activeModel.resolved_url || "/models/lais-frontal.jpg"
              }
              alt={activeModel.label}
              draggable={false}
              className="pointer-events-none h-full w-full select-none object-cover object-top"
            />

            {modelPhotos.length > 1 && !generatingTryOn && (
              <>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    handleCycleModel(-1);
                  }}
                  aria-label="Foto de modelo anterior"
                  className="glass-surface-strong absolute top-1/2 left-2.5 z-20 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full text-[#3b0d23] transition active:scale-90"
                >
                  <ChevronLeft className="h-5 w-5" />
                </button>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    handleCycleModel(1);
                  }}
                  aria-label="Próxima foto de modelo"
                  className="glass-surface-strong absolute top-1/2 right-2.5 z-20 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full text-[#3b0d23] transition active:scale-90"
                >
                  <ChevronRight className="h-5 w-5" />
                </button>

                <div className="pointer-events-none absolute inset-x-0 bottom-3 z-20 flex flex-col items-center gap-1.5">
                  <span className="glass-surface-strong rounded-full px-3 py-1 text-[11px] font-bold text-[#3b0d23]">
                    {activeModel.label} ({activeModelIndex + 1}/{modelPhotos.length})
                  </span>
                  <div className="pointer-events-auto flex items-center gap-1.5">
                    {modelPhotos.map((mp, idx) => (
                      <button
                        key={mp.id}
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setTryOnResultUrl(null);
                          setActiveModelIndex(idx);
                        }}
                        aria-label={`Selecionar ${mp.label}`}
                        className={`h-2 rounded-full transition-all ${
                          idx === activeModelIndex
                            ? "w-5 bg-[#ff2e8b]"
                            : "w-2 bg-white/80"
                        }`}
                      />
                    ))}
                  </div>
                </div>
              </>
            )}

            {studioMode === "ai" && tryOnResultUrl && (
              <div className="absolute top-3 left-3 z-20 flex items-center gap-1.5">
                <span className="glass-surface-strong font-mono-tag rounded-full px-3 py-1 text-[10px] font-bold text-[#d6126b]">
                  ✨ VESTIDA ({providerLabel})
                </span>
                <button
                  type="button"
                  onClick={() => setTryOnResultUrl(null)}
                  className="glass-surface-strong rounded-full px-2.5 py-1 text-[10px] font-bold text-[#3b0d23]"
                >
                  Ver Original
                </button>
              </div>
            )}

            {generatingTryOn && (
              <div className="absolute inset-0 z-30 flex flex-col items-center justify-center gap-3 bg-[#3b0d23]/50 p-6 text-center text-white backdrop-blur-sm">
                <Sparkles className="h-8 w-8 animate-spin text-pink-200" />
                <div>
                  <p className="font-display text-base font-extrabold">
                    Vestindo a Lais com IA...
                  </p>
                  <p className="mt-1 text-xs text-pink-100">
                    Analisando categoria, caimento e textura das peças selecionadas.
                  </p>
                </div>
              </div>
            )}

            {/* Modo Colagem Manual opcional */}
            {studioMode === "manual" &&
              [...layers]
                .sort((a, b) => a.z_index - b.z_index)
                .map((layer) => {
                  const garment = itemMap.get(layer.wardrobe_item_id);
                  if (!garment) return null;

                  const imgSrc =
                    layer.use_cutout && garment.cutout_url
                      ? garment.cutout_url
                      : garment.original_url;
                  const isSelected = selectedLocalId === layer.localId;

                  return (
                    <div
                      key={layer.localId}
                      onPointerDown={(e) => handlePointerDownLayer(e, layer)}
                      onPointerMove={(e) => handlePointerMoveLayer(e, layer.localId)}
                      onPointerUp={handlePointerUpLayer}
                      onPointerCancel={handlePointerUpLayer}
                      onClick={(e) => e.stopPropagation()}
                      style={{
                        left: `${layer.pos_x}%`,
                        top: `${layer.pos_y}%`,
                        zIndex: layer.z_index,
                        touchAction: "none",
                        transform: `translate(-50%, -50%) scale(${layer.scale}) rotate(${layer.rotation}deg)`,
                      }}
                      className={`control-noselect absolute w-36 cursor-grab active:cursor-grabbing sm:w-44 ${
                        isSelected
                          ? "rounded-2xl ring-2 ring-[#ff2e8b] ring-offset-2 ring-offset-white/60"
                          : ""
                      }`}
                    >
                      {imgSrc && (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={imgSrc}
                          alt={garment.name}
                          draggable={false}
                          className="pointer-events-none h-auto w-full select-none object-contain drop-shadow-[0_10px_18px_rgba(59,13,35,0.28)]"
                        />
                      )}
                    </div>
                  );
                })}
          </div>

          {tryOnError && (
            <div className="mt-3 rounded-2xl border border-rose-300 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-800">
              {tryOnError}
            </div>
          )}

          <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => {
                setLayers([]);
                setTryOnResultUrl(null);
                setSelectedLocalId(null);
              }}
              disabled={layers.length === 0 && !tryOnResultUrl}
              className="glass-pill inline-flex items-center gap-1.5 rounded-full px-3.5 py-2 text-xs font-bold text-[#7d3b59] disabled:opacity-45 active:scale-95"
            >
              <Eraser className="h-3.5 w-3.5" />
              Limpar
            </button>

            <button
              type="button"
              onClick={() => setSaveOpen(true)}
              disabled={layers.length === 0}
              className="barbie-gradient-btn inline-flex items-center gap-1.5 rounded-full px-5 py-2.5 text-xs font-bold disabled:opacity-45"
            >
              <BookmarkCheck className="h-4 w-4" />
              Salvar Look com Nome
            </button>
          </div>
        </div>

        {/* Controles finos no modo manual */}
        <AnimatePresence>
          {studioMode === "manual" && selectedLayer && (
            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 10 }}
              className="glass-surface rounded-[26px] p-4"
            >
              <div className="mb-3 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Layers className="h-4 w-4 text-[#ff2e8b]" />
                  <span className="text-xs font-bold text-[#3b0d23]">
                    {itemMap.get(selectedLayer.wardrobe_item_id)?.name || "Peça"}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => removeLayer(selectedLayer.localId)}
                  className="inline-flex items-center gap-1 rounded-full bg-rose-100 px-2.5 py-1 text-[11px] font-bold text-rose-700 active:scale-95"
                >
                  <Trash2 className="h-3 w-3" />
                  Remover
                </button>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <div className="mb-1 flex justify-between text-[11px] font-semibold text-[#7d3b59]">
                    <span>Tamanho</span>
                    <span>{Math.round(selectedLayer.scale * 100)}%</span>
                  </div>
                  <input
                    type="range"
                    min="0.35"
                    max="1.8"
                    step="0.05"
                    value={selectedLayer.scale}
                    onChange={(e) =>
                      updateLayer(selectedLayer.localId, {
                        scale: Number(e.target.value),
                      })
                    }
                    className="w-full accent-[#ff2e8b]"
                  />
                </div>

                <div>
                  <div className="mb-1 flex justify-between text-[11px] font-semibold text-[#7d3b59]">
                    <span>Inclinação</span>
                    <span>{Math.round(selectedLayer.rotation)}°</span>
                  </div>
                  <input
                    type="range"
                    min="-45"
                    max="45"
                    step="1"
                    value={selectedLayer.rotation}
                    onChange={(e) =>
                      updateLayer(selectedLayer.localId, {
                        rotation: Number(e.target.value),
                      })
                    }
                    className="w-full accent-[#ff2e8b]"
                  />
                </div>
              </div>

              <div className="mt-3 flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() =>
                    updateLayer(selectedLayer.localId, {
                      z_index: selectedLayer.z_index + 1,
                    })
                  }
                  className="glass-pill inline-flex items-center gap-1 rounded-full px-3 py-1.5 text-[11px] font-bold text-[#3b0d23]"
                >
                  <ArrowUp className="h-3 w-3" /> Frente
                </button>
                <button
                  type="button"
                  onClick={() =>
                    updateLayer(selectedLayer.localId, {
                      z_index: Math.max(1, selectedLayer.z_index - 1),
                    })
                  }
                  className="glass-pill inline-flex items-center gap-1 rounded-full px-3 py-1.5 text-[11px] font-bold text-[#3b0d23]"
                >
                  <ArrowDown className="h-3 w-3" /> Trás
                </button>
                <button
                  type="button"
                  onClick={() =>
                    updateLayer(selectedLayer.localId, {
                      rotation: selectedLayer.rotation - 5,
                    })
                  }
                  className="glass-pill inline-flex items-center gap-1 rounded-full px-3 py-1.5 text-[11px] font-bold text-[#3b0d23]"
                >
                  <RotateCcw className="h-3 w-3" /> -5°
                </button>
                <button
                  type="button"
                  onClick={() =>
                    updateLayer(selectedLayer.localId, {
                      rotation: selectedLayer.rotation + 5,
                    })
                  }
                  className="glass-pill inline-flex items-center gap-1 rounded-full px-3 py-1.5 text-[11px] font-bold text-[#3b0d23]"
                >
                  <RotateCw className="h-3 w-3" /> +5°
                </button>

                {itemMap.get(selectedLayer.wardrobe_item_id)?.cutout_url && (
                  <button
                    type="button"
                    onClick={() =>
                      updateLayer(selectedLayer.localId, {
                        use_cutout: !selectedLayer.use_cutout,
                      })
                    }
                    className="glass-pill inline-flex items-center gap-1 rounded-full px-3 py-1.5 text-[11px] font-bold text-[#d6126b]"
                  >
                    <Scissors className="h-3 w-3" />
                    {selectedLayer.use_cutout ? "Usando Recorte" : "Usando Original"}
                  </button>
                )}
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* Card 2 UNIFICADO: Selecione seu Look com seu Closet + Botão Vestir Look */}
      <div className="glass-surface rounded-[32px] p-4 sm:p-5">
        <div className="mb-3 flex items-center justify-between gap-2">
          <div>
            <span className="font-mono-tag text-[10px] font-bold uppercase tracking-wider text-[#d6126b]">
              Montar Look ({selectedGarments.length} selecionada
              {selectedGarments.length === 1 ? "" : "s"})
            </span>
            <h3 className="font-display text-lg font-extrabold text-[#3b0d23]">
              Selecione seu Look com seu Closet
            </h3>
          </div>
          <button
            type="button"
            onClick={onOpenScanner}
            className="glass-pill inline-flex shrink-0 items-center gap-1 rounded-full px-3.5 py-2 text-xs font-bold text-[#d6126b] active:scale-95"
          >
            <Plus className="h-3.5 w-3.5" />
            Nova Peça
          </button>
        </div>

        {/* Peças selecionadas em chips compactos */}
        {selectedGarments.length > 0 && (
          <div className="mb-3 flex flex-wrap gap-2">
            {selectedGarments.map(({ layer, garment }) => (
              <span
                key={layer.localId}
                className="inline-flex items-center gap-1.5 rounded-full bg-white/85 py-1 pr-2 pl-1.5 text-xs font-bold text-[#3b0d23] shadow-sm"
              >
                {garment.display_url && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={garment.display_url}
                    alt={garment.name}
                    className="h-6 w-6 rounded-full bg-pink-50 object-contain"
                  />
                )}
                <span className="max-w-[130px] truncate">{garment.name}</span>
                <button
                  type="button"
                  onClick={() => removeLayer(layer.localId)}
                  aria-label={`Remover ${garment.name}`}
                  className="flex h-4 w-4 items-center justify-center rounded-full bg-pink-100 text-[#d6126b]"
                >
                  <X className="h-3 w-3" />
                </button>
              </span>
            ))}
          </div>
        )}

        {/* Botão Vestir Look */}
        <div className="mb-4">
          <button
            type="button"
            onClick={() => void handleGenerateTryOn()}
            disabled={selectedGarments.length === 0 || generatingTryOn}
            className="barbie-gradient-btn flex w-full items-center justify-center gap-2 rounded-full py-3.5 text-sm font-bold disabled:opacity-45"
          >
            {generatingTryOn ? (
              <>
                <Sparkles className="h-4 w-4 animate-spin" />
                Vestindo na Lais...
              </>
            ) : (
              <>
                <Wand2 className="h-4 w-4" />
                Vestir Look na Lais (IA)
              </>
            )}
          </button>
        </div>

        {/* Grade de Peças do Closet */}
        {items.length === 0 ? (
          <div className="rounded-[24px] border border-dashed border-pink-300 bg-white/45 p-8 text-center">
            <Sparkles className="mx-auto mb-2 h-8 w-8 text-[#ff2e8b]" />
            <p className="text-sm font-bold text-[#3b0d23]">
              Seu closet ainda não tem peças
            </p>
            <p className="mt-1 text-xs text-[#7d3b59]">
              Adicione camisas, shorts, vestidos ou sapatos para vestir na Lais.
            </p>
            <button
              type="button"
              onClick={onOpenScanner}
              className="barbie-gradient-btn mt-4 inline-flex items-center gap-2 rounded-full px-5 py-2.5 text-xs font-bold"
            >
              <Plus className="h-4 w-4" />
              Adicionar Primeira Peça
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            {items.map((item) => {
              const cat =
                CLOTHING_CATEGORIES.find((c) => c.id === item.category) ||
                CLOTHING_CATEGORIES[0];
              const isSelected = layers.some(
                (l) => l.wardrobe_item_id === item.id
              );

              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => toggleItemInLook(item)}
                  className={`group relative flex flex-col overflow-hidden rounded-[22px] border p-2.5 text-left transition active:scale-95 ${
                    isSelected
                      ? "border-[#ff2e8b] bg-pink-50/90 ring-2 ring-[#ff2e8b]/35"
                      : "border-white/85 bg-white/75"
                  }`}
                >
                  <div
                    className={`relative mb-2 aspect-square w-full overflow-hidden rounded-2xl ${
                      item.cutout_url ? "cutout-checker bg-white/55" : "bg-white/80"
                    }`}
                  >
                    {item.display_url && (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={item.display_url}
                        alt={item.name}
                        className={`h-full w-full ${
                          item.cutout_url
                            ? "object-contain p-1.5 drop-shadow-sm"
                            : "object-cover"
                        }`}
                      />
                    )}
                    {isSelected && (
                      <span className="absolute top-1.5 right-1.5 flex h-6 w-6 items-center justify-center rounded-full bg-[#ff2e8b] text-white shadow">
                        <Check className="h-3.5 w-3.5" />
                      </span>
                    )}
                  </div>
                  <p className="truncate text-xs font-bold text-[#3b0d23]">
                    {item.name}
                  </p>
                  <p className="truncate text-[10px] font-medium text-[#7d3b59]">
                    {cat.emoji} {cat.label}
                  </p>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Modal Resultado Imediato do Look (aparece direto na tela sem precisar subir!) */}
      <AnimatePresence>
        {resultModalOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-center justify-center bg-[#3b0d23]/55 p-3 backdrop-blur-md"
            onClick={() => {
              if (!generatingTryOn) setResultModalOpen(false);
            }}
          >
            <motion.div
              initial={{ y: 30, opacity: 0, scale: 0.96 }}
              animate={{ y: 0, opacity: 1, scale: 1 }}
              exit={{ y: 30, opacity: 0, scale: 0.96 }}
              transition={{ type: "spring", stiffness: 360, damping: 28 }}
              onClick={(e) => e.stopPropagation()}
              className="glass-surface-strong scroll-contain safe-pb max-h-[92dvh] w-full max-w-md overflow-y-auto rounded-[34px] p-4 sm:p-5"
            >
              <div className="mb-3 flex items-center justify-between gap-2">
                <div>
                  <span className="font-mono-tag text-[10px] font-bold uppercase tracking-wider text-[#d6126b]">
                    {generatingTryOn
                      ? "Provador IA em andamento"
                      : tryOnError
                      ? "Aviso do Provador"
                      : `Look Pronto • ${providerLabel}`}
                  </span>
                  <h3 className="font-display text-lg font-extrabold text-[#3b0d23]">
                    {generatingTryOn ? "Vestindo a Lais..." : "Resultado na Modelo"}
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setResultModalOpen(false)}
                  disabled={generatingTryOn}
                  aria-label="Fechar resultado"
                  className="flex h-9 w-9 items-center justify-center rounded-full bg-white/80 text-[#7d3b59] disabled:opacity-40"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="relative aspect-[3/4] w-full overflow-hidden rounded-[24px] border-2 border-white bg-[#ffeaf3]">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={
                    tryOnResultUrl && !generatingTryOn
                      ? tryOnResultUrl
                      : activeModel.resolved_url || "/models/lais-frontal.jpg"
                  }
                  alt="Resultado do Look na Lais"
                  className="h-full w-full object-cover object-top"
                />

                {generatingTryOn && (
                  <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-[#3b0d23]/55 p-6 text-center text-white backdrop-blur-sm">
                    <Sparkles className="h-9 w-9 animate-spin text-pink-200" />
                    <div>
                      <p className="font-display text-base font-extrabold">
                        Montando o look editorial na Lais...
                      </p>
                      <p className="mt-1 text-xs text-pink-100">
                        Ajustando peças, postura dos braços, luz e caimento.
                      </p>
                    </div>
                  </div>
                )}
              </div>

              {tryOnError && !generatingTryOn && (
                <div className="mt-3 rounded-2xl border border-rose-300 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-800">
                  {tryOnError}
                </div>
              )}

              {!generatingTryOn &&
                (() => {
                  const seen = new Set<string>();
                  const linkedGarments: WardrobeItem[] = [];
                  for (const { garment } of selectedGarments) {
                    if (seen.has(garment.id)) continue;
                    seen.add(garment.id);
                    if (garment.reference_link?.trim()) {
                      linkedGarments.push(garment);
                    }
                  }
                  if (linkedGarments.length === 0) return null;
                  return (
                    <div className="mt-3 space-y-1.5 rounded-2xl border border-pink-200/75 bg-white/80 p-3">
                      <p className="font-mono-tag text-[10px] font-bold uppercase tracking-wider text-[#d6126b]">
                        Peças vinculadas neste look
                      </p>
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

              {!generatingTryOn && (
                <div className="mt-4 flex flex-col gap-2">
                  {tryOnResultUrl && !tryOnError && (
                    <button
                      type="button"
                      onClick={() => {
                        setResultModalOpen(false);
                        setSaveOpen(true);
                      }}
                      className="barbie-gradient-btn flex w-full items-center justify-center gap-2 rounded-full py-3 text-sm font-bold"
                    >
                      <BookmarkCheck className="h-4 w-4" />
                      Salvar Look com Nome
                    </button>
                  )}
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => void handleGenerateTryOn()}
                      className="glass-pill flex items-center justify-center gap-1.5 rounded-full py-2.5 text-xs font-bold text-[#d6126b]"
                    >
                      <Wand2 className="h-3.5 w-3.5" />
                      Gerar de Novo
                    </button>
                    <button
                      type="button"
                      onClick={() => setResultModalOpen(false)}
                      className="glass-pill flex items-center justify-center gap-1.5 rounded-full py-2.5 text-xs font-bold text-[#3b0d23]"
                    >
                      Escolher Peças
                    </button>
                  </div>
                </div>
              )}
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Modal Salvar Look */}
      <AnimatePresence>
        {saveOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-end justify-center bg-[#3b0d23]/40 p-3 backdrop-blur-sm sm:items-center"
            onClick={() => setSaveOpen(false)}
          >
            <motion.div
              initial={{ y: 40, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: 40, opacity: 0 }}
              onClick={(e) => e.stopPropagation()}
              className="glass-surface-strong safe-pb w-full max-w-md rounded-[32px] p-6"
            >
              <div className="mb-4 flex items-center justify-between">
                <h3 className="font-display text-xl font-extrabold text-[#3b0d23]">
                  Salvar Look Montado
                </h3>
                <button
                  type="button"
                  onClick={() => setSaveOpen(false)}
                  className="flex h-9 w-9 items-center justify-center rounded-full bg-white/80 text-[#7d3b59]"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <form onSubmit={handleSaveSubmit} className="space-y-4">
                <div>
                  <label className="mb-1 block text-xs font-bold text-[#7d3b59]">
                    Nome do Look *
                  </label>
                  <input
                    type="text"
                    required
                    value={lookName}
                    onChange={(e) => setLookName(e.target.value)}
                    placeholder="Ex: Jantar Romântico Barbie"
                    className="w-full rounded-2xl border border-white/85 bg-white/75 px-4 py-3 text-base text-[#3b0d23] focus:border-[#ff2e8b] focus:outline-none"
                  />
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-bold text-[#7d3b59]">
                    Ocasião
                  </label>
                  <div className="mb-2 flex flex-wrap gap-1.5">
                    {OCCASION_CHIPS.map((occ) => (
                      <button
                        key={occ}
                        type="button"
                        onClick={() => setLookOccasion(occ)}
                        className={`rounded-full px-3 py-1 text-xs font-bold transition ${
                          lookOccasion === occ
                            ? "bg-[#ff2e8b] text-white"
                            : "bg-white/75 text-[#7d3b59]"
                        }`}
                      >
                        {occ}
                      </button>
                    ))}
                  </div>
                  <input
                    type="text"
                    value={lookOccasion}
                    onChange={(e) => setLookOccasion(e.target.value)}
                    placeholder="Ou digite outra ocasião..."
                    className="w-full rounded-2xl border border-white/85 bg-white/75 px-4 py-2.5 text-base text-[#3b0d23] focus:border-[#ff2e8b] focus:outline-none"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-bold text-[#7d3b59]">
                    Observações (opcional)
                  </label>
                  <textarea
                    rows={2}
                    value={lookNotes}
                    onChange={(e) => setLookNotes(e.target.value)}
                    placeholder="Ex: Usar com cabelo preso e brinco dourado"
                    className="w-full rounded-2xl border border-white/85 bg-white/75 px-4 py-2.5 text-base text-[#3b0d23] focus:border-[#ff2e8b] focus:outline-none"
                  />
                </div>

                <button
                  type="submit"
                  disabled={savingLook || !lookName.trim()}
                  className="barbie-gradient-btn flex w-full items-center justify-center gap-2 rounded-full py-3.5 text-sm font-bold disabled:opacity-50"
                >
                  <BookmarkCheck className="h-4 w-4" />
                  {savingLook ? "Salvando Look..." : "Salvar no Lookbook"}
                </button>
              </form>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
