/* LOOKOUT — Export pack (Fase 2, W13).
 *
 * Pacchetto di esportazione composto da tre file separati (niente ZIP):
 * - HTML self-contained: stesso layout/CSS inline del compiler, con le
 *   immagini disponibili incorporate come data URI base64;
 * - .eml di prova: headers MIME minimi validi e body HTML in base64;
 * - README.txt: istruzioni semplici in italiano.
 *
 * Il compiler non viene modificato: l'HTML del pacchetto riusa la stessa
 * pipeline (layout tree → email layout tree → buildHtml → VML fallback)
 * su una copia degli elementi in cui le immagini incorporabili vengono
 * sostituite temporaneamente da un segnaposto relativo, poi rimpiazzato
 * con la data URI. L'export HTML esistente resta invariato.
 */

import { buildEmailLayoutTree } from '../compiler/emailLayoutTreeBuilder';
import { buildHtml } from '../compiler/htmlBuilder';
import { buildLayoutTree } from '../compiler/layoutTreeBuilder';
import { applyVmlFallback } from '../compiler/vmlFallback';
import type { CanvasElement, PageSettings } from '../store/types';
import type { Project } from '../storage/types';
import { escapeHtml } from './htmlEscape';
import { classifyImageSrc } from './urlPolicy';

export const EXPORT_PACK_HTML_FILENAME = 'lookout-email.html';
export const EXPORT_PACK_EML_FILENAME = 'lookout-email.eml';
export const EXPORT_PACK_README_FILENAME = 'README.txt';

export type ExportPackFileKind = 'html' | 'eml' | 'readme';

export interface ExportPackFile {
  kind: ExportPackFileKind;
  name: string;
  mimeType: string;
  content: string;
}

export interface ExportPack {
  files: ExportPackFile[];
  html: string;
  eml: string;
  readme: string;
  embeddedImageCount: number;
  warnings: string[];
}

export interface BuildExportPackInput {
  elements: CanvasElement[];
  page: PageSettings;
  /**
   * Mappa facoltativa chiave → data URI immagine. Le chiavi possono essere
   * l'id dell'elemento, l'assetId o la sorgente dell'immagine.
   */
  images?: Readonly<Record<string, string>>;
  projectName?: string;
  subject?: string;
  generatedAt?: Date | string;
}

export interface BuildEmlOptions {
  subject?: string;
  from?: string;
  to?: string;
  generatedAt?: Date | string;
}

export interface BuildReadmeOptions {
  projectName?: string;
  generatedAt?: Date | string;
  embeddedImageCount?: number;
  warnings?: readonly string[];
}

interface ImageReplacement {
  placeholder: string;
  dataUri: string;
}

interface PreparedPackElements {
  elements: CanvasElement[];
  replacements: ImageReplacement[];
  warnings: string[];
}

interface ReplacementResult {
  html: string;
  count: number;
}

const BASE64_ALPHABET =
  'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
