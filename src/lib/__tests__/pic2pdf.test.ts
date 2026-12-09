import { PDFDocument } from 'pdf-lib';
import { describe, expect, it } from 'vitest';
import { parseExifOrientationFromBuffer } from '../exif';
import {
  classifyIncomingFiles,
  formatBytes,
  sanitizePdfFilename,
} from '../fileValidation';
import {
  computePagePlacement,
  computeScaledDimensions,
  estimatePdfByteSize,
  getRotatedDimensions,
} from '../imageSizing';
import { PdfDocumentSession } from '../pdfCore';
import { applyScanFilterToPixels } from '../scanFilter';

function buildMinimalExifJpeg(orientation: number, littleEndian: boolean): ArrayBuffer {
  const buf = new ArrayBuffer(64);
  const view = new DataView(buf);
  // JPEG SOI
  view.setUint16(0, 0xffd8, false);
  // APP1 marker + length
  view.setUint16(2, 0xffe1, false);
  view.setUint16(4, 34, false);
  // "Exif\0\0"
  view.setUint32(6, 0x45786966, false);
  view.setUint16(10, 0x0000, false);
  // TIFF header at offset 12
  const tiff = 12;
  view.setUint16(tiff, littleEndian ? 0x4949 : 0x4d4d, false);
  view.setUint16(tiff + 2, 0x002a, littleEndian);
  view.setUint32(tiff + 4, 8, littleEndian);
  // IFD0 at tiff + 8 = 20
  view.setUint16(20, 1, littleEndian); // 1 entry
  view.setUint16(22, 0x0112, littleEndian); // Orientation tag
  view.setUint16(24, 3, littleEndian); // SHORT
  view.setUint32(26, 1, littleEndian); // count
  view.setUint16(30, orientation, littleEndian); // value
  return buf;
}

// 1x1 transparent PNG bytes
const ONE_BY_ONE_PNG = Uint8Array.from([
  137, 80, 78, 71, 13, 10, 26, 10, 0, 0, 0, 13, 73, 72, 68, 82, 0, 0, 0, 1, 0,
  0, 0, 1, 8, 6, 0, 0, 0, 31, 21, 196, 137, 0, 0, 0, 13, 73, 68, 65, 84, 120,
  156, 99, 96, 248, 207, 192, 80, 15, 0, 4, 133, 1, 128, 132, 169, 140, 194, 0,
  0, 0, 0, 73, 69, 78, 68, 174, 66, 96, 130,
]);

describe('fileValidation', () => {
  it('preserves exact picker order and filters unsupported files', () => {
    const f1 = new File([new Uint8Array([1, 2])], 'z-last-alphabetically.jpg', {
      type: 'image/jpeg',
    });
    const f2 = new File([new Uint8Array([1, 2])], 'a-first-alphabetically.png', {
      type: 'image/png',
    });
    const f3 = new File([new Uint8Array([1, 2])], 'notes.txt', { type: 'text/plain' });
    const f4 = new File([new Uint8Array([1, 2])], 'vector.svg', {
      type: 'image/svg+xml',
    });
    const f5 = new File([new Uint8Array([1, 2])], 'middle.webp', {
      type: 'image/webp',
    });

    const { accepted, rejected } = classifyIncomingFiles([f1, f3, f2, f4, f5]);
    expect(accepted.map((f) => f.name)).toEqual([
      'z-last-alphabetically.jpg',
      'a-first-alphabetically.png',
      'middle.webp',
    ]);
    expect(rejected.map((r) => r.name)).toEqual(['notes.txt', 'vector.svg']);
  });

  it('sanitizes filenames and ensures .pdf extension', () => {
    expect(sanitizePdfFilename('  my:scan/2026  ')).toBe('my-scan-2026.pdf');
    expect(sanitizePdfFilename('report.PDF')).toBe('report.PDF');
    expect(sanitizePdfFilename('')).toBe('images.pdf');
  });

  it('formats byte sizes readably', () => {
    expect(formatBytes(0)).toBe('0 B');
    expect(formatBytes(512)).toBe('512 B');
    expect(formatBytes(1536)).toBe('1.5 KB');
    expect(formatBytes(5 * 1024 * 1024)).toBe('5.0 MB');
  });
});

