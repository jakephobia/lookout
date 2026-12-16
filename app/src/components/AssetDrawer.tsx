/* LOOKOUT — AssetDrawer (Fase 3, componente #12).
 *
 * Drawer laterale di gestione asset:
 * - griglia a 2 colonne con anteprima (aspect-ratio + object-fit: cover)
 * - eliminazione compatta per asset
 * - dropzone upload che riusa AssetUploader per la scelta da disco
 * - inserimento opzionale nel canvas tramite onInsertImage
 * - accessibile: role="dialog"/aria-modal, Esc/backdrop chiudono, focus
 *   trap e ripristino del focus alla chiusura
 *
 * Solo design token `var(--*)` per i colori. Nessuna dipendenza nuova.
 */

import {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type DragEvent as ReactDragEvent,
} from 'react';
import type { Asset } from '../storage/types';
import type { AssetRepository } from '../storage/assetRepository';
import { ProjectRepository } from '../storage/projectRepository';
import { localStorageFallback } from '../storage/localStorageFallback';
import { resetAssetImageUrlCache } from '../utils/assetImageResolver';
import { formatByteSize } from '../utils/preflight';
import {
  compressImageFile,
  formatCompressionNotice,
  resolveRasterMime,
  type CompressedImageResult,
} from '../utils/imageCompression';
import { AssetUploader } from './AssetUploader';
import { Icon } from './ui';

const MAX_ASSET_BYTES = 20 * 1024 * 1024;
const ACCEPTED_IMAGE_TYPES =
  'image/png,image/jpeg,image/webp,image/gif,image/svg+xml';

function readTokenSafe(styles: CSSStyleDeclaration, name: string): string {
  try {
    return styles.getPropertyValue(name).trim();
  } catch {
    return '';
  }
}

interface DrawerTokens {
  surface: string;
  surfaceAlt: string;
  border: string;
  borderStrong: string;
  text: string;
  muted: string;
  accent: string;
  accentBg: string;
  errorBg: string;
  errorBorder: string;
  errorText: string;
  backdrop: string;
}

function readDrawerTokens(): DrawerTokens {
  const styles = getComputedStyle(document.documentElement);
  return {
    surface: readTokenSafe(styles, '--color-neutral-0'),
    surfaceAlt: readTokenSafe(styles, '--color-primary-50'),
    border: readTokenSafe(styles, '--color-primary-200'),
    borderStrong: readTokenSafe(styles, '--color-primary-300'),
    text: readTokenSafe(styles, '--color-primary-900'),
    muted: readTokenSafe(styles, '--color-primary-500'),
    accent: readTokenSafe(styles, '--color-accent-600'),
    accentBg: readTokenSafe(styles, '--color-accent-100'),
    errorBg: readTokenSafe(styles, '--safe-red-bg'),
    errorBorder: readTokenSafe(styles, '--safe-red'),
    errorText: readTokenSafe(styles, '--safe-red-text'),
    backdrop: readTokenSafe(styles, '--color-backdrop'),
  };
}

interface AssetItem {
  id: string;
  name: string;
  type: Asset['type'];
  objectUrl: string | null;
  asset: Asset | null;
}

interface CompressionFeedback {
  kind: 'info' | 'success' | 'error';
  message: string;
}

function createPreviewUrl(blob: Blob): string | null {
  try {
    if (typeof URL.createObjectURL === 'function') {
      return URL.createObjectURL(blob) || null;
    }
  } catch {
    // Ambiente senza createObjectURL: nessuna anteprima.
  }
  return null;
}

function revokePreviewUrl(url: string | null): void {
  if (!url) {
    return;
  }
  try {
    URL.revokeObjectURL(url);
  } catch {
    // Ignora errori di revoca.
  }
}

function assetSizeLabel(asset: Asset | null): string | null {
  if (!asset) {
    return null;
  }
  const blob: Blob | undefined = asset.blob;
  const size = blob?.size;
  if (typeof size !== 'number' || !Number.isFinite(size) || size < 0) {
    return null;
  }
  return formatByteSize(size);
}

function toErrorMessage(error: unknown, fallback: string): string {
  return error instanceof Error && error.message ? error.message : fallback;
}