const BASE64_MASK = 63;
const BASE64_BYTES_PER_BLOCK = 3;
const BASE64_LINE_LENGTH = 76;
const BASE64_PAD = '=';
const SHIFT_FIRST = 18;
const SHIFT_SECOND = 12;
const SHIFT_THIRD = 6;
const SHIFT_BYTE_HIGH = 16;
const SHIFT_BYTE_MID = 8;
const DATE_PAD_LENGTH = 2;
const YEAR_PAD_LENGTH = 4;
const DAY_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const;
const MONTH_NAMES = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
] as const;
const DEFAULT_EML_SUBJECT = 'Email di prova da LOOKOUT';
const DEFAULT_EML_FROM = 'LOOKOUT <lookout@example.local>';
const DEFAULT_EML_TO = 'Destinatario <destinatario@example.local>';
const DEFAULT_PROJECT_NAME = 'Progetto LOOKOUT';
const PACK_PROJECT_TIMESTAMP = '1970-01-01T00:00:00.000Z';
const EMBED_PLACEHOLDER_PREFIX = 'lookout-pack-embed-';
const IMAGE_MIME_OPTIONS = 'png|jpe?g|gif|webp|bmp|svg\\+xml';
const DATA_IMAGE_PATTERN = new RegExp(
  `^data:image/(${IMAGE_MIME_OPTIONS})(?:;[^,]*)?,`,
  'i',
);
const BASE64_DATA_PATTERN = /;base64/i;
const BASE64_PAYLOAD_PATTERN = /^[A-Za-z0-9+/]+={0,2}$/;
const SVG_MIME_PATTERN = /svg\+xml/i;
const SVG_SCRIPT_PATTERN = /<\s*script\b|javascript\s*:|on[a-z]+\s*=/i;
// eslint-disable-next-line no-control-regex
const UNSAFE_DATA_URI_CHARS = /[\u0000-\u001F\u007F"'<>\\]/;
const PRINTABLE_HEADER_PATTERN = /^[\x20-\x7E]*$/;
const LINE_BREAKS_PATTERN = /[\r\n]+/g;
const SCRIPT_BLOCK_PATTERN = /<script\b[^>]*>[\s\S]*?<\/script\s*>/gi;
const SCRIPT_OPEN_PATTERN = /<script\b[^>]*>/gi;
const DATA_URI_SEPARATOR = ',';
const WARNING_QUOTE_OPEN = '“';
const WARNING_QUOTE_CLOSE = '”';

function base64Char(index: number): string {
  return BASE64_ALPHABET[index] ?? '';
}

function byteAt(bytes: Uint8Array, index: number): number {
  if (index >= bytes.length) {
    return 0;
  }
  return bytes[index] ?? 0;
}

function bytesToBase64(bytes: Uint8Array): string {
  let encoded = '';
  for (let index = 0; index < bytes.length; index += BASE64_BYTES_PER_BLOCK) {
    const first = byteAt(bytes, index);
    const second = byteAt(bytes, index + 1);
    const third = byteAt(bytes, index + 2);
    const triple =
      (first << SHIFT_BYTE_HIGH) | (second << SHIFT_BYTE_MID) | third;
    const remaining = bytes.length - index;
    encoded += base64Char((triple >> SHIFT_FIRST) & BASE64_MASK);
    encoded += base64Char((triple >> SHIFT_SECOND) & BASE64_MASK);
    encoded +=
      remaining > 1
        ? base64Char((triple >> SHIFT_THIRD) & BASE64_MASK)
        : BASE64_PAD;
    encoded += remaining > 2 ? base64Char(triple & BASE64_MASK) : BASE64_PAD;
  }
  return encoded;
}

function encodeBase64Utf8(value: string): string {
  return bytesToBase64(new TextEncoder().encode(value));
}

function wrapBase64Lines(value: string): string {
  const lines: string[] = [];
  for (let index = 0; index < value.length; index += BASE64_LINE_LENGTH) {
    lines.push(value.slice(index, index + BASE64_LINE_LENGTH));
  }
  return lines.join('\r\n');
}

function decodeBase64ToText(payload: string): string | null {
  if (typeof atob !== 'function' || typeof TextDecoder === 'undefined') {
    return null;
  }
  try {
    const binary = atob(payload);
    const bytes = new Uint8Array(binary.length);
    for (let index = 0; index < binary.length; index += 1) {
      bytes[index] = binary.charCodeAt(index);
    }
    return new TextDecoder().decode(bytes);
  } catch {
    return null;
  }
}

function decodeDataUriPayload(
  metadata: string,
  payload: string,
): string | null {
  if (BASE64_DATA_PATTERN.test(metadata)) {
    return decodeBase64ToText(payload);
  }
  try {
    return decodeURIComponent(payload);
  } catch {
    return null;
  }
}

/**
 * Valida una data URI immagine destinata all'HTML del pacchetto.
 * Rifiuta contenuti non immagine, caratteri pericolosi per l'attributo e
 * SVG che contengono script o gestori di eventi.
 */
function isValidDataUriPayload(metadata: string, payload: string): boolean {
  if (payload.length === 0) {
    return false;
  }
  if (BASE64_DATA_PATTERN.test(metadata)) {
    if (!BASE64_PAYLOAD_PATTERN.test(payload)) {
      return false;
    }
  }
  if (!SVG_MIME_PATTERN.test(metadata)) {
    return true;
  }
  const decoded = decodeDataUriPayload(metadata, payload);
  if (decoded === null) {
    return false;
  }
  return !SVG_SCRIPT_PATTERN.test(decoded);
}

export function normalizeImageDataUri(value: unknown): string | null {
  if (typeof value !== 'string') {
    return null;
  }
  const trimmed = value.trim();
  if (!DATA_IMAGE_PATTERN.test(trimmed)) {
    return null;
  }
  if (UNSAFE_DATA_URI_CHARS.test(trimmed)) {
    return null;
  }
  const separatorIndex = trimmed.indexOf(DATA_URI_SEPARATOR);
  if (separatorIndex < 0) {
    return null;
  }
  const metadata = trimmed.slice(0, separatorIndex);
  const payload = trimmed.slice(separatorIndex + 1);
  if (!isValidDataUriPayload(metadata, payload)) {
    return null;
  }
  return trimmed;
}

function resolveGeneratedAt(value: Date | string | undefined): Date {
  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    return value;
  }
  if (typeof value === 'string') {
    const parsed = new Date(value);
    if (!Number.isNaN(parsed.getTime())) {
      return parsed;
    }
  }
  return new Date();
}

