"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";
import { Sparkles } from "lucide-react";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

interface PwaContextValue {
  canNativeInstall: boolean;
  isIos: boolean;
  isStandalone: boolean;
  showIosGuide: boolean;
  setShowIosGuide: (open: boolean) => void;
  triggerInstall: () => Promise<void>;
  updatingNow: boolean;
}

const PwaContext = createContext<PwaContextValue>({
  canNativeInstall: false,
  isIos: false,
  isStandalone: false,
  showIosGuide: false,
  setShowIosGuide: () => undefined,
  triggerInstall: async () => undefined,
  updatingNow: false,
});

export function usePwa() {
  return useContext(PwaContext);
}

export function PwaProvider({ children }: { children: React.ReactNode }) {
  const [deferredPrompt, setDeferredPrompt] =
    useState<BeforeInstallPromptEvent | null>(null);
  const [isIos, setIsIos] = useState(false);
  const [isStandalone, setIsStandalone] = useState(false);
  const [showIosGuide, setShowIosGuide] = useState(false);
  const [updatingNow, setUpdatingNow] = useState(false);
  const refreshingRef = useRef(false);

  useEffect(() => {
    if (typeof window === "undefined") return;

    const ua = window.navigator.userAgent || "";
    const iosDevice =
      /iPad|iPhone|iPod/.test(ua) ||
      (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
    setIsIos(iosDevice);

    const standaloneCheck =
      window.matchMedia("(display-mode: standalone)").matches ||
      (window.navigator as Navigator & { standalone?: boolean }).standalone ===
        true;
    setIsStandalone(standaloneCheck);

    const onBeforeInstall = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };

    const onAppInstalled = () => {
      setDeferredPrompt(null);
      setIsStandalone(true);
    };

    window.addEventListener("beforeinstallprompt", onBeforeInstall);
    window.addEventListener("appinstalled", onAppInstalled);

    // Registro do Service Worker + Auto-Update transparente em novos deploys na Vercel
    if ("serviceWorker" in navigator) {
      let registration: ServiceWorkerRegistration | undefined;
      const hadController = Boolean(navigator.serviceWorker.controller);

      const onControllerChange = () => {
        if (!hadController || refreshingRef.current) return;
        refreshingRef.current = true;
        setUpdatingNow(true);
        setTimeout(() => {
          window.location.reload();
        }, 550);
      };

      navigator.serviceWorker.addEventListener(
        "controllerchange",
        onControllerChange
      );

      navigator.serviceWorker
        .register("/sw.js", { scope: "/", updateViaCache: "none" })
        .then((reg) => {
          registration = reg;
          reg.update().catch(() => undefined);

          reg.addEventListener("updatefound", () => {
            const nextWorker = reg.installing;
            if (!nextWorker) return;
            nextWorker.addEventListener("statechange", () => {
              if (
                nextWorker.state === "installed" &&
                navigator.serviceWorker.controller
              ) {
                nextWorker.postMessage({ type: "SKIP_WAITING" });
              }
            });
          });
        })
        .catch(() => undefined);

      const checkUpdate = () => {
        if (document.visibilityState === "visible" && registration) {
          registration.update().catch(() => undefined);
        }
      };

      document.addEventListener("visibilitychange", checkUpdate);
      window.addEventListener("focus", checkUpdate);
      const interval = window.setInterval(() => {
        registration?.update().catch(() => undefined);
      }, 5 * 60 * 1000);

      return () => {
        window.removeEventListener("beforeinstallprompt", onBeforeInstall);
        window.removeEventListener("appinstalled", onAppInstalled);
        navigator.serviceWorker.removeEventListener(
          "controllerchange",
          onControllerChange
        );
        document.removeEventListener("visibilitychange", checkUpdate);
        window.removeEventListener("focus", checkUpdate);
        window.clearInterval(interval);
      };
    }

    return () => {
      window.removeEventListener("beforeinstallprompt", onBeforeInstall);
      window.removeEventListener("appinstalled", onAppInstalled);
    };
  }, []);

  const triggerInstall = useCallback(async () => {
    if (deferredPrompt) {
      await deferredPrompt.prompt();
      const choice = await deferredPrompt.userChoice;
      if (choice.outcome === "accepted") {
        setDeferredPrompt(null);
      }
      return;
    }
    setShowIosGuide(true);
  }, [deferredPrompt]);

  return (
    <PwaContext.Provider
      value={{
        canNativeInstall: Boolean(deferredPrompt),
        isIos,
        isStandalone,
        showIosGuide,
        setShowIosGuide,
        triggerInstall,
        updatingNow,
      }}
    >
      {children}

      {updatingNow && (
        <div className="fixed top-4 left-1/2 z-[100] -translate-x-1/2 safe-pt">
          <div className="glass-surface-strong flex items-center gap-2 rounded-full px-4 py-2 text-xs font-semibold text-[#3b0d23]">
            <Sparkles className="h-4 w-4 animate-spin text-[#ff2e8b]" />
            Atualizando para a nova versão do Atelier...
          </div>
        </div>
      )}
    </PwaContext.Provider>
  );
}