describe('exif', () => {
  it('parses EXIF orientation in both endiannesses', () => {
    expect(parseExifOrientationFromBuffer(buildMinimalExifJpeg(6, true))).toBe(6);
    expect(parseExifOrientationFromBuffer(buildMinimalExifJpeg(8, false))).toBe(8);
  });

  it('returns 1 for non-JPEG buffers', () => {
    expect(parseExifOrientationFromBuffer(ONE_BY_ONE_PNG.buffer)).toBe(1);
  });
});

describe('imageSizing', () => {
  it('chooses automatic orientation per image and preserves aspect ratio', () => {
    const landscape = computePagePlacement({
      imageWidth: 4000,
      imageHeight: 2000,
      pageSize: 'a4',
      orientation: 'auto',
      fitToPage: true,
      margin: 'small',
    });
    expect(landscape.pageWidth).toBeGreaterThan(landscape.pageHeight);
    expect(landscape.drawWidth / landscape.drawHeight).toBeCloseTo(2, 4);

    const portrait = computePagePlacement({
      imageWidth: 2000,
      imageHeight: 4000,
      pageSize: 'letter',
      orientation: 'auto',
      fitToPage: true,
      margin: 'none',
    });
    expect(portrait.pageHeight).toBeGreaterThan(portrait.pageWidth);
    expect(portrait.drawWidth / portrait.drawHeight).toBeCloseTo(0.5, 4);
  });

  it('scales dimensions down inside maxLongEdge without upscaling small images', () => {
    expect(computeScaledDimensions(4000, 3000, 2000)).toEqual({
      width: 2000,
      height: 1500,
      wasScaled: true,
    });
    expect(computeScaledDimensions(800, 600, 2000)).toEqual({
      width: 800,
      height: 600,
      wasScaled: false,
    });
  });

  it('swaps dimensions on 90 and 270 degree rotations', () => {
    expect(getRotatedDimensions(1200, 800, 0)).toEqual({ width: 1200, height: 800 });
    expect(getRotatedDimensions(1200, 800, 90)).toEqual({ width: 800, height: 1200 });
    expect(getRotatedDimensions(1200, 800, 180)).toEqual({ width: 1200, height: 800 });
    expect(getRotatedDimensions(1200, 800, 270)).toEqual({ width: 800, height: 1200 });
  });

  it('places 2-up and 4-up images into non-overlapping slots preserving aspect ratio', () => {
    const topSlot = computePagePlacement({
      imageWidth: 1600,
      imageHeight: 900,
      pageSize: 'a4',
      orientation: 'portrait',
      fitToPage: true,
      margin: 'small',
      imagesPerPage: 2,
      slotIndex: 0,
      showPageNumbers: true,
    });
    const bottomSlot = computePagePlacement({
      imageWidth: 1600,
      imageHeight: 900,
      pageSize: 'a4',
      orientation: 'portrait',
      fitToPage: true,
      margin: 'small',
      imagesPerPage: 2,
      slotIndex: 1,
      showPageNumbers: true,
    });
    expect(topSlot.drawY).toBeGreaterThan(bottomSlot.drawY + bottomSlot.drawHeight);
    expect(topSlot.drawWidth / topSlot.drawHeight).toBeCloseTo(16 / 9, 3);
    expect(bottomSlot.drawY).toBeGreaterThanOrEqual(36); // clears footer space + margin

    const q0 = computePagePlacement({
      imageWidth: 1000,
      imageHeight: 1000,
      pageSize: 'letter',
      orientation: 'portrait',
      fitToPage: true,
      margin: 'small',
      imagesPerPage: 4,
      slotIndex: 0,
    });
    const q1 = computePagePlacement({
      imageWidth: 1000,
      imageHeight: 1000,
      pageSize: 'letter',
      orientation: 'portrait',
      fitToPage: true,
      margin: 'small',
      imagesPerPage: 4,
      slotIndex: 1,
    });
    expect(q1.drawX).toBeGreaterThan(q0.drawX + q0.drawWidth);
  });

  it('estimates smaller PDF size for B&W and smaller quality presets', () => {
    const sampleItem = {
      id: '1',
      file: new File([new Uint8Array(1000)], 'photo.jpg', { type: 'image/jpeg' }),
      name: 'photo.jpg',
      sizeBytes: 3_000_000,
      mimeType: 'image/jpeg',
      thumbnailUrl: null,
      thumbnailStatus: 'ready' as const,
      width: 4000,
      height: 3000,
      exifOrientation: 1,
      rotation: 0 as const,
    };
    const baseSettings = {
      pageSize: 'a4' as const,
      orientation: 'auto' as const,
      fitToPage: true,
      margin: 'small' as const,
      quality: 'balanced' as const,
      scanFilter: 'original' as const,
      imagesPerPage: 1 as const,
      showPageNumbers: false,
      filename: 'out.pdf',
    };
    const balancedOrig = estimatePdfByteSize([sampleItem], baseSettings);
    const balancedBw = estimatePdfByteSize([sampleItem], {
      ...baseSettings,
      scanFilter: 'bw',
    });
    const smallerOrig = estimatePdfByteSize([sampleItem], {
      ...baseSettings,
      quality: 'smaller',
    });

    expect(balancedBw).toBeLessThan(balancedOrig);
    expect(smallerOrig).toBeLessThan(balancedOrig);
  });
});

