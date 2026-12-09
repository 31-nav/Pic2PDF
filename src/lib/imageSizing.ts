import type {
  ImageRotation,
  ImagesPerPageOption,
  MarginOption,
  OrientationOption,
  PageSizeOption,
  PdfSettings,
  QualityOption,
  QueuedImage,
} from '../types';

export const PAGE_DIMENSIONS_PT: Record<'a4' | 'letter', { width: number; height: number }> = {
  a4: { width: 595.28, height: 841.89 },
  letter: { width: 612, height: 792 },
};

export const MARGIN_PT: Record<MarginOption, number> = {
  none: 0,
  small: 18,
  medium: 36,
};

export const PAGE_NUMBER_FOOTER_PT = 18;
export const MULTI_UP_GUTTER_PT = 12;

export interface QualityPreset {
  maxLongEdge: number;
  jpegQuality: number;
  label: string;
  description: string;
}

export const QUALITY_PRESETS: Record<QualityOption, QualityPreset> = {
  high: {
    maxLongEdge: 4096,
    jpegQuality: 0.92,
    label: 'High quality',
    description: 'Minimal compression, best for crisp documents & prints',
  },
  balanced: {
    maxLongEdge: 2048,
    jpegQuality: 0.82,
    label: 'Balanced',
    description: 'Sharp on screen & print with much smaller PDFs (recommended for large batches)',
  },
  smaller: {
    maxLongEdge: 1400,
    jpegQuality: 0.68,
    label: 'Smaller file',
    description: 'Compact file size for easy sharing & emailing',
  },
};

export interface PagePlacement {
  pageWidth: number;
  pageHeight: number;
  drawX: number;
  drawY: number;
  drawWidth: number;
  drawHeight: number;
}

export function getRotatedDimensions(
  width: number,
  height: number,
  rotation: ImageRotation
): { width: number; height: number } {
  if (rotation === 90 || rotation === 270) {
    return { width: height, height: width };
  }
  return { width, height };
}

/**
 * Computes PDF page size and centered image placement (preserving aspect ratio)
 * in PDF points (72 pt = 1 inch) for 1-up, 2-up, or 4-up layouts.
 */
export function computePagePlacement(params: {
  imageWidth: number;
  imageHeight: number;
  pageSize: PageSizeOption;
  orientation: OrientationOption;
  fitToPage: boolean;
  margin: MarginOption;
  imagesPerPage?: ImagesPerPageOption;
  slotIndex?: number;
  showPageNumbers?: boolean;
  pageOrientationOverride?: 'portrait' | 'landscape';
}): PagePlacement {
  const safeW = Math.max(1, params.imageWidth);
  const safeH = Math.max(1, params.imageHeight);
  const marginPt = MARGIN_PT[params.margin];
  const footerSpace = params.showPageNumbers ? PAGE_NUMBER_FOOTER_PT : 0;
  const imagesPerPage = params.imagesPerPage ?? 1;
  const slotIndex = Math.max(0, Math.min(imagesPerPage - 1, params.slotIndex ?? 0));

  let pageWidth: number;
  let pageHeight: number;

  if (params.pageSize === 'auto' && imagesPerPage === 1) {
    // 96 DPI -> 72 pt/in = 0.75 pt/px, capped to keep PDF dimensions sensible
    const rawW = safeW * 0.75;
    const rawH = safeH * 0.75;
    const maxDim = 2400;
    const capScale = Math.min(1, maxDim / Math.max(rawW, rawH));
    const imgW = rawW * capScale;
    const imgH = rawH * capScale;

    pageWidth = imgW + marginPt * 2;
    pageHeight = imgH + marginPt * 2 + footerSpace;

    if (params.orientation === 'portrait' && pageWidth > pageHeight) {
      [pageWidth, pageHeight] = [pageHeight, pageWidth];
    } else if (params.orientation === 'landscape' && pageHeight > pageWidth) {
      [pageWidth, pageHeight] = [pageHeight, pageWidth];
    }
  } else {
    // For multi-up with 'auto' page size, fall back to A4 standard sheet
    const sizeKey = params.pageSize === 'auto' ? 'a4' : params.pageSize;
    const base = PAGE_DIMENSIONS_PT[sizeKey];
    const shortSide = Math.min(base.width, base.height);
    const longSide = Math.max(base.width, base.height);

    let useLandscape: boolean;
    if (params.pageOrientationOverride) {
      useLandscape = params.pageOrientationOverride === 'landscape';
    } else if (params.orientation === 'landscape') {
      useLandscape = true;
    } else if (params.orientation === 'portrait') {
      useLandscape = false;
    } else {
      // Auto orientation
      useLandscape = imagesPerPage === 1 ? safeW > safeH : false;
    }

    pageWidth = useLandscape ? longSide : shortSide;
    pageHeight = useLandscape ? shortSide : longSide;
  }

  const bottomMargin = marginPt + footerSpace;
  const availW = Math.max(1, pageWidth - marginPt * 2);
  const availH = Math.max(1, pageHeight - marginPt - bottomMargin);

  // Determine slot rectangle inside the printable area (origin at bottom-left in PDF)
  let slotX = marginPt;
  let slotY = bottomMargin;
  let slotW = availW;
  let slotH = availH;

  if (imagesPerPage === 2) {
    const gutter = MULTI_UP_GUTTER_PT;
    if (pageHeight >= pageWidth) {
      // Portrait page: stack top (slot 0) and bottom (slot 1)
      slotH = Math.max(1, (availH - gutter) / 2);
      slotY = slotIndex === 0 ? bottomMargin + slotH + gutter : bottomMargin;
    } else {
      // Landscape page: side-by-side left (slot 0) and right (slot 1)
      slotW = Math.max(1, (availW - gutter) / 2);
      slotX = slotIndex === 0 ? marginPt : marginPt + slotW + gutter;
    }
  } else if (imagesPerPage === 4) {
    const gutter = MULTI_UP_GUTTER_PT;
    slotW = Math.max(1, (availW - gutter) / 2);
    slotH = Math.max(1, (availH - gutter) / 2);
    const col = slotIndex % 2; // 0 = left, 1 = right
    const rowFromTop = Math.floor(slotIndex / 2); // 0 = top row, 1 = bottom row
    slotX = col === 0 ? marginPt : marginPt + slotW + gutter;
    slotY = rowFromTop === 0 ? bottomMargin + slotH + gutter : bottomMargin;
  }

  let drawWidth: number;
  let drawHeight: number;

  if (params.fitToPage || imagesPerPage > 1) {
    const scale = Math.min(slotW / safeW, slotH / safeH);
    drawWidth = safeW * scale;
    drawHeight = safeH * scale;
  } else {
    const naturalW = safeW * 0.75;
    const naturalH = safeH * 0.75;
    const scale = Math.min(1, slotW / naturalW, slotH / naturalH);
    drawWidth = naturalW * scale;
    drawHeight = naturalH * scale;
  }

  return {
    pageWidth,
    pageHeight,
    drawX: slotX + (slotW - drawWidth) / 2,
    drawY: slotY + (slotH - drawHeight) / 2,
    drawWidth,
    drawHeight,
  };
}

