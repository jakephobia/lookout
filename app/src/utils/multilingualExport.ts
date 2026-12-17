/* LOOKOUT — Export multilingua (Idea 1).
 *
 * Combina più pagine lingua (una per lingua visibile nella barra della
 * lingua) in un'unica email HTML Outlook-safe:
 * - una sezione per lingua, nell'ordine delle lingue visibili della barra;
 * - un'ancora `name="lang-xx" id="lang-xx"` prima di ogni sezione, così i
 *   link `#lang-xx` già emessi dal compiler puntano alla sezione corretta;
 * - head/meta/stili presi dalla prima pagina; niente duplicazione di
 *   `<html>`/`<body>`;
 * - separatore verticale leggero tra le sezioni (tabelle, niente flex/grid).
 *
 * Non modifica `compileExport`: lo riutilizza per ogni pagina. Prima della
 * compilazione risolve le immagini (asset/assetId → data URI placeholder →
 * data URI nel markup) con la stessa pipeline del pacchetto export e allinea
 * la barra della lingua di ogni pagina alle sezioni realmente compilate,
 * così non restano link `#lang-x` senza ancora o ancore senza link.
 */

import { compileExport } from '../compiler/compileExport';
import type {
  CanvasElement,
  LanguageBarConfig,
  LanguageCode,
  PageSettings,
} from '../store/types';
import { applyImageReplacements, preparePackElements } from './exportPack';
import { escapeHtml } from './htmlEscape';
import { normalizeLanguageBarConfig } from './languageBar';

export interface LanguagePageEntry {
  language: LanguageCode;
  elements: CanvasElement[];
  page: PageSettings;
}

export interface CompiledLanguagePage {
  language: LanguageCode;
  html: string;
  status: ReturnType<typeof compileExport>['status'];
  issues: ReturnType<typeof compileExport>['issues'];
}

export interface MultilingualExportOptions {
  /** Mappa chiave (id/assetId/src) → data URI per incorporare le immagini. */
  images?: Readonly<Record<string, string>>;
  /** Lingue visibili nella barra ma senza pagina salvata. */
  missingLanguages?: readonly LanguageCode[];
  /** Config barra progetto da usare (coerente) su tutte le pagine. */
  languageBarConfig?: LanguageBarConfig | null;
}

export interface MultilingualExportResult {
  html: string;
  pages: CompiledLanguagePage[];
  warnings: string[];
  /** Lingue effettivamente presenti nell'HTML combinato. */
  includedLanguages: LanguageCode[];
  /** True se qualche lingua visibile non è stata inclusa. */
  partial: boolean;
}

const ANCHOR_STYLE =
  'display:block;font-size:1px;line-height:1px;mso-hide:all;color:inherit;';

const SPACER_HEIGHT = 14;

interface HtmlTagInfo {
  readonly name: string;
  readonly start: number;
  /** Indice subito dopo il `>` di chiusura del tag. */
  readonly end: number;
  readonly closing: boolean;
}

interface HtmlBodyParts {
  /** Tutto ciò che precede `<body ...>`: doctype, html, head, meta, stili. */
  readonly head: string;
  /** Tag di apertura `<body ...>` originale, attributi inclusi. */
  readonly bodyOpenTag: string;
  /** Contenuto interno tra `<body ...>` e `</body>`. */
  readonly bodyInner: string;
}

function findTagEnd(html: string, start: number): number {
  let quote: '"' | "'" | null = null;
  for (let index = start + 1; index < html.length; index += 1) {
    const char = html[index];
    if (quote) {
      if (char === quote) {
        quote = null;
      }
    } else if (char === '"' || char === "'") {
      quote = char;
    } else if (char === '>') {
      return index;
    }
  }
  return -1;
}

function isTagNameStart(char: string | undefined): boolean {
  return typeof char === 'string' && /[a-zA-Z]/.test(char);
}

function isTagNameChar(char: string | undefined): boolean {
  return typeof char === 'string' && /[a-zA-Z0-9:-]/.test(char);
}

