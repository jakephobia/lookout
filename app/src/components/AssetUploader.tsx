/* LOOKOUT — AssetUploader (Step 1, chunk 3).
 *
 * Componente leggero per l'upload di asset (immagini) nell'editor.
 * - Accetta file tramite input type="file"
 * - Chiama AssetRepository.upsertAsset per dedup per SHA-256
 * - Crea URL.createObjectURL per l'anteprima e lo revoca allo smontaggio
 * - Mostra errore se dimensione > 20 MB o tipo non supportato
 * - Quando IndexedDB non è disponibile, usa localStorageFallback (solo metadati, blob: null)
 * - Usa esclusivamente design token var(--*), niente colori hardcoded
 */

import {
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  type ChangeEvent,
} from 'react';
import type { Asset } from '../storage/types';
import { ProjectRepository } from '../storage/projectRepository';
import { localStorageFallback } from '../storage/localStorageFallback';
import { Icon } from './ui';

const MAX_ASSET_BYTES = 20 * 1024 * 1024;
const ACCEPTED_IMAGE_TYPES =
  'image/png,image/jpeg,image/webp,image/gif,image/svg+xml';

interface AssetUploaderProps {
  /** Callback chiamato quando un asset è pronto: riceve l'asset e l'URL oggetto per l'anteprima. */
  onAssetReady: (asset: Asset, objectUrl: string) => void;
  /** Callback chiamato in caso di errore di upload. */
  onUploadError?: (message: string) => void;
  /** Callback chiamato quando l'utente annulla l'upload. */
  onCancel?: () => void;
  /** Etichetta del pulsante di scelta file. */
  label?: string;
  /** Disabilita il componente. */
  disabled?: boolean;
  /** Tipi di file accettati (attr accept). Default: immagini comuni. */
  accept?: string;
}

function getRequiredTokenSafe(
  styles: CSSStyleDeclaration,
  name: string,
): string {
  try {
    const value = styles.getPropertyValue(name).trim();
    if (!value) {
      throw new Error(`Missing design token: ${name}`);
    }
    return value;
  } catch {
    return '';
  }
}

function readUploaderTokens(): {
  bg: string;
  border: string;
  borderFocus: string;
  text: string;
  muted: string;
  errorBg: string;
  errorBorder: string;
  errorText: string;
  previewBg: string;
} {
  const styles = getComputedStyle(document.documentElement);
  return {
    bg: getRequiredTokenSafe(styles, '--color-neutral-0'),
    border: getRequiredTokenSafe(styles, '--color-primary-300'),
    borderFocus: getRequiredTokenSafe(styles, '--state-focus'),
    text: getRequiredTokenSafe(styles, '--color-primary-900'),
    muted: getRequiredTokenSafe(styles, '--color-primary-500'),
    errorBg: getRequiredTokenSafe(styles, '--safe-red-bg'),
    errorBorder: getRequiredTokenSafe(styles, '--safe-red'),
    errorText: getRequiredTokenSafe(styles, '--safe-red-text'),
    previewBg: getRequiredTokenSafe(styles, '--color-primary-50'),
  };
}

interface AssetRepositoryLike {
  upsertAsset(file: File): Promise<Asset>;
}

/**
 * Ottiene il repository degli asset, attendendo l'inizializzazione del DB.
 * Restituisce null se IndexedDB non è disponibile.
 */
function getAssetsRepo(): Promise<AssetRepositoryLike | null> {
  const repo = new ProjectRepository();
  return repo.getAssetsRepo();
}

/**
 * Rileva il tipo di asset dal file (estensione/MIME).
 * Usato solo nel percorso fallback (senza IndexedDB).
 */
function detectTypeFromFile(file: File): Asset['type'] {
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
  const mime = (file.type ?? '').toLowerCase();
  const byMime: Record<string, Asset['type']> = {
    'image/png': 'image',
    'image/jpeg': 'image',
    'image/webp': 'image',
    'image/bmp': 'image',
    'image/gif': 'gif',
    'image/svg+xml': 'svg',
  };
  return byMime[mime] ?? 'image';
}

/**
 * Verifica se il tipo MIME del file è tra quelli accettati.
 */
function isAcceptedType(fileType: string, accept: string): boolean {
  const acceptedTypes = accept.split(',').map(t => t.trim());
  return acceptedTypes.some(
    t =>
      (t.endsWith('/*') && fileType.startsWith(t.slice(0, -1))) ||
      fileType === t,
  );
}

/**
 * Valida dimensione e tipo del file. Lancia un errore se non valido.
 */
function validateFile(file: File, accept: string): void {
  if (file.size > MAX_ASSET_BYTES) {
    throw new Error(
      `File troppo grande (${(file.size / 1024 / 1024).toFixed(1)} MB). Limite: 20 MB.`,
    );
  }
  const fileType = file.type ?? '';
  if (!isAcceptedType(fileType, accept)) {
    throw new Error(
      `Tipo di file non supportato: ${fileType || file.name}. Usa PNG, JPG, WEBP, GIF o SVG.`,
    );
  }
}

