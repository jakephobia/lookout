import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act } from 'react';
import ReactDOM from 'react-dom/client';
import type { Asset } from '../storage/types';
import type { CompressedImageResult } from '../utils/imageCompression';
import { AssetUploader } from '../components/AssetUploader';
import { AssetDrawer } from '../components/AssetDrawer';

const mocks = vi.hoisted(() => ({
  compressImageFile: vi.fn(),
  formatCompressionNotice: vi.fn(),
  upsertAsset: vi.fn(),
  updateAssetBlob: vi.fn(),
  listAssets: vi.fn(),
  deleteAsset: vi.fn(),
}));

vi.mock('../utils/imageCompression', async () => {
  const actual = await vi.importActual<
    typeof import('../utils/imageCompression')
  >('../utils/imageCompression');
  return {
    ...actual,
    compressImageFile: mocks.compressImageFile,
    formatCompressionNotice: mocks.formatCompressionNotice,
  };
});

vi.mock('../storage/projectRepository', () => ({
  ProjectRepository: class {
    getAssetsRepo() {
      return Promise.resolve({
        upsertAsset: mocks.upsertAsset,
        updateAssetBlob: mocks.updateAssetBlob,
        listAssets: mocks.listAssets,
        deleteAsset: mocks.deleteAsset,
      });
    }
  },
}));

