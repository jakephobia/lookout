import { act, type ReactNode } from 'react';
import ReactDOM from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ElementRenderer } from '../canvas/ElementRenderer';
import {
  getAssetImageUrl,
  resetAssetImageUrlCache,
  subscribeAssetImageUpdates,
} from '../utils/assetImageResolver';
import type { CanvasElement } from '../store/types';
import type { Asset } from '../storage/types';

const mocks = vi.hoisted(() => ({
  assets: [] as Asset[],
}));

vi.mock('../storage/projectRepository', () => ({
  ProjectRepository: class {
    getAssetsRepo() {
      return Promise.resolve({
        listAssets: () => mocks.assets,
      });
    }
  },
}));

vi.mock('react-konva', async () => {
  const ReactModule = await import('react');
  const createNode = (name: string) =>
    ReactModule.forwardRef<HTMLDivElement, Record<string, unknown>>(
      (props, ref) => {
        const image = props.image as { src?: string } | undefined;
        return ReactModule.createElement('div', {
          ref,
          'data-testid': `konva-${name}`,
          ...(image?.src ? { 'data-img-src': image.src } : {}),
          children: props.children as ReactNode,
        });
      },
    );
  return {
    Group: createNode('group'),
    Image: createNode('image'),
    Rect: createNode('rect'),
    Text: createNode('text'),
  };
});

function flush(): Promise<void> {
  return new Promise(resolve => {
    setTimeout(resolve, 0);
  });
}

function makeImageElement(assetId: string): CanvasElement {
  return {
    id: 'el-image',
    type: 'IMAGE',
    x: 0,
    y: 0,
    width: 100,
    height: 100,
    rotation: 0,
    zIndex: 0,
    scaleX: 1,
    scaleY: 1,
    opacity: 1,
    locked: false,
    visible: true,
    text: '',
    imageSrc: null,
    cornerRadius: 0,
    label: '',
    fill: '#ffffff',
    stroke: '#cbd5e1',
    strokeWidth: 1,
    borderStyle: 'solid',
    assetId,
  };
}

class FakeImage {
  onload: (() => void) | null = null;

  onerror: (() => void) | null = null;

  naturalWidth = 10;

  naturalHeight = 10;

  width = 10;

  height = 10;

  private currentSrc = '';

  get src(): string {
    return this.currentSrc;
  }

  set src(value: string) {
    this.currentSrc = value;
    if (value) {
      setTimeout(() => {
        this.onload?.();
      }, 0);
    }
  }
}

describe('refresh immagine asset dopo compressione', () => {
  const blobOld = new Blob(['old'], { type: 'image/png' });
  const blobNew = new Blob(['new'], { type: 'image/jpeg' });
  const container = document.createElement('div');
  document.body.appendChild(container);
  let root: ReturnType<typeof ReactDOM.createRoot> | null = null;

  beforeEach(() => {
    mocks.assets = [];
    container.innerHTML = '';
    root = ReactDOM.createRoot(container);
    vi.stubGlobal('Image', FakeImage);
    vi.spyOn(URL, 'createObjectURL').mockImplementation(blob => {
      if (blob === blobNew) {
        return 'blob:new';
      }
      return 'blob:old';
    });
    vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {
      // no-op nei test
    });
    resetAssetImageUrlCache();
  });

  afterEach(() => {
    act(() => {
      root?.unmount();
    });
    root = null;
    container.innerHTML = '';
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('notifica i sottoscrittori al reset e supporta unsubscribe', () => {
    const listener = vi.fn();
    const unsubscribe = subscribeAssetImageUpdates(listener);
    resetAssetImageUrlCache();
    expect(listener).toHaveBeenCalledTimes(1);
    unsubscribe();
    resetAssetImageUrlCache();
    expect(listener).toHaveBeenCalledTimes(1);
  });

  it('ri-risolve il blob aggiornato per un ImageElement già montato', async () => {
    mocks.assets = [
      {
        id: 'asset-1',
        type: 'image',
        name: 'foto.png',
        hash: 'hash-old',
        blob: blobOld,
      },
    ];

    await act(async () => {
      root!.render(
        <ElementRenderer
          element={makeImageElement('asset-1')}
          registerNode={vi.fn()}
          unregisterNode={vi.fn()}
          onSelect={vi.fn()}
          onDragEnd={vi.fn()}
        />,
      );
      await flush();
      await flush();
    });

    expect(
      container.querySelector('[data-testid="konva-image"]'),
    ).not.toBeNull();
    expect(
      container
        .querySelector('[data-testid="konva-image"]')
        ?.getAttribute('data-img-src'),
    ).toBe('blob:old');
    expect(URL.createObjectURL).toHaveBeenCalledWith(blobOld);

    mocks.assets = [
      {
        id: 'asset-1',
        type: 'image',
        name: 'foto.png',
        hash: 'hash-new',
        blob: blobNew,
      },
    ];
    await act(async () => {
      resetAssetImageUrlCache();
      await flush();
      await flush();
    });

    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:old');
    expect(URL.createObjectURL).toHaveBeenCalledWith(blobNew);
    expect(
      container
        .querySelector('[data-testid="konva-image"]')
        ?.getAttribute('data-img-src'),
    ).toBe('blob:new');
  });

  it('ignora risoluzioni obsolete completate dopo un reset', async () => {
    mocks.assets = [
      {
        id: 'asset-lento',
        type: 'image',
        name: 'lento.png',
        hash: 'hash',
        blob: blobOld,
      },
    ];
    const getUrl = getAssetImageUrl('asset-lento');
    resetAssetImageUrlCache();
    await expect(getUrl).resolves.toBeNull();
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:old');
  });
});
