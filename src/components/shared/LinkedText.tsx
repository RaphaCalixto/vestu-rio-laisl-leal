"use client";

import React from "react";

const URL_REGEX = /(https?:\/\/[^\s]+|www\.[^\s]+)/gi;

function toSafeHref(raw: string): string | null {
  const candidate = raw.startsWith("http://") || raw.startsWith("https://")
    ? raw
    : `https://${raw}`;
  try {
    const parsed = new URL(candidate);
    if (parsed.protocol === "http:" || parsed.protocol === "https:") {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

interface LinkedTextProps {
  text: string;
  className?: string;
}

/**
 * Renderiza texto livre com detecção automática de links (http/https/www),
 * tornando URLs clicáveis em nova aba e mantendo textos normais intactos.
 */
export function LinkedText({ text, className = "" }: LinkedTextProps) {
  const parts = text.split(URL_REGEX);

  return (
    <span className={`break-words ${className}`}>
      {parts.map((part, idx) => {
        if (!part) return null;
        const isUrl = /^(https?:\/\/|www\.)/i.test(part);
        if (isUrl) {
          const href = toSafeHref(part);
          if (href) {
            return (
              <a
                key={idx}
                href={href}
                target="_blank"
                rel="noopener noreferrer"
                onClick={(e) => e.stopPropagation()}
                className="font-semibold text-[#d6126b] underline decoration-pink-300 underline-offset-2 hover:text-[#a80c53]"
              >
                {part}
              </a>
            );
          }
        }
        return <React.Fragment key={idx}>{part}</React.Fragment>;
      })}
    </span>
  );
}