function deferred<T>() {
  // eslint-disable-next-line init-declarations
  let resolve!: (value: T) => void;
  // eslint-disable-next-line init-declarations
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

function makeCompressedResult(
  file: File,
  overrides: Partial<CompressedImageResult> = {},
): CompressedImageResult {
  return {
    file,
    compressed: true,
    originalBytes: 2_400_000,
    outputBytes: 480_000,
    originalMime: 'image/png',
    outputMime: 'image/jpeg',
    skipReason: null,
    width: 1600,
    height: 1000,
    ...overrides,
  };
}

function flushTimers(): Promise<void> {
  return new Promise(resolve => {
    setTimeout(resolve, 0);
  });
}

describe('compressione immagini su richiesta nel drawer asset', () => {
  const container = document.createElement('div');
  document.body.appendChild(container);
  let root: ReturnType<typeof ReactDOM.createRoot> | null = null;

  beforeEach(() => {
    vi.clearAllMocks();
    container.innerHTML = '';
    root = ReactDOM.createRoot(container);
    vi.spyOn(URL, 'createObjectURL').mockImplementation(() => 'blob:test');
    vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {
      // no-op nei test
    });
    mocks.listAssets.mockReturnValue([]);
  });

  afterEach(() => {
    act(() => {
      root?.unmount();
    });
    root = null;
    container.innerHTML = '';
    vi.restoreAllMocks();
  });

  it('AssetUploader carica il file originale senza comprimere', async () => {
    const sourceFile = new File(['original'], 'foto.png', {
      type: 'image/png',
    });
    const asset: Asset = {
      id: 'asset-1',
      type: 'image',
      name: 'foto.png',
      hash: 'hash-1',
      blob: sourceFile,
    };
    mocks.upsertAsset.mockResolvedValue(asset);
    let resolveReady: (() => void) | null = null;
    const ready = new Promise<void>(resolve => {
      resolveReady = resolve;
    });
    const onAssetReady = vi.fn(() => {
      resolveReady?.();
    });

    act(() => {
      root!.render(<AssetUploader onAssetReady={onAssetReady} />);
    });
    const input = container.querySelector(
      'input[type="file"]',
    ) as HTMLInputElement;
    expect(input).not.toBeNull();

    Object.defineProperty(input, 'files', {
      value: [sourceFile],
      configurable: true,
    });
    await act(async () => {
      input.dispatchEvent(new Event('change', { bubbles: true }));
      await ready;
    });

    expect(mocks.compressImageFile).not.toHaveBeenCalled();
    expect(mocks.upsertAsset).toHaveBeenCalledWith(sourceFile);
    expect(onAssetReady).toHaveBeenCalledWith(asset, 'blob:test');
    expect(container.textContent).not.toContain('Compressione');
  });

  it('il drag&drop nel drawer salva il file originale senza comprimere', async () => {
    const sourceFile = new File(['original'], 'drag.png', {
      type: 'image/png',
    });
    const asset: Asset = {
      id: 'asset-drag',
      type: 'image',
      name: 'drag.png',
      hash: 'hash-drag',
      blob: sourceFile,
    };
    mocks.upsertAsset.mockResolvedValue(asset);

    await act(async () => {
      root!.render(
        <AssetDrawer open onClose={vi.fn()} onInsertImage={vi.fn()} />,
      );
      await flushTimers();
    });

    const hint = Array.from(container.querySelectorAll('p')).find(node =>
      node.textContent?.includes('Trascina qui'),
    );
    const dropzone = hint?.parentElement;
    expect(dropzone).toBeTruthy();

    const dropEvent = new Event('drop', { bubbles: true, cancelable: true });
    Object.defineProperty(dropEvent, 'dataTransfer', {
      value: { files: [sourceFile], dropEffect: 'copy' },
    });
    await act(async () => {
      dropzone!.dispatchEvent(dropEvent);
      await flushTimers();
    });

    expect(mocks.compressImageFile).not.toHaveBeenCalled();
    expect(mocks.upsertAsset).toHaveBeenCalledWith(sourceFile);
    expect(container.textContent).toContain('drag.png');
  });

  it('click su Comprimi comprime, aggiorna il repository e l’anteprima', async () => {
    const sourceFile = new File([new Uint8Array(1000)], 'foto.png', {
      type: 'image/png',
    });
    const compressedFile = new File(['compressed-bytes'], 'foto.png', {
      type: 'image/jpeg',
    });
    const asset: Asset = {
      id: 'asset-photo',
      type: 'image',
      name: 'foto.png',
      hash: 'hash-old',
      blob: sourceFile,
    };
    const updatedAsset: Asset = {
      ...asset,
      hash: 'hash-new',
      blob: compressedFile,
    };
    const pending = deferred<CompressedImageResult>();
    mocks.listAssets.mockReturnValue([asset]);
    mocks.compressImageFile.mockReturnValue(pending.promise);
    mocks.formatCompressionNotice.mockReturnValue('Compresso: 2,4 MB → 480 KB');
    mocks.updateAssetBlob.mockResolvedValue(updatedAsset);
    // eslint-disable-next-line no-confusing-arrow
    vi.spyOn(URL, 'createObjectURL').mockImplementation(blob =>
      blob === compressedFile ? 'blob:compressed' : 'blob:original',
    );

    await act(async () => {
      root!.render(
        <AssetDrawer open onClose={vi.fn()} onInsertImage={vi.fn()} />,
      );
      await flushTimers();
    });

    const compressButton = container.querySelector(
      'button[aria-label="Comprimi foto.png"]',
    ) as HTMLButtonElement;
    expect(compressButton).not.toBeNull();
    expect(compressButton.disabled).toBe(false);

    act(() => {
      compressButton.click();
    });

    expect(mocks.compressImageFile).toHaveBeenCalledWith(sourceFile);
    expect(mocks.updateAssetBlob).not.toHaveBeenCalled();
    expect(compressButton.textContent).toContain('Compressione…');
    expect(compressButton.disabled).toBe(true);

    await act(async () => {
      pending.resolve(
        makeCompressedResult(compressedFile, {
          originalBytes: sourceFile.size,
          outputBytes: compressedFile.size,
        }),
      );
      await flushTimers();
    });

    expect(mocks.updateAssetBlob).toHaveBeenCalledWith(
      'asset-photo',
      compressedFile,
    );
    const preview = container.querySelector('img');
    expect(preview?.getAttribute('src')).toBe('blob:compressed');
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:original');
    expect(container.textContent).toContain('Compresso: 2,4 MB → 480 KB');
    expect(container.textContent).not.toContain('Compressione…');
  });

  it('se la nuova anteprima non è disponibile mantiene la vecchia senza revocarla', async () => {
    const sourceFile = new File([new Uint8Array(1000)], 'foto.png', {
      type: 'image/png',
    });
    const compressedFile = new File(['compressed-bytes'], 'foto.png', {
      type: 'image/jpeg',
    });
    const asset: Asset = {
      id: 'asset-nopreview',
      type: 'image',
      name: 'foto.png',
      hash: 'hash-old',
      blob: sourceFile,
    };
    mocks.listAssets.mockReturnValue([asset]);
    mocks.compressImageFile.mockResolvedValue(
      makeCompressedResult(compressedFile),
    );
    mocks.updateAssetBlob.mockResolvedValue({
      ...asset,
      hash: 'hash-new',
      blob: compressedFile,
    });
    // eslint-disable-next-line no-confusing-arrow
    vi.spyOn(URL, 'createObjectURL').mockImplementation(blob =>
      blob === sourceFile ? 'blob:original' : '',
    );

    await act(async () => {
      root!.render(
        <AssetDrawer open onClose={vi.fn()} onInsertImage={vi.fn()} />,
      );
      await flushTimers();
    });

    const compressButton = container.querySelector(
      'button[aria-label="Comprimi foto.png"]',
    ) as HTMLButtonElement;
    await act(async () => {
      compressButton.click();
      await flushTimers();
    });

    expect(mocks.updateAssetBlob).toHaveBeenCalledWith(
      'asset-nopreview',
      compressedFile,
    );
    expect(container.querySelector('img')?.getAttribute('src')).toBe(
      'blob:original',
    );
    expect(URL.revokeObjectURL).not.toHaveBeenCalledWith('blob:original');
  });

  it('mostra “Già ottimale” se la compressione non conviene', async () => {
    const sourceFile = new File(['tiny'], 'small.png', { type: 'image/png' });
    const asset: Asset = {
      id: 'asset-small',
      type: 'image',
      name: 'small.png',
      hash: 'hash-small',
      blob: sourceFile,
    };
    mocks.listAssets.mockReturnValue([asset]);
    mocks.compressImageFile.mockResolvedValue(
      makeCompressedResult(sourceFile, {
        compressed: false,
        skipReason: 'already-small',
        outputMime: 'image/png',
        originalBytes: sourceFile.size,
        outputBytes: sourceFile.size,
      }),
    );

    await act(async () => {
      root!.render(
        <AssetDrawer open onClose={vi.fn()} onInsertImage={vi.fn()} />,
      );
      await flushTimers();
    });

    const compressButton = container.querySelector(
      'button[aria-label="Comprimi small.png"]',
    ) as HTMLButtonElement;
    await act(async () => {
      compressButton.click();
      await flushTimers();
    });

    expect(mocks.compressImageFile).toHaveBeenCalledWith(sourceFile);
    expect(mocks.updateAssetBlob).not.toHaveBeenCalled();
    expect(container.textContent).toContain('Già ottimale');
    const preview = container.querySelector('img');
    expect(preview?.getAttribute('src')).toBe('blob:test');
  });

  it('mostra un errore leggibile se il salvataggio aggiornato fallisce', async () => {
    const sourceFile = new File([new Uint8Array(1000)], 'foto.png', {
      type: 'image/png',
    });
    const compressedFile = new File(['compressed-bytes'], 'foto.png', {
      type: 'image/jpeg',
    });
    const asset: Asset = {
      id: 'asset-err',
      type: 'image',
      name: 'foto.png',
      hash: 'hash-err',
      blob: sourceFile,
    };
    mocks.listAssets.mockReturnValue([asset]);
    mocks.compressImageFile.mockResolvedValue(
      makeCompressedResult(compressedFile),
    );
    mocks.formatCompressionNotice.mockReturnValue('Compresso: 2,4 MB → 480 KB');
    mocks.updateAssetBlob.mockRejectedValue(new Error('DB non disponibile'));

    await act(async () => {
      root!.render(
        <AssetDrawer open onClose={vi.fn()} onInsertImage={vi.fn()} />,
      );
      await flushTimers();
    });

    const compressButton = container.querySelector(
      'button[aria-label="Comprimi foto.png"]',
    ) as HTMLButtonElement;
    await act(async () => {
      compressButton.click();
      await flushTimers();
    });

    expect(mocks.updateAssetBlob).toHaveBeenCalled();
    expect(container.textContent).toContain('DB non disponibile');
    const preview = container.querySelector('img');
    expect(preview?.getAttribute('src')).toBe('blob:test');
  });

  it('disabilita il pulsante con spiegazione per SVG e GIF', async () => {
    const svgFile = new File(['<svg></svg>'], 'icon.svg', {
      type: 'image/svg+xml',
    });
    const asset: Asset = {
      id: 'asset-svg',
      type: 'svg',
      name: 'icon.svg',
      hash: 'hash-svg',
      blob: svgFile,
    };
    mocks.listAssets.mockReturnValue([asset]);

    await act(async () => {
      root!.render(
        <AssetDrawer open onClose={vi.fn()} onInsertImage={vi.fn()} />,
      );
      await flushTimers();
    });

    const compressButton = container.querySelector(
      'button[aria-label="Comprimi icon.svg"]',
    ) as HTMLButtonElement;
    expect(compressButton).not.toBeNull();
    expect(compressButton.disabled).toBe(true);
    expect(compressButton.title).toContain('SVG e GIF non vengono compressi');
    expect(mocks.compressImageFile).not.toHaveBeenCalled();
  });
});
