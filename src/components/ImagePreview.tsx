import { useEffect, useState } from 'react';
import { formatBytes } from '../lib/fileValidation';
import { getRotatedDimensions } from '../lib/imageSizing';
import type { QueuedImage, ScanFilterOption } from '../types';
import {
  IconAlert,
  IconArrowLeft,
  IconArrowRight,
  IconRotateCw,
  IconTrash,
  IconX,
} from './Icons';
import { getFilterCss } from './ImageQueueItem';

interface ImagePreviewProps {
  items: QueuedImage[];
  activeIndex: number | null;
  scanFilter: ScanFilterOption;
  disabled?: boolean;
  onClose: () => void;
  onNavigate: (nextIndex: number) => void;
  onRotate: (id: string) => void;
  onRemove: (id: string) => void;
}

export function ImagePreview({
  items,
  activeIndex,
  scanFilter,
  disabled = false,
  onClose,
  onNavigate,
  onRotate,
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
    if (activeIndex === null || !item) return;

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
      } else if (
        (event.key === 'r' || event.key === 'R') &&
        !disabled &&
        item.thumbnailStatus !== 'error'
      ) {
        event.preventDefault();
        onRotate(item.id);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [activeIndex, disabled, item, items.length, onClose, onNavigate, onRotate]);

  if (!item || activeIndex === null) {
    return null;
  }

  const hasPrev = activeIndex > 0;
  const hasNext = activeIndex < items.length - 1;
  const dims =
    item.width && item.height
      ? getRotatedDimensions(item.width, item.height, item.rotation)
      : null;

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
            <div className="modal-badges-row">
              <span className="modal-badge">
                Page {activeIndex + 1} of {items.length}
              </span>
              {item.rotation !== 0 && (
                <span className="modal-badge modal-badge--muted">
                  Rotated {item.rotation}°
                </span>
              )}
            </div>
            <h2 id="preview-modal-title" className="modal-title" title={item.name}>
              {item.name}
            </h2>
            <p className="modal-subtitle">
              {dims ? `${dims.width} × ${dims.height} px · ` : ''}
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
              style={{
                filter: getFilterCss(scanFilter),
                transform:
                  item.rotation === 0
                    ? undefined
                    : `rotate(${item.rotation}deg)${
                        item.rotation === 90 || item.rotation === 270
                          ? ' scale(0.74)'
                          : ''
                      }`,
              }}
            />
          ) : null}
        </div>

        <footer className="modal-footer">
          <div className="modal-nav">
            <button
              type="button"
              className="btn btn--secondary btn--sm"
              onClick={() => onNavigate(activeIndex - 1)}
              disabled={!hasPrev}
            >
              <IconArrowLeft className="icon-sm" />
              <span>Prev</span>
            </button>
            <button
              type="button"
              className="btn btn--secondary btn--sm"
              onClick={() => onNavigate(activeIndex + 1)}
              disabled={!hasNext}
            >
              <span>Next</span>
              <IconArrowRight className="icon-sm" />
            </button>
          </div>

          <div className="modal-nav">
            <button
              type="button"
              className="btn btn--secondary btn--sm"
              onClick={() => onRotate(item.id)}
              disabled={disabled || item.thumbnailStatus === 'error'}
              title="Rotate 90° clockwise (shortcut: R)"
            >
              <IconRotateCw className="icon-sm" />
              <span>Rotate 90°</span>
            </button>
            <button
              type="button"
              className="btn btn--ghost btn--sm btn--danger-text"
              onClick={handleRemoveCurrent}
              disabled={disabled}
            >
              <IconTrash className="icon-sm" />
              <span>Remove</span>
            </button>
          </div>
        </footer>
      </div>
    </div>
  );
}
