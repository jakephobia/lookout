/* LOOKOUT — Export pack (Fase 2, W13).
 *
 * Pacchetto di esportazione composto da tre file separati (niente ZIP):
 * - HTML self-contained: stesso layout/CSS inline del compiler, con le
 *   immagini disponibili incorporate come data URI base64;
 * - .eml di prova: se l'HTML contiene immagini data URI diventa
 *   multipart/related con le immagini come parti inline (Content-ID) e
 *   riferimenti cid: nel body HTML; altrimenti resta un single-part
 *   text/html in base64;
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
import { buildRoundedBackgrounds } from './roundedBackground';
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
  /** Immagini uniche allegate inline nel .eml multipart/related. */
  attachedImageCount?: number;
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
  /**
   * HTML già compilato (es. export multilingua combinato). Se presente
   * viene usato direttamente al posto di ricompilare `elements`/`page`.
   * Le immagini data URI già presenti nell'HTML vengono convertite in CID
   * da `buildEmlDocument`.
   */
  html?: string;
  /** Avvisi già raccolti a monte (es. export multilingua combinato). */
  warnings?: readonly string[];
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
  attachedImageCount?: number;
  warnings?: readonly string[];
}

export interface ImageReplacement {
  placeholder: string;
  dataUri: string;
}

export interface PreparedPackElements {
  elements: CanvasElement[];
  replacements: ImageReplacement[];
  warnings: string[];
}

export interface ReplacementResult {
  html: string;
  count: number;
}

const BASE64_ALPHABET =
  'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
