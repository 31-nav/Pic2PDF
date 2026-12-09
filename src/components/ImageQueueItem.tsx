import { memo, useState } from 'react';
import type { CSSProperties, FormEvent, PointerEvent } from 'react';
import { formatBytes } from '../lib/fileValidation';
import { getRotatedDimensions } from '../lib/imageSizing';
import type { QueuedImage, ScanFilterOption } from '../types';
import {
  IconAlert,
  IconArrowDown,
  IconArrowUp,
  IconGrip,
  IconRotateCw,
  IconTrash,
  IconZoom,
} from './Icons';

interface ImageQueueItemProps {
  item: QueuedImage;
  index: number;
  total: number;
  viewMode: 'list' | 'grid';
  scanFilter: ScanFilterOption;
  isDragging: boolean;
  isDropTarget: boolean;
  disabled: boolean;
  onPreview: (index: number) => void;
  onMoveUp: (index: number) => void;
  onMoveDown: (index: number) => void;
  onMoveTo: (fromIndex: number, toIndex: number) => void;
  onRotate: (id: string) => void;
  onRemove: (id: string) => void;
  onDragHandlePointerDown: (index: number, event: PointerEvent<HTMLButtonElement>) => void;
}

export function getFilterCss(scanFilter: ScanFilterOption): string | undefined {
  if (scanFilter === 'grayscale') return 'grayscale(100%) contrast(1.15)';
  if (scanFilter === 'bw') return 'grayscale(100%) contrast(2) brightness(1.08)';
  return undefined;
}

