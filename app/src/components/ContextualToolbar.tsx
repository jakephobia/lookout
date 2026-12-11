/* LOOKOUT — ContextualToolbar (Fase 3, placeholder).
 *
 * Toolbar contestuale flottante sopra il canvas. I pulsanti sono no-op in
 * questa fase: il cablaggio con selezione/forme/testo arriva nella fase
 * successiva.
 */

const TOOLBAR_ITEMS = [
  { id: 'select', label: 'Seleziona' },
  { id: 'shape', label: 'Forma' },
  { id: 'text', label: 'Testo' },
] as const;

export function ContextualToolbar() {
  return (
    <div
      className="lookout-contextual-toolbar"
      role="toolbar"
      aria-label="Toolbar contestuale"
    >
      {TOOLBAR_ITEMS.map(item => (
        <button
          key={item.id}
          type="button"
          className="lookout-control"
          aria-label={item.label}
        >
          {item.label}
        </button>
      ))}
    </div>
  );
}
