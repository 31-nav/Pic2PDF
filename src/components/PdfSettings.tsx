import { useMemo, useState } from 'react';
import { formatBytes } from '../lib/fileValidation';
import {
  estimatePdfByteSize,
  getRotatedDimensions,
  QUALITY_PRESETS,
} from '../lib/imageSizing';
import type {
  ImagesPerPageOption,
  MarginOption,
  OrientationOption,
  PageSizeOption,
  PdfSettings as PdfSettingsType,
  QualityOption,
  QueuedImage,
  ScanFilterOption,
} from '../types';
import { IconEdit, IconFilePdf } from './Icons';

interface PdfSettingsProps {
  settings: PdfSettingsType;
  items: QueuedImage[];
  isExporting: boolean;
  onChange: (next: PdfSettingsType) => void;
  onCreatePdf: () => void;
}

export function PdfSettings({
  settings,
  items,
  isExporting,
  onChange,
  onCreatePdf,
}: PdfSettingsProps) {
  const [isEditingFilename, setIsEditingFilename] = useState(false);

  const update = <K extends keyof PdfSettingsType>(key: K, value: PdfSettingsType[K]) => {
    onChange({ ...settings, [key]: value });
  };

  const validItems = useMemo(
    () => items.filter((item) => item.thumbnailStatus !== 'error'),
    [items]
  );

  const totalPages = Math.max(
    validItems.length > 0 ? 1 : 0,
    Math.ceil(validItems.length / settings.imagesPerPage)
  );

  const estimatedBytes = useMemo(
    () => estimatePdfByteSize(items, settings),
    [items, settings]
  );

  // Determine preview page aspect ratio based on settings & first valid image
  const previewIsLandscape = useMemo(() => {
    if (settings.orientation === 'landscape') return true;
    if (settings.orientation === 'portrait') return false;
    const first = validItems[0];
    if (!first) return false;
    const dims = getRotatedDimensions(
      first.width ?? 1000,
      first.height ?? 1400,
      first.rotation
    );
    if (settings.imagesPerPage === 2) {
      return dims.height >= dims.width;
    }
    return dims.width > dims.height;
  }, [settings.imagesPerPage, settings.orientation, validItems]);

  const previewSlots = Array.from({ length: settings.imagesPerPage }, (_, idx) => idx);

  return (
    <aside
      id="pdf-settings-section"
      className="settings-card"
      aria-labelledby="settings-heading"
    >
      <div className="settings-card__header">
        <h2 id="settings-heading" className="settings-card__title">
          PDF Settings
        </h2>
        <span className="settings-card__badge">
          {totalPages} {totalPages === 1 ? 'page' : 'pages'}
        </span>
      </div>

      {/* Live Page Preview & Estimated Output Size */}
      <div className="preview-summary" aria-label="Live page preview and estimated PDF size">
        <div
          className={`mini-page mini-page--margin-${settings.margin} ${
            previewIsLandscape ? 'mini-page--landscape' : 'mini-page--portrait'
          } mini-page--layout-${settings.imagesPerPage}`}
          aria-hidden="true"
        >
          <div className="mini-page__grid">
            {previewSlots.map((slot) => (
              <div
                key={slot}
                className={`mini-page__slot mini-page__slot--${settings.scanFilter}`}
              >
                <span className="mini-page__sun" />
                <span className="mini-page__mountain" />
              </div>
            ))}
          </div>
          {settings.showPageNumbers && (
            <span className="mini-page__num">1 / {Math.max(1, totalPages)}</span>
          )}
        </div>

        <div className="preview-summary__info">
          <div className="preview-summary__stat">
            <span>Est. PDF size</span>
            <strong>~{formatBytes(estimatedBytes)}</strong>
          </div>
          <div className="preview-summary__meta">
            <span>
              {settings.pageSize === 'auto'
                ? 'Match image'
                : settings.pageSize === 'letter'
                  ? 'US Letter'
                  : 'A4'}{' '}
              · {settings.imagesPerPage}/page · {settings.orientation}
            </span>
          </div>
        </div>
      </div>

      <div className="settings-grid">
        {/* Auto-generated filename with optional Rename toggle */}
        <div className="field">
          <div className="filename-row">
            <span className="field__label">PDF filename</span>
            <button
              type="button"
              className="btn-link"
              onClick={() => setIsEditingFilename((v) => !v)}
              disabled={isExporting}
            >
              <IconEdit className="icon-xs" />
              <span>{isEditingFilename ? 'Done' : 'Rename'}</span>
            </button>
          </div>
          {isEditingFilename ? (
            <input
              id="pdf-filename"
              type="text"
              className="field__input"
              value={settings.filename}
              onChange={(e) => update('filename', e.target.value)}
              placeholder="Pic2PDF.pdf"
              disabled={isExporting}
              aria-label="PDF filename"
            />
          ) : (
            <div className="filename-pill" title="Automatically named — tap Rename to customize">
              <span>{settings.filename}</span>
              <em>Auto</em>
            </div>
          )}
        </div>

        <div className="field">
          <span className="field__label" id="page-size-label">
            Page size
          </span>
          <div className="option-pills" role="group" aria-labelledby="page-size-label">
            {(
              [
                { value: 'a4', label: 'A4' },
                { value: 'letter', label: 'US Letter' },
                { value: 'auto', label: 'Match image' },
              ] as Array<{ value: PageSizeOption; label: string }>
            ).map((opt) => (
              <button
                key={opt.value}
                type="button"
                className={`pill-btn ${settings.pageSize === opt.value ? 'is-selected' : ''}`}
                aria-pressed={settings.pageSize === opt.value}
                onClick={() => update('pageSize', opt.value)}
                disabled={isExporting}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        <div className="field">
          <span className="field__label" id="layout-label">
            Images per page
          </span>
          <div className="option-pills" role="group" aria-labelledby="layout-label">
            {(
              [
                { value: 1, label: '1 / page' },
                { value: 2, label: '2-up' },
                { value: 4, label: '4-up' },
              ] as Array<{ value: ImagesPerPageOption; label: string }>
            ).map((opt) => (
              <button
                key={opt.value}
                type="button"
                className={`pill-btn ${
                  settings.imagesPerPage === opt.value ? 'is-selected' : ''
                }`}
                aria-pressed={settings.imagesPerPage === opt.value}
                onClick={() => update('imagesPerPage', opt.value)}
                disabled={isExporting}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        <div className="field">
          <span className="field__label" id="orientation-label">
            Page orientation
          </span>
          <div className="option-pills" role="group" aria-labelledby="orientation-label">
            {(
              [
                { value: 'auto', label: 'Auto' },
                { value: 'portrait', label: 'Portrait' },
                { value: 'landscape', label: 'Landscape' },
              ] as Array<{ value: OrientationOption; label: string }>
            ).map((opt) => (
              <button
                key={opt.value}
                type="button"
                className={`pill-btn ${settings.orientation === opt.value ? 'is-selected' : ''}`}
                aria-pressed={settings.orientation === opt.value}
                onClick={() => update('orientation', opt.value)}
                disabled={isExporting}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        <div className="field">
          <span className="field__label" id="margin-label">
            Page margin
          </span>
          <div className="option-pills" role="group" aria-labelledby="margin-label">
            {(
              [
                { value: 'none', label: 'None' },
                { value: 'small', label: 'Small' },
                { value: 'medium', label: 'Medium' },
              ] as Array<{ value: MarginOption; label: string }>
            ).map((opt) => (
              <button
                key={opt.value}
                type="button"
                className={`pill-btn ${settings.margin === opt.value ? 'is-selected' : ''}`}
                aria-pressed={settings.margin === opt.value}
                onClick={() => update('margin', opt.value)}
                disabled={isExporting}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        <div className="field">
          <span className="field__label" id="filter-label">
            Document scan filter
          </span>
          <div className="option-pills" role="group" aria-labelledby="filter-label">
            {(
              [
                { value: 'original', label: 'Original' },
                { value: 'grayscale', label: 'Grayscale' },
                { value: 'bw', label: 'Crisp B&W' },
              ] as Array<{ value: ScanFilterOption; label: string }>
            ).map((opt) => (
              <button
                key={opt.value}
                type="button"
                className={`pill-btn ${
                  settings.scanFilter === opt.value ? 'is-selected' : ''
                }`}
                aria-pressed={settings.scanFilter === opt.value}
                onClick={() => update('scanFilter', opt.value)}
                disabled={isExporting}
              >
                {opt.label}
              </button>
            ))}
          </div>
          <p className="field__help">
            Crisp B&amp;W removes paper shadows and reduces PDF size for notes &amp; scans.
          </p>
        </div>

        <div className="field field--toggles">
          <label className="checkbox-row">
            <input
              type="checkbox"
              checked={settings.fitToPage || settings.imagesPerPage > 1}
              onChange={(e) => update('fitToPage', e.target.checked)}
              disabled={isExporting || settings.imagesPerPage > 1}
            />
            <span>
              <strong>Fit image to page</strong>
              <small>Keeps each image&rsquo;s aspect ratio without cropping.</small>
            </span>
          </label>

          <label className="checkbox-row">
            <input
              type="checkbox"
              checked={settings.showPageNumbers}
              onChange={(e) => update('showPageNumbers', e.target.checked)}
              disabled={isExporting}
            />
            <span>
              <strong>Page numbers</strong>
              <small>Prints subtle &ldquo;1 / {Math.max(1, totalPages)}&rdquo; at the bottom.</small>
            </span>
          </label>
        </div>

        <div className="field">
          <span className="field__label" id="quality-label">
            Image quality
          </span>
          <div className="quality-options" role="radiogroup" aria-labelledby="quality-label">
            {(['high', 'balanced', 'smaller'] as QualityOption[]).map((q) => {
              const preset = QUALITY_PRESETS[q];
              const isSelected = settings.quality === q;
              return (
                <button
                  key={q}
                  type="button"
                  role="radio"
                  aria-checked={isSelected}
                  className={`quality-card ${isSelected ? 'is-selected' : ''}`}
                  onClick={() => update('quality', q)}
                  disabled={isExporting}
                >
                  <span className="quality-card__title">
                    {preset.label}
                    {q === 'balanced' && <em className="quality-tag">Recommended</em>}
                  </span>
                  <span className="quality-card__desc">{preset.description}</span>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      <div className="settings-card__footer">
        <button
          type="button"
          className="btn btn--primary btn--lg btn--full"
          onClick={onCreatePdf}
          disabled={validItems.length === 0 || isExporting}
        >
          <IconFilePdf className="icon-sm" />
          <span>
            {isExporting
              ? 'Creating PDF…'
              : totalPages > 0
                ? `Create PDF (${totalPages} ${totalPages === 1 ? 'page' : 'pages'})`
                : 'Add images to create PDF'}
          </span>
        </button>
      </div>
    </aside>
  );
}
