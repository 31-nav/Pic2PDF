import { PdfDocumentSession } from '../lib/pdfCore';
import type { EncodedPdfImage, PdfSettings } from '../types';

export type WorkerRequest =
  | { type: 'init'; title: string }
  | {
      type: 'add-image';
      requestId: number;
      image: EncodedPdfImage;
      settings: PdfSettings;
    }
  | { type: 'finalize'; requestId: number };

export type WorkerResponse =
  | { type: 'ready' }
  | { type: 'image-added'; requestId: number }
  | { type: 'image-error'; requestId: number; error: string }
  | { type: 'finalized'; requestId: number; pdfBuffer: ArrayBuffer; pageCount: number }
  | { type: 'error'; requestId?: number; error: string };

interface WorkerScope {
  onmessage: ((event: MessageEvent<WorkerRequest>) => void) | null;
  postMessage: (message: WorkerResponse, transfer?: Transferable[]) => void;
}

const workerScope = self as unknown as WorkerScope;

let session: PdfDocumentSession | null = null;

workerScope.onmessage = async (event: MessageEvent<WorkerRequest>) => {
  const data = event.data;

  if (data.type === 'init') {
    try {
      session = new PdfDocumentSession(data.title);
      workerScope.postMessage({ type: 'ready' });
    } catch (err) {
      workerScope.postMessage({
        type: 'error',
        error: err instanceof Error ? err.message : 'Failed to initialize PDF document.',
      });
    }
    return;
  }

  if (data.type === 'add-image') {
    if (!session) {
      workerScope.postMessage({
        type: 'image-error',
        requestId: data.requestId,
        error: 'PDF session was not initialized.',
      });
      return;
    }

    try {
      await session.addEncodedImage(data.image, data.settings);
      workerScope.postMessage({ type: 'image-added', requestId: data.requestId });
    } catch (err) {
      workerScope.postMessage({
        type: 'image-error',
        requestId: data.requestId,
        error: err instanceof Error ? err.message : 'Failed to embed image into PDF.',
      });
    }
    return;
  }

  if (data.type === 'finalize') {
    if (!session) {
      workerScope.postMessage({
        type: 'error',
        requestId: data.requestId,
        error: 'PDF session was not initialized.',
      });
      return;
    }

    try {
      const pageCount = session.getPageCount();
      const bytes = await session.finalize();
      // Slice to an exact-sized owned ArrayBuffer for zero-copy transfer
      const pdfBuffer = bytes.buffer.slice(
        bytes.byteOffset,
        bytes.byteOffset + bytes.byteLength
      ) as ArrayBuffer;
      session = null;
      workerScope.postMessage(
        { type: 'finalized', requestId: data.requestId, pdfBuffer, pageCount },
        [pdfBuffer]
      );
    } catch (err) {
      session = null;
      workerScope.postMessage({
        type: 'error',
        requestId: data.requestId,
        error: err instanceof Error ? err.message : 'Failed to finalize PDF file.',
      });
    }
  }
};
