/**
 * Policy URL condivisa per href e immagini.
 *
 * Regole href (allowlist): http, https, mailto, tel, cid, frammenti `#`
 * e URL relativi. `javascript:`, `vbscript:`, `data:` e schemi sconosciuti
 * vengono rifiutati. I caratteri di controllo C0/C1 vengono rimossi prima
 * del controllo dello schema, così `java\nscript:` non può aggirarlo.
 */

import { MAX_URL_LENGTH } from './limits';

// eslint-disable-next-line no-control-regex
const CONTROL_CHARS = /[\u0000-\u001F\u007F-\u009F]/g;
const SCHEME_PATTERN = /^([a-zA-Z][a-zA-Z0-9+.-]*):/;

const ALLOWED_HREF_SCHEMES = new Set(['http', 'https', 'mailto', 'tel', 'cid']);

export type ImageSrcKind =
  'https' | 'http' | 'relative' | 'data' | 'blob' | 'asset' | 'invalid';

export interface ImageSrcPolicy {
  /** Consente `data:image/*` (default: false, coerente con D3). */
  allowData?: boolean;
  /** Consente `blob:`/`asset:` (solo anteprima locale, mai persistenza). */
  allowLocal?: boolean;
}

function normalizeUrl(value: unknown): string | null {
  if (typeof value !== 'string') {
    return null;
  }
  const normalized = value.replace(CONTROL_CHARS, '').trim();
  if (!normalized || normalized.length > MAX_URL_LENGTH) {
    return null;
  }
  return normalized;
}

function readScheme(value: string): string | null {
  const match = SCHEME_PATTERN.exec(value);
  return match?.[1]?.toLowerCase() ?? null;
}

/**
 * Restituisce un href sicuro oppure null se lo schema non è ammesso.
 * I valori relativi, i frammenti e i protocolli nella allowlist passano.
 */
export function sanitizeHref(value: unknown): string | null {
  const normalized = normalizeUrl(value);
  if (!normalized) {
    return null;
  }
  if (normalized.startsWith('#')) {
    return normalized;
  }
  const scheme = readScheme(normalized);
  if (!scheme) {
    return normalized;
  }
  if (!ALLOWED_HREF_SCHEMES.has(scheme)) {
    return null;
  }
  return normalized;
}

/**
 * Classifica una sorgente immagine senza modificarla.
 * `data:text/html` è invalid, `data:image/*` è data.
 */
export function classifyImageSrc(value: unknown): ImageSrcKind {
  const normalized = normalizeUrl(value);
  if (!normalized) {
    return 'invalid';
  }
  const scheme = readScheme(normalized);
  if (!scheme) {
    return 'relative';
  }
  if (scheme === 'https') {
    return 'https';
  }
  if (scheme === 'http') {
    return 'http';
  }
  if (scheme === 'data') {
    return /^data:image\//i.test(normalized) ? 'data' : 'invalid';
  }
  if (scheme === 'blob') {
    return 'blob';
  }
  if (scheme === 'asset') {
    return 'asset';
  }
  return 'invalid';
}

/**
 * True se la sorgente immagine è ammessa dalla policy.
 * Di default (persistenza) sono ammessi solo http/https/relativi:
 * `data:`, `blob:` e `asset:` restano fuori dal progetto salvato.
 */
export function isAllowedImageSrc(
  value: unknown,
  policy: ImageSrcPolicy = {},
): boolean {
  const kind = classifyImageSrc(value);
  if (kind === 'https' || kind === 'http' || kind === 'relative') {
    return true;
  }
  if (kind === 'data') {
    return policy.allowData === true;
  }
  if (kind === 'blob' || kind === 'asset') {
    return policy.allowLocal === true;
  }
  return false;
}
