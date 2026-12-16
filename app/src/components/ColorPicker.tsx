/* LOOKOUT — ColorPicker (workstream W3, contratto congelato Sezione 4).
 *
 * Selettore colore completo e riusabile, senza alpha (D7):
 * - trigger con campione + HEX (in `compact` solo campione/chevron);
 * - popover `role="dialog"` con spettro saturazione/valore su canvas,
 *   slider di tonalità, campo HEX (`#rgb`/`#rrggbb`, mai emesso se invalido);
 * - palette "Nel documento" (fill/stroke/color + sfondo pagina);
 * - "Da immagine": asset della libreria e immagini del documento,
 *   campionamento pixel su anteprima canvas (alpha appianata sul bianco);
 * - contagocce nativo `window.EyeDropper` solo se disponibile.
 *
 * Guardie per jsdom (canvas 2D assente): `getContext` null ovunque,
 * nessun crash. La logica pura sta in `utils/color.ts`.
 * Gli stili sono in `styles/color-picker.css` (solo token).
 * W1/W4 importeranno il componente da qui: non cambiare la firma.
 */

import {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
  type MouseEvent as ReactMouseEvent,
  type JSX,
  type PointerEvent as ReactPointerEvent,
  type RefObject,
} from 'react';
import { createPortal } from 'react-dom';
import type { Asset } from '../storage/types';
import { ProjectRepository } from '../storage/projectRepository';
import { useProjectStore } from '../store/useProjectStore';
import {
  canvasPointToImagePoint,
  clampNumber,
  collectDocumentPalette,
  fitRect,
  hexToHsv,
  hsvToHex,
  normalizeHex,
  normalizeHue,
  rgbaToHex,
  svFromPoint,
  type HsvColor,
  type Rect,
  type SaturationValue,
} from '../utils/color';
import { classifyImageSrc } from '../utils/urlPolicy';
import { Icon } from './ui';
import '../styles/color-picker.css';

export interface ColorPickerProps {
  id?: string;
  label?: string;
  value: string;
  onChange: (hex: string) => void;
  disabled?: boolean;
  compact?: boolean;
}

const DEFAULT_HEX = '#000000';
const WHITE_HEX = '#ffffff';
const BLACK_RGBA = 'rgba(0, 0, 0, 0)';
const BLACK_SOLID_RGBA = 'rgba(0, 0, 0, 1)';
const SPECTRUM_WIDTH = 340;
const SPECTRUM_HEIGHT = 200;
const POPOVER_WIDTH = 384;
const POPOVER_GUTTER = 8;
const POPOVER_GAP = 8;
const HUE_MAX = 359;
const HUE_WRAP = 360;
const HUE_SEGMENTS = 6;
const HUE_SEGMENT_DEGREES = 60;
const SV_KEY_STEP = 2;
const SV_KEY_STEP_LARGE = 10;
const PERCENT_MAX = 100;
const BYTE_MAX = 255;
const PREVIEW_WIDTH = 480;
const PREVIEW_HEIGHT = 280;
const CHANNEL_COUNT = 3;

interface EyeDropperResultLike {
  sRGBHex: string;
}

interface EyeDropperLike {
  open: () => Promise<EyeDropperResultLike>;
}

type EyeDropperConstructor = new () => EyeDropperLike;

interface EyeDropperWindow {
  EyeDropper?: EyeDropperConstructor;
}

interface PopoverPosition {
  top: number;
  left: number;
}

/** Icona contagocce coerente con lo stile delle icone UI (tratto 1.5). */
function EyedropperGlyph(): JSX.Element {
  return (
    <svg
      aria-hidden="true"
      focusable="false"
      width={16}
      height={16}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.5}
      strokeLinecap="round"
      strokeLinejoin="round"
      className="lookout-color-picker-action-icon"
    >
      <path d="m2 22 1-1h3l9-9" />
      <path d="M3 21v-3l9-9" />
      <path d="m15 6 3.4-3.4a2.1 2.1 0 1 1 3 3L18 9l.4.4a2.1 2.1 0 1 1-3 3l-3.8-3.8a2.1 2.1 0 1 1 3-3l.4.4Z" />
    </svg>
  );
}

function getEyeDropperConstructor(): EyeDropperConstructor | null {
  if (typeof window === 'undefined') {
    return null;
  }
  return (window as unknown as EyeDropperWindow).EyeDropper ?? null;
}

function createObjectUrl(blob: Blob): string | null {
  try {
    return typeof URL.createObjectURL === 'function'
      ? URL.createObjectURL(blob)
      : null;
  } catch {
    return null;
  }
}