const BASE64_MASK = 63;
const BASE64_BYTES_PER_BLOCK = 3;
const BASE64_LINE_LENGTH = 76;
const BASE64_GROUP_LENGTH = 4;
const BASE64_PAD = '=';
const PERCENT_SEQUENCE_LENGTH = 3;
const HEX_BASE = 16;
const MAX_BMP_CODE_POINT = 0xffff;
const LOWERCASE_HEX_DIGITS = '0123456789abcdef';
const CRLF = '\r\n';
const HTML_AMP_ENTITY = '&amp;';
const LOOKOUT_CID_DOMAIN = 'lookout';
const LOOKOUT_IMAGE_PREFIX = 'lookout-image-';
const BOUNDARY_PREFIX = 'lookout-boundary-';
const BOUNDARY_SUFFIX_SEPARATOR = '-';
// Cattura data URI immagine ovunque nell'HTML: attributi src e CSS url().
// Si ferma ai delimitatori di attributo/URL (virgolette, parentesi, spazi).
const HTML_IMAGE_DATA_URI_PATTERN =
  /data:image\/(?:png|jpe?g|gif|webp|bmp|svg\+xml)(?:;[^,"'()\s<>\\]*)?,[^"'()\s<>\\]*/gi;
const IMAGE_SUBTYPE_PATTERN =
  /^data:image\/(png|jpe?g|gif|webp|bmp|svg\+xml)(?:;|,)/i;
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
// Limiti di sicurezza del pacchetto export (documentati e testati):
// - HTML già compilato: oltre la soglia viene ignorato e si ricompila dagli
//   elementi disponibili, evitando scansioni/allocazioni su input enormi;
// - singola data URI immagine: oltre la soglia non viene validata né
//   convertita in CID;
// - immagini inline distinte nell'EML: oltre il tetto le successive restano
//   invariate con un warning.
export const MAX_PREBUILT_HTML_LENGTH = 10_000_000;
export const MAX_IMAGE_DATA_URI_LENGTH = 5_000_000;
export const MAX_INLINE_IMAGE_PARTS = 500;
const PARTIAL_LANGUAGE_WARNING_PATTERN =
  /pagina mancante|pagina vuota|senza <body> valido|non è inclusa nell’export/i;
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
  if (trimmed.length > MAX_IMAGE_DATA_URI_LENGTH) {
    return null;
  }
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

function hexDigitValue(char: string | undefined): number {
  if (!char) {
    return -1;
  }
  return LOWERCASE_HEX_DIGITS.indexOf(char.toLowerCase());
}

function padBase64Payload(payload: string): string {
  const remainder = payload.length % BASE64_GROUP_LENGTH;
  if (remainder === 0) {
    return payload;
  }
  return `${payload}${BASE64_PAD.repeat(BASE64_GROUP_LENGTH - remainder)}`;
}

function base64PayloadToBytes(payload: string): Uint8Array {
  if (typeof atob !== 'function') {
    return new Uint8Array(0);
  }
  try {
    const binary = atob(padBase64Payload(payload));
    const bytes = new Uint8Array(binary.length);
    for (let index = 0; index < binary.length; index += 1) {
      bytes[index] = binary.charCodeAt(index);
    }
    return bytes;
  } catch {
    return new Uint8Array(0);
  }
}

function percentPayloadToBytes(payload: string): Uint8Array {
  const bytes: number[] = [];
  let index = 0;
  while (index < payload.length) {
    const char = payload[index] ?? '';
    if (char === '%') {
      const high = hexDigitValue(payload[index + 1]);
      const low = hexDigitValue(payload[index + 2]);
      if (high >= 0 && low >= 0) {
        bytes.push(high * HEX_BASE + low);
        index += PERCENT_SEQUENCE_LENGTH;
        continue;
      }
    }
    const codePoint = payload.codePointAt(index) ?? 0;
    const encoded = new TextEncoder().encode(String.fromCodePoint(codePoint));
    for (const byte of encoded) {
      bytes.push(byte);
    }
    index += codePoint > MAX_BMP_CODE_POINT ? 2 : 1;
  }
  return new Uint8Array(bytes);
}

interface DecodedDataImage {
  mime: string;
  extension: string;
  base64: string;
}

function resolveImageType(rawSubtype: string): {
  mime: string;
  extension: string;
} {
  const subtype = rawSubtype.toLowerCase();
  if (subtype === 'jpg' || subtype === 'jpeg') {
    return { mime: 'jpeg', extension: 'jpg' };
  }
  if (subtype === 'svg+xml') {
    return { mime: 'svg+xml', extension: 'svg' };
  }
  return { mime: subtype, extension: subtype };
}

function canonicalDataUri(uri: string): string {
  return uri.split(HTML_AMP_ENTITY).join('&');
}

function decodeDataImage(uri: string): DecodedDataImage {
  const separatorIndex = uri.indexOf(DATA_URI_SEPARATOR);
  const metadata = separatorIndex >= 0 ? uri.slice(0, separatorIndex) : uri;
  const payload = separatorIndex >= 0 ? uri.slice(separatorIndex + 1) : '';
  const subtypeMatch = IMAGE_SUBTYPE_PATTERN.exec(metadata);
  const rawSubtype = subtypeMatch?.[1] ?? 'png';
  const type = resolveImageType(rawSubtype);
  const bytes = BASE64_DATA_PATTERN.test(metadata)
    ? base64PayloadToBytes(payload)
    : percentPayloadToBytes(payload);
  return { ...type, base64: bytesToBase64(bytes) };
}

interface InlineImagePart {
  cid: string;
  filename: string;
  contentType: string;
  base64: string;
}

interface ExtractedInlineImages {
  html: string;
  parts: InlineImagePart[];
  warnings: string[];
}

function buildInlineImagePart(
  dataUri: string,
  position: number,
): InlineImagePart {
  const decoded = decodeDataImage(dataUri);
  const baseName = `${LOOKOUT_IMAGE_PREFIX}${position}`;
  return {
    cid: `${baseName}@${LOOKOUT_CID_DOMAIN}`,
    filename: `${baseName}.${decoded.extension}`,
    contentType: `image/${decoded.mime}`,
    base64: decoded.base64,
  };
}

/**
 * Sostituisce ogni data URI immagine nell'HTML con `cid:<id>@lookout`.
 * La stessa data URI ripetuta riusa lo stesso Content-ID e viene allegata
 * una sola volta.
 */
function extractInlineImages(html: string): ExtractedInlineImages {
  const parts: InlineImagePart[] = [];
  const warnings: string[] = [];
  const cidByUri = new Map<string, string>();
  let warnedOversized = false;
  let warnedInvalid = false;
  let warnedTooMany = false;
  const replacedHtml = html.replace(HTML_IMAGE_DATA_URI_PATTERN, match => {
    const canonical = canonicalDataUri(match);
    const existingCid = cidByUri.get(canonical);
    if (existingCid) {
      return `cid:${existingCid}`;
    }
    if (canonical.length > MAX_IMAGE_DATA_URI_LENGTH) {
      if (!warnedOversized) {
        warnedOversized = true;
        warnings.push(
          `Immagine incorporata troppo grande (oltre ${MAX_IMAGE_DATA_URI_LENGTH} caratteri): non convertita in CID.`,
        );
      }
      return match;
    }
    if (!normalizeImageDataUri(canonical)) {
      if (!warnedInvalid) {
        warnedInvalid = true;
        warnings.push(
          'Immagine incorporata non valida: non convertita in CID.',
        );
      }
      return match;
    }
    if (parts.length >= MAX_INLINE_IMAGE_PARTS) {
      if (!warnedTooMany) {
        warnedTooMany = true;
        warnings.push(
          `Troppe immagini incorporate distinte (oltre ${MAX_INLINE_IMAGE_PARTS}): le successive non sono convertite in CID.`,
        );
      }
      return match;
    }
    const part = buildInlineImagePart(canonical, parts.length + 1);
    parts.push(part);
    cidByUri.set(canonical, part.cid);
    return `cid:${part.cid}`;
  });
  return { html: replacedHtml, parts, warnings };
}

function boundaryConflicts(
  html: string,
  parts: readonly InlineImagePart[],
  boundary: string,
): boolean {
  if (html.includes(boundary)) {
    return true;
  }
  for (const part of parts) {
    if (part.base64.includes(boundary)) {
      return true;
    }
  }
  return false;
}

function createMultipartBoundary(
  html: string,
  parts: readonly InlineImagePart[],
): string {
  const base = `${BOUNDARY_PREFIX}${html.length}-${parts.length}`;
  let boundary = base;
  let suffix = 1;
  while (boundaryConflicts(html, parts, boundary)) {
    boundary = `${base}${BOUNDARY_SUFFIX_SEPARATOR}${suffix}`;
    suffix += 1;
  }
  return boundary;
}

function buildHtmlMimePart(boundary: string, html: string): string {
  const headers = [
    'Content-Type: text/html; charset="UTF-8"',
    'Content-Transfer-Encoding: base64',
  ];
  const body = wrapBase64Lines(encodeBase64Utf8(html));
  return `--${boundary}${CRLF}${headers.join(CRLF)}${CRLF}${CRLF}${body}${CRLF}`;
}

function buildImageMimePart(boundary: string, part: InlineImagePart): string {
  const headers = [
    `Content-Type: ${part.contentType}; name="${part.filename}"`,
    'Content-Transfer-Encoding: base64',
    `Content-ID: <${part.cid}>`,
    `Content-Disposition: inline; filename="${part.filename}"`,
    `Content-Location: ${part.filename}`,
  ];
  const body = wrapBase64Lines(part.base64);
  return `--${boundary}${CRLF}${headers.join(CRLF)}${CRLF}${CRLF}${body}${CRLF}`;
}

interface BuiltEml {
  eml: string;
  attachedImageCount: number;
  warnings: string[];
}

function buildEmlDocument(html: string, options: BuildEmlOptions): BuiltEml {
  const generatedAt = resolveGeneratedAt(options.generatedAt);
  const subject = sanitizeHeaderText(options.subject, DEFAULT_EML_SUBJECT);
  const from = sanitizeHeaderText(options.from, DEFAULT_EML_FROM);
  const to = sanitizeHeaderText(options.to, DEFAULT_EML_TO);
  const baseHeaders = [
    `From: ${encodeHeaderValue(from)}`,
    `To: ${encodeHeaderValue(to)}`,
    `Subject: ${encodeHeaderValue(subject)}`,
    `Date: ${formatRfc5322Date(generatedAt)}`,
    'MIME-Version: 1.0',
  ];
  const extracted =
    html.length > MAX_PREBUILT_HTML_LENGTH
      ? {
          html,
          parts: [],
          warnings: [
            `HTML troppo grande (oltre ${MAX_PREBUILT_HTML_LENGTH} caratteri): immagini inline non estratte.`,
          ],
        }
      : extractInlineImages(html);
  if (extracted.parts.length === 0) {
    const headers = [
      ...baseHeaders,
      'Content-Type: text/html; charset="UTF-8"',
      'Content-Transfer-Encoding: base64',
    ];
    const body = wrapBase64Lines(encodeBase64Utf8(html));
    return {
      eml: `${headers.join(CRLF)}${CRLF}${CRLF}${body}${CRLF}`,
      attachedImageCount: 0,
      warnings: extracted.warnings,
    };
  }
  const boundary = createMultipartBoundary(html, extracted.parts);
  const headers = [
    ...baseHeaders,
    `Content-Type: multipart/related; type="text/html"; boundary="${boundary}"`,
  ];
  const bodyParts = [
    buildHtmlMimePart(boundary, extracted.html),
    ...extracted.parts.map(part => buildImageMimePart(boundary, part)),
  ];
  const body = `${bodyParts.join('')}--${boundary}--${CRLF}`;
  return {
    eml: `${headers.join(CRLF)}${CRLF}${CRLF}${body}`,
    attachedImageCount: extracted.parts.length,
    warnings: extracted.warnings,
  };
}

/**
 * Costruisce un messaggio .eml di test con headers minimi validi.
 * Se l'HTML contiene immagini data URI genera un multipart/related con le
 * immagini come parti inline (Content-ID) e riferimenti cid: nell'HTML;
 * senza immagini resta un single-part text/html. I body sono in base64
 * UTF-8/binario suddiviso in righe da 76 caratteri, secondo RFC 2045.
 */
export function buildTestEml(
  html: string,
  options: BuildEmlOptions = {},
): string {
  return buildEmlDocument(html, options).eml;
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
  const attachedImageCount = options.attachedImageCount ?? 0;
  const warnings = options.warnings ?? [];
  const lines = [
    'LOOKOUT - Pacchetto export',
    '',
    `Progetto: ${projectName}`,
    `Generato il: ${readmeDate(generatedAt)}`,
    '',
    'File inclusi:',
    `- ${EXPORT_PACK_HTML_FILENAME}: email completa in un unico file HTML. Gli stili sono già dentro il file e le immagini disponibili sono incorporate direttamente nel file (data URI), così si apre nel browser anche offline.`,
    `- ${EXPORT_PACK_EML_FILENAME}: email di prova pronta da aprire in un programma di posta. Le immagini sono incluse nel messaggio come allegati inline (Content-ID), così Outlook le mostra correttamente.`,
    `- ${EXPORT_PACK_README_FILENAME}: queste istruzioni.`,
    '',
    'Come usare i file:',
    `1. Fai doppio clic su ${EXPORT_PACK_HTML_FILENAME} per aprire l'email nel browser e controllare il risultato.`,
    `2. Apri ${EXPORT_PACK_EML_FILENAME} con Outlook, Thunderbird o un altro programma di posta, oppure trascinalo nella cartella Posta in arrivo per vederlo come messaggio.`,
    '3. Il file HTML contiene già tutti gli stili e le immagini: non servono altri file o fogli di stile.',
    '4. Il file HTML non contiene script ed è sicuro da aprire nel browser.',
    '',
    'Immagini:',
    '- Nel file HTML le immagini del progetto sono incorporate direttamente (data URI): il file resta autonomo nel browser.',
    '- Nel file .eml le immagini sono allegati inline con Content-ID e l’HTML le richiama con riferimenti cid:, così Outlook le mostra correttamente.',
    '- Le immagini con indirizzo web (https:// o http://) restano collegate a Internet.',
    '- Le immagini non disponibili al momento della creazione del pacchetto vengono omesse dal file HTML.',
    '',
    'Note per Outlook:',
    '- Nel file .eml le immagini sono parti interne del messaggio (Content-ID), non collegamenti esterni: Outlook non le blocca come immagini scaricate da Internet.',
    '- Se un programma di posta chiede di scaricare le immagini, è normale per le immagini collegate a Internet (https:// o http://).',
    '- Il file .eml serve per una prova: non crea uno ZIP e non ha allegati separati visibili oltre alle immagini incorporate.',
    '',
    `Immagini incorporate nel file HTML: ${embeddedImageCount}.`,
    `Immagini incluse nel file .eml come allegati inline: ${attachedImageCount}.`,
  ];
  const partialLanguageWarnings = warnings.filter(warning =>
    PARTIAL_LANGUAGE_WARNING_PATTERN.test(warning),
  );
  if (partialLanguageWarnings.length > 0) {
    lines.push(
      '',
      'Sezioni multilingue: PARZIALE.',
      '- Una o più lingue visibili nella barra non sono incluse nell’email (dettagli negli avvisi qui sotto).',
    );
  }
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

export function preparePackElements(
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
  const roundedBackgrounds = buildRoundedBackgrounds(elements);
  const layoutTree = buildLayoutTree(project, { roundedBackgrounds });
  const emailLayout = buildEmailLayoutTree(layoutTree);
  return applyVmlFallback(buildHtml(emailLayout, page));
}

export function applyImageReplacements(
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
  let html = '';
  let embeddedCount = 0;
  const warnings: string[] = [...(input.warnings ?? [])];
  const rawPrebuiltHtml =
    typeof input.html === 'string' && input.html.length > 0 ? input.html : null;
  let prebuiltHtml = rawPrebuiltHtml;
  if (
    rawPrebuiltHtml !== null &&
    rawPrebuiltHtml.length > MAX_PREBUILT_HTML_LENGTH
  ) {
    warnings.push(
      `HTML già compilato troppo grande (${rawPrebuiltHtml.length} caratteri, limite ${MAX_PREBUILT_HTML_LENGTH}): input ignorato.`,
    );
    prebuiltHtml = null;
  }

  if (prebuiltHtml !== null) {
    // HTML già compilato (es. export multilingua combinato): si usa
    // direttamente. Le immagini data URI già presenti nell'HTML vengono
    // convertite in CID da buildEmlDocument (una sola estrazione).
    html = removeScriptsFromHtml(prebuiltHtml);
  } else {
    const prepared = preparePackElements(input.elements, images);
    const compiled = compilePackHtml(prepared.elements, input.page);
    const replaced = applyImageReplacements(compiled, prepared.replacements);
    html = removeScriptsFromHtml(replaced.html);
    embeddedCount = replaced.count;
    warnings.push(...prepared.warnings);
  }

  const generatedAt = resolveGeneratedAt(input.generatedAt);
  const subject = input.subject?.trim() || defaultSubject(input.projectName);
  const emlDocument = buildEmlDocument(html, { subject, generatedAt });
  if (prebuiltHtml !== null) {
    embeddedCount = emlDocument.attachedImageCount;
  }
  const deduplicatedWarnings = uniqueWarnings([
    ...warnings,
    ...emlDocument.warnings,
  ]);
  const eml = emlDocument.eml;
  const readme = buildReadme({
    projectName: input.projectName,
    generatedAt,
    embeddedImageCount: embeddedCount,
    attachedImageCount: emlDocument.attachedImageCount,
    warnings: deduplicatedWarnings,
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
    embeddedImageCount: embeddedCount,
    attachedImageCount: emlDocument.attachedImageCount,
    warnings: deduplicatedWarnings,
  };
}
