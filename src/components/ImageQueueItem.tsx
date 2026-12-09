import { memo, useState } from 'react';
import type { FormEvent, PointerEvent } from 'react';
import { formatBytes } from '../lib/fileValidation';
import type { QueuedImage } from '../types';
import {
  IconAlert,
  IconArrowDown,
  IconArrowUp,
  IconGrip,
  IconTrash,
  IconZoom,
} from './Icons';

interface ImageQueueItemProps {
  item: QueuedImage;
  index: number;
  total: number;
  viewMode: 'list' | 'grid';
  isDragging: boolean;
  isDropTarget: boolean;
  disabled: boolean;
  onPreview: (index: number) => void;
  onMoveUp: (index: number) => void;
  onMoveDown: (index: number) => void;
  onMoveTo: (fromIndex: number, toIndex: number) => void;
  onRemove: (id: string) => void;
  onDragHandlePointerDown: (index: number, event: PointerEvent<HTMLButtonElement>) => void;
}

export const ImageQueueItem = memo(function ImageQueueItem({
  item,
  index,
  total,
  viewMode,
  isDragging,
  isDropTarget,
  disabled,
  onPreview,
  onMoveUp,
  onMoveDown,
  onMoveTo,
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

  const dimensionsText =
    item.width && item.height ? `${item.width} × ${item.height}` : 'Reading…';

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
          onClick={() => onMoveUp(index)}
          disabled={disabled || index === 0}
          aria-label={`Move ${item.name} up`}
          title="Move up"
        >
          <IconArrowUp className="icon-sm" />
        </button>
        <button
          type="button"
          className="icon-btn"
          onClick={() => onMoveDown(index)}
          disabled={disabled || index === total - 1}
          aria-label={`Move ${item.name} down`}
          title="Move down"
        >
          <IconArrowDown className="icon-sm" />
        </button>
        <button
          type="button"
          className="icon-btn icon-btn--danger"
          onClick={() => onRemove(item.id)}
          disabled={disabled}
          aria-label={`Remove ${item.name}`}
          title="Remove"
        >
          <IconTrash className="icon-sm" />
        </button>
      </div>
    </li>
  );
});