export const ImageQueueItem = memo(function ImageQueueItem({
  item,
  index,
  total,
  viewMode,
  scanFilter,
  isDragging,
  isDropTarget,
  disabled,
  onPreview,
  onMoveUp,
  onMoveDown,
  onMoveTo,
  onRotate,
  onRemove,
  onDragHandlePointerDown,
}: ImageQueueItemProps) {
  const [isEditingOrder, setIsEditingOrder] = useState(false);
  const [targetPageInput, setTargetPageInput] = useState(String(index + 1));

  const openOrderEditor = () => {
    if (disabled || total <= 1) return;
    setTargetPageInput(String(index + 1));
    setIsEditingOrder(true);
  };

  const commitOrderJump = (event: FormEvent) => {
    event.preventDefault();
    const parsed = Number.parseInt(targetPageInput, 10);
    if (Number.isFinite(parsed)) {
      const clampedIndex = Math.max(0, Math.min(total - 1, parsed - 1));
      if (clampedIndex !== index) {
        onMoveTo(index, clampedIndex);
      }
    }
    setIsEditingOrder(false);
  };

  const dims =
    item.width && item.height
      ? getRotatedDimensions(item.width, item.height, item.rotation)
      : null;
  const dimensionsText = dims ? `${dims.width} × ${dims.height}` : 'Reading…';

  const thumbStyle: CSSProperties = {
    filter: getFilterCss(scanFilter),
    transform:
      item.rotation === 0
        ? undefined
        : `rotate(${item.rotation}deg)${
            item.rotation === 90 || item.rotation === 270 ? ' scale(0.84)' : ''
          }`,
    objectFit: item.rotation === 0 ? 'cover' : 'contain',
  };

  return (
    <li
      data-queue-index={index}
      className={`queue-item queue-item--${viewMode} ${
        isDragging ? 'queue-item--dragging' : ''
      } ${isDropTarget ? 'queue-item--drop-target' : ''} ${
        item.thumbnailStatus === 'error' ? 'queue-item--error' : ''
      }`}
    >
      <div className="queue-item__top">
        <button
          type="button"
          className="queue-item__grip"
          aria-label={`Drag to reorder ${item.name} (currently page ${index + 1})`}
          title="Drag to reorder"
          disabled={disabled || total <= 1}
          onPointerDown={(event) => onDragHandlePointerDown(index, event)}
        >
          <IconGrip className="icon-sm" />
        </button>

        {isEditingOrder ? (
          <form className="queue-item__jump-form" onSubmit={commitOrderJump}>
            <label className="sr-only" htmlFor={`jump-${item.id}`}>
              Move {item.name} to page number
            </label>
            <input
              id={`jump-${item.id}`}
              type="number"
              min={1}
              max={total}
              inputMode="numeric"
              className="queue-item__jump-input"
              value={targetPageInput}
              onChange={(e) => setTargetPageInput(e.target.value)}
              onBlur={() => setIsEditingOrder(false)}
              autoFocus
            />
            <button type="submit" className="btn btn--xs btn--primary">
              Go
            </button>
          </form>
        ) : (
          <button
            type="button"
            className="queue-item__page-badge"
            onClick={openOrderEditor}
            disabled={disabled || total <= 1}
            title={total > 1 ? 'Click to move to a specific page number' : undefined}
            aria-label={`Page ${index + 1} of ${total}. ${
              total > 1 ? 'Activate to move to a specific page number.' : ''
            }`}
          >
            #{index + 1}
          </button>
        )}

        <button
          type="button"
          className="queue-item__thumb-btn"
          onClick={() => onPreview(index)}
          aria-label={`Preview ${item.name} (page ${index + 1})`}
        >
          {item.thumbnailStatus === 'ready' && item.thumbnailUrl ? (
            <img
              src={item.thumbnailUrl}
              alt={item.name}
              className="queue-item__thumb"
              style={thumbStyle}
              loading="lazy"
              decoding="async"
            />
          ) : item.thumbnailStatus === 'error' ? (
            <div className="queue-item__thumb-fallback queue-item__thumb-fallback--error">
              <IconAlert className="icon-md" />
            </div>
          ) : (
            <div className="queue-item__thumb-fallback" aria-label="Loading thumbnail">
              <span className="spinner spinner--sm" />
            </div>
          )}
          {item.rotation !== 0 && (
            <span className="queue-item__rot-badge" aria-label={`Rotated ${item.rotation} degrees`}>
              {item.rotation}°
            </span>
          )}
          <span className="queue-item__thumb-zoom" aria-hidden="true">
            <IconZoom className="icon-xs" />
          </span>
        </button>
      </div>

      <div className="queue-item__meta">
        <button
          type="button"
          className="queue-item__name"
          onClick={() => onPreview(index)}
          title={item.name}
        >
          {item.name}
        </button>

        <div className="queue-item__details">
          <span>{dimensionsText}</span>
          <span aria-hidden="true">·</span>
          <span>{formatBytes(item.sizeBytes)}</span>
        </div>

        {item.thumbnailStatus === 'error' && item.errorMessage && (
          <p className="queue-item__error-text" role="alert">
            {item.errorMessage}
          </p>
        )}
      </div>

      <div className="queue-item__actions">
        <button
          type="button"
          className="icon-btn"
          onClick={() => onRotate(item.id)}
          disabled={disabled || item.thumbnailStatus === 'error'}
          aria-label={`Rotate ${item.name} 90 degrees`}
          title="Rotate 90°"
        >
          <IconRotateCw className="icon-xs" />
        </button>
        <button
          type="button"
          className="icon-btn"
          onClick={() => onMoveUp(index)}
          disabled={disabled || index === 0}
          aria-label={`Move ${item.name} up`}
          title="Move up"
        >
          <IconArrowUp className="icon-xs" />
        </button>
        <button
          type="button"
          className="icon-btn"
          onClick={() => onMoveDown(index)}
          disabled={disabled || index === total - 1}
          aria-label={`Move ${item.name} down`}
          title="Move down"
        >
          <IconArrowDown className="icon-xs" />
        </button>
        <button
          type="button"
          className="icon-btn icon-btn--danger"
          onClick={() => onRemove(item.id)}
          disabled={disabled}
          aria-label={`Remove ${item.name}`}
          title="Remove"
        >
          <IconTrash className="icon-xs" />
        </button>
      </div>
    </li>
  );
});
