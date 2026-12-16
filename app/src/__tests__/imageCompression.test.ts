import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  JPEG_COMPRESSION_QUALITY,
  MAX_COMPRESS_DIMENSION,
  MAX_DECODE_PIXELS,
  MAX_DECODE_SIDE,
  SKIP_COMPRESS_BELOW_BYTES,
  chooseOutputMime,
  compressImageFile,
  computeTargetDimensions,
  decideImageCompression,
  formatCompressionNotice,
  isWithinDecodeBudget,
  readImageDimensionsFromHeader,
  resolveRasterMime,
  type CompressedImageResult,
} from '../utils/imageCompression';

function makeFile(name: string, type: string, sizeBytes: number): File {
  return new File([new Uint8Array(sizeBytes)], name, { type });
}

function writeUint32BE(bytes: Uint8Array, offset: number, value: number): void {
  bytes[offset] = (value >>> 24) & 0xff;
  bytes[offset + 1] = (value >>> 16) & 0xff;
  bytes[offset + 2] = (value >>> 8) & 0xff;
  bytes[offset + 3] = value & 0xff;
}

function writeUint32LE(bytes: Uint8Array, offset: number, value: number): void {
  bytes[offset] = value & 0xff;
  bytes[offset + 1] = (value >>> 8) & 0xff;
  bytes[offset + 2] = (value >>> 16) & 0xff;
  bytes[offset + 3] = (value >>> 24) & 0xff;
}

function makePngHeaderBytes(
  width: number,
  height: number,
): Uint8Array<ArrayBuffer> {
  const bytes = new Uint8Array(24);
  bytes.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a], 0);
  bytes.set([0, 0, 0, 13], 8);
  bytes.set([0x49, 0x48, 0x44, 0x52], 12);
  writeUint32BE(bytes, 16, width);
  writeUint32BE(bytes, 20, height);
  return bytes;
}

function makePngHeaderFile(
  width: number,
  height: number,
  name = 'image.png',
): File {
  return new File([makePngHeaderBytes(width, height)], name, {
    type: 'image/png',
  });
}

function makeJpegHeaderBytes(
  width: number,
  height: number,
  orientation?: number,
): Uint8Array<ArrayBuffer> {
  const parts: number[] = [0xff, 0xd8];
  if (typeof orientation !== 'undefined') {
    const exifPayload = [
      0x45,
      0x78,
      0x69,
      0x66,
      0x00,
      0x00,
      0x49,
      0x49,
      0x2a,
      0x00,
      0x08,
      0x00,
      0x00,
      0x00,
      0x01,
      0x00,
      0x12,
      0x01,
      0x03,
      0x00,
      0x01,
      0x00,
      0x00,
      0x00,
      orientation,
      0x00,
      0x00,
      0x00,
      0x00,
      0x00,
      0x00,
      0x00,
    ];
    const segmentLength = exifPayload.length + 2;
    parts.push(
      0xff,
      0xe1,
      (segmentLength >> 8) & 0xff,
      segmentLength & 0xff,
      ...exifPayload,
    );
  }
  parts.push(
    0xff,
    0xc0,
    0x00,
    0x11,
    0x08,
    (height >> 8) & 0xff,
    height & 0xff,
    (width >> 8) & 0xff,
    width & 0xff,
    ...new Array(10).fill(0),
  );
  return Uint8Array.from(parts);
}

function makeJpegHeaderFile(
  width: number,
  height: number,
  orientation?: number,
): File {
  return new File(
    [makeJpegHeaderBytes(width, height, orientation)],
    'foto.jpg',
    {
      type: 'image/jpeg',
    },
  );
}

