import type {
  EncodedPdfImage,
  ImageRotation,
  QualityOption,
  QueuedImage,
  ScanFilterOption,
} from '../types';
import { readExifOrientation } from './exif';
import { buildDecodeErrorMessage } from './fileValidation';
import { computeScaledDimensions, QUALITY_PRESETS } from './imageSizing';
import { applyScanFilterToPixels } from './scanFilter';

export interface DecodedThumbnailResult {
  thumbnailUrl: string;
  width: number;
  height: number;
  exifOrientation: number;
}

function loadImageElement(file: File): Promise<{
  img: HTMLImageElement;
  cleanup: () => void;
}> {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.decoding = 'async';

    const cleanup = () => {
      img.onload = null;
      img.onerror = null;
      img.src = '';
      URL.revokeObjectURL(objectUrl);
    };

    img.onload = () => {
      if (img.naturalWidth === 0 || img.naturalHeight === 0) {
        cleanup();
        reject(new Error(buildDecodeErrorMessage(file)));
        return;
      }
      resolve({ img, cleanup });
    };

    img.onerror = () => {
      cleanup();
      reject(new Error(buildDecodeErrorMessage(file)));
    };

    img.src = objectUrl;
  });
}

function canvasToBlob(
  canvas: HTMLCanvasElement,
  mimeType: string,
  quality?: number
): Promise<Blob> {
  return new Promise((resolve, reject) => {
    try {
      canvas.toBlob(
        (blob) => {
          if (!blob) {
            reject(
              new Error(
                'The browser ran out of memory while encoding an image. Try using "Balanced" or "Smaller file" quality, closing other browser tabs, or splitting into smaller batches.'
              )
            );
            return;
          }
          resolve(blob);
        },
        mimeType,
        quality
      );
    } catch (err) {
      reject(err instanceof Error ? err : new Error('Failed to encode canvas image.'));
    }
  });
}

function releaseCanvas(canvas: HTMLCanvasElement): void {
  canvas.width = 0;
  canvas.height = 0;
}

function drawImageWithRotation(
  canvas: HTMLCanvasElement,
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  unrotatedW: number,
  unrotatedH: number,
  rotation: ImageRotation,
  fillBackground: boolean
): void {
  const isQuarterTurn = rotation === 90 || rotation === 270;
  canvas.width = isQuarterTurn ? unrotatedH : unrotatedW;
  canvas.height = isQuarterTurn ? unrotatedW : unrotatedH;

  if (fillBackground) {
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
  }

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';

  if (rotation === 0) {
    ctx.drawImage(img, 0, 0, unrotatedW, unrotatedH);
    return;
  }

  ctx.save();
  ctx.translate(canvas.width / 2, canvas.height / 2);
  ctx.rotate((rotation * Math.PI) / 180);
  ctx.drawImage(img, -unrotatedW / 2, -unrotatedH / 2, unrotatedW, unrotatedH);
  ctx.restore();
}

/**
 * Generates a lightweight downscaled JPEG thumbnail blob URL and extracts
 * true upright pixel dimensions + EXIF orientation.
 * Releases the full-resolution decoded image immediately after drawing.
 */
export async function generateThumbnailAndMetadata(
  file: File,
  maxThumbSize = 260
): Promise<DecodedThumbnailResult> {
  const exifOrientation = await readExifOrientation(file);
  const { img, cleanup } = await loadImageElement(file);

  const canvas = document.createElement('canvas');
  try {
    const width = img.naturalWidth;
    const height = img.naturalHeight;
    const thumbDims = computeScaledDimensions(width, height, maxThumbSize);

    canvas.width = thumbDims.width;
    canvas.height = thumbDims.height;

    const ctx = canvas.getContext('2d', { alpha: false });
    if (!ctx) {
      throw new Error('Could not acquire 2D canvas context for thumbnail generation.');
    }

    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, thumbDims.width, thumbDims.height);
    ctx.drawImage(img, 0, 0, thumbDims.width, thumbDims.height);

    const thumbBlob = await canvasToBlob(canvas, 'image/jpeg', 0.76);
    const thumbnailUrl = URL.createObjectURL(thumbBlob);

    return {
      thumbnailUrl,
      width,
      height,
      exifOrientation,
    };
  } finally {
    cleanup();
    releaseCanvas(canvas);
  }
}

function isDirectJpegCandidate(file: File): boolean {
  const mime = file.type.toLowerCase();
  const name = file.name.toLowerCase();
  return (
    mime === 'image/jpeg' ||
    mime === 'image/jpg' ||
    mime === 'image/pjpeg' ||
    name.endsWith('.jpg') ||
    name.endsWith('.jpeg')
  );
}