function getCompressionDisabledReason(item: AssetItem): string | null {
  if (!item.asset || !item.asset.blob) {
    return 'File non disponibile per la compressione.';
  }
  const lowerName = item.name.toLowerCase();
  const isSvgOrGif =
    item.type === 'svg' ||
    item.type === 'gif' ||
    item.asset.blob.type === 'image/svg+xml' ||
    item.asset.blob.type === 'image/gif' ||
    lowerName.endsWith('.svg') ||
    lowerName.endsWith('.gif');
  if (isSvgOrGif) {
    return 'SVG e GIF non vengono compressi.';
  }
  const mime = resolveRasterMime({
    type: item.asset.blob.type,
    name: item.name,
  });
  if (!mime) {
    return 'Formato non comprimibile (solo PNG, JPG e WEBP).';
  }
  return null;
}

function toSourceFile(asset: Asset): File {
  if (asset.blob instanceof File) {
    return asset.blob;
  }
  return new File([asset.blob], asset.name || 'asset', {
    type: asset.blob.type || 'application/octet-stream',
  });
}

function compressionFeedbackFromResult(
  result: CompressedImageResult,
): CompressionFeedback {
  if (result.compressed) {
    return {
      kind: 'success',
      message: formatCompressionNotice(result) ?? 'Compresso',
    };
  }
  if (result.skipReason === 'dimensions-too-large') {
    return {
      kind: 'error',
      message:
        'Immagine troppo grande da decodificare in sicurezza. File originale mantenuto.',
    };
  }
  const failed =
    result.skipReason === 'decode-failed' ||
    result.skipReason === 'canvas-unavailable' ||
    result.skipReason === 'encode-failed' ||
    result.skipReason === 'compression-failed';
  if (failed) {
    return {
      kind: 'error',
      message:
        'Compressione non riuscita. Il file originale è stato mantenuto.',
    };
  }
  return { kind: 'info', message: 'Già ottimale' };
}

function normalizeAssetType(value: string): Asset['type'] {
  if (value === 'svg' || value === 'gif') {
    return value;
  }
  return 'image';
}

function detectTypeFromFile(file: File): Asset['type'] | null {
  const ext = file.name.toLowerCase().split('.').pop() ?? '';
  const byExtension: Record<string, Asset['type']> = {
    png: 'image',
    jpg: 'image',
    jpeg: 'image',
    webp: 'image',
    bmp: 'image',
    gif: 'gif',
    svg: 'svg',
  };
  const byExt = byExtension[ext];
  if (byExt) {
    return byExt;
  }
  const byMime: Record<string, Asset['type']> = {
    'image/png': 'image',
    'image/jpeg': 'image',
    'image/webp': 'image',
    'image/bmp': 'image',
    'image/gif': 'gif',
    'image/svg+xml': 'svg',
  };
  return byMime[(file.type ?? '').toLowerCase()] ?? null;
}

function validateDroppedFile(file: File): Asset['type'] {
  if (file.size > MAX_ASSET_BYTES) {
    throw new Error(
      `File troppo grande (${(file.size / 1024 / 1024).toFixed(1)} MB). Limite: 20 MB.`,
    );
  }
  const detected = detectTypeFromFile(file);
  if (!detected) {
    throw new Error(
      `Tipo di file non supportato: ${file.type || file.name}. Usa PNG, JPG, WEBP, GIF o SVG.`,
    );
  }
  return detected;
}

let fallbackAssetCounter = 0;

/** Percorso senza IndexedDB: salva solo metadati, come AssetUploader. */
function persistFallbackAsset(file: File): Asset {
  const detected = validateDroppedFile(file);
  fallbackAssetCounter += 1;
  const metadata = localStorageFallback.saveAsset({
    id: `asset-${Date.now()}-${fallbackAssetCounter}`,
    type: detected,
    name: file.name || 'asset',
    hash: '',
  });
  return {
    id: metadata.id,
    type: normalizeAssetType(metadata.type),
    name: metadata.name,
    hash: metadata.hash,
    blob: file,
  };
}

function collectFocusable(panel: HTMLElement): HTMLElement[] {
  const nodes = panel.querySelectorAll<HTMLElement>(
    'button, [href], input, select, textarea, [tabindex]',
  );
  return Array.from(nodes).filter(
    element =>
      !element.hasAttribute('disabled') &&
      element.getAttribute('tabindex') !== '-1',
  );
}