function revokeObjectUrl(url: string): void {
  try {
    URL.revokeObjectURL(url);
  } catch {
    // Ambiente senza revokeObjectURL: nessuna pulizia possibile.
  }
}

function isRasterAsset(asset: Asset): boolean {
  return asset.type !== 'svg';
}

// eslint-disable-next-line no-control-regex
const URL_CONTROL_CHARS = /[\u0000-\u001F\u007F-\u009F]/g;

/**
 * Normalizza e filtra una sorgente immagine per il campionamento.
 * Ammette solo http/https, relativi non protocol-relative e blob già
 * risolti dagli asset della libreria; scarta data:, javascript:, schemi
 * sconosciuti e blob non risolti.
 */
function resolveSafeImageSrc(
  value: unknown,
  allowedBlobUrls: ReadonlySet<string>,
): string | null {
  if (typeof value !== 'string') {
    return null;
  }
  const normalized = value.replace(URL_CONTROL_CHARS, '').trim();
  if (!normalized) {
    return null;
  }
  const kind = classifyImageSrc(normalized);
  if (kind === 'https' || kind === 'http') {
    return normalized;
  }
  if (kind === 'relative') {
    // Rifiuta //host, \\host e /\host (protocol-relative travestiti).
    return normalized.replace(/\\/g, '/').startsWith('//') ? null : normalized;
  }
  if (kind === 'blob') {
    return allowedBlobUrls.has(normalized) ? normalized : null;
  }
  return null;
}

function buildHueGradient(): string {
  const stops = Array.from({ length: HUE_SEGMENTS + 1 }, (_unused, index) => {
    const hue = index * HUE_SEGMENT_DEGREES;
    return `${hsvToHex({ h: hue, s: PERCENT_MAX, v: PERCENT_MAX })} ${hue}deg`;
  });
  return `linear-gradient(to right, ${stops.join(', ')})`;
}

const HUE_GRADIENT = buildHueGradient();

/** Disegna lo spettro SV per la tonalità data; no-op senza canvas 2D. */
function drawSpectrum(canvas: HTMLCanvasElement, hue: number): void {
  const context = canvas.getContext('2d');
  if (!context) {
    return;
  }
  const pureHex = hsvToHex({ h: hue, s: PERCENT_MAX, v: PERCENT_MAX });
  const horizontal = context.createLinearGradient(0, 0, SPECTRUM_WIDTH, 0);
  horizontal.addColorStop(0, WHITE_HEX);
  horizontal.addColorStop(1, pureHex);
  context.fillStyle = horizontal;
  context.fillRect(0, 0, SPECTRUM_WIDTH, SPECTRUM_HEIGHT);
  const vertical = context.createLinearGradient(0, 0, 0, SPECTRUM_HEIGHT);
  vertical.addColorStop(0, BLACK_RGBA);
  vertical.addColorStop(1, BLACK_SOLID_RGBA);
  context.fillStyle = vertical;
  context.fillRect(0, 0, SPECTRUM_WIDTH, SPECTRUM_HEIGHT);
}

function drawImagePreview(
  canvas: HTMLCanvasElement,
  image: HTMLImageElement,
): Rect | null {
  const context = canvas.getContext('2d');
  if (!context) {
    return null;
  }
  context.fillStyle = WHITE_HEX;
  context.fillRect(0, 0, canvas.width, canvas.height);
  const rect = fitRect(
    image.naturalWidth,
    image.naturalHeight,
    canvas.width,
    canvas.height,
  );
  context.drawImage(image, rect.x, rect.y, rect.width, rect.height);
  return rect;
}

interface NaturalSize {
  width: number;
  height: number;
}

/**
 * Campiona il pixel del canvas in coordinate canvas e lo converte in
 * HEX con alpha appianata sul bianco. Null senza canvas 2D (jsdom)
 * o se il canvas è "tainted" (getImageData vietato): mai un crash.
 */
function trySampleCanvas(
  canvas: HTMLCanvasElement | null,
  drawn: Rect,
  natural: NaturalSize,
  canvasX: number,
  canvasY: number,
): string | null {
  if (!canvas) {
    return null;
  }
  const context = canvas.getContext('2d');
  if (!context) {
    return null;
  }
  const point = canvasPointToImagePoint(
    { x: canvasX, y: canvasY },
    drawn,
    natural.width,
    natural.height,
  );
  try {
    const data = context.getImageData(point.x, point.y, 1, 1).data;
    return rgbaToHex(
      data[0] ?? 0,
      data[1] ?? 0,
      data[2] ?? BYTE_MAX,
      (data[CHANNEL_COUNT] ?? BYTE_MAX) / BYTE_MAX,
    );
  } catch {
    return null;
  }
}

