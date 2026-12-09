export type PageSizeOption = 'a4' | 'letter' | 'auto';

export type OrientationOption = 'auto' | 'portrait' | 'landscape';

export type QualityOption = 'high' | 'balanced' | 'smaller';

export type MarginOption = 'none' | 'small' | 'medium';

export type ScanFilterOption = 'original' | 'grayscale' | 'bw';

export type ImagesPerPageOption = 1 | 2 | 4;

export type ImageRotation = 0 | 90 | 180 | 270;

export type ThemeMode = 'auto' | 'light' | 'dark';

export interface PdfSettings {
  pageSize: PageSizeOption;
  orientation: OrientationOption;
  fitToPage: boolean;
  margin: MarginOption;
  quality: QualityOption;
  scanFilter: ScanFilterOption;
  imagesPerPage: ImagesPerPageOption;
  showPageNumbers: boolean;
  filename: string;
}

export type ThumbnailStatus = 'pending' | 'ready' | 'error';

export interface QueuedImage {
  id: string;
  file: File;
  name: string;
  sizeBytes: number;
  mimeType: string;
  thumbnailUrl: string | null;
  thumbnailStatus: ThumbnailStatus;
  width: number | null;
  height: number | null;
  exifOrientation: number;
  rotation: ImageRotation;
  errorMessage?: string;
}

export interface RejectedFile {
  name: string;
  reason: string;
  isHeic?: boolean;
}

export type ExportPhase =
  | 'idle'
  | 'preparing'
  | 'assembling'
  | 'completed'
  | 'error'
  | 'cancelled';

export interface ExportProgress {
  phase: ExportPhase;
  current: number;
  total: number;
  currentFileName?: string;
  message: string;
}

export interface ExportResult {
  blob: Blob;
  url: string;
  filename: string;
  pageCount: number;
  byteSize: number;
  createdAt: number;
  skippedFiles: Array<{ name: string; reason: string }>;
}

export interface EncodedPdfImage {
  format: 'jpeg' | 'png';
  bytes: ArrayBuffer;
  width: number;
  height: number;
  name: string;
  /** Optional orientation override for multi-up (2-up / 4-up) pages */
  groupOrientation?: 'portrait' | 'landscape';
}
