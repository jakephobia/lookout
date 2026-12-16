/* LOOKOUT — Compressione immagini lato client.
 *
 * Utility leggera e senza dipendenze per ridurre peso/dimensioni delle
 * immagini raster caricate dall'utente prima del salvataggio in IndexedDB.
 *
 * Regole principali:
 * - SVG e GIF vengono lasciati intatti (vettoriale / animazione).
 * - Le immagini raster già piccole (<= 300 KB) ed entro il lato massimo
 *   (1600px) vengono lasciate intatte.
 * - JPEG/WebP opachi e PNG senza trasparenza vengono ricodificati in JPEG
 *   (qualità 0.82, formato sicuro per Outlook).
 * - I PNG/WebP con trasparenza vengono ridimensionati e mantenuti PNG.
 * - L'orientamento EXIF viene rispettato tramite createImageBitmap.
 * - In caso di errore, ambiente senza canvas 2D o risultato più pesante
 *   dell'originale, viene restituito silenziosamente il file di partenza.
 */

import { formatByteSize } from './preflight';

/** Lato massimo dell'immagine compressa (px). */
export const MAX_COMPRESS_DIMENSION = 1600;
/** Qualità JPEG usata in ricodifica. */
export const JPEG_COMPRESSION_QUALITY = 0.82;
/** Sotto questa soglia (ed entro il lato massimo) non si comprime. */
export const SKIP_COMPRESS_BELOW_BYTES = 300 * 1024;
/** Budget massimo di pixel decodificabili (protezione decompression bomb). */
export const MAX_DECODE_PIXELS = 40_000_000;
/** Lato massimo accettato prima della decodifica. */
export const MAX_DECODE_SIDE = 12_000;

const RASTER_COMPRESSIBLE_MIMES = [
  'image/png',
  'image/jpeg',
  'image/webp',
] as const;

export type RasterCompressibleMime = (typeof RASTER_COMPRESSIBLE_MIMES)[number];
export type CompressionOutputMime = 'image/jpeg' | 'image/png';

export type CompressionSkipReason =
  | 'non-raster'
  | 'already-small'
  | 'dimensions-too-large'
  | 'decode-failed'
  | 'canvas-unavailable'
  | 'encode-failed'
  | 'not-smaller'
  | 'compression-failed';

export interface ImageDimensions {
  width: number;
  height: number;
}

export interface ImageHeaderInfo extends ImageDimensions {
  mime: 'image/png' | 'image/jpeg' | 'image/webp';
  /** Orientamento EXIF (1-8) se presente e riconosciuto. */
  orientation?: number;
}

export interface CompressionDecisionInput {
  mimeType: string;
  sizeBytes: number;
  width: number;
  height: number;
  /** true = presenza di trasparenza; undefined = non rilevata. */
  hasAlpha?: boolean;
}

export type CompressionDecision =
  | { action: 'skip'; reason: 'non-raster' | 'already-small' }
  | {
      action: 'compress';
      targetWidth: number;
      targetHeight: number;
      outputMime: CompressionOutputMime;
      quality: number | null;
    };

export interface CompressedImageResult {
  file: File;
  compressed: boolean;
  originalBytes: number;
  outputBytes: number;
  originalMime: string;
  outputMime: string;
  skipReason: CompressionSkipReason | null;
  width: number | null;
  height: number | null;
}

const MIME_BY_EXTENSION: Record<string, string> = {
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  webp: 'image/webp',
  gif: 'image/gif',
  svg: 'image/svg+xml',
};

