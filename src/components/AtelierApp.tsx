"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  BookHeart,
  LogOut,
  Plus,
  Search,
  Shirt,
  Sparkles,
  Wand2,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import {
  addCustomModelPhoto,
  createWardrobeItem,
  deleteCustomModelPhoto,
  deleteSavedLook,
  deleteWardrobeItem,
  fetchCustomModelPhotos,
  fetchSavedLooks,
  fetchStylistMessages,
  fetchUserProfile,
  fetchWardrobeItems,
  insertStylistMessage,
  saveItemCutout,
  saveLookToDatabase,
  updateSavedLookName,
  updateWardrobeItemMeta,
} from "@/lib/wardrobe-service";
import {
  removeBackgroundClean,
  resizeImageToBlob,
} from "@/lib/image-processing";
import {
  BUILTIN_MODEL_PHOTOS,
  CLOTHING_CATEGORIES,
  type ClothingCategory,
  type CollageLayer,
  type GarmentMeasurements,
  type ModelPhotoOption,
  type SavedLook,
  type StylistMessage,
  type UserProfile,
  type WardrobeItem,
} from "@/types/wardrobe";
import { AuthScreen } from "@/components/auth/AuthScreen";
import { InstallAppButton } from "@/components/pwa/InstallAppButton";
import { InstallAppModal } from "@/components/pwa/InstallAppModal";
import { GarmentCard } from "@/components/closet/GarmentCard";
import { ScannerModal } from "@/components/closet/ScannerModal";
import { CollageStudio } from "@/components/studio/CollageStudio";
import { SavedLooksGallery } from "@/components/looks/SavedLooksGallery";
import { StylistChat } from "@/components/stylist/StylistChat";
import { LunaMascot } from "@/components/mascot/LunaMascot";
import { pickRandomLunaPhrase, type LunaMood } from "@/lib/luna-phrases";

type ActiveTab = "closet" | "studio" | "looks" | "stylist";