function makeWebpHeaderBytes(
  kind: 'VP8 ' | 'VP8L' | 'VP8X',
  width: number,
  height: number,
): Uint8Array<ArrayBuffer> {
  const length = kind === 'VP8L' ? 25 : 30;
  const bytes = new Uint8Array(length);
  bytes.set([0x52, 0x49, 0x46, 0x46], 0);
  bytes.set([0x57, 0x45, 0x42, 0x50], 8);
  bytes.set(
    [
      kind.charCodeAt(0),
      kind.charCodeAt(1),
      kind.charCodeAt(2),
      kind.charCodeAt(3),
    ],
    12,
  );
  if (kind === 'VP8 ') {
    bytes.set([0x9d, 0x01, 0x2a], 23);
    const w = width & 0x3fff;
    const h = height & 0x3fff;
    bytes[26] = w & 0xff;
    bytes[27] = (w >> 8) & 0xff;
    bytes[28] = h & 0xff;
    bytes[29] = (h >> 8) & 0xff;
  } else if (kind === 'VP8L') {
    bytes[20] = 0x2f;
    const bits = width - 1 + (height - 1) * 0x4000;
    writeUint32LE(bytes, 21, bits);
  } else {
    bytes[16] = 10;
    const w = width - 1;
    const h = height - 1;
    bytes[24] = w & 0xff;
    bytes[25] = (w >> 8) & 0xff;
    bytes[26] = (w >> 16) & 0xff;
    bytes[27] = h & 0xff;
    bytes[28] = (h >> 8) & 0xff;
    bytes[29] = (h >> 16) & 0xff;
  }
  return bytes;
}

function stubCreateImageBitmap(width: number, height: number) {
  const bitmap = {
    width,
    height,
    close: vi.fn(),
  } as unknown as ImageBitmap;
  const mock = vi.fn(() => Promise.resolve(bitmap));
  vi.stubGlobal('createImageBitmap', mock);
  return { bitmap, mock };
}

interface CanvasMockOptions {
  hasAlpha?: boolean;
  outputBlob?: Blob | null;
}

