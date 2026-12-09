import { useEffect, useState } from 'react';
import { formatBytes } from '../lib/fileValidation';
import type { QueuedImage } from '../types';
import {
  IconAlert,
  IconArrowLeft,
  IconArrowRight,
  IconTrash,
  IconX,
} from './Icons';

interface ImagePreviewProps {
  items: QueuedImage[];
  activeIndex: number | null;
  disabled?: boolean;
  onClose: () => void;
  onNavigate: (nextIndex: number) => void;
  onRemove: (id: string) => void;
}

export function ImagePreview({
  items,
  activeIndex,
  disabled = false,
  onClose,
  onNavigate,
  onRemove,
}: ImagePreviewProps) {
  const item =
    activeIndex !== null && activeIndex >= 0 && activeIndex < items.length
      ? items[activeIndex]
      : null;

  const [previewUrl, setPreviewUrl] = useState<string | null>(null);

  useEffect(() => {
    if (!item) {
      setPreviewUrl(null);
      return;
    }

    const url = URL.createObjectURL(item.file);
    setPreviewUrl(url);
    return () => {
      URL.revokeObjectURL(url);
    };
  }, [item?.id, item?.file]);

  useEffect(() => {
    if (activeIndex === null) return;

    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onClose();
      } else if (event.key === 'ArrowLeft' && activeIndex > 0) {
        event.preventDefault();
        onNavigate(activeIndex - 1);
      } else if (event.key === 'ArrowRight' && activeIndex < items.length - 1) {
        event.preventDefault();
        onNavigate(activeIndex + 1);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [activeIndex, items.length, onClose, onNavigate]);

  if (!item || activeIndex === null) {
    return null;
  }

  const hasPrev = activeIndex > 0;
  const hasNext = activeIndex < items.length - 1;

  const handleRemoveCurrent = () => {
    const targetId = item.id;
    if (items.length <= 1) {
      onClose();
    } else if (activeIndex >= items.length - 1) {
      onNavigate(activeIndex - 1);
    }
    onRemove(targetId);
  };

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="preview-modal-title"
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div className="modal-panel">
        <header className="modal-header">
          <div className="modal-header__title-group">
            <span className="modal-badge">
              Page {activeIndex + 1} of {items.length}
            </span>
            <h2 id="preview-modal-title" className="modal-title" title={item.name}>
              {item.name}
            </h2>
            <p className="modal-subtitle">
              {item.width && item.height ? `${item.width} × ${item.height} px · ` : ''}
              {formatBytes(item.sizeBytes)}
            </p>
          </div>
          <button
            type="button"
            className="icon-btn modal-close"
            onClick={onClose}
            aria-label="Close preview"
          >
            <IconX className="icon-md" />
          </button>
        </header>

        <div className="modal-stage">
          {item.thumbnailStatus === 'error' ? (
            <div className="modal-error">
              <IconAlert className="icon-lg" />
              <p>{item.errorMessage || 'This image could not be decoded.'}</p>
            </div>
          ) : previewUrl ? (
            <img
              src={previewUrl}
              alt={`Preview of ${item.name}`}
              className="modal-image"
            />
          ) : null}
        </div>

        <footer className="modal-footer">
          <div className="modal-nav">
            <button
              type="button"
              className="btn btn--secondary"
              onClick={() => onNavigate(activeIndex - 1)}
              disabled={!hasPrev}
            >
              <IconArrowLeft className="icon-sm" />
              <span>Previous</span>
            </button>
            <button
              type="button"
              className="btn btn--secondary"
              onClick={() => onNavigate(activeIndex + 1)}
              disabled={!hasNext}
            >
              <span>Next</span>
              <IconArrowRight className="icon-sm" />
            </button>
          </div>

          <button
            type="button"
            className="btn btn--ghost btn--danger-text"
            onClick={handleRemoveCurrent}
            disabled={disabled}
          >
            <IconTrash className="icon-sm" />
            <span>Remove from queue</span>
          </button>
        </footer>
      </div>
    </div>
  );
}
