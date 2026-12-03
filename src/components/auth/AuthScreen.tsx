"use client";

import React, { useState } from "react";
import { motion } from "framer-motion";
import { Eye, EyeOff, Lock, Sparkles, User } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { sanitizeUsername, usernameToAuthEmail } from "@/lib/auth-helpers";
import { InstallAppButton } from "@/components/pwa/InstallAppButton";

interface AuthScreenProps {
  onSuccess: () => void;
}

export function AuthScreen({ onSuccess }: AuthScreenProps) {
  const [mode, setMode] = useState<"login" | "register">("login");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setInfo(null);

    const cleanUser = sanitizeUsername(username);
    if (!cleanUser) {
      setError("Digite seu nome de usuário.");
      return;
    }
    if (!password) {
      setError("Digite sua senha.");
      return;
    }

    setLoading(true);
    try {
      const supabase = createClient();
      const syntheticEmail = usernameToAuthEmail(cleanUser);

      if (mode === "login") {
        const { error: signInErr } = await supabase.auth.signInWithPassword({
          email: syntheticEmail,
          password,
        });
        if (signInErr) {
          setError(
            "Usuário ou senha inválidos. Verifique se o SQL foi executado no Supabase."
          );
          return;
        }
        onSuccess();
      } else {
        if (password.length < 6) {
          setError("Para novos cadastros, use uma senha com pelo menos 6 caracteres.");
          return;
        }
        const { data, error: signUpErr } = await supabase.auth.signUp({
          email: syntheticEmail,
          password,
          options: {
            data: {
              username: cleanUser,
              display_name: cleanUser,
            },
          },
        });
        if (signUpErr) {
          setError(signUpErr.message);
          return;
        }
        if (data.session) {
          onSuccess();
        } else {
          setInfo(
            "Conta criada! Se a confirmação de e-mail estiver ativa no Supabase, desative 'Confirm email' em Auth -> Providers -> Email para login direto por usuário."
          );
        }
      }
    } catch {
      setError("Não foi possível conectar ao Supabase agora.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="relative flex min-h-[100dvh] flex-col items-center justify-center px-4 py-8 safe-pt safe-pb">
      {/* Orbes decorativos Barbie Rose Glass */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed top-[-8%] left-[-10%] h-72 w-72 rounded-full bg-[#ff5ca8]/30 blur-3xl"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none fixed right-[-8%] bottom-[-6%] h-80 w-80 rounded-full bg-[#ff2e8b]/20 blur-3xl"
      />

      <motion.div
        initial={{ opacity: 0, y: 18, scale: 0.98 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
        className="w-full max-w-md space-y-4"
      >
        {/* Botão de Download PWA logo na tela de login */}
        <InstallAppButton variant="hero" />

        <div className="glass-surface-strong rounded-[34px] p-6 sm:p-8">
          <div className="mb-6 flex items-center gap-4">
            <div className="relative shrink-0">
              <div className="h-16 w-16 overflow-hidden rounded-[22px] border-2 border-white shadow-lg shadow-pink-500/20">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src="/models/lais-frontal.jpg"
                  alt="Lais Leal"
                  className="h-full w-full object-cover object-top"
                />
              </div>
              <div
                title="Mascote Luna"
                className="absolute -right-1.5 -bottom-1.5 h-8 w-8 overflow-hidden rounded-full border-2 border-white shadow-md"
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src="/mascot/luna-1.jpg"
                  alt="Luna"
                  className="h-full w-full object-cover"
                />
              </div>
            </div>
            <div>
              <span className="font-mono-tag inline-flex items-center gap-1 rounded-full bg-pink-500/12 px-2.5 py-0.5 text-[11px] font-semibold uppercase tracking-wider text-[#d6126b]">
                <Sparkles className="h-3 w-3" />
                Atelier Digital
              </span>
              <h1 className="font-display mt-1 text-2xl font-extrabold tracking-tight text-[#3b0d23]">
                Vestuário Lais Leal
              </h1>
              <p className="text-xs text-[#7d3b59]">
                Closet, colagem de looks & Personal Stylist IA
              </p>
            </div>
          </div>

          {/* Seletor Login / Nova Conta */}
          <div className="mb-5 grid grid-cols-2 gap-1.5 rounded-full bg-white/55 p-1">
            <button
              type="button"
              onClick={() => {
                setMode("login");
                setError(null);
              }}
              className={`rounded-full py-2 text-xs font-bold transition ${
                mode === "login"
                  ? "bg-white text-[#d6126b] shadow-sm"
                  : "text-[#7d3b59]"
              }`}
            >
              Entrar
            </button>
            <button
              type="button"
              onClick={() => {
                setMode("register");
                setError(null);
              }}
              className={`rounded-full py-2 text-xs font-bold transition ${
                mode === "register"
                  ? "bg-white text-[#d6126b] shadow-sm"
                  : "text-[#7d3b59]"
              }`}
            >
              Criar outro usuário
            </button>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="mb-1.5 block text-xs font-bold uppercase tracking-wide text-[#7d3b59]">
                Usuário
              </label>
              <div className="flex items-center gap-2.5 rounded-2xl border border-white/80 bg-white/70 px-4 py-3 focus-within:border-[#ff2e8b] focus-within:bg-white">
                <User className="h-4 w-4 shrink-0 text-[#d6126b]" />
                <input
                  type="text"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="laisleal"
                  autoCapitalize="none"
                  autoCorrect="off"
                  autoComplete="username"
                  enterKeyHint="next"
                  className="w-full bg-transparent text-base font-medium text-[#3b0d23] placeholder:text-[#b47492] focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-bold uppercase tracking-wide text-[#7d3b59]">
                Senha
              </label>
              <div className="flex items-center gap-2.5 rounded-2xl border border-white/80 bg-white/70 px-4 py-3 focus-within:border-[#ff2e8b] focus-within:bg-white">
                <Lock className="h-4 w-4 shrink-0 text-[#d6126b]" />
                <input
                  type={showPassword ? "text" : "password"}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••"
                  autoComplete={
                    mode === "login" ? "current-password" : "new-password"
                  }
                  enterKeyHint="done"
                  className="w-full bg-transparent text-base font-medium text-[#3b0d23] placeholder:text-[#b47492] focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  className="text-[#7d3b59]"
                  aria-label="Mostrar ou ocultar senha"
                >
                  {showPassword ? (
                    <EyeOff className="h-4 w-4" />
                  ) : (
                    <Eye className="h-4 w-4" />
                  )}
                </button>
              </div>
            </div>

            {error && (
              <div className="rounded-2xl border border-rose-300 bg-rose-50/90 px-4 py-3 text-xs font-medium text-rose-800">
                {error}
              </div>
            )}

            {info && (
              <div className="rounded-2xl border border-pink-300 bg-pink-50/90 px-4 py-3 text-xs font-medium text-[#7d3b59]">
                {info}
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="barbie-gradient-btn flex w-full items-center justify-center gap-2 rounded-full py-3.5 text-sm font-bold disabled:opacity-60"
            >
              <Sparkles className="h-4 w-4" />
              {loading
                ? "Entrando no Atelier..."
                : mode === "login"
                ? "Acessar Meu Closet"
                : "Criar Closet Privado"}
            </button>
          </form>
        </div>
      </motion.div>
    </div>
  );
}