export interface AssetDrawerProps {
  open: boolean;
  onClose: () => void;
  /**
   * Inserisce l'asset selezionato nel canvas. Opzionale: se assente il drawer
   * resta usabile per la sola gestione degli asset.
   */
  onInsertImage?: (asset: Asset, objectUrl: string) => void;
}

interface AssetTileProps {
  item: AssetItem;
  tokens: DrawerTokens;
  canInsert: boolean;
  deleting: boolean;
  compressing: boolean;
  compressionDisabledReason: string | null;
  compressionFeedback: CompressionFeedback | null;
  onInsert: (item: AssetItem) => void;
  onDelete: (item: AssetItem) => void;
  onCompress: (item: AssetItem) => void;
}

// Tile con anteprima, azioni, compressione e feedback: complessità visiva.
// eslint-disable-next-line complexity
function AssetTile({
  item,
  tokens,
  canInsert,
  deleting,
  compressing,
  compressionDisabledReason,
  compressionFeedback,
  onInsert,
  onDelete,
  onCompress,
}: AssetTileProps) {
  const thumbStyle: CSSProperties = {
    position: 'relative',
    width: '100%',
    aspectRatio: '1 / 1',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 0,
    border: `1px solid ${tokens.border}`,
    borderRadius: 'var(--radius-md)',
    backgroundColor: tokens.surfaceAlt,
    overflow: 'hidden',
    cursor: canInsert ? 'pointer' : 'default',
  };

  const preview = item.objectUrl ? (
    <img
      src={item.objectUrl}
      alt=""
      style={{
        width: '100%',
        height: '100%',
        objectFit: 'cover',
        display: 'block',
      }}
    />
  ) : (
    <span
      aria-hidden="true"
      style={{ fontSize: 'var(--text-lg)', color: tokens.muted }}
    >
      <Icon name="image" size={20} />
    </span>
  );

  const insertLabel = canInsert
    ? `Inserisci ${item.name} nel canvas`
    : item.name;
  const sizeLabel = assetSizeLabel(item.asset);
  const compressionDisabled =
    deleting || compressing || compressionDisabledReason !== null;
  const compressLabel = compressing
    ? `Compressione in corso per ${item.name}`
    : `Comprimi ${item.name}`;
  const compressTitle =
    compressionDisabledReason ??
    (compressing ? 'Compressione in corso…' : 'Comprimi l’immagine');

  return (
    <li
      style={{
        position: 'relative',
        display: 'flex',
        flexDirection: 'column',
        gap: 'var(--space-1)',
        margin: 0,
      }}
    >
      {canInsert ? (
        <button
          type="button"
          onClick={() => onInsert(item)}
          aria-label={insertLabel}
          style={thumbStyle}
        >
          {preview}
        </button>
      ) : (
        <div role="img" aria-label={insertLabel} style={thumbStyle}>
          {preview}
        </div>
      )}
      <button
        type="button"
        onClick={() => onDelete(item)}
        disabled={deleting || compressing}
        aria-label={`Elimina ${item.name}`}
        style={{
          position: 'absolute',
          top: 'var(--space-1)',
          right: 'var(--space-1)',
          width: '24px',
          height: '24px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          padding: 0,
          fontSize: 'var(--text-md)',
          lineHeight: 1,
          color: tokens.errorText,
          backgroundColor: tokens.surface,
          border: `1px solid ${tokens.errorBorder}`,
          borderRadius: 'var(--radius-pill)',
          cursor: deleting || compressing ? 'not-allowed' : 'pointer',
          opacity: deleting || compressing ? 0.5 : 1,
        }}
      >
        <Icon name="close" size={14} />
      </button>
      <span
        title={item.name}
        style={{
          fontSize: 'var(--text-xs)',
          color: tokens.text,
          overflow: 'hidden',
          textOverflow: 'ellipsis',
          whiteSpace: 'nowrap',
        }}
      >
        {item.name}
      </span>
      {sizeLabel && (
        <span
          style={{
            fontSize: 'var(--text-xs)',
            color: tokens.muted,
            fontVariantNumeric: 'tabular-nums',
          }}
        >
          {sizeLabel}
        </span>
      )}
      <button
        type="button"
        onClick={event => {
          event.stopPropagation();
          onCompress(item);
        }}
        disabled={compressionDisabled}
        aria-label={compressLabel}
        title={compressTitle}
        style={{
          padding: 'var(--space-1) var(--space-2)',
          fontSize: 'var(--text-xs)',
          fontWeight: 'var(--font-weight-semibold)',
          color: compressionDisabled ? tokens.muted : tokens.text,
          backgroundColor: compressionDisabled
            ? tokens.surfaceAlt
            : tokens.accentBg,
          border: `1px solid ${tokens.border}`,
          borderRadius: 'var(--radius-sm)',
          cursor: compressionDisabled ? 'not-allowed' : 'pointer',
          opacity: compressionDisabled && !compressing ? 0.7 : 1,
        }}
      >
        {compressing ? 'Compressione…' : 'Comprimi'}
      </button>
      {compressionFeedback && (
        <span
          role={compressionFeedback.kind === 'error' ? 'alert' : 'status'}
          style={{
            fontSize: 'var(--text-xs)',
            color:
              compressionFeedback.kind === 'error'
                ? tokens.errorText
                : tokens.muted,
            overflowWrap: 'anywhere',
          }}
        >
          {compressionFeedback.message}
        </span>
      )}
    </li>
  );
}

