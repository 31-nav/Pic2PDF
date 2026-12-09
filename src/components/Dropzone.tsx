import { useRef, useState } from 'react';
import type { ChangeEvent, DragEvent } from 'react';
import { IconPlus, IconUpload } from './Icons';

interface DropzoneProps {
  hasItems: boolean;
  disabled?: boolean;
  onFilesSelected: (files: FileList | File[]) => void;
}

export function Dropzone({ hasItems, disabled = false, onFilesSelected }: DropzoneProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const filesInputRef = useRef<HTMLInputElement | null>(null);
  const dragDepthRef = useRef<number>(0);
  const [isDragActive, setIsDragActive] = useState(false);

  const openPicker = () => {
    if (disabled) return;
    inputRef.current?.click();
  };

  const openFilesPicker = () => {
    if (disabled) return;
    filesInputRef.current?.click();
  };

  const handleFileChange = (event: ChangeEvent<HTMLInputElement>) => {
    const files = event.target.files;
    if (files && files.length > 0) {
      onFilesSelected(files);
    }
    // Reset so picking the same file(s) again still fires onChange
    event.target.value = '';
  };

  const handleDragEnter = (event: DragEvent<HTMLDivElement>) => {
    if (disabled) return;
    if (!event.dataTransfer?.types?.includes('Files')) return;
    event.preventDefault();
    event.stopPropagation();
    dragDepthRef.current += 1;
    setIsDragActive(true);
  };

  const handleDragOver = (event: DragEvent<HTMLDivElement>) => {
    if (disabled) return;
    if (!event.dataTransfer?.types?.includes('Files')) return;
    event.preventDefault();
    event.stopPropagation();
    event.dataTransfer.dropEffect = 'copy';
  };

  const handleDragLeave = (event: DragEvent<HTMLDivElement>) => {
    if (disabled) return;
    if (!event.dataTransfer?.types?.includes('Files')) return;
    event.preventDefault();
    event.stopPropagation();
    dragDepthRef.current = Math.max(0, dragDepthRef.current - 1);
    if (dragDepthRef.current === 0) {
      setIsDragActive(false);
    }
  };

  const handleDrop = (event: DragEvent<HTMLDivElement>) => {
    if (disabled) return;
    if (!event.dataTransfer?.files?.length) {
      dragDepthRef.current = 0;
      setIsDragActive(false);
      return;
    }
    event.preventDefault();
    event.stopPropagation();
    dragDepthRef.current = 0;
    setIsDragActive(false);
    onFilesSelected(event.dataTransfer.files);
  };

  return (
    <div
      className={`dropzone ${hasItems ? 'dropzone--compact' : 'dropzone--hero'} ${
        isDragActive ? 'dropzone--active' : ''
      } ${disabled ? 'dropzone--disabled' : ''}`}
      onDragEnter={handleDragEnter}
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
    >
      <input
        ref={inputRef}
        type="file"
        multiple
        accept="image/*"
        className="sr-only"
        aria-label="Choose images from your gallery"
        onChange={handleFileChange}
        disabled={disabled}
      />

      <input
        ref={filesInputRef}
        type="file"
        multiple
        className="sr-only"
        aria-label="Browse image files from folders"
        onChange={handleFileChange}
        disabled={disabled}
      />

      {!hasItems ? (
        <div className="dropzone__content">
          <div className="dropzone__icon-wrap" aria-hidden="true">
            <IconUpload className="icon-lg" />
          </div>
          <h2 className="dropzone__title">Select or drop images to begin</h2>
          <p className="dropzone__subtitle">
            Choose 1 or 200+ photos from your gallery or files. Your picker order is preserved
            automatically — nothing is uploaded anywhere.
          </p>
          <div className="dropzone__actions">
            <button
              type="button"
              className="btn btn--primary btn--lg"
              onClick={openPicker}
              disabled={disabled}
            >
              <IconPlus className="icon-sm" />
              <span>Select Images</span>
            </button>
            <button
              type="button"
              className="btn btn--secondary btn--lg"
              onClick={openFilesPicker}
              disabled={disabled}
              title="Useful on Android to select more than 100 images at once from folders"
            >
              <span>Browse Files</span>
            </button>
          </div>
          <p className="dropzone__hint">
            Supports JPEG, PNG, and WebP. If your phone&rsquo;s gallery limits one pick to 100
            photos, use <strong>Browse Files</strong> or tap <strong>Add Images</strong> again
            to append more.
          </p>
        </div>
      ) : (
        <div className="dropzone__compact-inner">
          <div className="dropzone__compact-text">
            <strong>Add more images</strong>
            <span>
              Appends in picker order (no app limit — add 100+ at a time in batches or via
              Browse Files).
            </span>
          </div>
          <div className="dropzone__compact-actions">
            <button
              type="button"
              className="btn btn--secondary btn--sm"
              onClick={openFilesPicker}
              disabled={disabled}
            >
              <span>Browse Files</span>
            </button>
            <button
              type="button"
              className="btn btn--secondary"
              onClick={openPicker}
              disabled={disabled}
            >
              <IconPlus className="icon-sm" />
              <span>Add Images</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