const RGBA_CHANNEL_COUNT = 4;
const RGBA_ALPHA_OFFSET = 3;
const OPAQUE_ALPHA = 255;
const IMAGE_DECODE_TIMEOUT_MS = 10 * 1000;
const INITIAL_HEADER_BYTES = 32;
const JPEG_HEADER_SCAN_BYTES = 1024 * 1024;
const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a] as const;
const PNG_IHDR_LENGTH = 13;
const PNG_IHDR_TYPE = [0x49, 0x48, 0x44, 0x52] as const;
const JPEG_SOF_MARKER_MIN = 0xc0;
const JPEG_SOF_MARKER_MAX = 0xcf;
const JPEG_SOF_EXCLUDED = [0xc4, 0xc8, 0xcc] as const;
const EXIF_HEADER = [0x45, 0x78, 0x69, 0x66, 0x00, 0x00] as const;
const EXIF_ORIENTATION_TAG = 0x0112;
const EXIF_SHORT_TYPE = 3;
const EXIF_MAX_ENTRIES = 512;
const EXIF_ORIENTATION_MIN = 5;
const EXIF_ORIENTATION_MAX = 8;
const WEBP_VP8_START_CODE = [0x9d, 0x01, 0x2a] as const;
const WEBP_VP8L_SIGNATURE = 0x2f;
const WEBP_MAX_SIDE_MASK = 0x3fff;
const WEBP_VP8L_HEIGHT_SHIFT = 14;
const VP8X_WIDTH_OFFSET = 24;
const VP8X_HEIGHT_OFFSET = 27;

function normalizeMime(file: { type?: string; name?: string }): string {
  const rawType = (file.type ?? '').trim().toLowerCase();
  if (rawType === 'image/jpg') {
    return 'image/jpeg';
  }
  if (rawType) {
    return rawType;
  }
  const ext = (file.name ?? '').toLowerCase().split('.').pop() ?? '';
  return MIME_BY_EXTENSION[ext] ?? '';
}

/** Restituisce il MIME raster comprimibile, oppure null (SVG/GIF/altro). */
export function resolveRasterMime(file: {
  type?: string;
  name?: string;
}): RasterCompressibleMime | null {
  const mime = normalizeMime(file);
  return (RASTER_COMPRESSIBLE_MIMES as readonly string[]).includes(mime)
    ? (mime as RasterCompressibleMime)
    : null;
}

function bytesStartWith(
  bytes: Uint8Array,
  offset: number,
  sequence: readonly number[],
): boolean {
  if (bytes.length < offset + sequence.length) {
    return false;
  }
  for (let index = 0; index < sequence.length; index += 1) {
    if (bytes[offset + index] !== sequence[index]) {
      return false;
    }
  }
  return true;
}

function readUint16BE(bytes: Uint8Array, offset: number): number {
  return ((bytes[offset] ?? 0) << 8) | (bytes[offset + 1] ?? 0);
}

function readUint16LE(bytes: Uint8Array, offset: number): number {
  return (bytes[offset] ?? 0) | ((bytes[offset + 1] ?? 0) << 8);
}

function readUint24LE(bytes: Uint8Array, offset: number): number {
  return (
    (bytes[offset] ?? 0) |
    ((bytes[offset + 1] ?? 0) << 8) |
    ((bytes[offset + 2] ?? 0) << 16)
  );
}

function readUint32BE(bytes: Uint8Array, offset: number): number {
  return (
    (bytes[offset] ?? 0) * 0x1000000 +
    ((bytes[offset + 1] ?? 0) << 16) +
    ((bytes[offset + 2] ?? 0) << 8) +
    (bytes[offset + 3] ?? 0)
  );
}

function readUint32LE(bytes: Uint8Array, offset: number): number {
  return (
    (bytes[offset] ?? 0) +
    (bytes[offset + 1] ?? 0) * 0x100 +
    (bytes[offset + 2] ?? 0) * 0x10000 +
    (bytes[offset + 3] ?? 0) * 0x1000000
  );
}

function isPngHeader(bytes: Uint8Array): boolean {
  return bytesStartWith(bytes, 0, PNG_SIGNATURE);
}

function isJpegHeader(bytes: Uint8Array): boolean {
  return (
    bytes.length >= 3 &&
    bytes[0] === 0xff &&
    bytes[1] === 0xd8 &&
    bytes[2] === 0xff
  );
}

function isWebpHeader(bytes: Uint8Array): boolean {
  return (
    bytes.length >= 12 &&
    bytesStartWith(bytes, 0, [0x52, 0x49, 0x46, 0x46]) &&
    bytesStartWith(bytes, 8, [0x57, 0x45, 0x42, 0x50])
  );
}

