/* LOOKOUT — Preset "Barra della lingua" (Idea 1, sottoinsieme base).
 *
 * Categoria 'Barra della lingua', type 'SHAPE' + shapeType 'language-bar'.
 * Nessun nuovo ElementType aggiunto: il renderer tratta questi elementi
 * come forme standard con config opzionale `element.languageBar`.
 */

import type { CanvasElement, LanguageBarConfig } from '../store/types';
import { createDefaultLanguageBarConfig } from '../utils/languageBar';

export interface LanguageBarPreset {
  id: string;
  label: string;
  category: 'Barra della lingua';
  type: 'SHAPE';
  shapeType: 'language-bar';
  width: number;
  height: number;
  defaults: Partial<CanvasElement>;
  languageBar: LanguageBarConfig;
}

function languageBarDefaults(
  languageBar: LanguageBarConfig,
  overrides: Partial<CanvasElement>,
): Partial<CanvasElement> {
  return {
    ...overrides,
    languageBar: createDefaultLanguageBarConfig(languageBar),
  };
}

export const LANGUAGE_BAR_PRESETS: LanguageBarPreset[] = [
  {
    id: 'language-bar-flags-pipes',
    label: 'Bandierine | IT | EN | CN',
    category: 'Barra della lingua',
    type: 'SHAPE',
    shapeType: 'language-bar',
    width: 250,
    height: 36,
    defaults: languageBarDefaults(
      {
        style: 'flags-pipes',
        languages: ['it', 'en', 'zh'],
        activeLanguage: 'it',
        showFlags: true,
        labelMode: 'short',
        activeColor: '#2563eb',
        activeTextColor: '#ffffff',
      },
      {
        fill: 'transparent',
        strokeWidth: 0,
        borderStyle: 'none',
        cornerRadius: 0,
        color: '#0f172a',
        fontFamily: 'Arial',
        fontSize: 15,
        fontWeight: 'bold',
      },
    ),
    languageBar: {
      style: 'flags-pipes',
      languages: ['it', 'en', 'zh'],
      activeLanguage: 'it',
      showFlags: true,
      labelMode: 'short',
      activeColor: '#2563eb',
      activeTextColor: '#ffffff',
    },
  },
  {
    id: 'language-bar-pills',
    label: 'Pillole lingua',
    category: 'Barra della lingua',
    type: 'SHAPE',
    shapeType: 'language-bar',
    width: 320,
    height: 48,
    defaults: languageBarDefaults(
      {
        style: 'pills',
        languages: ['it', 'en', 'zh'],
        activeLanguage: 'it',
        showFlags: true,
        labelMode: 'full',
        activeColor: '#2563eb',
        activeTextColor: '#ffffff',
      },
      {
        fill: '#f1f5f9',
        stroke: '#cbd5e1',
        strokeWidth: 1,
        borderStyle: 'solid',
        cornerRadius: 24,
        color: '#334155',
        fontSize: 14,
        fontWeight: 'bold',
      },
    ),
    languageBar: {
      style: 'pills',
      languages: ['it', 'en', 'zh'],
      activeLanguage: 'it',
      showFlags: true,
      labelMode: 'full',
      activeColor: '#2563eb',
      activeTextColor: '#ffffff',
    },
  },
  {
    id: 'language-bar-underline',
    label: 'Lingue sottolineate',
    category: 'Barra della lingua',
    type: 'SHAPE',
    shapeType: 'language-bar',
    width: 330,
    height: 44,
    defaults: languageBarDefaults(
      {
        style: 'underline',
        languages: ['it', 'en', 'zh'],
        activeLanguage: 'it',
        showFlags: false,
        labelMode: 'full',
        activeColor: '#2563eb',
        activeTextColor: '#ffffff',
      },
      {
        fill: 'transparent',
        strokeWidth: 0,
        color: '#475569',
        fontSize: 14,
        fontWeight: 'bold',
      },
    ),
    languageBar: {
      style: 'underline',
      languages: ['it', 'en', 'zh'],
      activeLanguage: 'it',
      showFlags: false,
      labelMode: 'full',
      activeColor: '#2563eb',
      activeTextColor: '#ffffff',
    },
  },
  {
    id: 'language-bar-dark',
    label: 'Barra scura',
    category: 'Barra della lingua',
    type: 'SHAPE',
    shapeType: 'language-bar',
    width: 330,
    height: 50,
    defaults: languageBarDefaults(
      {
        style: 'dark',
        languages: ['it', 'en', 'zh'],
        activeLanguage: 'it',
        showFlags: true,
        labelMode: 'full',
        activeColor: '#2563eb',
        activeTextColor: '#ffffff',
      },
      {
        fill: '#0f172a',
        stroke: '#0f172a',
        strokeWidth: 0,
        cornerRadius: 12,
        color: '#e2e8f0',
        fontSize: 14,
        fontWeight: 'bold',
      },
    ),
    languageBar: {
      style: 'dark',
      languages: ['it', 'en', 'zh'],
      activeLanguage: 'it',
      showFlags: true,
      labelMode: 'full',
      activeColor: '#2563eb',
      activeTextColor: '#ffffff',
    },
  },
  {
    id: 'language-bar-soft-buttons',
    label: 'Bottoni morbidi',
    category: 'Barra della lingua',
    type: 'SHAPE',
    shapeType: 'language-bar',
    width: 350,
    height: 50,
    defaults: languageBarDefaults(
      {
        style: 'soft-buttons',
        languages: ['it', 'en', 'zh'],
        activeLanguage: 'it',
        showFlags: true,
        labelMode: 'full',
        activeColor: '#2563eb',
        activeTextColor: '#ffffff',
      },
      {
        fill: '#f8fafc',
        stroke: '#cbd5e1',
        strokeWidth: 1,
        borderStyle: 'solid',
        cornerRadius: 10,
        color: '#334155',
        fontSize: 14,
        fontWeight: 'bold',
      },
    ),
    languageBar: {
      style: 'soft-buttons',
      languages: ['it', 'en', 'zh'],
      activeLanguage: 'it',
      showFlags: true,
      labelMode: 'full',
      activeColor: '#2563eb',
      activeTextColor: '#ffffff',
    },
  },
];

export function getLanguageBarPreset(
  id: string,
): LanguageBarPreset | undefined {
  return LANGUAGE_BAR_PRESETS.find(preset => preset.id === id);
}

export function languageBarPresetIds(): string[] {
  return LANGUAGE_BAR_PRESETS.map(preset => preset.id);
}