export function AtelierApp() {
  const [authReady, setAuthReady] = useState(false);
  const [userId, setUserId] = useState<string | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);

  const [activeTab, setActiveTab] = useState<ActiveTab>("closet");
  const [items, setItems] = useState<WardrobeItem[]>([]);
  const [looks, setLooks] = useState<SavedLook[]>([]);
  const [messages, setMessages] = useState<StylistMessage[]>([]);
  const [layers, setLayers] = useState<CollageLayer[]>([]);
  const [tryOnResultUrl, setTryOnResultUrl] = useState<string | null>(null);
  const [modelPhotos, setModelPhotos] =
    useState<ModelPhotoOption[]>(BUILTIN_MODEL_PHOTOS);
  const [activeModelIndex, setActiveModelIndex] = useState(0);

  const [scannerOpen, setScannerOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [categoryFilter, setCategoryFilter] = useState<ClothingCategory | "all">(
    "all"
  );
  const [toast, setToast] = useState<string | null>(null);

  const [lunaVisible, setLunaVisible] = useState(false);
  const [lunaMood, setLunaMood] = useState<LunaMood>("building");
  const [lunaPhrase, setLunaPhrase] = useState("Tá linda, Mamãee! 💖");
  const [lunaPhotoIndex, setLunaPhotoIndex] = useState(0);
  const prevLayerCountRef = React.useRef(0);
  const lunaTimerRef = React.useRef<ReturnType<typeof setTimeout> | null>(null);

  const triggerLuna = useCallback((mood: LunaMood) => {
    setLunaMood(mood);
    setLunaPhrase((current) => {
      const next = pickRandomLunaPhrase(mood, current);
      setLunaPhotoIndex(next.photoIndex);
      return next.phrase;
    });
    setLunaVisible(true);

    if (lunaTimerRef.current) {
      clearTimeout(lunaTimerRef.current);
    }
    lunaTimerRef.current = setTimeout(() => {
      setLunaVisible(false);
    }, 7000);
  }, []);

  useEffect(() => {
    return () => {
      if (lunaTimerRef.current) clearTimeout(lunaTimerRef.current);
    };
  }, []);

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: "smooth" });
  }, [activeTab]);

  useEffect(() => {
    if (layers.length > prevLayerCountRef.current) {
      triggerLuna("building");
    }
    prevLayerCountRef.current = layers.length;
  }, [layers.length, triggerLuna]);

  const showToast = useCallback((text: string) => {
    setToast(text);
    setTimeout(() => {
      setToast((prev) => (prev === text ? null : prev));
    }, 3200);
  }, []);

  const loadWorkspaceData = useCallback(async (uid: string) => {
    const [prof, wardrobe, savedLooks, chat, customModels] = await Promise.all([
      fetchUserProfile(uid),
      fetchWardrobeItems(uid),
      fetchSavedLooks(uid),
      fetchStylistMessages(uid),
      fetchCustomModelPhotos(uid),
    ]);
    setProfile(prof);
    setItems(wardrobe);
    setLooks(savedLooks);
    setMessages(chat);
    setModelPhotos([...BUILTIN_MODEL_PHOTOS, ...customModels]);
    setActiveModelIndex(0);
  }, []);

  useEffect(() => {
    const supabase = createClient();

    supabase.auth.getSession().then(({ data }) => {
      const uid = data.session?.user?.id ?? null;
      setUserId(uid);
      setAuthReady(true);
      if (uid) {
        void loadWorkspaceData(uid);
      }
    });

    const { data: listener } = supabase.auth.onAuthStateChange(
      (_event, session) => {
        const uid = session?.user?.id ?? null;
        setUserId(uid);
        setAuthReady(true);
        if (uid) {
          void loadWorkspaceData(uid);
        } else {
          setProfile(null);
          setItems([]);
          setLooks([]);
          setMessages([]);
          setLayers([]);
        }
      }
    );

    return () => {
      listener.subscription.unsubscribe();
    };
  }, [loadWorkspaceData]);

  const filteredItems = useMemo(() => {
    return items.filter((item) => {
      const matchCategory =
        categoryFilter === "all" || item.category === categoryFilter;
      const q = searchQuery.trim().toLowerCase();
      const matchQuery =
        !q ||
        item.name.toLowerCase().includes(q) ||
        (item.brand || "").toLowerCase().includes(q) ||
        (item.reference_link || "").toLowerCase().includes(q) ||
        Object.values(item.measurements_data || {})
          .join(" ")
          .toLowerCase()
          .includes(q);
      return matchCategory && matchQuery;
    });
  }, [items, categoryFilter, searchQuery]);

  const onCanvasIds = useMemo(
    () => new Set(layers.map((l) => l.wardrobe_item_id)),
    [layers]
  );

  const handleSignOut = async () => {
    const supabase = createClient();
    await supabase.auth.signOut({ scope: "local" });
  };

  const handleSaveNewItem = async (payload: {
    name: string;
    brand: string;
    category: ClothingCategory;
    measurements_data: GarmentMeasurements;
    reference_link: string;
    occasions: string[];
    originalBlob: Blob;
  }) => {
    if (!userId) return;
    const created = await createWardrobeItem({
      userId,
      ...payload,
    });
    setItems((prev) => [created, ...prev]);
    showToast(`"${created.name}" adicionada ao closet!`);
    triggerLuna("closet");
  };

  const handlePrettifyExisting = async (item: WardrobeItem) => {
    if (!userId || !item.original_url) return;
    try {
      const cutoutBlob = await removeBackgroundClean(item.original_url);
      const { cutoutPath, cutoutUrl } = await saveItemCutout(
        userId,
        item.id,
        cutoutBlob
      );
      setItems((prev) =>
        prev.map((it) =>
          it.id === item.id
            ? {
                ...it,
                cutout_image_path: cutoutPath,
                cutout_url: cutoutUrl,
                display_url: cutoutUrl,
                is_prettified: true,
              }
            : it
        )
      );
      showToast(`Fundo removido de "${item.name}" ✨`);
    } catch {
      showToast("Não foi possível recortar esta peça agora.");
    }
  };

  const handleUpdateMeta = async (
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
  ) => {
    if (!userId) return;
    await updateWardrobeItemMeta(userId, itemId, patch);
    setItems((prev) =>
      prev.map((it) => (it.id === itemId ? { ...it, ...patch } : it))
    );
    showToast("Peça atualizada!");
  };

  const handleDeleteItem = async (item: WardrobeItem) => {
    if (!userId) return;
    await deleteWardrobeItem(userId, item);
    setItems((prev) => prev.filter((it) => it.id !== item.id));
    setLayers((prev) => prev.filter((l) => l.wardrobe_item_id !== item.id));
    showToast(`"${item.name}" removida.`);
  };

  const handleAddToCollageAndOpen = (item: WardrobeItem) => {
    const meta =
      CLOTHING_CATEGORIES.find((c) => c.id === item.category) ||
      CLOTHING_CATEGORIES[0];
    const maxZ = layers.reduce((acc, l) => Math.max(acc, l.z_index), 0);

    setLayers((prev) => [
      ...prev,
      {
        localId: `${item.id}-${Date.now()}`,
        wardrobe_item_id: item.id,
        pos_x: meta.defaultPos.x,
        pos_y: meta.defaultPos.y,
        scale: meta.defaultPos.scale,
        rotation: 0,
        z_index: Math.max(meta.defaultPos.zIndex, maxZ + 1),
        use_cutout: Boolean(item.cutout_url),
      },
    ]);
    setActiveTab("studio");
    showToast(`"${item.name}" colocada na modelo!`);
  };

  const handleAddModelPhoto = async (file: File) => {
    if (!userId) return;
    try {
      const resized = await resizeImageToBlob(file, 1200, "image/jpeg", 0.88);
      const customCount = modelPhotos.filter((m) => !m.is_builtin).length + 1;
      const added = await addCustomModelPhoto(resized, `Minha Foto ${customCount}`);
      setModelPhotos((prev) => {
        const next = [...prev, added];
        setActiveModelIndex(next.length - 1);
        return next;
      });
      showToast("Nova foto da modelo salva!");
    } catch (err) {
      showToast(
        err instanceof Error
          ? err.message
          : "Não foi possível salvar a foto da modelo."
      );
    }
  };

  const handleDeleteModelPhoto = async (photo: ModelPhotoOption) => {
    if (!userId || photo.is_builtin) return;
    try {
      await deleteCustomModelPhoto(photo);
      setModelPhotos((prev) => prev.filter((p) => p.id !== photo.id));
      setActiveModelIndex(0);
      showToast("Foto da modelo removida.");
    } catch {
      showToast("Não foi possível remover a foto.");
    }
  };

  const handleSaveLook = async (payload: {
    name: string;
    occasion: string;
    notes: string;
    tryOnDataUrl: string | null;
    modelImagePath: string;
  }) => {
    if (!userId || layers.length === 0) return;
    const saved = await saveLookToDatabase({
      userId,
      name: payload.name,
      occasion: payload.occasion,
      notes: payload.notes,
      modelImagePath: payload.modelImagePath || "/models/lais-frontal.jpg",
      tryOnDataUrl: payload.tryOnDataUrl,
      layers,
    });
    setLooks((prev) => [saved, ...prev]);
    showToast(`Look "${saved.name}" salvo! 💖`);
    triggerLuna("saved");
    setActiveTab("looks");
  };

  const handleLoadLookInStudio = (look: SavedLook) => {
    const loadedLayers: CollageLayer[] = (look.look_items || []).map(
      (li, idx) => ({
        localId: `${li.wardrobe_item_id}-${Date.now()}-${idx}`,
        wardrobe_item_id: li.wardrobe_item_id,
        pos_x: li.pos_x,
        pos_y: li.pos_y,
        scale: li.scale,
        rotation: li.rotation,
        z_index: li.z_index,
        use_cutout: li.use_cutout,
      })
    );
    setLayers(loadedLayers);
    setTryOnResultUrl(
      look.model_image_path.includes("tryon-") && look.resolved_model_url
        ? look.resolved_model_url
        : null
    );
    setActiveTab("studio");
    showToast(`Look "${look.name}" aberto no estúdio!`);
  };

  const handleRenameLook = async (lookId: string, newName: string) => {
    if (!userId) return;
    const trimmed = newName.trim();
    if (!trimmed) return;
    await updateSavedLookName(userId, lookId, trimmed);
    setLooks((prev) =>
      prev.map((l) => (l.id === lookId ? { ...l, name: trimmed } : l))
    );
    showToast("Nome do look atualizado!");
  };

  const handleDeleteLook = async (lookId: string) => {
    if (!userId) return;
    await deleteSavedLook(userId, lookId);
    setLooks((prev) => prev.filter((l) => l.id !== lookId));
    showToast("Look excluído.");
  };

  const handleSendStylistMessage = async (prompt: string) => {
    if (!userId) return;
    const userMsgOptimistic: StylistMessage = {
      id: `temp-user-${Date.now()}`,
      role: "user",
      content: prompt,
      suggested_item_ids: [],
      occasion: "",
      created_at: new Date().toISOString(),
    };
    setMessages((prev) => [...prev, userMsgOptimistic]);

    const savedUser = await insertStylistMessage({
      userId,
      role: "user",
      content: prompt,
    });
    if (savedUser) {
      setMessages((prev) =>
        prev.map((m) => (m.id === userMsgOptimistic.id ? savedUser : m))
      );
    }

    const res = await fetch("/api/stylist", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ prompt }),
    });
    const data = (await res.json()) as {
      reply?: string;
      occasion?: string;
      suggestedItemIds?: string[];
      error?: string;
    };

    const replyText =
      data.reply || data.error || "Não consegui montar uma sugestão agora.";
    const suggestedIds = data.suggestedItemIds || [];
    const occasion = data.occasion || "";

    const savedAi = await insertStylistMessage({
      userId,
      role: "assistant",
      content: replyText,
      suggested_item_ids: suggestedIds,
      occasion,
    });

    const aiMsg: StylistMessage = savedAi || {
      id: `temp-ai-${Date.now()}`,
      role: "assistant",
      content: replyText,
      suggested_item_ids: suggestedIds,
      occasion,
      created_at: new Date().toISOString(),
    };
    setMessages((prev) => [...prev, aiMsg]);
  };

  const handleTrySuggestedLook = (itemIds: string[]) => {
    const newLayers: CollageLayer[] = [];
    itemIds.forEach((id, idx) => {
      const item = items.find((i) => i.id === id);
      if (!item) return;
      const meta =
        CLOTHING_CATEGORIES.find((c) => c.id === item.category) ||
        CLOTHING_CATEGORIES[0];
      newLayers.push({
        localId: `${item.id}-${Date.now()}-${idx}`,
        wardrobe_item_id: item.id,
        pos_x: meta.defaultPos.x,
        pos_y: meta.defaultPos.y,
        scale: meta.defaultPos.scale,
        rotation: 0,
        z_index: meta.defaultPos.zIndex + idx,
        use_cutout: Boolean(item.cutout_url),
      });
    });

    if (newLayers.length > 0) {
      setLayers(newLayers);
      setActiveTab("studio");
      showToast("Sugestão da Stylist aplicada na modelo! ✨");
    }
  };

  if (!authReady) {
    return (
      <div className="flex min-h-[100dvh] items-center justify-center">
        <div className="glass-surface-strong flex items-center gap-3 rounded-full px-6 py-3.5 text-sm font-bold text-[#d6126b]">
          <Sparkles className="h-5 w-5 animate-spin" />
          Carregando Atelier Lais Leal...
        </div>
      </div>
    );
  }

  if (!userId) {
    return (
      <>
        <AuthScreen onSuccess={() => undefined} />
        <InstallAppModal />
      </>
    );
  }

  const tabs: {
    id: ActiveTab;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
  }[] = [
    { id: "closet", label: "Closet", icon: Shirt },
    { id: "studio", label: "Modelo", icon: Wand2 },
    { id: "looks", label: "Looks", icon: BookHeart },
    { id: "stylist", label: "Stylist IA", icon: Sparkles },
  ];

  return (
    <div className="min-h-[100dvh] pb-28 sm:pb-10">
      {/* Header Flutuante Barbie Rose Glass */}
      <header className="sticky top-0 z-30 px-3 pt-2 safe-pt sm:px-6 sm:pt-4">
        <div className="glass-surface-strong mx-auto flex max-w-6xl items-center justify-between gap-3 rounded-full px-3.5 py-2 sm:px-5">
          <div className="flex items-center gap-3">
            <div className="h-10 w-10 overflow-hidden rounded-full border-2 border-white shadow-sm">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={
                  modelPhotos[activeModelIndex]?.resolved_url ||
                  "/models/lais-frontal.jpg"
                }
                alt="Lais Leal"
                className="h-full w-full object-cover object-top"
              />
            </div>
            <div>
              <h1 className="font-display text-sm font-extrabold leading-tight text-[#3b0d23] sm:text-base">
                Atelier {profile?.display_name || "Lais Leal"}
              </h1>
              <p className="font-mono-tag text-[10px] font-semibold text-[#d6126b]">
                @{profile?.username || "laisleal"} • {items.length} peças
              </p>
            </div>
          </div>

          {/* Navegação Desktop + Mascote Luna ao lado de Stylist IA */}
          <div className="hidden items-center gap-2 md:flex">
            <nav className="flex items-center gap-1 rounded-full bg-white/55 p-1">
              {tabs.map((tab) => {
                const Icon = tab.icon;
                const active = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setActiveTab(tab.id)}
                    className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-2 text-xs font-bold transition ${
                      active
                        ? "barbie-gradient-btn"
                        : "text-[#7d3b59] hover:text-[#3b0d23]"
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5" />
                    <span>{tab.label}</span>
                  </button>
                );
              })}
            </nav>

            <LunaMascot
              variant="inline-nav"
              visible={lunaVisible}
              phrase={lunaPhrase}
              photoIndex={lunaPhotoIndex}
              onNextPhrase={() => triggerLuna(lunaMood)}
              onDismiss={() => setLunaVisible(false)}
            />
          </div>

          <div className="flex items-center gap-2">
            <div className="hidden sm:block">
              <InstallAppButton variant="compact" />
            </div>
            <button
              type="button"
              onClick={() => void handleSignOut()}
              aria-label="Sair da conta"
              className="glass-pill flex h-9 w-9 items-center justify-center rounded-full text-[#7d3b59] active:scale-95"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        </div>

        <LunaMascot
          variant="mobile-bar"
          visible={lunaVisible}
          phrase={lunaPhrase}
          photoIndex={lunaPhotoIndex}
          onNextPhrase={() => triggerLuna(lunaMood)}
          onDismiss={() => setLunaVisible(false)}
        />
      </header>

      {/* Conteúdo Principal */}
      <main className="mx-auto mt-4 max-w-6xl px-3 sm:mt-6 sm:px-6">
        {activeTab === "closet" && (
          <section className="space-y-4">
            {/* Barra de Busca + Botão Escanear */}
            <div className="glass-surface flex flex-col gap-3 rounded-[28px] p-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex flex-1 items-center gap-2.5 rounded-full border border-white/85 bg-white/75 px-4 py-2.5">
                <Search className="h-4 w-4 shrink-0 text-[#d6126b]" />
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Buscar peça, marca ou medidas..."
                  className="w-full bg-transparent text-base text-[#3b0d23] placeholder:text-[#b47492] focus:outline-none"
                />
              </div>

              <button
                type="button"
                onClick={() => setScannerOpen(true)}
                className="barbie-gradient-btn inline-flex items-center justify-center gap-2 rounded-full px-5 py-3 text-sm font-bold"
              >
                <Plus className="h-4 w-4" />
                Escanear Roupa
              </button>
            </div>

            {/* Filtros por Categoria */}
            <div className="flex gap-2 overflow-x-auto pb-1">
              <button
                type="button"
                onClick={() => setCategoryFilter("all")}
                className={`shrink-0 rounded-full px-4 py-2 text-xs font-bold transition active:scale-95 ${
                  categoryFilter === "all"
                    ? "barbie-gradient-btn"
                    : "glass-pill text-[#7d3b59]"
                }`}
              >
                Todas ({items.length})
              </button>
              {CLOTHING_CATEGORIES.map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setCategoryFilter(cat.id)}
                  className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-4 py-2 text-xs font-bold transition active:scale-95 ${
                    categoryFilter === cat.id
                      ? "barbie-gradient-btn"
                      : "glass-pill text-[#3b0d23]"
                  }`}
                >
                  <span>{cat.emoji}</span>
                  <span>{cat.label}</span>
                </button>
              ))}
            </div>

            {/* Grid de Cards das Peças */}
            {filteredItems.length === 0 ? (
              <div className="glass-surface rounded-[32px] p-10 text-center">
                <div className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-[#ff66b2] to-[#d6126b] text-white shadow-lg shadow-pink-500/25">
                  <Shirt className="h-7 w-7" />
                </div>
                <h2 className="font-display text-xl font-extrabold text-[#3b0d23]">
                  {items.length === 0
                    ? "Seu Closet Virtual está pronto!"
                    : "Nenhuma peça encontrada"}
                </h2>
                <p className="mx-auto mt-1.5 max-w-md text-sm text-[#7d3b59]">
                  {items.length === 0
                    ? "Envie fotos das suas roupas (camisa, short, vestido, sapato) e use o botão Prettify para remover o fundo e montar looks na sua foto."
                    : "Tente limpar a busca ou selecionar outra categoria."}
                </p>
                {items.length === 0 && (
                  <button
                    type="button"
                    onClick={() => setScannerOpen(true)}
                    className="barbie-gradient-btn mt-5 inline-flex items-center gap-2 rounded-full px-6 py-3 text-sm font-bold"
                  >
                    <Plus className="h-4 w-4" />
                    Escanear Primeira Peça
                  </button>
                )}
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
                <AnimatePresence>
                  {filteredItems.map((item) => (
                    <GarmentCard
                      key={item.id}
                      item={item}
                      isOnCanvas={onCanvasIds.has(item.id)}
                      onPrettify={handlePrettifyExisting}
                      onAddToCollage={handleAddToCollageAndOpen}
                      onUpdateMeta={handleUpdateMeta}
                      onDelete={handleDeleteItem}
                    />
                  ))}
                </AnimatePresence>
              </div>
            )}
          </section>
        )}

        {activeTab === "studio" && (
          <CollageStudio
            items={items}
            layers={layers}
            setLayers={setLayers}
            modelPhotos={modelPhotos}
            activeModelIndex={activeModelIndex}
            setActiveModelIndex={setActiveModelIndex}
            tryOnResultUrl={tryOnResultUrl}
            setTryOnResultUrl={setTryOnResultUrl}
            onAddModelPhoto={handleAddModelPhoto}
            onDeleteModelPhoto={handleDeleteModelPhoto}
            onTryOnSuccess={() => triggerLuna("building")}
            onSaveLook={handleSaveLook}
            onOpenScanner={() => setScannerOpen(true)}
          />
        )}

        {activeTab === "looks" && (
          <SavedLooksGallery
            looks={looks}
            items={items}
            onLoadLookInStudio={handleLoadLookInStudio}
            onRenameLook={handleRenameLook}
            onDeleteLook={handleDeleteLook}
          />
        )}

        {activeTab === "stylist" && (
          <StylistChat
            items={items}
            messages={messages}
            onSendMessage={handleSendStylistMessage}
            onTrySuggestedLook={handleTrySuggestedLook}
          />
        )}
      </main>

      {/* Bottom Tab Bar flutuante para iPhone / Mobile */}
      <nav className="fixed inset-x-0 bottom-0 z-40 px-3 pb-2 safe-pb md:hidden">
        <div className="glass-surface-strong mx-auto grid max-w-md grid-cols-4 gap-1 rounded-[30px] p-1.5">
          {tabs.map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`flex flex-col items-center justify-center gap-0.5 rounded-[24px] py-2 text-[11px] font-bold transition active:scale-95 ${
                  active ? "barbie-gradient-btn" : "text-[#7d3b59]"
                }`}
              >
                <Icon className="h-4 w-4" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* Toast de feedback */}
      <AnimatePresence>
        {toast && (
          <motion.div
            initial={{ opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 18 }}
            className="fixed bottom-24 left-1/2 z-50 -translate-x-1/2 md:bottom-6"
          >
            <div className="glass-surface-strong flex items-center gap-2 rounded-full px-5 py-2.5 text-xs font-bold text-[#3b0d23]">
              <Sparkles className="h-4 w-4 text-[#ff2e8b]" />
              {toast}
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <ScannerModal
        open={scannerOpen}
        onClose={() => setScannerOpen(false)}
        onSaveItem={handleSaveNewItem}
      />

      <InstallAppModal />
    </div>
  );
}
