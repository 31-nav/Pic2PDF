import { QUALITY_PRESETS } from '../lib/imageSizing';
import type {
  MarginOption,
  OrientationOption,
  PageSizeOption,
  PdfSettings as PdfSettingsType,
  QualityOption,
} from '../types';
import { IconFilePdf } from './Icons';

interface PdfSettingsProps {
  settings: PdfSettingsType;
  imageCount: number;
  isExporting: boolean;
  onChange: (next: PdfSettingsType) => void;
  onCreatePdf: () => void;
}

export function PdfSettings({
  settings,
  imageCount,
  isExporting,
  onChange,
  onCreatePdf,
}: PdfSettingsProps) {
  const update = <K extends keyof PdfSettingsType>(key: K, value: PdfSettingsType[K]) => {
    onChange({ ...settings, [key]: value });
  };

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
        <span className="settings-card__badge">1 image per page</span>
      </div>

      <div className="settings-grid">
        <div className="field">
          <label htmlFor="pdf-filename" className="field__label">
            PDF filename
          </label>
          <input
            id="pdf-filename"
            type="text"
            className="field__input"
            value={settings.filename}
            onChange={(e) => update('filename', e.target.value)}
            placeholder="images.pdf"
            disabled={isExporting}
          />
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
          <p className="field__help">
            Auto picks portrait or landscape per image to avoid wasted space.
          </p>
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
          <label className="checkbox-row">
            <input
              type="checkbox"
              checked={settings.fitToPage}
              onChange={(e) => update('fitToPage', e.target.checked)}
              disabled={isExporting}
            />
            <span>
              <strong>Fit image to page</strong>
              <small>Scales each image to fill the page while keeping its aspect ratio.</small>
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
          disabled={imageCount === 0 || isExporting}
        >
          <IconFilePdf className="icon-sm" />
          <span>
            {isExporting
              ? 'Creating PDF…'
              : imageCount > 0
                ? `Create PDF (${imageCount} ${imageCount === 1 ? 'page' : 'pages'})`
                : 'Add images to create PDF'}
          </span>
        </button>
      </div>
    </aside>
  );
}