/** Commenti e dichiarazioni (`<!doctype>`, `<?xml?>`) non sono tag elemento. */
function readSpecialTag(html: string, start: number): HtmlTagInfo | null {
  if (html.startsWith('<!--', start)) {
    const commentEnd = html.indexOf('-->', start + 4);
    return {
      name: '',
      start,
      end: commentEnd < 0 ? html.length : commentEnd + 3,
      closing: false,
    };
  }
  const marker = html[start + 1];
  if (marker !== '!' && marker !== '?') {
    return null;
  }
  const declarationEnd = findTagEnd(html, start);
  return {
    name: '',
    start,
    end: declarationEnd < 0 ? html.length : declarationEnd + 1,
    closing: false,
  };
}

/**
 * Legge il tag che inizia a `start` rispettando apici negli attributi e
 * saltando commenti/dichiarazioni. Ritorna `null` se non è un tag valido.
 */
function readTag(html: string, start: number): HtmlTagInfo | null {
  if (html[start] !== '<') {
    return null;
  }
  const specialTag = readSpecialTag(html, start);
  if (specialTag) {
    return specialTag;
  }
  let cursor = start + 1;
  let closing = false;
  if (html[cursor] === '/') {
    closing = true;
    cursor += 1;
  }
  if (!isTagNameStart(html[cursor])) {
    return null;
  }
  const nameStart = cursor;
  while (isTagNameChar(html[cursor])) {
    cursor += 1;
  }
  const name = html.slice(nameStart, cursor).toLowerCase();
  const tagEnd = findTagEnd(html, start);
  if (tagEnd < 0) {
    return null;
  }
  return { name, start, end: tagEnd + 1, closing };
}

/**
 * Individua `<body ...>` / `</body>` in modo sicuro: case-insensitive,
 * attributi con `>` tra apici, commenti ignorati. Ritorna `null` se manca
 * una coppia body valida (la pagina viene saltata con warning).
 */
function findHtmlBodyParts(html: string): HtmlBodyParts | null {
  let bodyOpen: HtmlTagInfo | null = null;
  let cursor = 0;
  while (cursor < html.length) {
    const tagStart = html.indexOf('<', cursor);
    if (tagStart < 0) {
      return null;
    }
    const tag = readTag(html, tagStart);
    if (!tag) {
      cursor = tagStart + 1;
      continue;
    }
    if (!bodyOpen) {
      if (!tag.closing && tag.name === 'body') {
        bodyOpen = tag;
      }
    } else if (tag.closing && tag.name === 'body') {
      return {
        head: html.slice(0, bodyOpen.start),
        bodyOpenTag: html.slice(bodyOpen.start, bodyOpen.end),
        bodyInner: html.slice(bodyOpen.end, tag.start),
      };
    }
    cursor = tag.end;
  }
  return null;
}

function anchorHtml(language: LanguageCode): string {
  const id = `lang-${escapeHtml(language)}`;
  return `<a name="${id}" id="${id}" style="${ANCHOR_STYLE}">&nbsp;</a>`;
}

function spacerHtml(): string {
  return `<table role="presentation" cellspacing="0" cellpadding="0" border="0" width="100%"><tr><td height="${SPACER_HEIGHT}" style="font-size:1px;line-height:1px;">&nbsp;</td></tr></table>`;
}

export interface MultilingualHtmlMergeResult {
  html: string;
  warnings: string[];
  includedLanguages: LanguageCode[];
}

/**
 * Combina documenti HTML già compilati in un'unica email mantenendo la testa
 * (doctype/html/head/meta/stili) e il tag `<body ...>` della prima pagina
 * valida. Le pagine senza una coppia `<body>`/`</body>` valida vengono
 * saltate con un warning esplicito, senza crash né perdita silenziosa.
 */