function padNumber(value: number, length: number): string {
  return String(value).padStart(length, '0');
}

function formatRfc5322Date(date: Date): string {
  const dayName = DAY_NAMES[date.getUTCDay()] ?? 'Sun';
  const monthName = MONTH_NAMES[date.getUTCMonth()] ?? 'Jan';
  const day = padNumber(date.getUTCDate(), DATE_PAD_LENGTH);
  const year = padNumber(date.getUTCFullYear(), YEAR_PAD_LENGTH);
  const hours = padNumber(date.getUTCHours(), DATE_PAD_LENGTH);
  const minutes = padNumber(date.getUTCMinutes(), DATE_PAD_LENGTH);
  const seconds = padNumber(date.getUTCSeconds(), DATE_PAD_LENGTH);
  return `${dayName}, ${day} ${monthName} ${year} ${hours}:${minutes}:${seconds} +0000`;
}

function sanitizeHeaderText(
  value: string | undefined,
  fallback: string,
): string {
  const normalized = (value ?? '').replace(LINE_BREAKS_PATTERN, ' ').trim();
  return normalized.length > 0 ? normalized : fallback;
}

function encodeHeaderValue(value: string): string {
  if (PRINTABLE_HEADER_PATTERN.test(value)) {
    return value;
  }
  return `=?UTF-8?B?${encodeBase64Utf8(value)}?=`;
}

/**
 * Costruisce un messaggio .eml di test con headers minimi validi.
 * Il body HTML è codificato in UTF-8/base64 e suddiviso in righe da 76
 * caratteri, secondo RFC 2045.
 */
export function buildTestEml(
  html: string,
  options: BuildEmlOptions = {},
): string {
  const generatedAt = resolveGeneratedAt(options.generatedAt);
  const subject = sanitizeHeaderText(options.subject, DEFAULT_EML_SUBJECT);
  const from = sanitizeHeaderText(options.from, DEFAULT_EML_FROM);
  const to = sanitizeHeaderText(options.to, DEFAULT_EML_TO);
  const headers = [
    `From: ${encodeHeaderValue(from)}`,
    `To: ${encodeHeaderValue(to)}`,
    `Subject: ${encodeHeaderValue(subject)}`,
    `Date: ${formatRfc5322Date(generatedAt)}`,
    'MIME-Version: 1.0',
    'Content-Type: text/html; charset="UTF-8"',
    'Content-Transfer-Encoding: base64',
  ];
  const body = wrapBase64Lines(encodeBase64Utf8(html));
  return `${headers.join('\r\n')}\r\n\r\n${body}\r\n`;
}

function readmeDate(generatedAt: Date): string {
  return generatedAt.toISOString().slice(0, 10);
}

/**
 * Istruzioni semplici in italiano per usare i file del pacchetto.
 */
