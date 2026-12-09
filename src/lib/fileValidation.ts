import type { RejectedFile } from '../types';

const SUPPORTED_MIME_TYPES = new Set([
  'image/jpeg',
  'image/jpg',
  'image/pjpeg',
  'image/png',
  'image/webp',
]);

const SUPPORTED_EXTENSIONS = new Set(['jpg', 'jpeg', 'png', 'webp']);

const HEIC_MIME_TYPES = new Set([
  'image/heic',
  'image/heif',
  'image/heic-sequence',
  'image/heif-sequence',
]);

const HEIC_EXTENSIONS = new Set(['heic', 'heif']);

const OTHER_RASTER_MIME_TYPES = new Set([
  'image/bmp',
  'image/x-ms-bmp',
  'image/gif',
  'image/avif',
]);

const OTHER_RASTER_EXTENSIONS = new Set(['bmp', 'gif', 'avif']);

export function getFileExtension(filename: string): string {
  const lastDot = filename.lastIndexOf('.');
  if (lastDot <= 0 || lastDot === filename.length - 1) return '';
  return filename.slice(lastDot + 1).toLowerCase();
}

export function isHeicFile(file: File): boolean {
  const mime = file.type.toLowerCase();
  const ext = getFileExtension(file.name);
  return HEIC_MIME_TYPES.has(mime) || HEIC_EXTENSIONS.has(ext);
}

export function isSupportedImageCandidate(file: File): boolean {
  const mime = file.type.toLowerCase();
  const ext = getFileExtension(file.name);

  if (SUPPORTED_MIME_TYPES.has(mime) || SUPPORTED_EXTENSIONS.has(ext)) {
    return true;
  }
  if (OTHER_RASTER_MIME_TYPES.has(mime) || OTHER_RASTER_EXTENSIONS.has(ext)) {
    return true;
  }
  // Allow HEIC through to browser decode test on platforms like Safari that can decode it,
  // or fail gracefully with a clear HEIC conversion message if the browser cannot.
  if (isHeicFile(file)) {
    return true;
  }
  return false;
}

export function classifyIncomingFiles(files: File[]): {
  accepted: File[];
  rejected: RejectedFile[];
} {
  const accepted: File[] = [];
  const rejected: RejectedFile[] = [];

  for (const file of files) {
    if (file.size === 0) {
      rejected.push({
        name: file.name || 'Unnamed file',
        reason: 'This file is empty (0 bytes) and cannot be added.',
      });
      continue;
    }

    if (isSupportedImageCandidate(file)) {
      accepted.push(file);
      continue;
    }

    const ext = getFileExtension(file.name);
    if (file.type === 'image/svg+xml' || ext === 'svg') {
      rejected.push({
        name: file.name,
        reason: 'SVG vector files are not supported directly. Export to PNG or JPEG first.',
      });
    } else if (ext === 'tiff' || ext === 'tif' || file.type === 'image/tiff') {
      rejected.push({
        name: file.name,
        reason: 'TIFF files are not supported by most browsers. Convert to JPEG or PNG first.',
      });
    } else {
      rejected.push({
        name: file.name,
        reason: 'Unsupported file type. Choose JPEG, PNG, or WebP images.',
      });
    }
  }

  return { accepted, rejected };
}

export function buildHeicErrorMessage(filename: string): string {
  return `"${filename}" is in HEIC/HEIF format and could not be decoded by this browser. Convert it to JPEG or PNG first (or on iPhone, set Settings > Camera > Formats to "Most Compatible").`;
}

export function buildDecodeErrorMessage(file: File): string {
  if (isHeicFile(file)) {
    return buildHeicErrorMessage(file.name);
  }
  return `"${file.name}" could not be decoded as an image. It may be corrupted or in an unsupported format.`;
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB'];
  const exp = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1);
  const value = bytes / 1024 ** exp;
  return `${value >= 10 || exp === 0 ? value.toFixed(0) : value.toFixed(1)} ${units[exp]}`;
}

export function defaultPdfFilename(date: Date = new Date()): string {
  const yyyy = date.getFullYear();
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  const dd = String(date.getDate()).padStart(2, '0');
  const hh = String(date.getHours()).padStart(2, '0');
  const min = String(date.getMinutes()).padStart(2, '0');
  return `Pic2PDF-${yyyy}-${mm}-${dd}-${hh}${min}.pdf`;
}

export function sanitizePdfFilename(raw: string): string {
  const trimmed = raw.trim().replace(/[<>:"/\\|?*\u0000-\u001F]/g, '-');
  const base = trimmed.replace(/^\.+/, '').trim() || 'images';
  return base.toLowerCase().endsWith('.pdf') ? base : `${base}.pdf`;
}