export function mergeCompiledLanguageHtml(
  documents: readonly { language: LanguageCode; html: string }[],
): MultilingualHtmlMergeResult {
  const warnings: string[] = [];
  const parsed: Array<{
    language: LanguageCode;
    parts: HtmlBodyParts;
  }> = [];
  for (const document of documents) {
    if (!document.html) {
      continue;
    }
    const parts = findHtmlBodyParts(document.html);
    if (!parts) {
      warnings.push(
        `Lingua ${document.language}: HTML compilato senza <body> valido, la sezione non è inclusa nell’export.`,
      );
      continue;
    }
    parsed.push({ language: document.language, parts });
  }
  if (parsed.length === 0) {
    return { html: '', warnings, includedLanguages: [] };
  }
  const first = parsed[0]!;
  const content: string[] = [];
  parsed.forEach((entry, index) => {
    content.push(anchorHtml(entry.language));
    content.push(entry.parts.bodyInner);
    if (index < parsed.length - 1) {
      content.push(spacerHtml());
    }
  });
  return {
    html: `${first.parts.head}${first.parts.bodyOpenTag}${content.join('')}</body></html>`,
    warnings,
    includedLanguages: parsed.map(entry => entry.language),
  };
}

function isLanguageBarElement(element: CanvasElement): boolean {
  return Boolean(element.languageBar) || element.shapeType === 'language-bar';
}

function findFirstBarConfig(
  pages: readonly LanguagePageEntry[],
): LanguageBarConfig | null {
  for (const entry of pages) {
    const bar = entry.elements.find(isLanguageBarElement);
    if (bar) {
      return normalizeLanguageBarConfig(bar.languageBar);
    }
  }
  return null;
}

/**
 * Allinea la barra della lingua alla config progetto e alle sezioni
 * compilate: tutte le pagine emettono gli stessi link e ogni link ha la sua
 * ancora. L'activeLanguage resta quello della pagina sezione se valido.
 */
function normalizeLanguageBars(
  elements: CanvasElement[],
  baseConfig: LanguageBarConfig | null,
  languages: readonly LanguageCode[],
  sectionLanguage: LanguageCode,
): CanvasElement[] {
  if (!baseConfig || languages.length === 0) {
    return elements;
  }
  const firstLanguage = languages[0];
  if (!firstLanguage) {
    return elements;
  }
  return elements.map(element => {
    if (!isLanguageBarElement(element)) {
      return element;
    }
    const ownActive = element.languageBar?.activeLanguage;
    const activeLanguage =
      ownActive && languages.includes(ownActive)
        ? ownActive
        : languages.includes(sectionLanguage)
          ? sectionLanguage
          : firstLanguage;
    return {
      ...element,
      languageBar: normalizeLanguageBarConfig({
        ...baseConfig,
        languages: [...languages],
        activeLanguage,
      }),
    };
  });
}

interface CompiledEntryResult {
  compiled: CompiledLanguagePage;
  warnings: string[];
}

function compileSinglePage(
  entry: LanguagePageEntry,
  images: Readonly<Record<string, string>>,
  baseConfig: LanguageBarConfig | null,
  barLanguages: readonly LanguageCode[],
): CompiledEntryResult {
  const prepared = preparePackElements(entry.elements, images);
  const elements = normalizeLanguageBars(
    prepared.elements,
    baseConfig,
    barLanguages,
    entry.language,
  );
  const result = compileExport(elements, entry.page);
  const html = result.html
    ? applyImageReplacements(result.html, prepared.replacements).html
    : '';
  const warnings = [
    ...prepared.warnings.map(warning => `[${entry.language}] ${warning}`),
    ...result.issues.map(issue => `[${entry.language}] ${issue.message}`),
  ];
  return {
    compiled: {
      language: entry.language,
      html,
      status: result.status,
      issues: result.issues,
    },
    warnings,
  };
}

function collectCandidateLanguages(
  pages: readonly LanguagePageEntry[],
  warnings: string[],
): LanguageCode[] {
  const candidateLanguages: LanguageCode[] = [];
  for (const entry of pages) {
    if (entry.elements.length === 0) {
      warnings.push(
        `Lingua ${entry.language}: pagina vuota, la sezione non è inclusa nell’export.`,
      );
    } else {
      candidateLanguages.push(entry.language);
    }
  }
  return candidateLanguages;
}