export function buildReadme(options: BuildReadmeOptions = {}): string {
  const generatedAt = resolveGeneratedAt(options.generatedAt);
  const projectName = options.projectName?.trim() || DEFAULT_PROJECT_NAME;
  const embeddedImageCount = options.embeddedImageCount ?? 0;
  const warnings = options.warnings ?? [];
  const lines = [
    'LOOKOUT - Pacchetto export',
    '',
    `Progetto: ${projectName}`,
    `Generato il: ${readmeDate(generatedAt)}`,
    '',
    'File inclusi:',
    `- ${EXPORT_PACK_HTML_FILENAME}: email completa in un unico file HTML. Gli stili sono già dentro il file e le immagini disponibili sono incorporate direttamente nel file.`,
    `- ${EXPORT_PACK_EML_FILENAME}: email di prova pronta da aprire in un programma di posta.`,
    `- ${EXPORT_PACK_README_FILENAME}: queste istruzioni.`,
    '',
    'Come usare i file:',
    `1. Fai doppio clic su ${EXPORT_PACK_HTML_FILENAME} per aprire l'email nel browser e controllare il risultato.`,
    `2. Apri ${EXPORT_PACK_EML_FILENAME} con Outlook, Thunderbird o un altro programma di posta, oppure trascinalo nella cartella Posta in arrivo per vederlo come messaggio.`,
    '3. Il file HTML contiene già tutti gli stili: non servono altri file o fogli di stile.',
    '4. Il file HTML non contiene script ed è sicuro da aprire nel browser.',
    '',
    'Immagini:',
    '- Le immagini disponibili nel progetto sono incorporate nel file HTML, così il file è autonomo.',
    '- Le immagini con indirizzo web (https:// o http://) restano collegate a Internet.',
    '- Le immagini non disponibili al momento della creazione del pacchetto vengono omesse dal file HTML.',
    '',
    'Note per Outlook:',
    '- Outlook desktop può bloccare o mostrare in modo diverso le immagini incorporate nel file HTML. Per un invio reale è più affidabile usare immagini pubblicate a un indirizzo https://.',
    '- Alcuni programmi di posta chiedono di scaricare le immagini: è normale per la protezione della privacy.',
    '- Il file .eml serve per una prova: non contiene allegati e non crea uno ZIP.',
    '',
    `Immagini incorporate nel file HTML: ${embeddedImageCount}.`,
  ];
  if (warnings.length > 0) {
    lines.push('', 'Avvisi durante la creazione del pacchetto:');
    for (const warning of warnings) {
      lines.push(`- ${warning}`);
    }
  }
  return `${lines.join('\n')}\n`;
}

/**
 * Rimuove eventuali tag <script> dall'HTML del pacchetto (difesa in
 * profondità: il compiler già esegue escaping e non emette script).
 */
export function removeScriptsFromHtml(html: string): string {
  return html
    .replace(SCRIPT_BLOCK_PATTERN, '')
    .replace(SCRIPT_OPEN_PATTERN, '');
}

function imageDisplayName(element: CanvasElement): string {
  const alt = element.alt?.trim();
  if (alt) {
    return alt;
  }
  const label = element.label?.trim();
  if (label) {
    return label;
  }
  return element.id;
}

function describeMissingImage(element: CanvasElement): string | null {
  const source = element.src || element.imageSrc || '';
  const name = `${WARNING_QUOTE_OPEN}${imageDisplayName(element)}${WARNING_QUOTE_CLOSE}`;
  if (source) {
    const kind = classifyImageSrc(source);
    if (kind === 'https' || kind === 'http' || kind === 'relative') {
      return null;
    }
    if (kind === 'data') {
      return `Immagine ${name} non inclusa: formato immagine non supportato.`;
    }
    if (kind === 'invalid') {
      return `Immagine ${name} non inclusa: immagine non valida.`;
    }
    return `Immagine ${name} non inclusa: file locale non trovato.`;
  }
  if (element.assetId) {
    return `Immagine ${name} non inclusa: file locale non trovato.`;
  }
  return `Immagine ${name} non inclusa: manca l’immagine.`;
}

function resolveEmbeddedImage(
  element: CanvasElement,
  images: Readonly<Record<string, string>>,
): string | null {
  const source = element.src || element.imageSrc || '';
  const keys: string[] = [element.id];
  if (element.assetId && element.assetId !== element.id) {
    keys.push(element.assetId);
  }
  if (source) {
    keys.push(source);
  }
  for (const key of keys) {
    const mapped = normalizeImageDataUri(images[key]);
    if (mapped) {
      return mapped;
    }
  }
  return normalizeImageDataUri(source);
}