function parsePngDimensions(bytes: Uint8Array): ImageDimensions | null {
  if (!isPngHeader(bytes) || bytes.length < 24) {
    return null;
  }
  if (
    readUint32BE(bytes, 8) !== PNG_IHDR_LENGTH ||
    !bytesStartWith(bytes, 12, PNG_IHDR_TYPE)
  ) {
    return null;
  }
  const width = readUint32BE(bytes, 16);
  const height = readUint32BE(bytes, 20);
  if (width <= 0 || height <= 0) {
    return null;
  }
  return { width, height };
}

// eslint-disable-next-line complexity
function parseExifOrientation(
  bytes: Uint8Array,
  payloadStart: number,
  payloadLength: number,
): number | null {
  if (payloadLength < 14 || !bytesStartWith(bytes, payloadStart, EXIF_HEADER)) {
    return null;
  }
  const tiffStart = payloadStart + EXIF_HEADER.length;
  const end = Math.min(bytes.length, payloadStart + payloadLength);
  if (tiffStart + 8 > end) {
    return null;
  }
  const byteOrder = bytes[tiffStart];
  if (byteOrder !== 0x49 && byteOrder !== 0x4d) {
    return null;
  }
  const littleEndian = byteOrder === 0x49;
  const read16 = (offset: number): number => {
    if (littleEndian) {
      return readUint16LE(bytes, offset);
    }
    return readUint16BE(bytes, offset);
  };
  const read32 = (offset: number): number => {
    if (littleEndian) {
      return readUint32LE(bytes, offset);
    }
    return readUint32BE(bytes, offset);
  };
  if (read16(tiffStart + 2) !== 42) {
    return null;
  }
  const ifd = tiffStart + read32(tiffStart + 4);
  if (ifd + 2 > end) {
    return null;
  }
  const entries = Math.min(read16(ifd), EXIF_MAX_ENTRIES);
  for (let index = 0; index < entries; index += 1) {
    const entry = ifd + 2 + index * 12;
    if (entry + 12 > end) {
      return null;
    }
    if (read16(entry) === EXIF_ORIENTATION_TAG) {
      if (read16(entry + 2) !== EXIF_SHORT_TYPE || read32(entry + 4) < 1) {
        return null;
      }
      const value = read16(entry + 8);
      return value >= 1 && value <= 8 ? value : null;
    }
  }
  return null;
}

function isSofMarker(marker: number): boolean {
  return (
    marker >= JPEG_SOF_MARKER_MIN &&
    marker <= JPEG_SOF_MARKER_MAX &&
    !(JPEG_SOF_EXCLUDED as readonly number[]).includes(marker)
  );
}

// eslint-disable-next-line complexity
function parseJpegHeader(bytes: Uint8Array): ImageHeaderInfo | null {
  if (!isJpegHeader(bytes)) {
    return null;
  }
  let offset = 2;
  // eslint-disable-next-line init-declarations
  let orientation: number | undefined;
  while (offset + 1 < bytes.length) {
    if (bytes[offset] !== 0xff) {
      offset += 1;
      continue;
    }
    while (offset < bytes.length && bytes[offset] === 0xff) {
      offset += 1;
    }
    if (offset >= bytes.length) {
      return null;
    }
    const marker = bytes[offset] ?? 0;
    offset += 1;
    if (marker === 0xd9 || marker === 0xda) {
      return null;
    }
    if (marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) {
      continue;
    }
    if (offset + 1 >= bytes.length) {
      return null;
    }
    const segmentLength = readUint16BE(bytes, offset);
    if (segmentLength < 2) {
      return null;
    }
    const payloadStart = offset + 2;
    const segmentEnd = offset + segmentLength;
    if (isSofMarker(marker)) {
      if (payloadStart + 5 > bytes.length) {
        return null;
      }
      const height = readUint16BE(bytes, payloadStart + 1);
      const width = readUint16BE(bytes, payloadStart + 3);
      if (width <= 0 || height <= 0) {
        return null;
      }
      return { mime: 'image/jpeg', width, height, orientation };
    }
    if (segmentEnd > bytes.length) {
      return null;
    }
    if (marker === 0xe1 && typeof orientation === 'undefined') {
      const parsed = parseExifOrientation(
        bytes,
        payloadStart,
        segmentLength - 2,
      );
      if (parsed !== null) {
        orientation = parsed;
      }
    }
    offset = segmentEnd;
  }
  return null;
}