/* ------------------------------------------------------------------ */
/* Spettro saturazione/valore                                          */
/* ------------------------------------------------------------------ */

interface SpectrumPickerProps {
  hsv: HsvColor;
  disabled: boolean;
  containerRef: RefObject<HTMLDivElement>;
  onChange: (next: HsvColor) => void;
}

function SpectrumPicker({
  hsv,
  disabled,
  containerRef,
  onChange,
}: SpectrumPickerProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const draggingRef = useRef(false);

  useEffect(() => {
    if (canvasRef.current) {
      drawSpectrum(canvasRef.current, hsv.h);
    }
  }, [hsv.h]);

  const updateFromPointer = (
    event: ReactPointerEvent<HTMLDivElement>,
  ): void => {
    const rect = event.currentTarget.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) {
      return;
    }
    const sv: SaturationValue = svFromPoint(
      event.clientX - rect.left,
      event.clientY - rect.top,
      rect.width,
      rect.height,
    );
    onChange({ h: hsv.h, s: sv.saturation, v: sv.value });
  };

  const handleKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>): void => {
    const step = event.shiftKey ? SV_KEY_STEP_LARGE : SV_KEY_STEP;
    let saturation = hsv.s;
    let value = hsv.v;
    if (event.key === 'ArrowRight') {
      saturation += step;
    } else if (event.key === 'ArrowLeft') {
      saturation -= step;
    } else if (event.key === 'ArrowUp') {
      value += step;
    } else if (event.key === 'ArrowDown') {
      value -= step;
    } else {
      return;
    }
    event.preventDefault();
    onChange({
      h: hsv.h,
      s: clampNumber(saturation, 0, PERCENT_MAX),
      v: clampNumber(value, 0, PERCENT_MAX),
    });
  };

  const markerStyle = {
    left: `${hsv.s}%`,
    top: `${PERCENT_MAX - hsv.v}%`,
    backgroundColor: hsvToHex(hsv),
  };

  return (
    <div
      ref={containerRef}
      role="slider"
      tabIndex={disabled ? -1 : 0}
      aria-label="Saturazione e valore"
      aria-valuemin={0}
      aria-valuemax={PERCENT_MAX}
      aria-valuenow={Math.round(hsv.s)}
      aria-valuetext={`Saturazione ${Math.round(hsv.s)}%, valore ${Math.round(hsv.v)}%`}
      aria-disabled={disabled}
      onPointerDown={event => {
        if (disabled) {
          return;
        }
        draggingRef.current = true;
        event.currentTarget.setPointerCapture(event.pointerId);
        updateFromPointer(event);
      }}
      onPointerMove={event => {
        if (draggingRef.current && !disabled) {
          updateFromPointer(event);
        }
      }}
      onPointerUp={() => {
        draggingRef.current = false;
      }}
      onPointerCancel={() => {
        draggingRef.current = false;
      }}
      onKeyDown={handleKeyDown}
      className="lookout-color-picker-spectrum"
    >
      <canvas
        ref={canvasRef}
        width={SPECTRUM_WIDTH}
        height={SPECTRUM_HEIGHT}
        aria-hidden="true"
        className="lookout-color-picker-spectrum-canvas"
      />
      <span
        aria-hidden="true"
        className="lookout-color-picker-spectrum-marker"
        style={markerStyle}
      />
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Slider tonalità                                                     */
/* ------------------------------------------------------------------ */

interface HueSliderProps {
  hue: number;
  disabled: boolean;
  onChange: (hue: number) => void;
}

function HueSlider({ hue, disabled, onChange }: HueSliderProps) {
  const value = Math.round(normalizeHue(hue)) % HUE_WRAP;
  return (
    <input
      type="range"
      min={0}
      max={HUE_MAX}
      step={1}
      value={value}
      disabled={disabled}
      aria-label="Tonalità"
      title="Tonalità"
      onChange={event => onChange(Number(event.currentTarget.value))}
      className="lookout-color-picker-hue"
      style={{ backgroundImage: HUE_GRADIENT }}
    />
  );
}

/* ------------------------------------------------------------------ */
/* Campo HEX                                                           */
/* ------------------------------------------------------------------ */

interface HexFieldProps {
  id: string;
  draft: string;
  currentHex: string;
  disabled: boolean;
  onChange: (draft: string) => void;
  onBlur: () => void;
}

function HexField({
  id,
  draft,
  currentHex,
  disabled,
  onChange,
  onBlur,
}: HexFieldProps) {
  const hintId = `${id}-hint`;
  const invalid = normalizeHex(draft) === null;
  return (
    <div className="lookout-color-picker-hex-row">
      <span
        aria-hidden="true"
        className="lookout-color-picker-preview"
        style={{ backgroundColor: currentHex }}
      />
      <div className="lookout-color-picker-hex-field">
        <label className="lookout-color-picker-hex-label" htmlFor={id}>
          Codice esadecimale
        </label>
        <input
          id={id}
          type="text"
          value={draft}
          disabled={disabled}
          spellCheck={false}
          autoComplete="off"
          placeholder="#rrggbb"
          aria-invalid={invalid}
          aria-describedby={hintId}
          onChange={event => onChange(event.currentTarget.value)}
          onBlur={onBlur}
          onKeyDown={event => {
            if (event.key === 'Enter') {
              event.preventDefault();
            }
          }}
          className="lookout-color-picker-hex-input"
        />
        <p
          id={hintId}
          className={
            invalid
              ? 'lookout-color-picker-hint'
              : 'lookout-color-picker-hint lookout-color-picker-hint-valid'
          }
        >
          {invalid
            ? 'Usa il formato #rgb o #rrggbb.'
            : 'Formato #rgb o #rrggbb.'}
        </p>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Palette "Nel documento"                                             */
/* ------------------------------------------------------------------ */

interface DocumentPaletteProps {
  palette: string[];
  currentHex: string;
  disabled: boolean;
  onPick: (hex: string) => void;
}

function DocumentPalette({
  palette,
  currentHex,
  disabled,
  onPick,
}: DocumentPaletteProps) {
  return (
    <section
      aria-label="Nel documento"
      className="lookout-color-picker-section"
    >
      <h3 className="lookout-color-picker-section-title">Nel documento</h3>
      {palette.length === 0 ? (
        <p className="lookout-color-picker-message">
          Nessun colore nel documento.
        </p>
      ) : (
        <ul className="lookout-color-picker-palette">
          {palette.map(hex => {
            const isCurrent = hex === currentHex;
            const label = hex.toUpperCase();
            return (
              <li key={hex}>
                <button
                  type="button"
                  disabled={disabled}
                  title={label}
                  aria-label={`Usa colore ${label}`}
                  aria-current={isCurrent}
                  onClick={() => onPick(hex)}
                  className={
                    isCurrent
                      ? 'lookout-color-picker-swatch-button lookout-color-picker-swatch-button-current'
                      : 'lookout-color-picker-swatch-button'
                  }
                  style={{ backgroundColor: hex }}
                />
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

/* ------------------------------------------------------------------ */
/* "Da immagine": libreria asset + immagini nel documento              */
/* ------------------------------------------------------------------ */

interface ImageChoice {
  id: string;
  url: string;
  name: string;
  groupLabel: string;
}

interface AssetImage {
  id: string;
  name: string;
  url: string;
}

interface ImagePreviewProps {
  url: string;
  disabled: boolean;
  onPick: (hex: string) => void;
}

function ImagePreview({ url, disabled, onPick }: ImagePreviewProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [drawnRect, setDrawnRect] = useState<Rect | null>(null);
  const [naturalSize, setNaturalSize] = useState<{
    width: number;
    height: number;
  } | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const [sampleFailed, setSampleFailed] = useState(false);

  useEffect(() => {
    setDrawnRect(null);
    setNaturalSize(null);
    setLoadFailed(false);
    setSampleFailed(false);
    let cancelled = false;
    const image = new window.Image();
    image.onload = () => {
      if (cancelled) {
        return;
      }
      setNaturalSize({
        width: image.naturalWidth,
        height: image.naturalHeight,
      });
      const canvas = canvasRef.current;
      if (canvas) {
        setDrawnRect(drawImagePreview(canvas, image));
      }
    };
    image.onerror = () => {
      if (!cancelled) {
        setLoadFailed(true);
      }
    };
    image.src = url;
    return () => {
      cancelled = true;
      image.onload = null;
      image.onerror = null;
    };
  }, [url]);

  const sampleAt = (canvasX: number, canvasY: number): void => {
    if (!drawnRect || !naturalSize || disabled) {
      return;
    }
    const hex = trySampleCanvas(
      canvasRef.current,
      drawnRect,
      naturalSize,
      canvasX,
      canvasY,
    );
    if (hex) {
      onPick(hex);
    } else {
      setSampleFailed(true);
    }
  };

  const handleClick = (event: ReactMouseEvent<HTMLCanvasElement>): void => {
    const canvas = canvasRef.current;
    if (!canvas) {
      return;
    }
    const rect = canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) {
      return;
    }
    sampleAt(
      (event.clientX - rect.left) * (canvas.width / rect.width),
      (event.clientY - rect.top) * (canvas.height / rect.height),
    );
  };

  const handleKeyDown = (
    event: ReactKeyboardEvent<HTMLCanvasElement>,
  ): void => {
    if (event.key !== 'Enter' && event.key !== ' ') {
      return;
    }
    event.preventDefault();
    if (drawnRect) {
      sampleAt(
        drawnRect.x + drawnRect.width / 2,
        drawnRect.y + drawnRect.height / 2,
      );
    }
  };

  if (loadFailed) {
    return (
      <p role="alert" className="lookout-color-picker-error">
        Immagine non caricabile per il campionamento.
      </p>
    );
  }

  return (
    <>
      <canvas
        ref={canvasRef}
        width={PREVIEW_WIDTH}
        height={PREVIEW_HEIGHT}
        tabIndex={disabled ? -1 : 0}
        role="button"
        aria-label="Anteprima immagine: fai clic per campionare un colore"
        title="Fai clic per campionare un colore"
        onClick={handleClick}
        onKeyDown={handleKeyDown}
        className="lookout-color-picker-image-preview"
      />
      {sampleFailed && (
        <p role="alert" className="lookout-color-picker-error">
          Impossibile campionare questa immagine.
        </p>
      )}
    </>
  );
}

interface ImageColorSectionProps {
  disabled: boolean;
  onPick: (hex: string) => void;
}

/* Carica gli asset raster dalla libreria (repository esistente). */
function ImageColorSection({ disabled, onPick }: ImageColorSectionProps) {
  const elements = useProjectStore(state => state.elements);
  const ownedUrlsRef = useRef<Set<string>>(new Set());
  const [assetImages, setAssetImages] = useState<AssetImage[]>([]);
  const [selectedUrl, setSelectedUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  useEffect(
    () => () => {
      ownedUrlsRef.current.forEach(revokeObjectUrl);
      ownedUrlsRef.current.clear();
    },
    [],
  );

  useEffect(() => {
    let cancelled = false;
    const loadAssets = async (): Promise<void> => {
      setLoading(true);
      setLoadError(null);
      try {
        const repo = await new ProjectRepository().getAssetsRepo();
        if (cancelled) {
          return;
        }
        if (!repo) {
          setAssetImages([]);
          return;
        }
        const next: AssetImage[] = [];
        for (const asset of repo.listAssets().filter(isRasterAsset)) {
          const url = createObjectUrl(asset.blob);
          if (url) {
            ownedUrlsRef.current.add(url);
            next.push({ id: asset.id, name: asset.name, url });
          }
        }
        setAssetImages(next);
      } catch {
        if (!cancelled) {
          setLoadError('Impossibile caricare le immagini della libreria.');
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    };
    loadAssets();
    return () => {
      cancelled = true;
    };
  }, []);

  const documentImages = useMemo<ImageChoice[]>(() => {
    const allowedBlobUrls = new Set(assetImages.map(img => img.url));
    const urlByAssetId = new Map(assetImages.map(img => [img.id, img.url]));
    const seen = new Set<string>();
    const choices: ImageChoice[] = [];
    for (const element of elements) {
      const fromAsset = element.assetId
        ? urlByAssetId.get(element.assetId)
        : null;
      const candidates = [element.src, element.imageSrc, fromAsset];
      let url: string | null = null;
      for (const candidate of candidates) {
        const safe = resolveSafeImageSrc(candidate, allowedBlobUrls);
        if (safe) {
          url = safe;
          break;
        }
      }
      if (!url || seen.has(url)) {
        continue;
      }
      seen.add(url);
      const name = element.alt?.trim() ? element.alt : 'Immagine nel documento';
      choices.push({ id: url, url, name, groupLabel: 'nel documento' });
    }
    return choices;
  }, [assetImages, elements]);

  const allImages = useMemo<ImageChoice[]>(() => {
    const seen = new Set(documentImages.map(choice => choice.url));
    const merged = [...documentImages];
    for (const asset of assetImages) {
      if (!seen.has(asset.url)) {
        seen.add(asset.url);
        merged.push({
          id: asset.id,
          url: asset.url,
          name: asset.name,
          groupLabel: 'dalla libreria',
        });
      }
    }
    return merged;
  }, [assetImages, documentImages]);

  return (
    <section aria-label="Da immagine" className="lookout-color-picker-section">
      <h3 className="lookout-color-picker-section-title">Da immagine</h3>
      {loading && (
        <p role="status" className="lookout-color-picker-message">
          Caricamento immagini…
        </p>
      )}
      {loadError && (
        <p role="alert" className="lookout-color-picker-error">
          {loadError}
        </p>
      )}
      {!loading && !loadError && allImages.length === 0 && (
        <p className="lookout-color-picker-message">
          Nessuna immagine disponibile da campionare.
        </p>
      )}
      {allImages.length > 0 && (
        <>
          <p className="lookout-color-picker-message">
            Scegli un&apos;immagine, poi fai clic sul colore.
          </p>
          <ul className="lookout-color-picker-images">
            {allImages.map(choice => {
              const isSelected = choice.url === selectedUrl;
              return (
                <li key={choice.id}>
                  <button
                    type="button"
                    disabled={disabled}
                    title={choice.name}
                    aria-label={`Campionare colore da ${choice.name} (${choice.groupLabel})`}
                    aria-pressed={isSelected}
                    onClick={() => setSelectedUrl(choice.url)}
                    className={
                      isSelected
                        ? 'lookout-color-picker-thumb lookout-color-picker-thumb-selected'
                        : 'lookout-color-picker-thumb'
                    }
                  >
                    <img src={choice.url} alt="" />
                  </button>
                </li>
              );
            })}
          </ul>
          {selectedUrl && (
            <ImagePreview
              url={selectedUrl}
              disabled={disabled}
              onPick={onPick}
            />
          )}
        </>
      )}
    </section>
  );
}

/* ------------------------------------------------------------------ */
/* Trigger (label + pulsante campione)                                 */
/* ------------------------------------------------------------------ */

interface TriggerButtonProps {
  triggerId: string;
  label?: string;
  displayLabel: string;
  localHex: string;
  compact: boolean;
  disabled: boolean;
  open: boolean;
  popoverId: string;
  triggerRef: RefObject<HTMLButtonElement>;
  onToggle: () => void;
}

function TriggerButton({
  triggerId,
  label,
  displayLabel,
  localHex,
  compact,
  disabled,
  open,
  popoverId,
  triggerRef,
  onToggle,
}: TriggerButtonProps) {
  const hexLabel = localHex.toUpperCase();
  return (
    <>
      {label && !compact ? (
        <label className="lookout-color-picker-label" htmlFor={triggerId}>
          {label}
        </label>
      ) : null}
      <button
        ref={triggerRef}
        id={triggerId}
        type="button"
        disabled={disabled}
        title={hexLabel}
        aria-label={`${displayLabel}: ${hexLabel}`}
        aria-haspopup="dialog"
        aria-expanded={open}
        {...(open ? { 'aria-controls': popoverId } : {})}
        onClick={onToggle}
        className={
          compact
            ? 'lookout-color-picker-trigger lookout-color-picker-trigger-compact'
            : 'lookout-color-picker-trigger'
        }
      >
        <span
          aria-hidden="true"
          className="lookout-color-picker-swatch"
          style={{ backgroundColor: localHex }}
        />
        {!compact && (
          <span className="lookout-color-picker-hex">{hexLabel}</span>
        )}
        <span aria-hidden="true" className="lookout-color-picker-chevron">
          <Icon name="chevron-down" size={14} />
        </span>
      </button>
    </>
  );
}

/* ------------------------------------------------------------------ */
/* ColorPicker                                                         */
/* ------------------------------------------------------------------ */

// eslint-disable-next-line complexity
export function ColorPicker(props: ColorPickerProps): JSX.Element {
  const {
    id,
    label,
    value,
    onChange,
    disabled = false,
    compact = false,
  } = props;
  const generatedId = useId();
  const triggerId = id ?? generatedId;
  const hexInputId = `${triggerId}-hex`;
  const popoverId = `${triggerId}-popover`;
  const eyeDropperHintId = `${triggerId}-eyedropper-hint`;
  const displayLabel = label ?? 'Colore';

  const normalizedValue = normalizeHex(value);
  const initialHex = normalizedValue ?? DEFAULT_HEX;
  const [hsv, setHsv] = useState<HsvColor>(
    () => hexToHsv(initialHex) ?? { h: 0, s: 0, v: 0 },
  );
  const [hexDraft, setHexDraft] = useState(initialHex);
  const [open, setOpen] = useState(false);
  const [popoverPosition, setPopoverPosition] = useState<PopoverPosition>({
    top: POPOVER_GUTTER,
    left: POPOVER_GUTTER,
  });

  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);
  const spectrumRef = useRef<HTMLDivElement>(null);
  const lastEmittedRef = useRef<string | null>(null);

  const elements = useProjectStore(state => state.elements);
  const pageBackground = useProjectStore(state => state.page.backgroundColor);
  const palette = useMemo(
    () => collectDocumentPalette(elements, pageBackground),
    [elements, pageBackground],
  );

  const localHex = hsvToHex(hsv);
  const eyeDropperAvailable = Boolean(getEyeDropperConstructor());

  /* Cambio esterno del valore (non eco del nostro onChange): risincronizza. */
  useEffect(() => {
    if (!normalizedValue || normalizedValue === lastEmittedRef.current) {
      return;
    }
    const nextHsv = hexToHsv(normalizedValue);
    if (nextHsv) {
      setHsv(nextHsv);
    }
    setHexDraft(normalizedValue);
    lastEmittedRef.current = normalizedValue;
  }, [normalizedValue]);

  const closePopover = useCallback((restoreFocus: boolean): void => {
    setOpen(false);
    if (restoreFocus) {
      triggerRef.current?.focus({ preventScroll: true });
    }
  }, []);

  /* Posiziona il popover (in portal su body) rispetto al trigger:
   * sotto se c'è spazio, altrimenti sopra, sempre clampato nel viewport. */
  const updatePopoverPosition = useCallback((): void => {
    if (typeof window === 'undefined') {
      return;
    }
    const trigger = triggerRef.current;
    if (!trigger) {
      return;
    }
    const viewportWidth = window.innerWidth || 1024;
    const viewportHeight = window.innerHeight || 768;
    const triggerRect = trigger.getBoundingClientRect();
    const popoverHeight = Math.min(
      popoverRef.current?.getBoundingClientRect().height ?? 0,
      Math.max(0, viewportHeight - POPOVER_GUTTER * 2),
    );
    const width = Math.min(
      POPOVER_WIDTH,
      Math.max(0, viewportWidth - POPOVER_GUTTER * 2),
    );
    const spaceBelow =
      viewportHeight - triggerRect.bottom - POPOVER_GAP - POPOVER_GUTTER;
    const spaceAbove = triggerRect.top - POPOVER_GAP - POPOVER_GUTTER;
    const placeAbove =
      popoverHeight > 0 &&
      spaceBelow < popoverHeight &&
      spaceAbove > spaceBelow;
    const preferredTop = placeAbove
      ? triggerRect.top - POPOVER_GAP - popoverHeight
      : triggerRect.bottom + POPOVER_GAP;
    const maxTop = Math.max(
      POPOVER_GUTTER,
      viewportHeight - POPOVER_GUTTER - popoverHeight,
    );
    const top = clampNumber(preferredTop, POPOVER_GUTTER, maxTop);
    const maxLeft = Math.max(
      POPOVER_GUTTER,
      viewportWidth - POPOVER_GUTTER - width,
    );
    const left = clampNumber(triggerRect.left, POPOVER_GUTTER, maxLeft);
    setPopoverPosition(previous => {
      if (previous.top === top && previous.left === left) {
        return previous;
      }
      return { top, left };
    });
  }, []);

  useLayoutEffect(() => {
    if (!open) {
      return;
    }
    updatePopoverPosition();
    const handleReposition = (): void => updatePopoverPosition();
    window.addEventListener('resize', handleReposition);
    window.addEventListener('scroll', handleReposition, true);
    const popover = popoverRef.current;
    let observer: ResizeObserver | null = null;
    if (popover && typeof ResizeObserver !== 'undefined') {
      observer = new ResizeObserver(handleReposition);
      observer.observe(popover);
    }
    return () => {
      window.removeEventListener('resize', handleReposition);
      window.removeEventListener('scroll', handleReposition, true);
      observer?.disconnect();
    };
  }, [open, updatePopoverPosition]);

  useEffect(() => {
    if (!open) {
      return;
    }
    const handleKeyDown = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') {
        event.preventDefault();
        closePopover(true);
      }
    };
    const handlePointerDown = (event: MouseEvent): void => {
      if (!(event.target instanceof Node)) {
        return;
      }
      const insideTrigger = rootRef.current?.contains(event.target) ?? false;
      const insidePopover = popoverRef.current?.contains(event.target) ?? false;
      if (!insideTrigger && !insidePopover) {
        setOpen(false);
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    document.addEventListener('mousedown', handlePointerDown);
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      document.removeEventListener('mousedown', handlePointerDown);
    };
  }, [closePopover, open]);

  useEffect(() => {
    if (open) {
      spectrumRef.current?.focus({ preventScroll: true });
    }
  }, [open]);

  const emitHex = useCallback(
    (hex: string, updateDraft: boolean): void => {
      const normalized = normalizeHex(hex);
      if (!normalized) {
        return;
      }
      lastEmittedRef.current = normalized;
      const nextHsv = hexToHsv(normalized);
      if (nextHsv) {
        setHsv(nextHsv);
      }
      if (updateDraft) {
        setHexDraft(normalized);
      }
      onChange(normalized);
    },
    [onChange],
  );

  const handleHsvChange = useCallback(
    (nextHsv: HsvColor): void => {
      setHsv(nextHsv);
      emitHex(hsvToHex(nextHsv), true);
    },
    [emitHex],
  );

  const handleHexDraftChange = (draft: string): void => {
    setHexDraft(draft);
    const normalized = normalizeHex(draft);
    if (normalized) {
      emitHex(normalized, false);
    }
  };

  const handleHexBlur = (): void => {
    if (normalizeHex(hexDraft) === null) {
      setHexDraft(localHex);
    }
  };

  const handlePickAndClose = (hex: string): void => {
    emitHex(hex, true);
    closePopover(true);
  };

  const handleEyeDropper = async (): Promise<void> => {
    const EyeDropperCtor = getEyeDropperConstructor();
    if (!EyeDropperCtor) {
      return;
    }
    try {
      const result = await new EyeDropperCtor().open();
      const hex = normalizeHex(result.sRGBHex);
      if (hex) {
        handlePickAndClose(hex);
      }
    } catch {
      // Contagocce annullato dall'utente: il popover resta aperto.
    }
  };

  const handleToggle = (): void => {
    if (!disabled) {
      setOpen(previous => !previous);
    }
  };

  return (
    <div ref={rootRef} className="lookout-color-picker">
      <TriggerButton
        triggerId={triggerId}
        label={label}
        displayLabel={displayLabel}
        localHex={localHex}
        compact={compact}
        disabled={disabled}
        open={open}
        popoverId={popoverId}
        triggerRef={triggerRef}
        onToggle={handleToggle}
      />

      {open &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            ref={popoverRef}
            id={popoverId}
            role="dialog"
            aria-label={`${displayLabel}: selettore colore`}
            style={{ top: popoverPosition.top, left: popoverPosition.left }}
            className="lookout-color-picker-popover"
          >
            <div className="lookout-color-picker-header">
              <span className="lookout-color-picker-title">Colore</span>
              <button
                type="button"
                title="Chiudi selettore colore"
                aria-label="Chiudi selettore colore"
                onClick={() => closePopover(true)}
                className="lookout-color-picker-close"
              >
                <Icon name="close" size={16} />
              </button>
            </div>

            <SpectrumPicker
              hsv={hsv}
              disabled={disabled}
              containerRef={spectrumRef}
              onChange={handleHsvChange}
            />
            <HueSlider
              hue={hsv.h}
              disabled={disabled}
              onChange={hue => handleHsvChange({ ...hsv, h: hue })}
            />
            <HexField
              id={hexInputId}
              draft={hexDraft}
              currentHex={localHex}
              disabled={disabled}
              onChange={handleHexDraftChange}
              onBlur={handleHexBlur}
            />

            <div className="lookout-color-picker-eyedropper">
              <button
                type="button"
                disabled={disabled || !eyeDropperAvailable}
                title={
                  eyeDropperAvailable
                    ? 'Contagocce: scegli un colore ovunque'
                    : 'Contagocce non disponibile in questo browser'
                }
                aria-label={
                  eyeDropperAvailable
                    ? 'Contagocce: scegli un colore ovunque'
                    : 'Contagocce non disponibile in questo browser'
                }
                {...(eyeDropperAvailable
                  ? {}
                  : { 'aria-describedby': eyeDropperHintId })}
                onClick={handleEyeDropper}
                className="lookout-color-picker-action"
              >
                <EyedropperGlyph />
                <span>Contagocce</span>
              </button>
              {!eyeDropperAvailable && (
                <p
                  id={eyeDropperHintId}
                  className="lookout-color-picker-eyedropper-note"
                >
                  Contagocce non disponibile in questo browser. Scegli il colore
                  da HEX, palette o immagine.
                </p>
              )}
            </div>

            <DocumentPalette
              palette={palette}
              currentHex={localHex}
              disabled={disabled}
              onPick={handlePickAndClose}
            />
            <ImageColorSection
              disabled={disabled}
              onPick={handlePickAndClose}
            />
          </div>,
          document.body,
        )}
    </div>
  );
}
