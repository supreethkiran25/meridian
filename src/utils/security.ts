/**
 * Security & Sanitization Helpers (Phase 3.5 Hardened)
 * Note: Client-side password hashing has been removed; real authentication uses Supabase Auth.
 */

const FORMULA_LEADING_CHARS = ['=', '+', '-', '@', '\t', '\r'];

/**
 * Neutralizes CSV/Excel formula injection (OWASP CSV Injection defense).
 */
export function sanitizeCsvCell(raw: string | number): string {
  const str = String(raw ?? '');
  const trimmedStart = str.replace(/^\s+/, '');
  const needsPrefix =
    trimmedStart.length > 0 && FORMULA_LEADING_CHARS.includes(trimmedStart[0]);
  const safe = needsPrefix ? `'${str}` : str;
  return `"${safe.replace(/"/g, '""')}"`;
}

export function sanitizeText(raw: string, maxLength = 160): string {
  return raw.replace(/[\u0000-\u001F\u007F]/g, '').trim().slice(0, maxLength);
}

export function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
}

/**
 * Computes SHA-256 hex digest using Web Crypto API strictly for non-secret
 * duplicate-import hashes and idempotency keys.
 */
export async function sha256Hex(input: string): Promise<string> {
  const subtle = globalThis.crypto?.subtle;
  if (!subtle) {
    let h = 2166136261;
    for (let i = 0; i < input.length; i++) {
      h ^= input.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return Math.abs(h).toString(16).padStart(8, '0');
  }
  const bytes = new TextEncoder().encode(input);
  const buf = await subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(buf))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}