// eslint-disable-next-line complexity
function parseWebpDimensions(bytes: Uint8Array): ImageDimensions | null {
  if (!isWebpHeader(bytes) || bytes.length < 20) {
    return null;
  }
  const chunk = String.fromCharCode(
    bytes[12] ?? 0,
    bytes[13] ?? 0,
    bytes[14] ?? 0,
    bytes[15] ?? 0,
  );
  if (chunk === 'VP8 ') {
    if (bytes.length < 30 || !bytesStartWith(bytes, 23, WEBP_VP8_START_CODE)) {
      return null;
    }
    const width = readUint16LE(bytes, 26) & WEBP_MAX_SIDE_MASK;
    const height = readUint16LE(bytes, 28) & WEBP_MAX_SIDE_MASK;
    return width > 0 && height > 0 ? { width, height } : null;
  }
  if (chunk === 'VP8L') {
    if (bytes.length < 25 || bytes[20] !== WEBP_VP8L_SIGNATURE) {
      return null;
    }
    const bits = readUint32LE(bytes, 21);
    const width = (bits & WEBP_MAX_SIDE_MASK) + 1;
    const height = ((bits >>> WEBP_VP8L_HEIGHT_SHIFT) & WEBP_MAX_SIDE_MASK) + 1;
    return { width, height };
  }
  if (chunk === 'VP8X') {
    if (bytes.length < 30) {
      return null;
    }
    const width = readUint24LE(bytes, VP8X_WIDTH_OFFSET) + 1;
    const height = readUint24LE(bytes, VP8X_HEIGHT_OFFSET) + 1;
    return { width, height };
  }
  return null;
}

/**
 * Legge le dimensioni dall'header (PNG IHDR, JPEG SOF, WebP VP8/VP8L/VP8X)
 * senza decodificare l'immagine. Restituisce null se l'header non è noto.
 */
export async function readImageDimensionsFromHeader(
  file: Blob,
): Promise<ImageHeaderInfo | null> {
  try {
    if (!file || file.size <= 0) {
      return null;
    }
    const initialLength = Math.min(file.size, INITIAL_HEADER_BYTES);
    const initial = new Uint8Array(
      await file.slice(0, initialLength).arrayBuffer(),
    );
    if (isPngHeader(initial)) {
      const dimensions = parsePngDimensions(initial);
      return dimensions ? { mime: 'image/png', ...dimensions } : null;
    }
    if (isJpegHeader(initial)) {
      const scanLength = Math.min(file.size, JPEG_HEADER_SCAN_BYTES);
      const headerBytes =
        scanLength <= initial.length
          ? initial
          : new Uint8Array(await file.slice(0, scanLength).arrayBuffer());
      return parseJpegHeader(headerBytes);
    }
    if (isWebpHeader(initial)) {
      const dimensions = parseWebpDimensions(initial);
      return dimensions ? { mime: 'image/webp', ...dimensions } : null;
    }
    return null;
  } catch {
    return null;
  }
}

/** Verifica che le dimensioni rientrino nel budget di decodifica sicuro. */
export function isWithinDecodeBudget(width: number, height: number): boolean {
  if (
    !Number.isFinite(width) ||
    !Number.isFinite(height) ||
    width <= 0 ||
    height <= 0
  ) {
    return false;
  }
  if (width > MAX_DECODE_SIDE || height > MAX_DECODE_SIDE) {
    return false;
  }
  return width * height <= MAX_DECODE_PIXELS;
}

function applyExifOrientation(
  width: number,
  height: number,
  orientation?: number,
): ImageDimensions {
  if (
    typeof orientation !== 'undefined' &&
    orientation >= EXIF_ORIENTATION_MIN &&
    orientation <= EXIF_ORIENTATION_MAX
  ) {
    return { width: height, height: width };
  }
  return { width, height };
}

