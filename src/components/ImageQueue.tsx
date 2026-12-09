import { useCallback, useEffect, useRef, useState } from 'react';
import type { PointerEvent as ReactPointerEvent } from 'react';
import { formatBytes } from '../lib/fileValidation';
import type { QueuedImage, ScanFilterOption } from '../types';
import { IconAlert, IconGrid, IconList, IconReverse, IconTrash } from './Icons';
import { ImageQueueItem } from './ImageQueueItem';

interface ImageQueueProps {
  items: QueuedImage[];
  scanFilter: ScanFilterOption;
  disabled: boolean;
  onPreview: (index: number) => void;
  onMoveUp: (index: number) => void;
  onMoveDown: (index: number) => void;
  onMoveTo: (fromIndex: number, toIndex: number) => void;
  onRotate: (id: string) => void;
  onReverse: () => void;
  onRemove: (id: string) => void;
  onClearAll: () => void;
  onRemoveErrored: () => void;
}

export function ImageQueue({
  items,
  scanFilter,
  disabled,
  onPreview,
  onMoveUp,
  onMoveDown,
  onMoveTo,
  onRotate,
  onReverse,
  onRemove,
  onClearAll,
  onRemoveErrored,
}: ImageQueueProps) {
  const [viewMode, setViewMode] = useState<'list' | 'grid'>('grid');
  const [confirmClear, setConfirmClear] = useState(false);
  const [dragState, setDragState] = useState<{
    fromIndex: number;
    overIndex: number;
  } | null>(null);

  const dragStateRef = useRef<{ fromIndex: number; overIndex: number } | null>(null);

  useEffect(() => {
    if (items.length === 0) {
      setConfirmClear(false);
    }
  }, [items.length]);

  const handleDragHandlePointerDown = useCallback(
    (index: number, event: ReactPointerEvent<HTMLButtonElement>) => {
      if (disabled || items.length <= 1) return;
      if (event.button !== 0 && event.pointerType === 'mouse') return;

      event.preventDefault();
      const initial = { fromIndex: index, overIndex: index };
      dragStateRef.current = initial;
      setDragState(initial);
    },
    [disabled, items.length]
  );

  useEffect(() => {
    if (!dragState) return;

    const handlePointerMove = (event: PointerEvent) => {
      // Gentle auto-scroll near viewport edges for long queues
      const edgeThreshold = 64;
      if (event.clientY < edgeThreshold) {
        window.scrollBy({ top: -14, behavior: 'auto' });
      } else if (event.clientY > window.innerHeight - edgeThreshold) {
        window.scrollBy({ top: 14, behavior: 'auto' });
      }

      const target = document.elementFromPoint(event.clientX, event.clientY);
      const itemEl = target?.closest<HTMLElement>('[data-queue-index]');
      if (!itemEl) return;

      const overIndex = Number.parseInt(itemEl.dataset.queueIndex ?? '', 10);
      if (!Number.isFinite(overIndex)) return;

      const current = dragStateRef.current;
      if (current && current.overIndex !== overIndex) {
        const updated = { fromIndex: current.fromIndex, overIndex };
        dragStateRef.current = updated;
        setDragState(updated);
      }
    };

    const finishDrag = () => {
      const current = dragStateRef.current;
      dragStateRef.current = null;
      setDragState(null);
      if (current && current.fromIndex !== current.overIndex) {
        onMoveTo(current.fromIndex, current.overIndex);
      }
    };

    window.addEventListener('pointermove', handlePointerMove, { passive: true });
    window.addEventListener('pointerup', finishDrag);
    window.addEventListener('pointercancel', finishDrag);

    return () => {
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', finishDrag);
      window.removeEventListener('pointercancel', finishDrag);
    };
  }, [dragState !== null, onMoveTo]);

  if (items.length === 0) {
    return null;
  }

  const totalBytes = items.reduce((sum, item) => sum + item.sizeBytes, 0);
  const erroredCount = items.filter((item) => item.thumbnailStatus === 'error').length;

  return (
    <section className="queue-section" aria-labelledby="queue-heading">
      <div className="queue-header">
        <div className="queue-header__info">
          <h2 id="queue-heading" className="queue-header__title">
            Page Order ({items.length} {items.length === 1 ? 'image' : 'images'})
          </h2>
          <p className="queue-header__meta">
            Total input size: {formatBytes(totalBytes)} · Drag the grip handle, use arrows, or
            tap a <strong>#page</strong> badge to jump.
          </p>
        </div>

        <div className="queue-header__controls">
          <div className="segmented" role="group" aria-label="Queue layout">
            <button
              type="button"
              className={`segmented__btn ${viewMode === 'grid' ? 'is-active' : ''}`}
              onClick={() => setViewMode('grid')}
              aria-pressed={viewMode === 'grid'}
              title="Grid view"
            >
              <IconGrid className="icon-xs" />
              <span>Grid</span>
            </button>
            <button
              type="button"
              className={`segmented__btn ${viewMode === 'list' ? 'is-active' : ''}`}
              onClick={() => setViewMode('list')}
              aria-pressed={viewMode === 'list'}
              title="List view"
            >
              <IconList className="icon-xs" />
              <span>List</span>
            </button>
          </div>

          <button
            type="button"
            className="btn btn--secondary btn--sm"
            onClick={onReverse}
            disabled={disabled || items.length <= 1}
            title="Reverse current page order"
          >
            <IconReverse className="icon-xs" />
            <span>Reverse</span>
          </button>

          {!confirmClear ? (
            <button
              type="button"
              className="btn btn--ghost btn--danger-text"
              onClick={() => setConfirmClear(true)}
              disabled={disabled}
            >
              <IconTrash className="icon-xs" />
              <span>Clear queue</span>
            </button>
          ) : (
            <div className="confirm-inline" role="group" aria-label="Confirm clearing queue">
              <button
                type="button"
                className="btn btn--xs btn--danger"
                onClick={() => {
                  setConfirmClear(false);
                  onClearAll();
                }}
                disabled={disabled}
              >
                Confirm clear ({items.length})
              </button>
              <button
                type="button"
                className="btn btn--xs btn--ghost"
                onClick={() => setConfirmClear(false)}
              >
                Cancel
              </button>
            </div>
          )}
        </div>
      </div>

      {erroredCount > 0 && (
        <div className="banner banner--warning" role="alert">
          <IconAlert className="icon-md banner__icon" />
          <div className="banner__body">
            <strong>
              {erroredCount} {erroredCount === 1 ? 'image' : 'images'} could not be decoded
            </strong>
            <span>
              Undecodable files (such as HEIC/HEIF in browsers without HEIC support) will be
              skipped during PDF creation unless removed.
            </span>
          </div>
          <button
            type="button"
            className="btn btn--xs btn--secondary"
            onClick={onRemoveErrored}
            disabled={disabled}
          >
            Remove unreadable
          </button>
        </div>
      )}

      <ol
        className={`queue-list queue-list--${viewMode} ${
          dragState ? 'queue-list--reordering' : ''
        }`}
      >
        {items.map((item, index) => (
          <ImageQueueItem
            key={item.id}
            item={item}
            index={index}
            total={items.length}
            viewMode={viewMode}
            scanFilter={scanFilter}
            isDragging={dragState?.fromIndex === index}
            isDropTarget={
              dragState !== null &&
              dragState.overIndex === index &&
              dragState.fromIndex !== index
            }
            disabled={disabled}
            onPreview={onPreview}
            onMoveUp={onMoveUp}
            onMoveDown={onMoveDown}
            onMoveTo={onMoveTo}
            onRotate={onRotate}
            onRemove={onRemove}
            onDragHandlePointerDown={handleDragHandlePointerDown}
          />
        ))}
      </ol>
    </section>
  );
}
