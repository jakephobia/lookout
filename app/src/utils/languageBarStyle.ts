/* LOOKOUT — Default grafici per stile di "Barra della lingua".
 *
 * Coerenti con src/presets/languageBarPresets.ts: quando l'utente cambia
 * stile nel pannello Proprietà si applicano i valori predefiniti dello
 * stile (colori, riempimento, bordo, angoli, font) mantenendo le lingue
 * selezionate. Valori usati sia dal renderer canvas sia dal PropertiesPanel.
 */

import type { BorderStyle, LanguageBarStyleId } from '../store/types';

export interface LanguageBarStyleDefaults {
  style: LanguageBarStyleId;
  showFlags: boolean;
  labelMode: 'short' | 'full';
  activeColor: string;
  activeTextColor: string;
  /** Sfondo contenitore (fill dell'elemento). */
  fill: string;
  /** Bordo contenitore. */
  stroke: string;
  strokeWidth: number;
  borderStyle: BorderStyle;
  cornerRadius: number;
  /** Colore testo lingue inattive. */
  color: string;
  fontSize: number;
  fontWeight: string | number;
  fontFamily: string;
  /** Sfondo singola tab inattiva (solo soft-buttons). */
  inactiveTabBg: string | null;
}

const BASE: Omit<LanguageBarStyleDefaults, 'style'> = {
  showFlags: true,
  labelMode: 'short',
  activeColor: '#2563eb',
  activeTextColor: '#ffffff',
  fill: 'transparent',
  stroke: 'transparent',
  strokeWidth: 0,
  borderStyle: 'none',
  cornerRadius: 0,
  color: '#0f172a',
  fontSize: 14,
  fontWeight: 'bold',
  fontFamily: 'Arial',
  inactiveTabBg: null,
};

export function languageBarStyleDefaults(
  style: LanguageBarStyleId,
): LanguageBarStyleDefaults {
  switch (style) {
    case 'flags-pipes':
      return {
        ...BASE,
        style,
        showFlags: true,
        labelMode: 'short',
        fill: 'transparent',
        stroke: 'transparent',
        strokeWidth: 0,
        borderStyle: 'none',
        cornerRadius: 0,
        color: '#0f172a',
        fontSize: 15,
        inactiveTabBg: null,
      };
    case 'pills':
      return {
        ...BASE,
        style,
        showFlags: true,
        labelMode: 'full',
        fill: '#f1f5f9',
        stroke: '#cbd5e1',
        strokeWidth: 1,
        borderStyle: 'solid',
        cornerRadius: 24,
        color: '#334155',
        fontSize: 14,
        inactiveTabBg: null,
      };
    case 'underline':
      return {
        ...BASE,
        style,
        showFlags: false,
        labelMode: 'full',
        fill: 'transparent',
        stroke: 'transparent',
        strokeWidth: 0,
        borderStyle: 'none',
        cornerRadius: 0,
        color: '#475569',
        fontSize: 14,
        inactiveTabBg: null,
      };
    case 'dark':
      return {
        ...BASE,
        style,
        showFlags: true,
        labelMode: 'full',
        fill: '#0f172a',
        stroke: '#0f172a',
        strokeWidth: 0,
        borderStyle: 'none',
        cornerRadius: 12,
        color: '#e2e8f0',
        fontSize: 14,
        inactiveTabBg: null,
      };
    case 'soft-buttons':
      return {
        ...BASE,
        style,
        showFlags: true,
        labelMode: 'full',
        fill: '#f8fafc',
        stroke: '#cbd5e1',
        strokeWidth: 1,
        borderStyle: 'solid',
        cornerRadius: 10,
        color: '#334155',
        fontSize: 14,
        inactiveTabBg: '#f1f5f9',
      };
    default:
      return { ...BASE, style } as LanguageBarStyleDefaults;
  }
}

export interface LanguageBarStyleOption {
  value: LanguageBarStyleId;
  label: string;
}

/** Etichette visibili nel select dello stile, in ordine dei preset. */
export function languageBarStyleOptions(): readonly LanguageBarStyleOption[] {
  return [
    { value: 'flags-pipes', label: 'Bandierine | IT | EN | CN' },
    { value: 'pills', label: 'Pillole' },
    { value: 'underline', label: 'Sottolineata' },
    { value: 'dark', label: 'Scura' },
    { value: 'soft-buttons', label: 'Bottoni morbidi' },
  ];
}