describe('scanFilter', () => {
  it('converts RGBA pixels cleanly for grayscale and Crisp B&W filters', () => {
    const grayPixels = new Uint8ClampedArray([200, 100, 50, 255, 40, 40, 40, 255]);
    applyScanFilterToPixels(grayPixels, 2, 1, 'grayscale');
    expect(grayPixels[0]).toBe(grayPixels[1]);
    expect(grayPixels[1]).toBe(grayPixels[2]);

    // 2x2 patch: bright paper corners + dark ink pixel
    const bwPixels = new Uint8ClampedArray([
      240, 235, 230, 255,
      245, 240, 235, 255,
      235, 230, 225, 255,
      30, 30, 30, 255,
    ]);
    applyScanFilterToPixels(bwPixels, 2, 2, 'bw');
    expect(bwPixels[0]).toBe(255); // bright paper -> white
    expect(bwPixels[12]).toBeLessThan(40); // dark ink -> dark
  });
});

describe('PdfDocumentSession', () => {
  it('builds a valid multi-page PDF preserving page order', async () => {
    const session = new PdfDocumentSession('test-output.pdf');
    await session.addEncodedImage(
      {
        format: 'png',
        bytes: ONE_BY_ONE_PNG.buffer.slice(0),
        width: 1,
        height: 1,
        name: 'pixel.png',
      },
      {
        pageSize: 'a4',
        orientation: 'auto',
        fitToPage: true,
        margin: 'small',
        quality: 'balanced',
        scanFilter: 'original',
        imagesPerPage: 1,
        showPageNumbers: true,
        filename: 'test-output.pdf',
      }
    );
    await session.addEncodedImage(
      {
        format: 'png',
        bytes: ONE_BY_ONE_PNG.buffer.slice(0),
        width: 1,
        height: 1,
        name: 'pixel-2.png',
      },
      {
        pageSize: 'letter',
        orientation: 'landscape',
        fitToPage: true,
        margin: 'none',
        quality: 'high',
        scanFilter: 'original',
        imagesPerPage: 1,
        showPageNumbers: true,
        filename: 'test-output.pdf',
      }
    );

    const pdfBytes = await session.finalize();
    const header = new TextDecoder().decode(pdfBytes.slice(0, 5));
    expect(header).toBe('%PDF-');

    const loaded = await PDFDocument.load(pdfBytes);
    expect(loaded.getPageCount()).toBe(2);
    const [p1, p2] = loaded.getPages();
    expect(p1.getWidth()).toBeCloseTo(595.28, 1);
    expect(p2.getWidth()).toBeCloseTo(792, 1);
    expect(p2.getHeight()).toBeCloseTo(612, 1);
  });

  it('packs 2-up images onto a single page when imagesPerPage is 2', async () => {
    const session = new PdfDocumentSession('two-up.pdf');
    const settings = {
      pageSize: 'a4' as const,
      orientation: 'portrait' as const,
      fitToPage: true,
      margin: 'small' as const,
      quality: 'balanced' as const,
      scanFilter: 'original' as const,
      imagesPerPage: 2 as const,
      showPageNumbers: false,
      filename: 'two-up.pdf',
    };

    await session.addEncodedImage(
      {
        format: 'png',
        bytes: ONE_BY_ONE_PNG.buffer.slice(0),
        width: 1,
        height: 1,
        name: 'a.png',
      },
      settings
    );
    await session.addEncodedImage(
      {
        format: 'png',
        bytes: ONE_BY_ONE_PNG.buffer.slice(0),
        width: 1,
        height: 1,
        name: 'b.png',
      },
      settings
    );

    const pdfBytes = await session.finalize();
    const loaded = await PDFDocument.load(pdfBytes);
    expect(loaded.getPageCount()).toBe(1);
  });
});
