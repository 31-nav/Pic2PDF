import type {
  EncodedPdfImage,
  ExportProgress,
  PdfSettings,
  QueuedImage,
} from '../types';
import type { WorkerRequest, WorkerResponse } from '../workers/pdf.worker';
import { sanitizePdfFilename } from './fileValidation';
import { forceReencodeViaCanvas, prepareImageForPdf } from './imageProcessor';
import { getRotatedDimensions } from './imageSizing';

export interface BuildPdfOutput {
  blob: Blob;
  filename: string;
  pageCount: number;
  skippedFiles: Array<{ name: string; reason: string }>;
}

export interface BuildPdfOptions {
  items: QueuedImage[];
  settings: PdfSettings;
  signal?: AbortSignal;
  onProgress?: (progress: ExportProgress) => void;
}

class ExportCancelledError extends Error {
  constructor() {
    super('PDF creation was cancelled.');
    this.name = 'ExportCancelledError';
  }
}

export function isCancelledError(err: unknown): boolean {
  return err instanceof ExportCancelledError || (err instanceof Error && err.name === 'ExportCancelledError');
}

function yieldToBrowser(): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, 0);
  });
}

function formatMemoryOrExportError(err: unknown): Error {
  const message = err instanceof Error ? err.message : String(err);
  const lower = message.toLowerCase();
  if (
    lower.includes('memory') ||
    lower.includes('allocation') ||
    lower.includes('out of') ||
    err instanceof RangeError
  ) {
    return new Error(
      'Your device ran low on memory while building this PDF. Try selecting "Balanced" or "Smaller file" quality, closing other browser tabs, or splitting very large batches into two PDFs.'
    );
  }
  return err instanceof Error ? err : new Error(message);
}

interface WorkerClient {
  addImage: (image: EncodedPdfImage, settings: PdfSettings) => Promise<void>;
  finalize: () => Promise<{ pdfBuffer: ArrayBuffer; pageCount: number }>;
  dispose: () => void;
}

function createPdfWorkerClient(title: string): Promise<WorkerClient> {
  return new Promise((resolve, reject) => {
    if (typeof Worker === 'undefined') {
      reject(new Error('Web Workers are not supported in this browser.'));
      return;
    }

    let worker: Worker;
    try {
      worker = new Worker(new URL('../workers/pdf.worker.ts', import.meta.url), {
        type: 'module',
      });
    } catch (err) {
      reject(err instanceof Error ? err : new Error('Could not start PDF worker.'));
      return;
    }

    let settled = false;
    let nextRequestId = 1;
    const pending = new Map<
      number,
      {
        resolve: (value: WorkerResponse) => void;
        reject: (err: Error) => void;
      }
    >();

    const failAll = (err: Error) => {
      for (const entry of pending.values()) {
        entry.reject(err);
      }
      pending.clear();
    };

    worker.onerror = (event) => {
      const err = new Error(event.message || 'PDF worker crashed.');
      if (!settled) {
        settled = true;
        worker.terminate();
        reject(err);
      } else {
        failAll(err);
      }
    };

    worker.onmessage = (event: MessageEvent<WorkerResponse>) => {
      const msg = event.data;

      if (msg.type === 'ready') {
        if (!settled) {
          settled = true;
          resolve({
            addImage: (image, settings) => {
              const requestId = nextRequestId++;
              return new Promise<void>((res, rej) => {
                pending.set(requestId, {
                  resolve: () => res(),
                  reject: rej,
                });
                const payload: WorkerRequest = {
                  type: 'add-image',
                  requestId,
                  image,
                  settings,
                };
                worker.postMessage(payload, [image.bytes]);
              });
            },
            finalize: () => {
              const requestId = nextRequestId++;
              return new Promise<{ pdfBuffer: ArrayBuffer; pageCount: number }>((res, rej) => {
                pending.set(requestId, {
                  resolve: (resp) => {
                    if (resp.type === 'finalized') {
                      res({ pdfBuffer: resp.pdfBuffer, pageCount: resp.pageCount });
                    } else {
                      rej(new Error('Unexpected worker response during finalization.'));
                    }
                  },
                  reject: rej,
                });
                const payload: WorkerRequest = { type: 'finalize', requestId };
                worker.postMessage(payload);
              });
            },
            dispose: () => {
              failAll(new ExportCancelledError());
              worker.terminate();
            },
          });
        }
        return;
      }

      if (msg.type === 'image-added') {
        const entry = pending.get(msg.requestId);
        if (entry) {
          pending.delete(msg.requestId);
          entry.resolve(msg);
        }
        return;
      }

      if (msg.type === 'image-error') {
        const entry = pending.get(msg.requestId);
        if (entry) {
          pending.delete(msg.requestId);
          entry.reject(new Error(msg.error));
        }
        return;
      }

      if (msg.type === 'finalized') {
        const entry = pending.get(msg.requestId);
        if (entry) {
          pending.delete(msg.requestId);
          entry.resolve(msg);
        }
        return;
      }

      if (msg.type === 'error') {
        const err = new Error(msg.error);
        if (!settled) {
          settled = true;
          worker.terminate();
          reject(err);
        } else if (msg.requestId !== undefined) {
          const entry = pending.get(msg.requestId);
          if (entry) {
            pending.delete(msg.requestId);
            entry.reject(err);
          }
        } else {
          failAll(err);
        }
      }
    };

    const initMsg: WorkerRequest = { type: 'init', title };
    worker.postMessage(initMsg);
  });
}

