import { useCallback, useEffect, useRef, useState } from 'react';
import { classifyIncomingFiles } from '../lib/fileValidation';
import { generateThumbnailAndMetadata } from '../lib/imageProcessor';
import type { ImageRotation, QueuedImage, RejectedFile } from '../types';

function createUniqueId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `img-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}

const THUMBNAIL_CONCURRENCY = 2;

export function useImageQueue() {
  const [items, setItems] = useState<QueuedImage[]>([]);
  const [rejectedFiles, setRejectedFiles] = useState<RejectedFile[]>([]);

  // Track active item IDs and generated thumbnail URLs for leak-free cleanup
  const activeIdsRef = useRef<Set<string>>(new Set());
  const thumbUrlsRef = useRef<Map<string, string>>(new Map());
  const pendingQueueRef = useRef<Array<{ id: string; file: File }>>([]);
  const activeWorkersRef = useRef<number>(0);
  const isMountedRef = useRef<boolean>(true);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      pendingQueueRef.current = [];
      activeIdsRef.current.clear();
      for (const url of thumbUrlsRef.current.values()) {
        URL.revokeObjectURL(url);
      }
      thumbUrlsRef.current.clear();
    };
  }, []);

  const pumpThumbnails = useCallback(() => {
    while (
      activeWorkersRef.current < THUMBNAIL_CONCURRENCY &&
      pendingQueueRef.current.length > 0
    ) {
      const next = pendingQueueRef.current.shift();
      if (!next) break;
      if (!activeIdsRef.current.has(next.id)) continue;

      activeWorkersRef.current += 1;

      generateThumbnailAndMetadata(next.file)
        .then((result) => {
          if (!isMountedRef.current || !activeIdsRef.current.has(next.id)) {
            URL.revokeObjectURL(result.thumbnailUrl);
            return;
          }

          thumbUrlsRef.current.set(next.id, result.thumbnailUrl);
          setItems((prev) =>
            prev.map((item) =>
              item.id === next.id
                ? {
                    ...item,
                    thumbnailUrl: result.thumbnailUrl,
                    thumbnailStatus: 'ready',
                    width: result.width,
                    height: result.height,
                    exifOrientation: result.exifOrientation,
                    errorMessage: undefined,
                  }
                : item
            )
          );
        })
        .catch((err) => {
          if (!isMountedRef.current || !activeIdsRef.current.has(next.id)) {
            return;
          }
          const message =
            err instanceof Error ? err.message : 'Unable to decode this image.';
          setItems((prev) =>
            prev.map((item) =>
              item.id === next.id
                ? {
                    ...item,
                    thumbnailStatus: 'error',
                    errorMessage: message,
                  }
                : item
            )
          );
        })
        .finally(() => {
          activeWorkersRef.current = Math.max(0, activeWorkersRef.current - 1);
          if (isMountedRef.current) {
            pumpThumbnails();
          }
        });
    }
  }, []);

  const addFiles = useCallback(
    (incoming: FileList | File[]) => {
      const fileArray = Array.from(incoming);
      if (fileArray.length === 0) return;

      // Preserve the exact picker / drop order without sorting
      const { accepted, rejected } = classifyIncomingFiles(fileArray);

      if (rejected.length > 0) {
        setRejectedFiles((prev) => [...prev, ...rejected]);
      }

      if (accepted.length === 0) return;

      const newItems: QueuedImage[] = accepted.map((file) => {
        const id = createUniqueId();
        activeIdsRef.current.add(id);
        pendingQueueRef.current.push({ id, file });
        return {
          id,
          file,
          name: file.name || 'image',
          sizeBytes: file.size,
          mimeType: file.type || '',
          thumbnailUrl: null,
          thumbnailStatus: 'pending',
          width: null,
          height: null,
          exifOrientation: 1,
          rotation: 0,
        };
      });

      setItems((prev) => [...prev, ...newItems]);
      pumpThumbnails();
    },
    [pumpThumbnails]
  );

  const removeItem = useCallback((id: string) => {
    activeIdsRef.current.delete(id);
    pendingQueueRef.current = pendingQueueRef.current.filter((entry) => entry.id !== id);
    const url = thumbUrlsRef.current.get(id);
    if (url) {
      URL.revokeObjectURL(url);
      thumbUrlsRef.current.delete(id);
    }
    setItems((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const clearQueue = useCallback(() => {
    activeIdsRef.current.clear();
    pendingQueueRef.current = [];
    for (const url of thumbUrlsRef.current.values()) {
      URL.revokeObjectURL(url);
    }
    thumbUrlsRef.current.clear();
    setItems([]);
    setRejectedFiles([]);
  }, []);

  const removeErroredItems = useCallback(() => {
    setItems((prev) => {
      const remaining: QueuedImage[] = [];
      for (const item of prev) {
        if (item.thumbnailStatus === 'error') {
          activeIdsRef.current.delete(item.id);
          const url = thumbUrlsRef.current.get(item.id);
          if (url) {
            URL.revokeObjectURL(url);
            thumbUrlsRef.current.delete(item.id);
          }
        } else {
          remaining.push(item);
        }
      }
      return remaining;
    });
  }, []);

  const moveItem = useCallback((fromIndex: number, toIndex: number) => {
    setItems((prev) => {
      if (
        fromIndex < 0 ||
        toIndex < 0 ||
        fromIndex >= prev.length ||
        toIndex >= prev.length ||
        fromIndex === toIndex
      ) {
        return prev;
      }
      const next = [...prev];
      const [moved] = next.splice(fromIndex, 1);
      next.splice(toIndex, 0, moved);
      return next;
    });
  }, []);

  const moveUp = useCallback(
    (index: number) => {
      if (index > 0) {
        moveItem(index, index - 1);
      }
    },
    [moveItem]
  );

  const moveDown = useCallback(
    (index: number) => {
      moveItem(index, index + 1);
    },
    [moveItem]
  );

  const rotateItem = useCallback((id: string) => {
    setItems((prev) =>
      prev.map((item) => {
        if (item.id !== id) return item;
        const nextRotation = ((item.rotation + 90) % 360) as ImageRotation;
        return { ...item, rotation: nextRotation };
      })
    );
  }, []);

  const reverseQueue = useCallback(() => {
    setItems((prev) => (prev.length > 1 ? [...prev].reverse() : prev));
  }, []);

  const dismissRejectedFiles = useCallback(() => {
    setRejectedFiles([]);
  }, []);

  return {
    items,
    rejectedFiles,
    addFiles,
    removeItem,
    clearQueue,
    removeErroredItems,
    moveItem,
    moveUp,
    moveDown,
    rotateItem,
    reverseQueue,
    dismissRejectedFiles,
  };
}