function compileFirstPass(
  pages: readonly LanguagePageEntry[],
  candidateLanguages: readonly LanguageCode[],
  images: Readonly<Record<string, string>>,
  baseConfig: LanguageBarConfig | null,
): Map<number, CompiledEntryResult> {
  const firstPass = new Map<number, CompiledEntryResult>();
  pages.forEach((entry, index) => {
    if (entry.elements.length > 0) {
      firstPass.set(
        index,
        compileSinglePage(entry, images, baseConfig, candidateLanguages),
      );
    }
  });
  return firstPass;
}

function getCompiledLanguages(
  pages: readonly LanguagePageEntry[],
  firstPass: ReadonlyMap<number, CompiledEntryResult>,
): LanguageCode[] {
  const languages: LanguageCode[] = [];
  pages.forEach((entry, index) => {
    if (firstPass.get(index)?.compiled.html) {
      languages.push(entry.language);
    }
  });
  return languages;
}

function buildFinalResults(
  pages: readonly LanguagePageEntry[],
  firstPass: ReadonlyMap<number, CompiledEntryResult>,
  compiledLanguages: readonly LanguageCode[],
  images: Readonly<Record<string, string>>,
  baseConfig: LanguageBarConfig | null,
): CompiledEntryResult[] {
  const shouldRecompileBars =
    compiledLanguages.length > 0 && compiledLanguages.length !== firstPass.size;
  const finalResults: CompiledEntryResult[] = [];
  pages.forEach((entry, index) => {
    if (entry.elements.length === 0) {
      finalResults.push({
        compiled: {
          language: entry.language,
          html: '',
          status: 'PARTIAL',
          issues: [],
        },
        warnings: [],
      });
      return;
    }
    const first = firstPass.get(index);
    if (!first) {
      return;
    }
    if (first.compiled.html && shouldRecompileBars) {
      finalResults.push(
        compileSinglePage(entry, images, baseConfig, compiledLanguages),
      );
      return;
    }
    finalResults.push(first);
  });
  return finalResults;
}

/**
 * Compila ogni pagina con `compileExport` e combina il risultato in un
 * unico HTML Outlook-safe. Le pagine senza elementi, senza HTML compilato o
 * senza un `<body>` valido vengono saltate con un warning esplicito: non
 * fanno crashare l'export.
 */
export function compileMultilingualExport(
  pages: readonly LanguagePageEntry[],
  options: MultilingualExportOptions = {},
): MultilingualExportResult {
  const warnings: string[] = [];
  const images = options.images ?? {};
  const missingLanguages = options.missingLanguages ?? [];

  for (const language of missingLanguages) {
    warnings.push(
      `Lingua ${language}: pagina mancante, la sezione non è inclusa nell’export.`,
    );
  }

  if (pages.length === 0) {
    return {
      html: '',
      pages: [],
      warnings,
      includedLanguages: [],
      partial: missingLanguages.length > 0,
    };
  }

  const baseConfig = options.languageBarConfig ?? findFirstBarConfig(pages);
  const candidateLanguages = collectCandidateLanguages(pages, warnings);
  const firstPass = compileFirstPass(
    pages,
    candidateLanguages,
    images,
    baseConfig,
  );
  const compiledLanguages = getCompiledLanguages(pages, firstPass);
  const finalResults = buildFinalResults(
    pages,
    firstPass,
    compiledLanguages,
    images,
    baseConfig,
  );
  for (const result of finalResults) {
    warnings.push(...result.warnings);
  }

  const compiledPages = finalResults.map(result => result.compiled);
  const merge = mergeCompiledLanguageHtml(
    compiledPages
      .filter(compiled => compiled.html)
      .map(compiled => ({ language: compiled.language, html: compiled.html })),
  );
  warnings.push(...merge.warnings);
  const includedLanguages = merge.includedLanguages;
  const partial =
    missingLanguages.length > 0 || includedLanguages.length < pages.length;

  if (!merge.html) {
    return {
      html: '',
      pages: compiledPages,
      warnings,
      includedLanguages,
      partial: true,
    };
  }

  return {
    html: merge.html,
    pages: compiledPages,
    warnings,
    includedLanguages,
    partial,
  };
}