function setupCanvasMock(options: CanvasMockOptions = {}) {
  const drawCalls: Array<{
    source: unknown;
    dx: number;
    dy: number;
    dw: number;
    dh: number;
  }> = [];
  const sizes: Array<{ width: number; height: number }> = [];
  const toBlobCalls: Array<{
    type: string | undefined;
    quality: number | undefined;
    width: number;
    height: number;
  }> = [];
  const ctx = {
    imageSmoothingEnabled: false,
    imageSmoothingQuality: 'low',
    drawImage: vi.fn(
      (source: unknown, dx: number, dy: number, dw: number, dh: number) => {
        drawCalls.push({ source, dx, dy, dw, dh });
      },
    ),
    getImageData: vi.fn(
      (_x: number, _y: number, width: number, height: number) => {
        const data = new Uint8ClampedArray(width * height * 4);
        data.fill(255);
        if (options.hasAlpha) {
          data[3] = 0;
        }
        return { data, width, height };
      },
    ),
  };

  const getContextImpl = function getContextImpl(this: HTMLCanvasElement) {
    sizes.push({ width: this.width, height: this.height });
    return ctx;
  };
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(
    getContextImpl as unknown as HTMLCanvasElement['getContext'],
  );

  const toBlobImpl = function toBlobImpl(
    this: HTMLCanvasElement,
    callback: BlobCallback,
    type?: string,
    quality?: number,
  ) {
    toBlobCalls.push({ type, quality, width: this.width, height: this.height });
    const blob =
      typeof options.outputBlob === 'undefined'
        ? new Blob(['compressed'], { type: type ?? 'image/jpeg' })
        : options.outputBlob;
    callback(blob);
  };
  vi.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation(
    toBlobImpl as unknown as HTMLCanvasElement['toBlob'],
  );

  return { ctx, drawCalls, sizes, toBlobCalls };
}

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('imageCompression — logica decisionale', () => {
  it('non comprime SVG e GIF', () => {
    expect(
      resolveRasterMime({ type: 'image/svg+xml', name: 'icon.svg' }),
    ).toBeNull();
    expect(
      resolveRasterMime({ type: 'image/gif', name: 'anim.gif' }),
    ).toBeNull();
    expect(
      decideImageCompression({
        mimeType: 'image/svg+xml',
        sizeBytes: 5_000_000,
        width: 4000,
        height: 4000,
      }),
    ).toEqual({ action: 'skip', reason: 'non-raster' });
    expect(
      decideImageCompression({
        mimeType: 'image/gif',
        sizeBytes: 5_000_000,
        width: 4000,
        height: 4000,
      }),
    ).toEqual({ action: 'skip', reason: 'non-raster' });
  });

  it('riconosce il formato raster anche dall’estensione', () => {
    expect(resolveRasterMime({ type: '', name: 'foto.JPG' })).toBe(
      'image/jpeg',
    );
    expect(resolveRasterMime({ type: '', name: 'logo.png' })).toBe('image/png');
    expect(resolveRasterMime({ type: 'image/jpg', name: 'foto' })).toBe(
      'image/jpeg',
    );
    expect(resolveRasterMime({ type: '', name: 'icon.svg' })).toBeNull();
  });

  it('lascia intatte le immagini già piccole ed entro il lato massimo', () => {
    const decision = decideImageCompression({
      mimeType: 'image/jpeg',
      sizeBytes: SKIP_COMPRESS_BELOW_BYTES - 1,
      width: 1200,
      height: 800,
    });
    expect(decision).toEqual({ action: 'skip', reason: 'already-small' });
  });

  it('comprime JPEG grandi ridimensionando a 1600px in JPEG 0.82', () => {
    const decision = decideImageCompression({
      mimeType: 'image/jpeg',
      sizeBytes: 2_000_000,
      width: 3200,
      height: 1800,
    });
    expect(decision).toEqual({
      action: 'compress',
      targetWidth: MAX_COMPRESS_DIMENSION,
      targetHeight: 900,
      outputMime: 'image/jpeg',
      quality: JPEG_COMPRESSION_QUALITY,
    });
  });

  it('comprime anche solo per peso eccessivo senza ridimensionare', () => {
    const decision = decideImageCompression({
      mimeType: 'image/jpeg',
      sizeBytes: SKIP_COMPRESS_BELOW_BYTES + 1,
      width: 800,
      height: 600,
    });
    expect(decision).toEqual({
      action: 'compress',
      targetWidth: 800,
      targetHeight: 600,
      outputMime: 'image/jpeg',
      quality: JPEG_COMPRESSION_QUALITY,
    });
  });

  it('comprime anche solo per dimensioni eccessive con pochi byte', () => {
    const decision = decideImageCompression({
      mimeType: 'image/png',
      sizeBytes: 1000,
      width: 4000,
      height: 2000,
      hasAlpha: true,
    });
    expect(decision).toEqual({
      action: 'compress',
      targetWidth: MAX_COMPRESS_DIMENSION,
      targetHeight: 800,
      outputMime: 'image/png',
      quality: null,
    });
  });

  it('PNG con trasparenza resta PNG, PNG opaco diventa JPEG', () => {
    expect(chooseOutputMime('image/png', true)).toBe('image/png');
    expect(chooseOutputMime('image/png', false)).toBe('image/jpeg');
    expect(chooseOutputMime('image/webp', false)).toBe('image/jpeg');
    expect(chooseOutputMime('image/webp', true)).toBe('image/png');
    expect(chooseOutputMime('image/jpeg', true)).toBe('image/jpeg');
  });

  it('mantiene le proporzioni e non ingrandisce mai', () => {
    expect(computeTargetDimensions(4000, 1000)).toEqual({
      width: 1600,
      height: 400,
    });
    expect(computeTargetDimensions(1000, 4000)).toEqual({
      width: 400,
      height: 1600,
    });
    expect(computeTargetDimensions(800, 600)).toEqual({
      width: 800,
      height: 600,
    });
  });
});