/** Calcola le dimensioni mantenendo le proporzioni entro il lato massimo. */
export function computeTargetDimensions(
  width: number,
  height: number,
): { width: number; height: number } {
  const safeWidth = Math.max(1, Math.round(Number.isFinite(width) ? width : 1));
  const safeHeight = Math.max(
    1,
    Math.round(Number.isFinite(height) ? height : 1),
  );
  const longestSide = Math.max(safeWidth, safeHeight);
  if (longestSide <= MAX_COMPRESS_DIMENSION) {
    return { width: safeWidth, height: safeHeight };
  }
  const scale = MAX_COMPRESS_DIMENSION / longestSide;
  return {
    width: Math.max(1, Math.round(safeWidth * scale)),
    height: Math.max(1, Math.round(safeHeight * scale)),
  };
}

/** Sceglie il formato di uscita compatibile con Outlook. */
export function chooseOutputMime(
  sourceMime: string,
  hasAlpha?: boolean,
): CompressionOutputMime {
  if (sourceMime === 'image/jpeg') {
    return 'image/jpeg';
  }
  if (hasAlpha === false) {
    return 'image/jpeg';
  }
  if (hasAlpha === true) {
    return 'image/png';
  }
  return sourceMime === 'image/png' ? 'image/png' : 'image/jpeg';
}

function shouldCompressRaster(input: {
  mimeType: string;
  sizeBytes: number;
  width: number;
  height: number;
}): boolean {
  if (
    !(RASTER_COMPRESSIBLE_MIMES as readonly string[]).includes(input.mimeType)
  ) {
    return false;
  }
  const target = computeTargetDimensions(input.width, input.height);
  const sourceWidth = Math.max(1, Math.round(input.width));
  const sourceHeight = Math.max(1, Math.round(input.height));
  const needsResize =
    target.width < sourceWidth || target.height < sourceHeight;
  return needsResize || input.sizeBytes > SKIP_COMPRESS_BELOW_BYTES;
}

/** Logica decisionale pura: dice se comprimere e con quali parametri. */
export function decideImageCompression(
  input: CompressionDecisionInput,
): CompressionDecision {
  if (
    !(RASTER_COMPRESSIBLE_MIMES as readonly string[]).includes(input.mimeType)
  ) {
    return { action: 'skip', reason: 'non-raster' };
  }
  if (!shouldCompressRaster(input)) {
    return { action: 'skip', reason: 'already-small' };
  }
  const target = computeTargetDimensions(input.width, input.height);
  const outputMime = chooseOutputMime(input.mimeType, input.hasAlpha);
  return {
    action: 'compress',
    targetWidth: target.width,
    targetHeight: target.height,
    outputMime,
    quality: outputMime === 'image/jpeg' ? JPEG_COMPRESSION_QUALITY : null,
  };
}

function unchangedResult(
  file: File,
  skipReason: CompressionSkipReason,
): CompressedImageResult {
  const mime = file.type || resolveRasterMime(file) || '';
  return {
    file,
    compressed: false,
    originalBytes: file.size,
    outputBytes: file.size,
    originalMime: mime,
    outputMime: mime,
    skipReason,
    width: null,
    height: null,
  };
}

interface DecodedImage {
  source: CanvasImageSource;
  width: number;
  height: number;
  dispose?: () => void;
}

async function decodeWithImageBitmap(
  file: File,
  resize?: ImageDimensions,
): Promise<DecodedImage | null> {
  if (typeof createImageBitmap !== 'function') {
    return null;
  }
  let timedOut = false;
  // eslint-disable-next-line init-declarations
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    // imageOrientation: 'from-image' applica la rotazione EXIF.
    // resizeWidth/resizeHeight limitano i pixel decodificati quando le
    // dimensioni sono note dall'header.
    const options: ImageBitmapOptions = resize
      ? {
          imageOrientation: 'from-image',
          resizeWidth: resize.width,
          resizeHeight: resize.height,
          resizeQuality: 'high',
        }
      : { imageOrientation: 'from-image' };
    const bitmapPromise = createImageBitmap(file, options)
      .then(bitmap => {
        if (timedOut) {
          try {
            bitmap.close();
          } catch {
            // Ignora errori di chiusura bitmap tardiva.
          }
          return null;
        }
        return bitmap;
      })
      .catch(() => null);
    const timeoutPromise = new Promise<null>(resolve => {
      timer = setTimeout(() => {
        timedOut = true;
        resolve(null);
      }, IMAGE_DECODE_TIMEOUT_MS);
    });
    const bitmap = await Promise.race([bitmapPromise, timeoutPromise]);
    if (typeof timer !== 'undefined') {
      clearTimeout(timer);
    }
    if (!bitmap) {
      return null;
    }
    if (!bitmap.width || !bitmap.height) {
      bitmap.close();
      return null;
    }
    return {
      source: bitmap,
      width: bitmap.width,
      height: bitmap.height,
      dispose: () => {
        try {
          bitmap.close();
        } catch {
          // Ignora errori di chiusura bitmap.
        }
      },
    };
  } catch {
    if (typeof timer !== 'undefined') {
      clearTimeout(timer);
    }
    return null;
  }
}

