import type {
  MarginOption,
  OrientationOption,
  PageSizeOption,
  QualityOption,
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

/**
 * Computes PDF page size and centered image placement (preserving aspect ratio)
 * in PDF points (72 pt = 1 inch).
 */
export function computePagePlacement(params: {
  imageWidth: number;
  imageHeight: number;
  pageSize: PageSizeOption;
  orientation: OrientationOption;
  fitToPage: boolean;
  margin: MarginOption;
}): PagePlacement {
  const safeW = Math.max(1, params.imageWidth);
  const safeH = Math.max(1, params.imageHeight);
  const marginPt = MARGIN_PT[params.margin];

  if (params.pageSize === 'auto') {
    // 96 DPI -> 72 pt/in = 0.75 pt/px, capped to keep PDF dimensions sensible
    const rawW = safeW * 0.75;
    const rawH = safeH * 0.75;
    const maxDim = 2400;
    const capScale = Math.min(1, maxDim / Math.max(rawW, rawH));
    const imgW = rawW * capScale;
    const imgH = rawH * capScale;

    let pageWidth = imgW + marginPt * 2;
    let pageHeight = imgH + marginPt * 2;

    if (params.orientation === 'portrait' && pageWidth > pageHeight) {
      [pageWidth, pageHeight] = [pageHeight, pageWidth];
    } else if (params.orientation === 'landscape' && pageHeight > pageWidth) {
      [pageWidth, pageHeight] = [pageHeight, pageWidth];
    }

    const availW = Math.max(1, pageWidth - marginPt * 2);
    const availH = Math.max(1, pageHeight - marginPt * 2);
    const scale = Math.min(availW / safeW, availH / safeH);
    const drawWidth = safeW * scale;
    const drawHeight = safeH * scale;

    return {
      pageWidth,
      pageHeight,
      drawX: (pageWidth - drawWidth) / 2,
      drawY: (pageHeight - drawHeight) / 2,
      drawWidth,
      drawHeight,
    };
  }

  const base = PAGE_DIMENSIONS_PT[params.pageSize];
  const shortSide = Math.min(base.width, base.height);
  const longSide = Math.max(base.width, base.height);

  const useLandscape =
    params.orientation === 'landscape' ||
    (params.orientation === 'auto' && safeW > safeH);

  const pageWidth = useLandscape ? longSide : shortSide;
  const pageHeight = useLandscape ? shortSide : longSide;

  const availW = Math.max(1, pageWidth - marginPt * 2);
  const availH = Math.max(1, pageHeight - marginPt * 2);

  let drawWidth: number;
  let drawHeight: number;

  if (params.fitToPage) {
    const scale = Math.min(availW / safeW, availH / safeH);
    drawWidth = safeW * scale;
    drawHeight = safeH * scale;
  } else {
    // Keep 96 DPI natural print size unless larger than printable area
    const naturalW = safeW * 0.75;
    const naturalH = safeH * 0.75;
    const scale = Math.min(1, availW / naturalW, availH / naturalH);
    drawWidth = naturalW * scale;
    drawHeight = naturalH * scale;
  }

  return {
    pageWidth,
    pageHeight,
    drawX: (pageWidth - drawWidth) / 2,
    drawY: (pageHeight - drawHeight) / 2,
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