describe('imageCompression — pipeline e fallback', () => {
  it('lascia intatti SVG e GIF senza decodificarli', async () => {
    const svg = makeFile('icon.svg', 'image/svg+xml', 400_000);
    const gif = makeFile('anim.gif', 'image/gif', 400_000);
    const bitmaps = stubCreateImageBitmap(4000, 4000);

    const svgResult = await compressImageFile(svg);
    const gifResult = await compressImageFile(gif);

    expect(svgResult.compressed).toBe(false);
    expect(svgResult.file).toBe(svg);
    expect(svgResult.skipReason).toBe('non-raster');
    expect(gifResult.compressed).toBe(false);
    expect(gifResult.file).toBe(gif);
    expect(gifResult.skipReason).toBe('non-raster');
    expect(bitmaps.mock).not.toHaveBeenCalled();
  });

  it('lascia intatto un file raster già piccolo senza creare canvas', async () => {
    stubCreateImageBitmap(800, 600);
    const getContextSpy = vi.spyOn(HTMLCanvasElement.prototype, 'getContext');
    const file = makeFile('small.jpg', 'image/jpeg', 50_000);

    const result = await compressImageFile(file);

    expect(result.compressed).toBe(false);
    expect(result.file).toBe(file);
    expect(result.skipReason).toBe('already-small');
    expect(getContextSpy).not.toHaveBeenCalled();
  });

  it('comprime un JPEG grande in JPEG con nome originale e MIME corretto', async () => {
    const { mock: bitmapMock } = stubCreateImageBitmap(3200, 1800);
    const canvas = setupCanvasMock({
      outputBlob: new Blob(['small-jpeg'], { type: 'image/jpeg' }),
    });
    const file = makeFile('vacanze.jpg', 'image/jpeg', 2_000_000);

    const result = await compressImageFile(file);

    expect(bitmapMock).toHaveBeenCalledWith(file, {
      imageOrientation: 'from-image',
    });
    expect(result.compressed).toBe(true);
    expect(result.file).not.toBe(file);
    expect(result.file.name).toBe('vacanze.jpg');
    expect(result.file.type).toBe('image/jpeg');
    expect(result.outputMime).toBe('image/jpeg');
    expect(result.width).toBe(1600);
    expect(result.height).toBe(900);
    expect(result.outputBytes).toBe(result.file.size);
    expect(canvas.sizes).toEqual([{ width: 1600, height: 900 }]);
    expect(canvas.drawCalls).toHaveLength(1);
    expect(canvas.drawCalls[0]).toMatchObject({
      dx: 0,
      dy: 0,
      dw: 1600,
      dh: 900,
    });
    expect(canvas.toBlobCalls[0]).toMatchObject({
      type: 'image/jpeg',
      quality: JPEG_COMPRESSION_QUALITY,
    });
    expect(canvas.ctx.getImageData).not.toHaveBeenCalled();
  });

  it('converte in JPEG un PNG opaco mantenendo il nome file', async () => {
    stubCreateImageBitmap(3200, 1600);
    setupCanvasMock({
      hasAlpha: false,
      outputBlob: new Blob(['small-jpeg'], { type: 'image/jpeg' }),
    });
    const file = makeFile('logo.png', 'image/png', 800_000);

    const result = await compressImageFile(file);

    expect(result.compressed).toBe(true);
    expect(result.outputMime).toBe('image/jpeg');
    expect(result.file.name).toBe('logo.png');
    expect(result.file.type).toBe('image/jpeg');
  });

  it('mantiene PNG un PNG con trasparenza', async () => {
    stubCreateImageBitmap(2000, 1000);
    const canvas = setupCanvasMock({
      hasAlpha: true,
      outputBlob: new Blob(['small-png'], { type: 'image/png' }),
    });
    const file = makeFile('logo-trasparente.png', 'image/png', 800_000);

    const result = await compressImageFile(file);

    expect(result.compressed).toBe(true);
    expect(result.outputMime).toBe('image/png');
    expect(result.file.type).toBe('image/png');
    expect(canvas.toBlobCalls[0]).toMatchObject({ type: 'image/png' });
    expect(canvas.toBlobCalls[0]?.quality).toBeUndefined();
    expect(canvas.ctx.getImageData).toHaveBeenCalled();
  });

  it('torna al file originale se la decodifica fallisce', async () => {
    vi.stubGlobal(
      'createImageBitmap',
      vi.fn(() => Promise.reject(new Error('decode error'))),
    );
    vi.spyOn(URL, 'createObjectURL').mockImplementation(() => {
      throw new Error('no object url');
    });
    const file = makeFile('rotto.jpg', 'image/jpeg', 800_000);

    const result = await compressImageFile(file);

    expect(result.compressed).toBe(false);
    expect(result.file).toBe(file);
    expect(result.skipReason).toBe('decode-failed');
  });

  it('torna al file originale in ambiente senza canvas 2D', async () => {
    stubCreateImageBitmap(3200, 1800);
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(
      (() => null) as unknown as HTMLCanvasElement['getContext'],
    );
    const file = makeFile('foto.jpg', 'image/jpeg', 800_000);

    const result = await compressImageFile(file);

    expect(result.compressed).toBe(false);
    expect(result.file).toBe(file);
    expect(result.skipReason).toBe('canvas-unavailable');
  });

  it('torna al file originale se toBlob non produce un blob', async () => {
    stubCreateImageBitmap(3200, 1800);
    setupCanvasMock({ outputBlob: null });
    const file = makeFile('foto.jpg', 'image/jpeg', 800_000);

    const result = await compressImageFile(file);

    expect(result.compressed).toBe(false);
    expect(result.file).toBe(file);
    expect(result.skipReason).toBe('encode-failed');
  });

  it('torna al file originale se il risultato non è più piccolo', async () => {
    stubCreateImageBitmap(3200, 1800);
    setupCanvasMock({
      outputBlob: new Blob([new Uint8Array(800_000)], { type: 'image/jpeg' }),
    });
    const file = makeFile('foto.jpg', 'image/jpeg', 800_000);

    const result = await compressImageFile(file);

    expect(result.compressed).toBe(false);
    expect(result.file).toBe(file);
    expect(result.skipReason).toBe('not-smaller');
  });

  it('legge le dimensioni dall’header PNG senza decodificare', async () => {
    const info = await readImageDimensionsFromHeader(
      makePngHeaderFile(3200, 1800),
    );
    expect(info).toEqual({ mime: 'image/png', width: 3200, height: 1800 });

    const bitmap = stubCreateImageBitmap(1600, 900);
    const result = await compressImageFile(makePngHeaderFile(800, 600));
    expect(result.compressed).toBe(false);
    expect(result.skipReason).toBe('already-small');
    expect(bitmap.mock).not.toHaveBeenCalled();
  });

  it('legge le dimensioni dall’header JPEG e l’orientamento EXIF', async () => {
    const normal = await readImageDimensionsFromHeader(
      makeJpegHeaderFile(3200, 1800),
    );
    expect(normal).toMatchObject({
      mime: 'image/jpeg',
      width: 3200,
      height: 1800,
    });
    expect(normal?.orientation).toBeUndefined();

    const rotated = await readImageDimensionsFromHeader(
      makeJpegHeaderFile(3200, 1800, 6),
    );
    expect(rotated).toMatchObject({
      mime: 'image/jpeg',
      width: 3200,
      height: 1800,
      orientation: 6,
    });
  });

  it('legge le dimensioni dall’header WebP VP8/VP8L/VP8X', async () => {
    const vp8 = await readImageDimensionsFromHeader(
      new File([makeWebpHeaderBytes('VP8 ', 2000, 1000)], 'a.webp', {
        type: 'image/webp',
      }),
    );
    const vp8l = await readImageDimensionsFromHeader(
      new File([makeWebpHeaderBytes('VP8L', 333, 444)], 'b.webp', {
        type: 'image/webp',
      }),
    );
    const vp8x = await readImageDimensionsFromHeader(
      new File([makeWebpHeaderBytes('VP8X', 5000, 2500)], 'c.webp', {
        type: 'image/webp',
      }),
    );
    expect(vp8).toMatchObject({
      mime: 'image/webp',
      width: 2000,
      height: 1000,
    });
    expect(vp8l).toMatchObject({ mime: 'image/webp', width: 333, height: 444 });
    expect(vp8x).toMatchObject({
      mime: 'image/webp',
      width: 5000,
      height: 2500,
    });
  });

  it('rifiuta header enormi senza chiamare il decoder', async () => {
    const bitmaps = stubCreateImageBitmap(1600, 900);
    const bomb = makePngHeaderFile(MAX_DECODE_SIDE + 1, MAX_DECODE_SIDE + 1);
    const result = await compressImageFile(bomb);
    expect(result.compressed).toBe(false);
    expect(result.file).toBe(bomb);
    expect(result.skipReason).toBe('dimensions-too-large');
    expect(bitmaps.mock).not.toHaveBeenCalled();
  });

  it('rifiuta per lato o pixel oltre il budget di decodifica', async () => {
    expect(isWithinDecodeBudget(4000, 10000)).toBe(true);
    expect(isWithinDecodeBudget(4000, 10001)).toBe(false);
    expect(isWithinDecodeBudget(MAX_DECODE_SIDE, 100)).toBe(true);
    expect(isWithinDecodeBudget(MAX_DECODE_SIDE + 1, 100)).toBe(false);
    expect(MAX_DECODE_PIXELS).toBe(40_000_000);

    const bitmaps = stubCreateImageBitmap(1600, 900);
    const sideBomb = makePngHeaderFile(MAX_DECODE_SIDE + 1, 100);
    const result = await compressImageFile(sideBomb);
    expect(result.skipReason).toBe('dimensions-too-large');
    expect(bitmaps.mock).not.toHaveBeenCalled();
  });

  it('usa resizeWidth/resizeHeight su createImageBitmap quando l’header è noto', async () => {
    const bitmap = { width: 1600, height: 900, close: vi.fn() };
    const bitmapMock = vi.fn(() =>
      Promise.resolve(bitmap as unknown as ImageBitmap),
    );
    vi.stubGlobal('createImageBitmap', bitmapMock);
    setupCanvasMock({
      outputBlob: new Blob(['x'], { type: 'image/jpeg' }),
    });
    const file = makePngHeaderFile(3200, 1800);

    const result = await compressImageFile(file);

    expect(bitmapMock).toHaveBeenCalledWith(file, {
      imageOrientation: 'from-image',
      resizeWidth: 1600,
      resizeHeight: 900,
      resizeQuality: 'high',
    });
    expect(result.compressed).toBe(true);
    expect(result.width).toBe(1600);
    expect(result.height).toBe(900);
  });

  it('applica l’orientamento EXIF anche alle dimensioni di resize', async () => {
    const bitmap = { width: 900, height: 1600, close: vi.fn() };
    const bitmapMock = vi.fn(() =>
      Promise.resolve(bitmap as unknown as ImageBitmap),
    );
    vi.stubGlobal('createImageBitmap', bitmapMock);
    setupCanvasMock({ outputBlob: new Blob(['x'], { type: 'image/jpeg' }) });
    const file = makeJpegHeaderFile(3200, 1800, 6);

    const result = await compressImageFile(file);

    expect(bitmapMock).toHaveBeenCalledWith(
      file,
      expect.objectContaining({ resizeWidth: 900, resizeHeight: 1600 }),
    );
    expect(result.width).toBe(900);
    expect(result.height).toBe(1600);
  });

  it('applica il limite dopo il decode se l’header non è riconoscibile', async () => {
    const bitmap = { width: 13000, height: 100, close: vi.fn() };
    const bitmapMock = vi.fn(() =>
      Promise.resolve(bitmap as unknown as ImageBitmap),
    );
    vi.stubGlobal('createImageBitmap', bitmapMock);
    const file = makeFile('misterioso.png', 'image/png', 400_000);

    const result = await compressImageFile(file);

    expect(bitmapMock).toHaveBeenCalled();
    expect(result.compressed).toBe(false);
    expect(result.file).toBe(file);
    expect(result.skipReason).toBe('dimensions-too-large');
    expect(bitmap.close).toHaveBeenCalled();
  });

  it('formatta la nota solo quando il file è stato compresso', () => {
    const base: CompressedImageResult = {
      file: makeFile('foto.jpg', 'image/jpeg', 1000),
      compressed: false,
      originalBytes: 2_400_000,
      outputBytes: 480_000,
      originalMime: 'image/jpeg',
      outputMime: 'image/jpeg',
      skipReason: 'already-small',
      width: null,
      height: null,
    };
    expect(formatCompressionNotice(base)).toBeNull();
    expect(
      formatCompressionNotice({
        ...base,
        compressed: true,
        skipReason: null,
      }),
    ).toBe('Compresso: 2,3 MB → 469 KB');
  });
});