// eslint-disable-next-line complexity
async function decodeWithImageElement(
  file: File,
): Promise<DecodedImage | null> {
  if (
    typeof Image === 'undefined' ||
    typeof URL === 'undefined' ||
    typeof URL.createObjectURL !== 'function'
  ) {
    return null;
  }
  let objectUrl = '';
  try {
    objectUrl = URL.createObjectURL(file);
    const image = new Image();
    image.decoding = 'async';
    const loaded = await new Promise<HTMLImageElement | null>(resolve => {
      const timer = setTimeout(() => {
        resolve(null);
      }, IMAGE_DECODE_TIMEOUT_MS);
      const settle = (value: HTMLImageElement | null): void => {
        clearTimeout(timer);
        resolve(value);
      };
      image.onload = () => {
        settle(image);
      };
      image.onerror = () => {
        settle(null);
      };
      image.src = objectUrl;
    });
    if (!loaded) {
      image.onload = null;
      image.onerror = null;
      image.src = '';
      if (objectUrl) {
        try {
          URL.revokeObjectURL(objectUrl);
        } catch {
          // Ignora errori di revoca.
        }
        objectUrl = '';
      }
      return null;
    }
    const width = loaded.naturalWidth || loaded.width;
    const height = loaded.naturalHeight || loaded.height;
    if (!width || !height) {
      return null;
    }
    return {
      source: loaded,
      width,
      height,
      dispose: () => {
        try {
          URL.revokeObjectURL(objectUrl);
        } catch {
          // Ignora errori di revoca.
        }
      },
    };
  } catch {
    if (objectUrl) {
      try {
        URL.revokeObjectURL(objectUrl);
      } catch {
        // Ignora errori di revoca.
      }
    }
    return null;
  }
}

async function decodeImage(
  file: File,
  resize?: ImageDimensions,
): Promise<DecodedImage | null> {
  const fromBitmap = await decodeWithImageBitmap(file, resize);
  if (fromBitmap) {
    return fromBitmap;
  }
  return decodeWithImageElement(file);
}

function createCanvasBundle(
  width: number,
  height: number,
): { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D } | null {
  if (typeof document === 'undefined') {
    return null;
  }
  // eslint-disable-next-line init-declarations
  let canvas: HTMLCanvasElement;
  try {
    canvas = document.createElement('canvas');
  } catch {
    return null;
  }
  if (typeof canvas.toBlob !== 'function') {
    return null;
  }
  canvas.width = width;
  canvas.height = height;
  let ctx: CanvasRenderingContext2D | null = null;
  try {
    ctx = canvas.getContext('2d');
  } catch {
    ctx = null;
  }
  if (!ctx) {
    return null;
  }
  return { canvas, ctx };
}

/**
 * Rileva la presenza di trasparenza leggendo i pixel del canvas ridotto.
 * Restituisce null se la lettura non è disponibile.
 */
function detectAlpha(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
): boolean | null {
  try {
    const pixels = ctx.getImageData(0, 0, width, height).data;
    for (
      let index = RGBA_ALPHA_OFFSET;
      index < pixels.length;
      index += RGBA_CHANNEL_COUNT
    ) {
      if (pixels[index] !== OPAQUE_ALPHA) {
        return true;
      }
    }
    return false;
  } catch {
    return null;
  }
}

