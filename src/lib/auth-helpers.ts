const SYNTHETIC_DOMAIN = "atelier.laisleal.app";

/**
 * Converte um nome de usuário simples (ex: "laisleal") no identificador
 * interno usado pelo Supabase Auth sem expor e-mail na interface.
 */
export function usernameToAuthEmail(username: string): string {
  const clean = username
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9._-]/g, "");
  return `${clean}@${SYNTHETIC_DOMAIN}`;
}

export function sanitizeUsername(username: string): string {
  return username
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9._-]/g, "");
}
