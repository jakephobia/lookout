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

/**
 * Escapa il testo per l'HTML e converte gli a capo in `<br>`.
 * La sostituzione avviene DOPO l'escape, così il markup `<br>` generato è
 * sicuro e il contenuto utente resta sempre codificato.
 */
export function escapeMultilineHtml(text: string): string {
  const normalized = text
    .replace(/\r\n|\r/g, '\n')
    // Elimina righe vuote iniziali/finali (spesso lasciate dall'editor):
    // in email gonfierebbero il box e sposterebbero il layout.
    .replace(/^(?:[ \t]*\n)+|(?:\n[ \t]*)+$/g, '');
  return escapeHtml(normalized).replace(/\n/g, '<br>');
}