function isDirectPngCandidate(file: File): boolean {
  const mime = file.type.toLowerCase();
  const name = file.name.toLowerCase();
  return mime === 'image/png' || name.endsWith('.png');
}

/**
 * Prepares a single queued image for PDF embedding.
 * Applies manual rotation, EXIF orientation normalization, optional document scan filter,
 * and quality preset scaling, while promptly releasing temporary buffers.
 */
export async function prepareImageForPdf(
  item: QueuedImage,
  quality: QualityOption,
  scanFilter: ScanFilterOption = 'original'
): Promise<EncodedPdfImage> {
  const preset = QUALITY_PRESETS[quality];
  const file = item.file;
  const knownW = item.width;
  const knownH = item.height;
  const maxKnownDim = knownW && knownH ? Math.max(knownW, knownH) : null;

  // Fast lossless path for High quality when no resize, rotation, filter, or EXIF baking is needed
  if (
    quality === 'high' &&
    scanFilter === 'original' &&
    item.rotation === 0 &&
    knownW &&
    knownH &&
    maxKnownDim !== null &&
    maxKnownDim <= preset.maxLongEdge
  ) {
    if (isDirectJpegCandidate(file) && item.exifOrientation === 1) {
      const bytes = await file.arrayBuffer();
      return {
        format: 'jpeg',
        bytes,
        width: knownW,
        height: knownH,
        name: item.name,
      };
    }

    if (isDirectPngCandidate(file)) {
      const bytes = await file.arrayBuffer();
      return {
        format: 'png',
        bytes,
        width: knownW,
        height: knownH,
        name: item.name,
      };
    }
  }

  // Canvas decode + rotation + filter + optional downscaling
  const { img, cleanup } = await loadImageElement(file);
  const canvas = document.createElement('canvas');

  try {
    const target = computeScaledDimensions(
      img.naturalWidth,
      img.naturalHeight,
      preset.maxLongEdge
    );

    const preserveAlpha =
      quality === 'high' && scanFilter === 'original' && isDirectPngCandidate(file);

    const ctx = canvas.getContext('2d', {
      alpha: preserveAlpha,
      willReadFrequently: scanFilter !== 'original',
    });
    if (!ctx) {
      throw new Error('Could not initialize canvas context. The device may be low on memory.');
    }

    drawImageWithRotation(
      canvas,
      ctx,
      img,
      target.width,
      target.height,
      item.rotation,
      !preserveAlpha
    );

    if (scanFilter !== 'original') {
      const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
      applyScanFilterToPixels(imageData.data, canvas.width, canvas.height, scanFilter);
      ctx.putImageData(imageData, 0, 0);
    }

    const outMime = preserveAlpha ? 'image/png' : 'image/jpeg';
    const outBlob = await canvasToBlob(
      canvas,
      outMime,
      preserveAlpha ? undefined : preset.jpegQuality
    );
    const bytes = await outBlob.arrayBuffer();

    return {
      format: preserveAlpha ? 'png' : 'jpeg',
      bytes,
      width: canvas.width,
      height: canvas.height,
      name: item.name,
    };
  } finally {
    cleanup();
    releaseCanvas(canvas);
  }
}

/**
 * Re-encodes an image strictly through canvas as JPEG in case raw bytes
 * (such as an unusual 16-bit or interlaced PNG) cannot be embedded directly by pdf-lib.
 */
export async function forceReencodeViaCanvas(
  file: File,
  quality: QualityOption,
  rotation: ImageRotation = 0,
  scanFilter: ScanFilterOption = 'original'
): Promise<EncodedPdfImage> {
  const preset = QUALITY_PRESETS[quality];
  const { img, cleanup } = await loadImageElement(file);
  const canvas = document.createElement('canvas');

  try {
    const target = computeScaledDimensions(
      img.naturalWidth,
      img.naturalHeight,
      preset.maxLongEdge
    );

    const ctx = canvas.getContext('2d', {
      alpha: false,
      willReadFrequently: scanFilter !== 'original',
    });
    if (!ctx) {
      throw new Error('Could not initialize canvas context.');
    }

    drawImageWithRotation(canvas, ctx, img, target.width, target.height, rotation, true);

    if (scanFilter !== 'original') {
      const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
      applyScanFilterToPixels(imageData.data, canvas.width, canvas.height, scanFilter);
      ctx.putImageData(imageData, 0, 0);
    }

    const outBlob = await canvasToBlob(canvas, 'image/jpeg', preset.jpegQuality);
    const bytes = await outBlob.arrayBuffer();
    return {
      format: 'jpeg',
      bytes,
      width: canvas.width,
      height: canvas.height,
      name: file.name,
    };
  } finally {
    cleanup();
    releaseCanvas(canvas);
  }
}
