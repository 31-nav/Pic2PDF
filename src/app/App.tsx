import { useEffect, useState } from 'react';
import { Dropzone } from '../components/Dropzone';
import {
  IconAlert,
  IconDownload,
  IconFilePdf,
  IconMonitor,
  IconMoon,
  IconOffline,
  IconShield,
  IconSun,
  IconX,
} from '../components/Icons';
import { ImagePreview } from '../components/ImagePreview';
import { ImageQueue } from '../components/ImageQueue';
import { PdfSettings } from '../components/PdfSettings';
import { ProgressPanel } from '../components/ProgressPanel';
import { useImageQueue } from '../hooks/useImageQueue';
import { usePdfExport } from '../hooks/usePdfExport';
import { defaultPdfFilename } from '../lib/fileValidation';
import type { PdfSettings as PdfSettingsType, ThemeMode } from '../types';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

const THEME_STORAGE_KEY = 'pic2pdf-theme';

function loadInitialTheme(): ThemeMode {
  try {
    const saved = localStorage.getItem(THEME_STORAGE_KEY);
    if (saved === 'light' || saved === 'dark' || saved === 'auto') {
      return saved;
    }
  } catch {
    // Ignore storage access errors
  }
  return 'auto';
}

export function App() {
  const {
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
  } = useImageQueue();

  const {
    progress,
    result,
    errorMessage,
    isExporting,
    startExport,
    cancelExport,
    resetExport,
  } = usePdfExport();

  const [settings, setSettings] = useState<PdfSettingsType>(() => ({
    pageSize: 'a4',
    orientation: 'auto',
    fitToPage: true,
    margin: 'small',
    quality: 'balanced',
    scanFilter: 'original',
    imagesPerPage: 1,
    showPageNumbers: false,
    filename: defaultPdfFilename(),
  }));

  const [theme, setTheme] = useState<ThemeMode>(loadInitialTheme);
  const [previewIndex, setPreviewIndex] = useState<number | null>(null);
  const [isOnline, setIsOnline] = useState<boolean>(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [installPrompt, setInstallPrompt] = useState<BeforeInstallPromptEvent | null>(
    null
  );

  // Sync theme attribute & browser theme-color meta tag
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    try {
      localStorage.setItem(THEME_STORAGE_KEY, theme);
    } catch {
      // Ignore storage access errors
    }

    const updateThemeColor = () => {
      const prefersDark = window.matchMedia?.('(prefers-color-scheme: dark)').matches;
      const effectiveDark = theme === 'dark' || (theme === 'auto' && prefersDark);
      const meta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
      if (meta) {
        meta.content = effectiveDark ? '#0b1120' : '#1e3a8a';
      }
    };

    updateThemeColor();
    const media = window.matchMedia?.('(prefers-color-scheme: dark)');
    media?.addEventListener?.('change', updateThemeColor);
    return () => {
      media?.removeEventListener?.('change', updateThemeColor);
    };
  }, [theme]);

  // Receive images shared via Android Web Share Target
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get('shared') !== '1' || !('caches' in window)) {
      return;
    }

    let cancelled = false;
    (async () => {
      try {
        const cache = await caches.open('pic2pdf-share-temp');
        const requests = await cache.keys();
        const sharedFiles: File[] = [];

        for (const req of requests) {
          const res = await cache.match(req);
          if (!res) continue;
          const rawName = res.headers.get('X-Share-Filename');
          const fileName = rawName
            ? decodeURIComponent(rawName)
            : `shared-image-${sharedFiles.length + 1}.jpg`;
          const blob = await res.blob();
          sharedFiles.push(
            new File([blob], fileName, {
              type: blob.type || 'image/jpeg',
            })
          );
        }

        await caches.delete('pic2pdf-share-temp');
        if (!cancelled && sharedFiles.length > 0) {
          addFiles(sharedFiles);
        }
      } catch {
        // Ignore share-target read errors
      } finally {
        window.history.replaceState({}, '', '/');
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [addFiles]);

  useEffect(() => {
    document.title = 'Pic2PDF — Image to PDF Converter';
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    const handleBeforeInstallPrompt = (event: Event) => {
      event.preventDefault();
      setInstallPrompt(event as BeforeInstallPromptEvent);
    };
    const handleAppInstalled = () => {
      setInstallPrompt(null);
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    window.addEventListener('appinstalled', handleAppInstalled);

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
      window.removeEventListener('appinstalled', handleAppInstalled);
    };
  }, []);

  // Keep preview index valid if queue shrinks
  useEffect(() => {
    if (previewIndex !== null) {
      if (items.length === 0) {
        setPreviewIndex(null);
      } else if (previewIndex >= items.length) {
        setPreviewIndex(items.length - 1);
      }
    }
  }, [items.length, previewIndex]);

  const handleCreatePdf = () => {
    startExport(items, settings);
  };

  const handleJumpToSettings = () => {
    const el = document.getElementById('pdf-settings-section');
    el?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const handleInstallClick = async () => {
    if (!installPrompt) return;
    await installPrompt.prompt();
    const choice = await installPrompt.userChoice;
    if (choice.outcome === 'accepted') {
      setInstallPrompt(null);
    }
  };

  const cycleTheme = () => {
    setTheme((prev) => (prev === 'auto' ? 'light' : prev === 'light' ? 'dark' : 'auto'));
  };

  const themeLabel =
    theme === 'auto' ? 'Theme: Auto' : theme === 'light' ? 'Theme: Light' : 'Theme: Dark';

  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="topbar__inner">
          <div className="brand">
            <img
              src="/icons/icon.svg"
              alt=""
              className="brand__logo"
              width={36}
              height={36}
            />
            <div>
              <h1 className="brand__title">Pic2PDF</h1>
              <p className="brand__tagline">Images to one PDF</p>
            </div>
          </div>

          <div className="topbar__badges">
            <span className="trust-pill" title="All processing runs locally in your browser">
              <IconShield className="icon-xs" />
              <span>
                Private<span className="hide-xs"> · On-device</span>
              </span>
            </span>

            {!isOnline && (
              <span className="offline-pill" role="status">
                <IconOffline className="icon-xs" />
                <span>Offline</span>
              </span>
            )}

            <button
              type="button"
              className="icon-btn topbar__theme-btn"
              onClick={cycleTheme}
              aria-label={`${themeLabel}. Tap to switch theme`}
              title={themeLabel}
            >
              {theme === 'dark' ? (
                <IconMoon className="icon-xs" />
              ) : theme === 'light' ? (
                <IconSun className="icon-xs" />
              ) : (
                <IconMonitor className="icon-xs" />
              )}
            </button>

            {installPrompt && (
              <button
                type="button"
                className="btn btn--secondary btn--sm topbar__install-btn"
                onClick={handleInstallClick}
              >
                <IconDownload className="icon-xs" />
                <span>
                  Install<span className="hide-xs"> App</span>
                </span>
              </button>
            )}
          </div>
        </div>
      </header>

      <main className="main-content">
        <ProgressPanel
          progress={progress}
          result={result}
          errorMessage={errorMessage}
          onCancel={cancelExport}
          onDismiss={resetExport}
          onRetry={handleCreatePdf}
        />

        {rejectedFiles.length > 0 && (
          <section className="banner banner--warning" role="alert">
            <IconAlert className="icon-md banner__icon" />
            <div className="banner__body">
              <strong>
                {rejectedFiles.length}{' '}
                {rejectedFiles.length === 1 ? 'file was' : 'files were'} not added
              </strong>
              <ul className="banner__list">
                {rejectedFiles.slice(0, 5).map((item, idx) => (
                  <li key={`${item.name}-${idx}`}>
                    <code>{item.name}</code>: {item.reason}
                  </li>
                ))}
                {rejectedFiles.length > 5 && (
                  <li>…and {rejectedFiles.length - 5} more unsupported files.</li>
                )}
              </ul>
            </div>
            <button
              type="button"
              className="icon-btn"
              onClick={dismissRejectedFiles}
              aria-label="Dismiss unsupported file notice"
            >
              <IconX className="icon-sm" />
            </button>
          </section>
        )}

        <Dropzone
          hasItems={items.length > 0}
          disabled={isExporting}
          onFilesSelected={addFiles}
        />

        {items.length === 0 ? (
          <section className="features-grid" aria-label="Key features">
            <article className="feature-card">
              <h3>Exact Picker Order</h3>
              <p>
                Photos stay in the exact order selected from your gallery or files, and new
                selections append cleanly to the end.
              </p>
            </article>
            <article className="feature-card">
              <h3>Scan Filters &amp; Layouts</h3>
              <p>
                Rotate pages, apply Crisp B&amp;W scan mode, choose 1/2/4-up layouts, and
                preview estimated PDF size live.
              </p>
            </article>
            <article className="feature-card">
              <h3>Private &amp; Offline PWA</h3>
              <p>
                Nothing leaves your device. Install to your home screen or desktop and convert
                even without an internet connection.
              </p>
            </article>
          </section>
        ) : (
          <div className="workspace-grid">
            <div className="workspace-grid__queue">
              <ImageQueue
                items={items}
                scanFilter={settings.scanFilter}
                disabled={isExporting}
                onPreview={(idx) => setPreviewIndex(idx)}
                onMoveUp={moveUp}
                onMoveDown={moveDown}
                onMoveTo={moveItem}
                onRotate={rotateItem}
                onReverse={reverseQueue}
                onRemove={removeItem}
                onClearAll={() => {
                  clearQueue();
                  resetExport();
                  setSettings((prev) => ({ ...prev, filename: defaultPdfFilename() }));
                }}
                onRemoveErrored={removeErroredItems}
              />
            </div>

            <div className="workspace-grid__sidebar">
              <PdfSettings
                settings={settings}
                items={items}
                isExporting={isExporting}
                onChange={setSettings}
                onCreatePdf={handleCreatePdf}
              />
            </div>
          </div>
        )}
      </main>

      <footer className="app-footer">
        <p>
          Developed by{' '}
          <a
            href="https://www.instagram.com/navneet_singh.31/"
            target="_blank"
            rel="noopener noreferrer"
            className="app-footer__link"
          >
            Nav
          </a>
        </p>
      </footer>

      {items.length > 0 && (
        <div className="mobile-action-bar">
          <div className="mobile-action-bar__summary">
            <strong>
              {Math.ceil(items.length / settings.imagesPerPage)}{' '}
              {Math.ceil(items.length / settings.imagesPerPage) === 1 ? 'page' : 'pages'}
            </strong>
            <span>
              {items.length} imgs ·{' '}
              {settings.pageSize === 'auto' ? 'Auto' : settings.pageSize.toUpperCase()}
            </span>
          </div>
          <div className="mobile-action-bar__actions">
            <button
              type="button"
              className="btn btn--secondary btn--sm"
              onClick={handleJumpToSettings}
            >
              Settings
            </button>
            <button
              type="button"
              className="btn btn--primary"
              onClick={handleCreatePdf}
              disabled={isExporting}
            >
              <IconFilePdf className="icon-sm" />
              <span>{isExporting ? 'Creating…' : 'Create PDF'}</span>
            </button>
          </div>
        </div>
      )}

      <ImagePreview
        items={items}
        activeIndex={previewIndex}
        scanFilter={settings.scanFilter}
        disabled={isExporting}
        onClose={() => setPreviewIndex(null)}
        onNavigate={(nextIdx) => setPreviewIndex(nextIdx)}
        onRotate={rotateItem}
        onRemove={removeItem}
      />
    </div>
  );
}

export default App;