function encodeCanvas(
  canvas: HTMLCanvasElement,
  mime: CompressionOutputMime,
): Promise<Blob | null> {
  return new Promise(resolve => {
    try {
      const onBlob: BlobCallback = blob => {
        resolve(blob ?? null);
      };
      if (mime === 'image/jpeg') {
        canvas.toBlob(onBlob, mime, JPEG_COMPRESSION_QUALITY);
      } else {
        canvas.toBlob(onBlob, mime);
      }
    } catch {
      resolve(null);
    }
  });
}

// eslint-disable-next-line complexity
async function runCompression(file: File): Promise<CompressedImageResult> {
  const rasterMime = resolveRasterMime(file);
  if (!rasterMime) {
    return unchangedResult(file, 'non-raster');
  }
  const header = await readImageDimensionsFromHeader(file);
  if (header && !isWithinDecodeBudget(header.width, header.height)) {
    return unchangedResult(file, 'dimensions-too-large');
  }
  let sourceDimensions: ImageDimensions | null = null;
  let decodeResize: ImageDimensions | null = null;
  if (header) {
    const oriented = applyExifOrientation(
      header.width,
      header.height,
      header.orientation,
    );
    sourceDimensions = oriented;
    if (
      !shouldCompressRaster({
        mimeType: rasterMime,
        sizeBytes: file.size,
        width: oriented.width,
        height: oriented.height,
      })
    ) {
      return unchangedResult(file, 'already-small');
    }
    decodeResize = computeTargetDimensions(oriented.width, oriented.height);
  }
  const decoded = decodeResize
    ? await decodeImage(file, decodeResize)
    : await decodeImage(file);
  if (!decoded) {
    return unchangedResult(file, 'decode-failed');
  }
  try {
    const decodedWidth = Math.max(1, Math.round(decoded.width));
    const decodedHeight = Math.max(1, Math.round(decoded.height));
    if (!isWithinDecodeBudget(decodedWidth, decodedHeight)) {
      return unchangedResult(file, 'dimensions-too-large');
    }
    if (!sourceDimensions) {
      sourceDimensions = { width: decodedWidth, height: decodedHeight };
      if (
        !shouldCompressRaster({
          mimeType: rasterMime,
          sizeBytes: file.size,
          width: decodedWidth,
          height: decodedHeight,
        })
      ) {
        return unchangedResult(file, 'already-small');
      }
    }
    const target = computeTargetDimensions(
      sourceDimensions.width,
      sourceDimensions.height,
    );
    const bundle = createCanvasBundle(target.width, target.height);
    if (!bundle) {
      return unchangedResult(file, 'canvas-unavailable');
    }
    const { canvas, ctx } = bundle;
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(decoded.source, 0, 0, target.width, target.height);
    const detectedAlpha =
      rasterMime === 'image/jpeg'
        ? false
        : detectAlpha(ctx, target.width, target.height);
    const outputMime = chooseOutputMime(
      rasterMime,
      detectedAlpha === null ? true : detectedAlpha,
    );
    const blob = await encodeCanvas(canvas, outputMime);
    if (!blob) {
      return unchangedResult(file, 'encode-failed');
    }
    if (blob.size >= file.size) {
      return unchangedResult(file, 'not-smaller');
    }
    const outputFile = new File([blob], file.name, {
      type: outputMime,
      lastModified: Number.isFinite(file.lastModified)
        ? file.lastModified
        : Date.now(),
    });
    return {
      file: outputFile,
      compressed: true,
      originalBytes: file.size,
      outputBytes: outputFile.size,
      originalMime: file.type || rasterMime,
      outputMime,
      skipReason: null,
      width: target.width,
      height: target.height,
    };
  } finally {
    decoded.dispose?.();
  }
}

/**
 * Comprime un file immagine se utile. Non lancia mai: in ogni caso di errore
 * restituisce il file originale con `compressed: false`.
 */
export async function compressImageFile(
  file: File,
): Promise<CompressedImageResult> {
  try {
    return await runCompression(file);
  } catch {
    return unchangedResult(file, 'compression-failed');
  }
}

/** Nota breve per la UI, oppure null se il file non è stato compresso. */
export function formatCompressionNotice(
  result: CompressedImageResult,
): string | null {
  if (!result.compressed) {
    return null;
  }
  return `Compresso: ${formatByteSize(result.originalBytes)} → ${formatByteSize(
    result.outputBytes,
  )}`;
}
