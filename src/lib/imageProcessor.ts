import type { EncodedPdfImage, QualityOption, QueuedImage } from '../types';
import { readExifOrientation } from './exif';
import { buildDecodeErrorMessage } from './fileValidation';
import { computeScaledDimensions, QUALITY_PRESETS } from './imageSizing';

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
 * Uses direct byte pass-through in High quality mode when safe (no resize needed
 * and EXIF orientation === 1), otherwise decodes, respects EXIF orientation,
 * scales to the quality preset's max edge, and releases temporary buffers.
 */
export async function prepareImageForPdf(
  item: QueuedImage,
  quality: QualityOption
): Promise<EncodedPdfImage> {
  const preset = QUALITY_PRESETS[quality];
  const file = item.file;

  const knownW = item.width;
  const knownH = item.height;
  const maxKnownDim = knownW && knownH ? Math.max(knownW, knownH) : null;

  // Fast lossless path for High quality when no resizing or EXIF rotation baking is needed
  if (
    quality === 'high' &&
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

  // Canvas decode + orientation normalization + optional downscaling
  const { img, cleanup } = await loadImageElement(file);
  const canvas = document.createElement('canvas');

  try {
    const naturalW = img.naturalWidth;
    const naturalH = img.naturalHeight;
    const target = computeScaledDimensions(naturalW, naturalH, preset.maxLongEdge);

    canvas.width = target.width;
    canvas.height = target.height;

    const preserveAlpha = quality === 'high' && isDirectPngCandidate(file);
    const ctx = canvas.getContext('2d', { alpha: preserveAlpha });
    if (!ctx) {
      throw new Error('Could not initialize canvas context. The device may be low on memory.');
    }

    if (!preserveAlpha) {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, target.width, target.height);
    }

    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, 0, 0, target.width, target.height);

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
      width: target.width,
      height: target.height,
      name: item.name,
    };
  } finally {
    cleanup();
    releaseCanvas(canvas);
  }
}

/**
 * Re-encodes an image strictly through canvas as JPEG/PNG in case raw bytes
 * (such as an unusual 16-bit or interlaced PNG) cannot be embedded directly by pdf-lib.
 */
export async function forceReencodeViaCanvas(
  file: File,
  quality: QualityOption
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
    canvas.width = target.width;
    canvas.height = target.height;

    const ctx = canvas.getContext('2d', { alpha: false });
    if (!ctx) {
      throw new Error('Could not initialize canvas context.');
    }
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, target.width, target.height);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, 0, 0, target.width, target.height);

    const outBlob = await canvasToBlob(canvas, 'image/jpeg', preset.jpegQuality);
    const bytes = await outBlob.arrayBuffer();
    return {
      format: 'jpeg',
      bytes,
      width: target.width,
      height: target.height,
      name: file.name,
    };
  } finally {
    cleanup();
    releaseCanvas(canvas);
  }
}
