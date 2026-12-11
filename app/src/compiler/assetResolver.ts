/**
 * Risolve l'URL di un asset da inserire nell'HTML esportato.
 *
 * Decisione D3: mai `blob:`/`asset:`/object URL locale nell'HTML esportato.
 * - URL http/https esterni: restituiti così come sono.
 * - Percorsi relativi e protocol-relative: restituiti così come sono.
 * - `blob:`, `asset:`, object URL, data URI e schemi non ammessi:
 *   restituisce `null` — l'asset non viene renderizzato, nessun src locale
 *   finisce nell'HTML.
 *
 * La classificazione passa da `classifyImageSrc` (policy condivisa con il
 * validator) così resolver, validator e HTML non divergono.
 */

import { classifyImageSrc } from '../utils/urlPolicy';

// eslint-disable-next-line no-control-regex
const CONTROL_CHARS = /[\u0000-\u001F\u007F-\u009F]/g;

export function resolveAssetUrl(src: string | undefined): string | null {
  if (typeof src !== 'string') {
    return null;
  }
  const kind = classifyImageSrc(src);
  if (kind !== 'https' && kind !== 'http' && kind !== 'relative') {
    return null;
  }
  const normalized = src.replace(CONTROL_CHARS, '').trim();
  return normalized || null;
}
