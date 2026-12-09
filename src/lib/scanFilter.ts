import type { ScanFilterOption } from '../types';

function clampByte(value: number): number {
  if (value <= 0) return 0;
  if (value >= 255) return 255;
  return value | 0;
}

/**
 * Applies a document scan filter in-place on RGBA pixel data.
 * Pure typed-array implementation for consistent cross-browser behavior (including iOS Safari).
 */
export function applyScanFilterToPixels(
  data: Uint8ClampedArray,
  width: number,
  height: number,
  filter: ScanFilterOption
): void {
  if (filter === 'original' || width <= 0 || height <= 0) {
    return;
  }

  const totalPixels = width * height;

  if (filter === 'grayscale') {
    for (let i = 0; i < totalPixels; i += 1) {
      const idx = i * 4;
      const lum = (77 * data[idx] + 150 * data[idx + 1] + 29 * data[idx + 2]) >> 8;
      // Gentle document contrast boost
      const boosted = clampByte((lum - 128) * 1.18 + 132);
      data[idx] = boosted;
      data[idx + 1] = boosted;
      data[idx + 2] = boosted;
    }
    return;
  }

  // 'bw' (Crisp B&W Scan): estimate local paper brightness on a coarse grid
  // so shadows across a page become clean white while ink stays dark and sharp.
  const lumBuffer = new Uint8Array(totalPixels);
  for (let i = 0; i < totalPixels; i += 1) {
    const idx = i * 4;
    lumBuffer[i] = (77 * data[idx] + 150 * data[idx + 1] + 29 * data[idx + 2]) >> 8;
  }

  const blockSize = Math.max(12, Math.floor(Math.max(width, height) / 40));
  const gridW = Math.max(1, Math.ceil(width / blockSize));
  const gridH = Math.max(1, Math.ceil(height / blockSize));
  const rawGrid = new Uint8Array(gridW * gridH);

  for (let gy = 0; gy < gridH; gy += 1) {
    const y0 = gy * blockSize;
    const y1 = Math.min(height, y0 + blockSize);
    for (let gx = 0; gx < gridW; gx += 1) {
      const x0 = gx * blockSize;
      const x1 = Math.min(width, x0 + blockSize);
      let maxVal = 0;
      // Sample every 2nd pixel inside the tile for speed
      for (let y = y0; y < y1; y += 2) {
        const rowOffset = y * width;
        for (let x = x0; x < x1; x += 2) {
          const v = lumBuffer[rowOffset + x];
          if (v > maxVal) maxVal = v;
        }
      }
      rawGrid[gy * gridW + gx] = maxVal || 255;
    }
  }

  // Smooth the local background grid (3x3 average of local maxima)
  const bgGrid = new Float32Array(gridW * gridH);
  for (let gy = 0; gy < gridH; gy += 1) {
    for (let gx = 0; gx < gridW; gx += 1) {
      let sum = 0;
      let count = 0;
      for (let dy = -1; dy <= 1; dy += 1) {
        const ny = gy + dy;
        if (ny < 0 || ny >= gridH) continue;
        for (let dx = -1; dx <= 1; dx += 1) {
          const nx = gx + dx;
          if (nx < 0 || nx >= gridW) continue;
          sum += rawGrid[ny * gridW + nx];
          count += 1;
        }
      }
      bgGrid[gy * gridW + gx] = Math.max(48, sum / count);
    }
  }

  for (let y = 0; y < height; y += 1) {
    const gy = Math.min(gridH - 1, Math.floor(y / blockSize));
    const rowOffset = y * width;
    const gridRowOffset = gy * gridW;

    for (let x = 0; x < width; x += 1) {
      const gx = Math.min(gridW - 1, Math.floor(x / blockSize));
      const bg = bgGrid[gridRowOffset + gx];
      const lum = lumBuffer[rowOffset + x];

      // Normalize against local paper brightness (0..255+)
      const normalized = (lum / bg) * 255;

      // Crisp document tone curve: clean white paper above 208, dark ink below 130
      let out: number;
      if (normalized >= 208) {
        out = 255;
      } else if (normalized <= 115) {
        out = clampByte(normalized * 0.35);
      } else {
        const t = (normalized - 115) / (208 - 115);
        // Smoothstep contrast ramp
        const smooth = t * t * (3 - 2 * t);
        out = clampByte(40 + smooth * 215);
      }

      const idx = (rowOffset + x) * 4;
      data[idx] = out;
      data[idx + 1] = out;
      data[idx + 2] = out;
    }
  }
}
