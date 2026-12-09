/**
 * Reads the EXIF Orientation tag (1-8) from the first 64 KB of a JPEG file.
 * Returns 1 if not a JPEG, no EXIF header is found, or orientation is normal/unspecified.
 */
export async function readExifOrientation(file: Blob): Promise<number> {
  try {
    const slice = file.slice(0, 65536);
    const buffer = await slice.arrayBuffer();
    return parseExifOrientationFromBuffer(buffer);
  } catch {
    return 1;
  }
}

export function parseExifOrientationFromBuffer(buffer: ArrayBuffer): number {
  const view = new DataView(buffer);
  if (view.byteLength < 4 || view.getUint16(0, false) !== 0xffd8) {
    return 1; // Not a JPEG SOI marker
  }

  let offset = 2;
  const length = view.byteLength;

  while (offset + 4 <= length) {
    const marker = view.getUint16(offset, false);
    offset += 2;

    // Start of Scan (0xFFDA) or End of Image (0xFFD9)
    if (marker === 0xffda || marker === 0xffd9) {
      break;
    }

    // Markers without length payload (RST0..RST7, TEM)
    if ((marker >= 0xffd0 && marker <= 0xffd7) || marker === 0xff01) {
      continue;
    }

    if (offset + 2 > length) break;
    const segmentLength = view.getUint16(offset, false);
    if (segmentLength < 2 || offset + segmentLength > length) {
      break;
    }

    // APP1 marker (0xFFE1) carrying EXIF
    if (marker === 0xffe1) {
      const exifStart = offset + 2;
      // Check "Exif\0\0" (0x45786966, 0x0000)
      if (
        exifStart + 14 <= length &&
        view.getUint32(exifStart, false) === 0x45786966 &&
        view.getUint16(exifStart + 4, false) === 0x0000
      ) {
        const tiffStart = exifStart + 6;
        const byteOrder = view.getUint16(tiffStart, false);
        const littleEndian = byteOrder === 0x4949; // "II"
        if (!littleEndian && byteOrder !== 0x4d4d) {
          return 1;
        }

        if (view.getUint16(tiffStart + 2, littleEndian) !== 0x002a) {
          return 1;
        }

        const firstIfdOffset = view.getUint32(tiffStart + 4, littleEndian);
        const ifdStart = tiffStart + firstIfdOffset;
        if (ifdStart + 2 > length) return 1;

        const entries = view.getUint16(ifdStart, littleEndian);
        for (let i = 0; i < entries; i++) {
          const entryOffset = ifdStart + 2 + i * 12;
          if (entryOffset + 12 > length) break;
          const tag = view.getUint16(entryOffset, littleEndian);
          if (tag === 0x0112) {
            const value = view.getUint16(entryOffset + 8, littleEndian);
            return value >= 1 && value <= 8 ? value : 1;
          }
        }
        return 1;
      }
    }

    offset += segmentLength;
  }

  return 1;
}