async function createMainThreadClient(title: string): Promise<WorkerClient> {
  const { PdfDocumentSession } = await import('./pdfCore');
  const session = new PdfDocumentSession(title);
  return {
    addImage: (image, settings) => session.addEncodedImage(image, settings),
    finalize: async () => {
      const bytes = await session.finalize();
      const pdfBuffer = bytes.buffer.slice(
        bytes.byteOffset,
        bytes.byteOffset + bytes.byteLength
      ) as ArrayBuffer;
      return { pdfBuffer, pageCount: session.getPageCount() };
    },
    dispose: () => {
      // Nothing extra to terminate on main thread
    },
  };
}

export async function buildPdfFromImages({
  items,
  settings,
  signal,
  onProgress,
}: BuildPdfOptions): Promise<BuildPdfOutput> {
  if (items.length === 0) {
    throw new Error('Add at least one image before creating a PDF.');
  }

  const filename = sanitizePdfFilename(settings.filename);
  const total = items.length;
  const skippedFiles: Array<{ name: string; reason: string }> = [];

  let client: WorkerClient;
  try {
    client = await createPdfWorkerClient(filename);
  } catch {
    // Graceful fallback when Web Worker is unavailable
    client = await createMainThreadClient(filename);
  }

  const onAbort = () => {
    client.dispose();
  };
  signal?.addEventListener('abort', onAbort, { once: true });

  let embeddedCount = 0;

  const resolveMultiUpOrientation = (startIndex: number): 'portrait' | 'landscape' | undefined => {
    if (settings.imagesPerPage === 1 || settings.orientation !== 'auto') {
      return undefined;
    }
    const groupSlice = items
      .slice(startIndex, startIndex + settings.imagesPerPage)
      .filter((it) => it.thumbnailStatus !== 'error');
    if (groupSlice.length === 0) return 'portrait';

    let wideCount = 0;
    for (const it of groupSlice) {
      const dims = getRotatedDimensions(it.width ?? 1000, it.height ?? 1400, it.rotation);
      if (dims.width > dims.height) wideCount += 1;
    }
    const mostlyWide = wideCount >= Math.ceil(groupSlice.length / 2);
    // 2-up: wide photos stack best on Portrait; tall photos sit side-by-side on Landscape.
    // 4-up: wide photos fit 2x2 well on Landscape; tall/mixed fit 2x2 well on Portrait.
    if (settings.imagesPerPage === 2) {
      return mostlyWide ? 'portrait' : 'landscape';
    }
    return mostlyWide ? 'landscape' : 'portrait';
  };

  try {
    for (let index = 0; index < total; index += 1) {
      if (signal?.aborted) {
        throw new ExportCancelledError();
      }

      const item = items[index];
      onProgress?.({
        phase: 'preparing',
        current: index + 1,
        total,
        currentFileName: item.name,
        message: `Processing image ${index + 1} of ${total}: ${item.name}`,
      });

      // Yield a tick so the browser paints progress updates & keeps UI responsive
      await yieldToBrowser();
      if (signal?.aborted) {
        throw new ExportCancelledError();
      }

      let encoded: EncodedPdfImage;
      try {
        encoded = await prepareImageForPdf(item, settings.quality, settings.scanFilter);
      } catch (err) {
        if (signal?.aborted) throw new ExportCancelledError();
        skippedFiles.push({
          name: item.name,
          reason: err instanceof Error ? err.message : 'Could not decode image.',
        });
        continue;
      }

      if (embeddedCount % settings.imagesPerPage === 0) {
        encoded.groupOrientation = resolveMultiUpOrientation(index);
      }

      if (signal?.aborted) {
        throw new ExportCancelledError();
      }

      try {
        await client.addImage(encoded, settings);
        embeddedCount += 1;
      } catch (embedErr) {
        if (signal?.aborted) throw new ExportCancelledError();

        // Retry once via canvas re-encode in case raw PNG/JPEG used an unsupported variant
        try {
          const fallbackEncoded = await forceReencodeViaCanvas(
            item.file,
            settings.quality,
            item.rotation,
            settings.scanFilter
          );
          if (embeddedCount % settings.imagesPerPage === 0) {
            fallbackEncoded.groupOrientation = resolveMultiUpOrientation(index);
          }
          await client.addImage(fallbackEncoded, settings);
          embeddedCount += 1;
        } catch (retryErr) {
          if (signal?.aborted) throw new ExportCancelledError();
          skippedFiles.push({
            name: item.name,
            reason:
              retryErr instanceof Error
                ? retryErr.message
                : embedErr instanceof Error
                  ? embedErr.message
                  : 'Could not embed image into PDF.',
          });
        }
      }
    }

    if (signal?.aborted) {
      throw new ExportCancelledError();
    }

    onProgress?.({
      phase: 'assembling',
      current: total,
      total,
      message: 'Finalizing PDF document…',
    });
    await yieldToBrowser();

    const { pdfBuffer, pageCount } = await client.finalize();
    if (signal?.aborted) {
      throw new ExportCancelledError();
    }

    const blob = new Blob([pdfBuffer], { type: 'application/pdf' });
    return {
      blob,
      filename,
      pageCount,
      skippedFiles,
    };
  } catch (err) {
    if (signal?.aborted || isCancelledError(err)) {
      throw new ExportCancelledError();
    }
    throw formatMemoryOrExportError(err);
  } finally {
    signal?.removeEventListener('abort', onAbort);
    client.dispose();
  }
}