function preparePackElements(
  elements: CanvasElement[],
  images: Readonly<Record<string, string>>,
): PreparedPackElements {
  const replacements: ImageReplacement[] = [];
  const warnings: string[] = [];
  const prepared = elements.map(element => {
    if (element.type !== 'IMAGE' || element.visible === false) {
      return element;
    }
    const dataUri = resolveEmbeddedImage(element, images);
    if (dataUri) {
      const placeholder = `${EMBED_PLACEHOLDER_PREFIX}${replacements.length + 1}`;
      replacements.push({ placeholder, dataUri });
      return { ...element, src: placeholder, imageSrc: placeholder };
    }
    const warning = describeMissingImage(element);
    if (warning) {
      warnings.push(warning);
    }
    return element;
  });
  return { elements: prepared, replacements, warnings };
}

function createPackProject(
  elements: CanvasElement[],
  page: PageSettings,
): Project {
  return {
    id: 'lookout-pack-project',
    name: DEFAULT_PROJECT_NAME,
    version: 1,
    data: { elements, page, assets: [], presets: [] },
    createdAt: PACK_PROJECT_TIMESTAMP,
    updatedAt: PACK_PROJECT_TIMESTAMP,
  };
}

function compilePackHtml(
  elements: CanvasElement[],
  page: PageSettings,
): string {
  const project = createPackProject(elements, page);
  const layoutTree = buildLayoutTree(project);
  const emailLayout = buildEmailLayoutTree(layoutTree);
  return applyVmlFallback(buildHtml(emailLayout, page));
}

function applyImageReplacements(
  html: string,
  replacements: readonly ImageReplacement[],
): ReplacementResult {
  let result = html;
  let count = 0;
  for (const replacement of replacements) {
    const needle = `src="${replacement.placeholder}"`;
    if (!result.includes(needle)) {
      continue;
    }
    const replacementAttribute = `src="${escapeHtml(replacement.dataUri)}"`;
    result = result.split(needle).join(replacementAttribute);
    count += 1;
  }
  return { html: result, count };
}

function uniqueWarnings(warnings: readonly string[]): string[] {
  const seen = new Set<string>();
  const unique: string[] = [];
  for (const warning of warnings) {
    if (!seen.has(warning)) {
      seen.add(warning);
      unique.push(warning);
    }
  }
  return unique;
}

function defaultSubject(projectName: string | undefined): string {
  const trimmed = projectName?.trim();
  return trimmed ? `Email di prova - ${trimmed}` : DEFAULT_EML_SUBJECT;
}

/**
 * Costruisce i tre file del pacchetto export in modo puro (stesso input →
 * stesso output a parità di generatedAt). Le immagini mancanti o gli asset
 * non trovati non fanno crashare: finiscono nell'elenco `warnings`.
 */
export function buildExportPack(input: BuildExportPackInput): ExportPack {
  const images = input.images ?? {};
  const prepared = preparePackElements(input.elements, images);
  const compiled = compilePackHtml(prepared.elements, input.page);
  const replaced = applyImageReplacements(compiled, prepared.replacements);
  const html = removeScriptsFromHtml(replaced.html);
  const generatedAt = resolveGeneratedAt(input.generatedAt);
  const subject = input.subject?.trim() || defaultSubject(input.projectName);
  const warnings = uniqueWarnings(prepared.warnings);
  const eml = buildTestEml(html, { subject, generatedAt });
  const readme = buildReadme({
    projectName: input.projectName,
    generatedAt,
    embeddedImageCount: replaced.count,
    warnings,
  });
  const files: ExportPackFile[] = [
    {
      kind: 'html',
      name: EXPORT_PACK_HTML_FILENAME,
      mimeType: 'text/html;charset=utf-8',
      content: html,
    },
    {
      kind: 'eml',
      name: EXPORT_PACK_EML_FILENAME,
      mimeType: 'message/rfc822',
      content: eml,
    },
    {
      kind: 'readme',
      name: EXPORT_PACK_README_FILENAME,
      mimeType: 'text/plain;charset=utf-8',
      content: readme,
    },
  ];
  return {
    files,
    html,
    eml,
    readme,
    embeddedImageCount: replaced.count,
    warnings,
  };
}