// Rami di stato (open/loading/error/empty) alzano la complessità.
// eslint-disable-next-line complexity
export function AssetDrawer({
  open,
  onClose,
  onInsertImage,
}: AssetDrawerProps) {
  const titleId = useId();
  const tokens = useMemo(readDrawerTokens, []);
  const panelRef = useRef<HTMLDivElement>(null);
  const lastFocusRef = useRef<HTMLElement | null>(null);
  const repoRef = useRef<AssetRepository | null>(null);
  const ownedUrlsRef = useRef<Set<string>>(new Set());
  const itemsRef = useRef<AssetItem[]>([]);

  const [items, setItems] = useState<AssetItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [dropUploading, setDropUploading] = useState(false);
  const [compressingIds, setCompressingIds] = useState<Set<string>>(
    () => new Set<string>(),
  );
  const [compressionFeedback, setCompressionFeedback] = useState<
    Record<string, CompressionFeedback>
  >({});
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [dragActive, setDragActive] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    itemsRef.current = items;
  }, [items]);

  const disposeOwnedUrls = useCallback(() => {
    const urls = Array.from(ownedUrlsRef.current);
    for (const url of urls) {
      revokePreviewUrl(url);
    }
    ownedUrlsRef.current.clear();
  }, []);

  useEffect(
    () => () => {
      disposeOwnedUrls();
    },
    [disposeOwnedUrls],
  );

  const resolveRepo = useCallback(async (): Promise<AssetRepository | null> => {
    if (repoRef.current) {
      return repoRef.current;
    }
    const repo = await new ProjectRepository().getAssetsRepo();
    // eslint-disable-next-line require-atomic-updates
    repoRef.current = repo;
    return repo;
  }, []);

  const loadAssets = useCallback(async () => {
    setLoading(true);
    setError(null);
    disposeOwnedUrls();
    try {
      const repo = await resolveRepo();
      if (repo) {
        const assets = repo.listAssets();
        const next = assets.map((asset): AssetItem => {
          const objectUrl = createPreviewUrl(asset.blob);
          if (objectUrl) {
            ownedUrlsRef.current.add(objectUrl);
          }
          return {
            id: asset.id,
            name: asset.name,
            type: asset.type,
            objectUrl,
            asset,
          };
        });
        setItems(next);
      } else {
        const fallback = localStorageFallback.listAssets();
        setItems(
          fallback.map((metadata): AssetItem => ({
            id: metadata.id,
            name: metadata.name,
            type: normalizeAssetType(metadata.type),
            objectUrl: null,
            asset: null,
          })),
        );
      }
    } catch (loadError) {
      setError(
        toErrorMessage(loadError, 'Impossibile caricare gli asset salvati.'),
      );
    } finally {
      setLoading(false);
    }
  }, [disposeOwnedUrls, resolveRepo]);

  useEffect(() => {
    if (!open) {
      disposeOwnedUrls();
      setItems([]);
      setError(null);
      setDragActive(false);
      setCompressingIds(new Set<string>());
      setCompressionFeedback({});
      return;
    }
    loadAssets();
  }, [open, loadAssets, disposeOwnedUrls]);

  useEffect(() => {
    if (!open) {
      return;
    }
    const panel = panelRef.current;
    if (!panel) {
      return;
    }
    lastFocusRef.current =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;

    const focusable = collectFocusable(panel);
    const first = focusable[0];
    const last = focusable[focusable.length - 1];

    const handleKeyDown = (event: KeyboardEvent): void => {
      if (event.key !== 'Tab') {
        return;
      }
      if (focusable.length === 0) {
        event.preventDefault();
        panel.focus();
        return;
      }
      const active = document.activeElement;
      if (event.shiftKey) {
        if (!active || active === first) {
          event.preventDefault();
          last?.focus();
        }
        return;
      }
      if (active === last) {
        event.preventDefault();
        first?.focus();
      }
    };

    const handleEscape = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onClose();
      }
    };

    panel.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keydown', handleEscape);
    (first ?? panel).focus();

    return () => {
      panel.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keydown', handleEscape);
      lastFocusRef.current?.focus({ preventScroll: true });
    };
  }, [open, onClose]);

  const handleAssetReady = useCallback((asset: Asset, objectUrl: string) => {
    setItems(previous => {
      if (previous.some(item => item.id === asset.id)) {
        return previous;
      }
      const item: AssetItem = {
        id: asset.id,
        name: asset.name,
        type: asset.type,
        objectUrl,
        asset,
      };
      return [item, ...previous];
    });
  }, []);

  const handleDelete = useCallback(async (item: AssetItem) => {
    setDeletingId(item.id);
    setError(null);
    try {
      const repo = repoRef.current;
      if (repo) {
        await repo.deleteAsset(item.id);
      } else {
        localStorageFallback.deleteAsset(item.id);
      }
      if (item.objectUrl && ownedUrlsRef.current.has(item.objectUrl)) {
        revokePreviewUrl(item.objectUrl);
        ownedUrlsRef.current.delete(item.objectUrl);
      }
      setItems(previous => previous.filter(entry => entry.id !== item.id));
    } catch (deleteError) {
      setError(toErrorMessage(deleteError, 'Impossibile eliminare l’asset.'));
    } finally {
      setDeletingId(null);
    }
  }, []);

  const handleInsert = useCallback(
    (item: AssetItem) => {
      if (!onInsertImage || !item.asset || !item.objectUrl) {
        return;
      }
      onInsertImage(item.asset, item.objectUrl);
    },
    [onInsertImage],
  );

  // Gestione completa di compressione, persistenza e feedback in un unico flusso.
  const handleCompress = useCallback(
    // eslint-disable-next-line complexity
    async (item: AssetItem) => {
      const asset = item.asset;
      if (!asset || !asset.blob || compressingIds.has(asset.id)) {
        return;
      }
      setCompressingIds(previous => {
        const next = new Set(previous);
        next.add(asset.id);
        return next;
      });
      setCompressionFeedback(previous => {
        if (!(asset.id in previous)) {
          return previous;
        }
        const next = { ...previous };
        delete next[asset.id];
        return next;
      });
      try {
        const result = await compressImageFile(toSourceFile(asset));
        if (!result.compressed || result.file.size >= asset.blob.size) {
          const feedback = result.compressed
            ? { kind: 'info' as const, message: 'Già ottimale' }
            : compressionFeedbackFromResult(result);
          setCompressionFeedback(previous => ({
            ...previous,
            [asset.id]: feedback,
          }));
          return;
        }
        const repo = await resolveRepo();
        if (!repo) {
          throw new Error('Compressione non disponibile senza IndexedDB.');
        }
        const updated = await repo.updateAssetBlob(asset.id, result.file);
        if (!updated) {
          throw new Error('Asset non trovato nel repository.');
        }
        const oldUrl = item.objectUrl;
        const newUrl = createPreviewUrl(updated.blob);
        if (newUrl) {
          ownedUrlsRef.current.add(newUrl);
        }
        setItems(previous =>
          previous.map(entry => {
            if (entry.id !== updated.id) {
              return entry;
            }
            return {
              ...entry,
              name: updated.name,
              type: updated.type,
              asset: updated,
              objectUrl: newUrl ?? entry.objectUrl,
            };
          }),
        );
        if (newUrl && oldUrl && ownedUrlsRef.current.has(oldUrl)) {
          revokePreviewUrl(oldUrl);
          ownedUrlsRef.current.delete(oldUrl);
        }
        resetAssetImageUrlCache();
        setCompressionFeedback(previous => ({
          ...previous,
          [updated.id]: {
            kind: 'success',
            message: formatCompressionNotice(result) ?? 'Compresso',
          },
        }));
      } catch (compressError) {
        setCompressionFeedback(previous => ({
          ...previous,
          [asset.id]: {
            kind: 'error',
            message: toErrorMessage(
              compressError,
              'Compressione non riuscita. Il file originale è stato mantenuto.',
            ),
          },
        }));
      } finally {
        setCompressingIds(previous => {
          const next = new Set(previous);
          next.delete(asset.id);
          return next;
        });
      }
    },
    [compressingIds, resolveRepo],
  );

  const uploadDroppedFiles = useCallback(
    async (files: File[]) => {
      if (files.length === 0) {
        return;
      }
      setDropUploading(true);
      setError(null);
      const seen = new Set(itemsRef.current.map(entry => entry.id));
      try {
        const repo = await resolveRepo();
        for (const file of files) {
          try {
            const asset = repo
              ? await repo.upsertAsset(file)
              : persistFallbackAsset(file);
            if (seen.has(asset.id)) {
              continue;
            }
            seen.add(asset.id);
            const objectUrl = createPreviewUrl(asset.blob);
            if (objectUrl) {
              ownedUrlsRef.current.add(objectUrl);
            }
            const item: AssetItem = {
              id: asset.id,
              name: asset.name,
              type: asset.type,
              objectUrl,
              asset,
            };
            setItems(previous => {
              if (previous.some(entry => entry.id === item.id)) {
                return previous;
              }
              return [item, ...previous];
            });
          } catch (uploadError) {
            setError(
              toErrorMessage(uploadError, 'Errore durante il caricamento.'),
            );
          }
        }
      } catch (repoError) {
        setError(
          toErrorMessage(repoError, 'Impossibile caricare gli asset salvati.'),
        );
      } finally {
        setDropUploading(false);
      }
    },
    [resolveRepo],
  );

  const handleDragOver = useCallback(
    (event: ReactDragEvent<HTMLDivElement>) => {
      event.preventDefault();
      event.dataTransfer.dropEffect = 'copy';
      if (!dragActive) {
        setDragActive(true);
      }
    },
    [dragActive],
  );

  const handleDragLeave = useCallback(
    (event: ReactDragEvent<HTMLDivElement>) => {
      const next = event.relatedTarget;
      if (next instanceof Node && event.currentTarget.contains(next)) {
        return;
      }
      setDragActive(false);
    },
    [],
  );

  const handleDrop = useCallback(
    (event: ReactDragEvent<HTMLDivElement>) => {
      event.preventDefault();
      setDragActive(false);
      const files = Array.from(event.dataTransfer.files);
      uploadDroppedFiles(files);
    },
    [uploadDroppedFiles],
  );

  if (!open) {
    return null;
  }

  const canInsert = Boolean(onInsertImage);
  const isEmpty = !loading && !error && items.length === 0;

  return (
    <>
      <button
        type="button"
        aria-label="Chiudi libreria asset"
        tabIndex={-1}
        onClick={onClose}
        style={{
          position: 'fixed',
          inset: 0,
          padding: 0,
          border: 'none',
          backgroundColor: tokens.backdrop,
          cursor: 'pointer',
          zIndex: 'var(--z-40)',
        }}
      />
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        style={{
          position: 'fixed',
          top: 0,
          right: 0,
          height: '100%',
          width: 'min(100vw, 420px)',
          display: 'flex',
          flexDirection: 'column',
          backgroundColor: tokens.surface,
          borderLeft: `1px solid ${tokens.border}`,
          boxShadow: 'var(--shadow-lg)',
          zIndex: 'var(--z-41)',
          outline: 'none',
        }}
      >
        <header
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 'var(--space-3)',
            padding: 'var(--space-4)',
            borderBottom: `1px solid ${tokens.border}`,
          }}
        >
          <h2
            id={titleId}
            style={{
              margin: 0,
              fontSize: 'var(--text-md)',
              fontWeight: 'var(--font-weight-semibold)',
              color: tokens.text,
            }}
          >
            Libreria asset
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Chiudi libreria asset"
            style={{
              padding: 'var(--space-1) var(--space-2)',
              fontSize: 'var(--text-base)',
              lineHeight: 1,
              color: tokens.muted,
              backgroundColor: 'transparent',
              border: `1px solid ${tokens.border}`,
              borderRadius: 'var(--radius-sm)',
              cursor: 'pointer',
            }}
          >
            <Icon name="close" size={18} />
          </button>
        </header>

        <div
          style={{
            flex: '1 1 auto',
            minHeight: 0,
            overflowY: 'auto',
            padding: 'var(--space-4)',
            display: 'flex',
            flexDirection: 'column',
            gap: 'var(--space-3)',
          }}
        >
          <div
            onDragOver={handleDragOver}
            onDragLeave={handleDragLeave}
            onDrop={handleDrop}
            style={{
              padding: 'var(--space-3)',
              border: `1px dashed ${
                dragActive ? tokens.accent : tokens.borderStrong
              }`,
              borderRadius: 'var(--radius-md)',
              backgroundColor: dragActive ? tokens.accentBg : tokens.surfaceAlt,
            }}
          >
            <p
              style={{
                margin: '0 0 var(--space-2)',
                fontSize: 'var(--text-xs)',
                color: tokens.muted,
              }}
            >
              Trascina qui le immagini oppure usa il pulsante.
            </p>
            <AssetUploader
              onAssetReady={handleAssetReady}
              label="Carica immagine"
              accept={ACCEPTED_IMAGE_TYPES}
            />
          </div>

          {loading && (
            <p
              role="status"
              aria-live="polite"
              style={{
                margin: 0,
                fontSize: 'var(--text-xs)',
                color: tokens.muted,
                fontStyle: 'italic',
              }}
            >
              Caricamento asset…
            </p>
          )}

          {dropUploading && (
            <p
              role="status"
              aria-live="polite"
              style={{
                margin: 0,
                fontSize: 'var(--text-xs)',
                color: tokens.muted,
                fontStyle: 'italic',
              }}
            >
              Caricamento in corso…
            </p>
          )}

          {error && (
            <div
              role="alert"
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 'var(--space-2)',
                padding: 'var(--space-2)',
                fontSize: 'var(--text-xs)',
                color: tokens.errorText,
                backgroundColor: tokens.errorBg,
                border: `1px solid ${tokens.errorBorder}`,
                borderRadius: 'var(--radius-sm)',
              }}
            >
              <span>{error}</span>
              <button
                type="button"
                onClick={() => {
                  loadAssets();
                }}
                style={{
                  flexShrink: 0,
                  padding: 'var(--space-1) var(--space-2)',
                  fontSize: 'var(--text-xs)',
                  fontWeight: 'var(--font-weight-semibold)',
                  color: tokens.errorText,
                  backgroundColor: 'transparent',
                  border: `1px solid ${tokens.errorBorder}`,
                  borderRadius: 'var(--radius-sm)',
                  cursor: 'pointer',
                }}
              >
                Riprova
              </button>
            </div>
          )}

          {isEmpty && (
            <p
              style={{
                margin: 0,
                fontSize: 'var(--text-sm)',
                color: tokens.muted,
                textAlign: 'center',
              }}
            >
              Nessun asset caricato.
            </p>
          )}

          {items.length > 0 && (
            <ul
              aria-label="Asset caricati"
              style={{
                margin: 0,
                padding: 0,
                listStyle: 'none',
                display: 'grid',
                gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
                gap: 'var(--space-3)',
              }}
            >
              {items.map(item => (
                <AssetTile
                  key={item.id}
                  item={item}
                  tokens={tokens}
                  canInsert={canInsert && Boolean(item.asset && item.objectUrl)}
                  deleting={deletingId === item.id}
                  compressing={compressingIds.has(item.id)}
                  compressionDisabledReason={getCompressionDisabledReason(item)}
                  compressionFeedback={compressionFeedback[item.id] ?? null}
                  onInsert={handleInsert}
                  onDelete={itemToDelete => {
                    handleDelete(itemToDelete);
                  }}
                  onCompress={itemToCompress => {
                    handleCompress(itemToCompress);
                  }}
                />
              ))}
            </ul>
          )}
        </div>
      </div>
    </>
  );
}