export function AssetUploader({
  onAssetReady,
  onUploadError,
  onCancel,
  label = 'Carica immagine',
  disabled = false,
  accept = ACCEPTED_IMAGE_TYPES,
}: AssetUploaderProps) {
  const tokens = readUploaderTokens();
  const inputId = useId();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [objectUrl, setObjectUrl] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const pendingUrls = useRef<Set<string>>(new Set());

  // Revoca tutti gli URL oggetto in sospeso allo smontaggio del componente.
  // eslint-disable-next-line arrow-body-style
  useEffect(() => {
    return () => {
      const urls = Array.from(pendingUrls.current);
      for (const url of urls) {
        try {
          URL.revokeObjectURL(url);
        } catch {
          // Ignora errori di revoca
        }
      }
      pendingUrls.current = new Set();
    };
  }, []);

  const handleFileSelect = useCallback(
    async (event: ChangeEvent<HTMLInputElement>) => {
      const file = event.currentTarget.files?.[0];
      if (!file) {
        return;
      }
      setError(null);
      setUploading(true);

      let asset: Asset | null = null;
      let previewUrl: string | null = null;

      try {
        validateFile(file, accept);

        // Crea URL oggetto per l'anteprima (funziona sia con IndexedDB che fallback).
        previewUrl = URL.createObjectURL(file);
        pendingUrls.current.add(previewUrl);
        setObjectUrl(previewUrl);

        // Prova IndexedDB prima, poi fallback localStorage.
        const assetsRepo = await getAssetsRepo();
        if (assetsRepo) {
          asset = await assetsRepo.upsertAsset(file);
        } else {
          // IndexedDB non disponibile: salva solo metadati, nessun Blob.
          const metadata = localStorageFallback.saveAsset({
            id: `asset-${Date.now()}`,
            type: detectTypeFromFile(file),
            name: file.name ?? 'unknown',
            hash: '', // hash non calcolabile senza WebCrypto in questo percorso
          });
          asset = {
            id: metadata.id,
            type: metadata.type as Asset['type'],
            name: metadata.name,
            hash: metadata.hash,
            blob: file, // blob in memoria per la sessione corrente, non persistente
          };
        }

        if (asset && previewUrl) {
          onAssetReady(asset, previewUrl);
        }
      } catch (err) {
        const message =
          err instanceof Error ? err.message : 'Errore durante il caricamento.';
        setError(message);
        onUploadError?.(message);
        // Revoca l'URL oggetto in caso di errore
        if (previewUrl) {
          try {
            URL.revokeObjectURL(previewUrl);
          } catch {
            // Ignora
          }
          setObjectUrl(null);
          pendingUrls.current.delete(previewUrl);
        }
      } finally {
        setUploading(false);
      }
    },
    [accept, onAssetReady, onUploadError],
  );

  const handleRemove = useCallback(() => {
    if (objectUrl) {
      try {
        URL.revokeObjectURL(objectUrl);
      } catch {
        // Ignora
      }
      pendingUrls.current.delete(objectUrl);
    }
    setObjectUrl(null);
    setError(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  }, [objectUrl]);

  return (
    <section
      aria-label="Carica immagine"
      style={{
        display: 'flex',
        flexDirection: 'column',
        gap: 'var(--space-3)',
        padding: 'var(--space-4)',
        border: `1px solid ${tokens.border}`,
        borderRadius: 'var(--radius-md)',
        backgroundColor: tokens.bg,
      }}
    >
      <label
        htmlFor={inputId}
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: 'var(--space-2)',
          padding: 'var(--space-2) var(--space-4)',
          fontSize: 'var(--text-sm)',
          fontWeight: 600,
          color: tokens.text,
          backgroundColor: disabled
            ? 'var(--color-primary-100)'
            : 'var(--color-accent-100)',
          border: `1px solid ${tokens.border}`,
          borderRadius: 'var(--radius-md)',
          cursor: disabled ? 'not-allowed' : 'pointer',
          userSelect: 'none',
        }}
      >
        <span role="img" aria-hidden="true">
          <Icon name={disabled ? 'x-circle' : 'attach'} size={16} />
        </span>
        {label}
        {!disabled && onCancel && (
          <button
            type="button"
            onClick={onCancel}
            style={{
              marginLeft: 'var(--space-2)',
              padding: 'var(--space-1) var(--space-3)',
              fontSize: 'var(--text-xs)',
              fontWeight: 600,
              color: tokens.muted,
              backgroundColor: 'none',
              border: `1px solid ${tokens.border}`,
              borderRadius: 'var(--radius-sm)',
              cursor: 'pointer',
            }}
          >
            Annulla
          </button>
        )}
        <input
          id={inputId}
          ref={fileInputRef}
          type="file"
          accept={accept}
          hidden
          disabled={disabled}
          onChange={handleFileSelect}
        />
      </label>

      {objectUrl && (
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 'var(--space-3)',
            padding: 'var(--space-3)',
            backgroundColor: tokens.previewBg,
            border: `1px solid ${tokens.border}`,
            borderRadius: 'var(--radius-sm)',
          }}
        >
          <img
            src={objectUrl}
            alt="Anteprima immagine"
            style={{
              maxWidth: '80px',
              maxHeight: '60px',
              borderRadius: 'var(--radius-sm)',
              display: 'block',
            }}
          />
          <button
            type="button"
            onClick={handleRemove}
            style={{
              padding: 'var(--space-1) var(--space-3)',
              fontSize: 'var(--text-xs)',
              fontWeight: 600,
              color: tokens.errorText,
              backgroundColor: 'none',
              border: `1px solid ${tokens.errorBorder}`,
              borderRadius: 'var(--radius-sm)',
              cursor: 'pointer',
            }}
          >
            Rimuovi
          </button>
        </div>
      )}

      {error && (
        <p
          role="alert"
          style={{
            margin: 0,
            padding: 'var(--space-2)',
            fontSize: 'var(--text-xs)',
            color: tokens.errorText,
            backgroundColor: tokens.errorBg,
            border: `1px solid ${tokens.errorBorder}`,
            borderRadius: 'var(--radius-sm)',
          }}
        >
          {error}
        </p>
      )}

      {uploading && !error && (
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
          Caricamento…
        </p>
      )}
    </section>
  );
}
