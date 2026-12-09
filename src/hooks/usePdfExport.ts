import { useCallback, useEffect, useRef, useState } from 'react';
import { isIosDevice, triggerPdfDownload } from '../lib/download';
import { buildPdfFromImages, isCancelledError } from '../lib/pdfBuilder';
import type {
  ExportProgress,
  ExportResult,
  PdfSettings,
  QueuedImage,
} from '../types';

const INITIAL_PROGRESS: ExportProgress = {
  phase: 'idle',
  current: 0,
  total: 0,
  message: '',
};

export function usePdfExport() {
  const [progress, setProgress] = useState<ExportProgress>(INITIAL_PROGRESS);
  const [result, setResult] = useState<ExportResult | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const abortRef = useRef<AbortController | null>(null);
  const resultUrlRef = useRef<string | null>(null);

  const revokePreviousResult = useCallback(() => {
    if (resultUrlRef.current) {
      URL.revokeObjectURL(resultUrlRef.current);
      resultUrlRef.current = null;
    }
  }, []);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
      revokePreviousResult();
    };
  }, [revokePreviousResult]);

  const resetExport = useCallback(() => {
    abortRef.current?.abort();
    abortRef.current = null;
    revokePreviousResult();
    setResult(null);
    setErrorMessage(null);
    setProgress(INITIAL_PROGRESS);
  }, [revokePreviousResult]);

  const cancelExport = useCallback(() => {
    abortRef.current?.abort();
  }, []);

  const startExport = useCallback(
    async (items: QueuedImage[], settings: PdfSettings) => {
      if (items.length === 0) return;

      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;

      revokePreviousResult();
      setResult(null);
      setErrorMessage(null);
      setProgress({
        phase: 'preparing',
        current: 0,
        total: items.length,
        message: 'Starting PDF creation…',
      });

      try {
        const output = await buildPdfFromImages({
          items,
          settings,
          signal: controller.signal,
          onProgress: (nextProgress) => {
            if (!controller.signal.aborted) {
              setProgress(nextProgress);
            }
          },
        });

        if (controller.signal.aborted) {
          return;
        }

        const url = URL.createObjectURL(output.blob);
        resultUrlRef.current = url;

        const exportResult: ExportResult = {
          blob: output.blob,
          url,
          filename: output.filename,
          pageCount: output.pageCount,
          byteSize: output.blob.size,
          createdAt: Date.now(),
          skippedFiles: output.skippedFiles,
        };

        setResult(exportResult);
        setProgress({
          phase: 'completed',
          current: items.length,
          total: items.length,
          message: `Created ${output.filename} (${output.pageCount} ${
            output.pageCount === 1 ? 'page' : 'pages'
          }).`,
        });

        // Desktop and Android browsers usually honor automatic download here;
        // iOS Safari relies on the prominent Download / Share controls below.
        if (!isIosDevice()) {
          triggerPdfDownload(url, output.filename);
        }
      } catch (err) {
        if (isCancelledError(err) || controller.signal.aborted) {
          setProgress({
            phase: 'cancelled',
            current: 0,
            total: 0,
            message: 'PDF creation cancelled.',
          });
          return;
        }

        const message =
          err instanceof Error
            ? err.message
            : 'An unexpected error occurred while building the PDF.';
        setErrorMessage(message);
        setProgress({
          phase: 'error',
          current: 0,
          total: items.length,
          message,
        });
      } finally {
        if (abortRef.current === controller) {
          abortRef.current = null;
        }
      }
    },
    [revokePreviousResult]
  );

  const isExporting =
    progress.phase === 'preparing' || progress.phase === 'assembling';

  return {
    progress,
    result,
    errorMessage,
    isExporting,
    startExport,
    cancelExport,
    resetExport,
  };
}
