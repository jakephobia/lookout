/**
 * Escaping HTML condiviso da compiler e VML.
 * L'ordine conta: `&` va sostituito per primo per non codificare due volte
 * le entità generate dalle sostituzioni successive.
 */
export function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}