/**
 * Computes scaled pixel dimensions that fit inside maxLongEdge while preserving aspect ratio.
 */
export function computeScaledDimensions(
  width: number,
  height: number,
  maxLongEdge: number
): { width: number; height: number; wasScaled: boolean } {
  const safeW = Math.max(1, Math.round(width));
  const safeH = Math.max(1, Math.round(height));
  const longEdge = Math.max(safeW, safeH);

  if (maxLongEdge <= 0 || longEdge <= maxLongEdge) {
    return { width: safeW, height: safeH, wasScaled: false };
  }

  const ratio = maxLongEdge / longEdge;
  return {
    width: Math.max(1, Math.round(safeW * ratio)),
    height: Math.max(1, Math.round(safeH * ratio)),
    wasScaled: true,
  };
}

/**
 * Estimates final PDF file size in bytes from queued image dimensions, quality, and filter.
 */
export function estimatePdfByteSize(
  items: QueuedImage[],
  settings: PdfSettings
): number {
  const validItems = items.filter((item) => item.thumbnailStatus !== 'error');
  if (validItems.length === 0) return 0;

  const preset = QUALITY_PRESETS[settings.quality];
  // Empirical bits-per-pixel approximations for JPEG encoding at each preset
  const baseBpp =
    settings.quality === 'high' ? 2.4 : settings.quality === 'balanced' ? 1.15 : 0.65;
  const filterFactor =
    settings.scanFilter === 'bw' ? 0.45 : settings.scanFilter === 'grayscale' ? 0.72 : 1.0;

  let totalBytes = 6000; // PDF header + catalog overhead
  const pageCount = Math.ceil(validItems.length / settings.imagesPerPage);
  totalBytes += pageCount * 2200;

  for (const item of validItems) {
    if (
      settings.quality === 'high' &&
      settings.scanFilter === 'original' &&
      item.rotation === 0 &&
      item.exifOrientation === 1 &&
      item.width &&
      item.height &&
      Math.max(item.width, item.height) <= preset.maxLongEdge
    ) {
      totalBytes += item.sizeBytes;
      continue;
    }

    const rawW = item.width ?? 1600;
    const rawH = item.height ?? 1200;
    const rotated = getRotatedDimensions(rawW, rawH, item.rotation);
    const scaled = computeScaledDimensions(
      rotated.width,
      rotated.height,
      preset.maxLongEdge
    );
    const pixels = scaled.width * scaled.height;
    const estimatedImageBytes = Math.round((pixels * baseBpp * filterFactor) / 8);

    // Never wildly exceed original JPEG size unless converting small PNG/lossless
    const capped =
      item.mimeType === 'image/jpeg' && settings.quality !== 'high'
        ? Math.min(estimatedImageBytes, Math.round(item.sizeBytes * 0.95))
        : estimatedImageBytes;

    totalBytes += Math.max(18_000, capped);
  }

  return totalBytes;
}
