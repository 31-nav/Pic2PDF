import { useMemo, useState } from 'react';
import {
  canSharePdf,
  isIosDevice,
  isStandaloneMode,
  openPdfInTab,
  sharePdfFile,
  triggerPdfDownload,
} from '../lib/download';
import { formatBytes } from '../lib/fileValidation';
import type { ExportProgress, ExportResult } from '../types';
import {
  IconAlert,
  IconCheck,
  IconDownload,
  IconFilePdf,
  IconShare,
  IconX,
} from './Icons';

interface ProgressPanelProps {
  progress: ExportProgress;
  result: ExportResult | null;
  errorMessage: string | null;
  onCancel: () => void;
  onDismiss: () => void;
  onRetry: () => void;
}

export function ProgressPanel({
  progress,
  result,
  errorMessage,
  onCancel,
  onDismiss,
  onRetry,
}: ProgressPanelProps) {
  const [shareNote, setShareNote] = useState<string | null>(null);
  const ios = useMemo(() => isIosDevice(), []);
  const standalone = useMemo(() => isStandaloneMode(), []);
  const shareSupported = useMemo(
    () => (result ? canSharePdf(result.blob, result.filename) : false),
    [result]
  );

  if (
    progress.phase === 'idle' &&
    !result &&
    !errorMessage
  ) {
    return null;
  }

  if (progress.phase === 'preparing' || progress.phase === 'assembling') {
    const pct =
      progress.total > 0
        ? Math.min(100, Math.round((progress.current / progress.total) * 100))
        : 0;

    return (
      <section className="status-card status-card--progress" aria-live="polite">
        <div className="status-card__head">
          <div className="status-card__title-wrap">
            <span className="spinner" aria-hidden="true" />
            <div>
              <h2 className="status-card__title">
                {progress.phase === 'assembling'
                  ? 'Assembling PDF file…'
                  : `Building PDF (${pct}%)`}
              </h2>
              <p className="status-card__subtitle">{progress.message}</p>
            </div>
          </div>
          <button
            type="button"
            className="btn btn--ghost btn--sm"
            onClick={onCancel}
          >
            Cancel
          </button>
        </div>

        <div
          className="progress-track"
          role="progressbar"
          aria-valuemin={0}
          aria-valuemax={progress.total || 1}
          aria-valuenow={progress.current}
          aria-label="PDF creation progress"
        >
          <div className="progress-fill" style={{ width: `${pct}%` }} />
        </div>
      </section>
    );
  }

  if (progress.phase === 'cancelled') {
    return (
      <section className="status-card status-card--neutral" aria-live="polite">
        <div className="status-card__head">
          <p className="status-card__subtitle">
            PDF creation was cancelled. Your image queue is unchanged.
          </p>
          <button
            type="button"
            className="icon-btn"
            onClick={onDismiss}
            aria-label="Dismiss notice"
          >
            <IconX className="icon-sm" />
          </button>
        </div>
      </section>
    );
  }

  if (progress.phase === 'error' || errorMessage) {
    return (
      <section className="status-card status-card--error" role="alert">
        <div className="status-card__head">
          <div className="status-card__title-wrap">
            <IconAlert className="icon-md status-card__icon" />
            <div>
              <h2 className="status-card__title">Could not create PDF</h2>
              <p className="status-card__subtitle">
                {errorMessage || progress.message}
              </p>
            </div>
          </div>
          <button
            type="button"
            className="icon-btn"
            onClick={onDismiss}
            aria-label="Dismiss error"
          >
            <IconX className="icon-sm" />
          </button>
        </div>
        <div className="status-card__actions">
          <button type="button" className="btn btn--secondary btn--sm" onClick={onRetry}>
            Try again
          </button>
        </div>
      </section>
    );
  }

  if (!result) {
    return null;
  }

  const handleShare = async () => {
    setShareNote(null);
    try {
      const outcome = await sharePdfFile(result.blob, result.filename);
      if (outcome === 'unsupported') {
        setShareNote(
          'Direct file sharing is not available in this browser. Use Download PDF or Open PDF instead.'
        );
      }
    } catch {
      setShareNote(
        'Could not open the share sheet. Try Download PDF or Open PDF and use your browser menu to save.'
      );
    }
  };

  return (
    <section className="status-card status-card--success" aria-live="polite">
      <div className="status-card__head">
        <div className="status-card__title-wrap">
          <span className="status-check" aria-hidden="true">
            <IconCheck className="icon-sm" />
          </span>
          <div>
            <h2 className="status-card__title">Your PDF is ready</h2>
            <p className="status-card__subtitle">
              <strong>{result.filename}</strong> · {result.pageCount}{' '}
              {result.pageCount === 1 ? 'page' : 'pages'} · {formatBytes(result.byteSize)}
            </p>
          </div>
        </div>
        <button
          type="button"
          className="icon-btn"
          onClick={onDismiss}
          aria-label="Dismiss completed PDF banner"
        >
          <IconX className="icon-sm" />
        </button>
      </div>

      <div className="status-card__actions">
        <button
          type="button"
          className="btn btn--primary btn--lg"
          onClick={() => triggerPdfDownload(result.url, result.filename)}
        >
          <IconDownload className="icon-sm" />
          <span>Download PDF</span>
        </button>

        {shareSupported && (
          <button
            type="button"
            className="btn btn--secondary btn--lg"
            onClick={handleShare}
          >
            <IconShare className="icon-sm" />
            <span>{ios ? 'Save to Files / Share' : 'Share PDF'}</span>
          </button>
        )}

        <button
          type="button"
          className="btn btn--ghost"
          onClick={() => openPdfInTab(result.url)}
        >
          <IconFilePdf className="icon-sm" />
          <span>Open in browser</span>
        </button>
      </div>

      {(ios || standalone) && (
        <p className="status-card__tip">
          <strong>iPhone / iPad tip:</strong> Tap{' '}
          {shareSupported ? (
            <>
              <strong>Save to Files / Share</strong> to save directly to the Files app, or tap{' '}
              <strong>Download PDF</strong> / <strong>Open in browser</strong> and use Safari&rsquo;s
              Share button &rarr; <em>Save to Files</em>.
            </>
          ) : (
            <>
              <strong>Download PDF</strong> or <strong>Open in browser</strong>, then use
              Safari&rsquo;s Share button &rarr; <em>Save to Files</em>.
            </>
          )}
        </p>
      )}

      {shareNote && <p className="status-card__tip">{shareNote}</p>}

      {result.skippedFiles.length > 0 && (
        <div className="skipped-box" role="status">
          <strong>
            {result.skippedFiles.length}{' '}
            {result.skippedFiles.length === 1 ? 'file was' : 'files were'} skipped:
          </strong>
          <ul>
            {result.skippedFiles.map((f, i) => (
              <li key={`${f.name}-${i}`}>
                <code>{f.name}</code>: {f.reason}
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
