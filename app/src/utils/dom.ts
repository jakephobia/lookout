/**
 * True quando il target dell'evento è un controllo editabile: in quel caso
 * gli shortcut globali (delete, spazio/pan, lettere) non devono scattare.
 */
export function isEditableTarget(target: EventTarget | null): boolean {
  if (!target || typeof target !== 'object') {
    return false;
  }
  const element = target as HTMLElement;
  const tagName = element.tagName;
  return (
    tagName === 'INPUT' ||
    tagName === 'TEXTAREA' ||
    tagName === 'SELECT' ||
    element.isContentEditable === true
  );
}
