# Pic2PDF — Private Image to PDF Converter (Website & PWA)

Pic2PDF is a fast, responsive, installable Progressive Web App (PWA) for combining photos and images into a single PDF directly in your browser. It is built with **Vite, React, TypeScript, `pdf-lib`, and `vite-plugin-pwa`**, and works on iPhone, iPad, Android, and desktop browsers.

## Features

- **Exact Picker Order**: Preserves the order returned by your device's file picker or drag-and-drop selection without automatically sorting filenames. Appends newly added batches to the end of the existing queue.
- **Numbered Review Queue & Large-Batch Ready**: Shows page numbers, lightweight downscaled thumbnails, dimensions, and file sizes. Tap any image for a full-size preview modal. Designed for 100–200+ photo batches using sequential processing, `content-visibility` rendering, and prompt memory release.
- **Flexible Reordering**: Reorder pages using the drag handle (works with mouse and touch), accessible **Move up** / **Move down** buttons, or click any **`#page`** badge to jump an image straight to a target page number.
- **Flexible PDF Layout & Quality**:
  - One image per page
  - **A4**, **US Letter**, or **Match image** page size
  - **Auto** (matches each photo's portrait/landscape orientation), **Portrait**, or **Landscape**
  - **Fit to page** (preserving aspect ratio) with **None / Small / Medium** margins
  - **High quality**, **Balanced** (recommended for large batches), and **Smaller file** compression presets
  - Editable PDF filename
- **EXIF Orientation Handling**: Reads JPEG EXIF orientation metadata and normalizes rotated smartphone photos so they appear upright in the PDF.
- **Offline-Capable PWA**: Caches the app shell and assets after the first load so it can be installed and used completely offline.

## Setup & Development

### Prerequisites

- Node.js 20+ (tested on Node 22) and npm

### Install and Run Locally

```bash
npm install
npm run dev
```

### Typecheck, Test, and Production Build

```bash
npm run typecheck
npm test
npm run build
```

Preview the production PWA build locally:

```bash
npm run preview
```

> **Note:** Service workers and PWA installation require HTTPS in production (or `localhost` during local development).

## Deploying to Vercel

This project includes a [vercel.json](vercel.json) configured for Vite and PWA caching headers (`/sw.js` and `/manifest.webmanifest` revalidate immediately, while hashed `/assets/*` are cached long-term).

### Option A: GitHub + Vercel Dashboard (Recommended)
1. Push this repository to GitHub (`.gitignore` excludes `node_modules/`, `dist/`, and `dev-dist/`).
2. In Vercel, click **Add New → Project**, import the repository, and keep the auto-detected **Vite** settings (`npm run build` → `dist`).
3. Click **Deploy**.

### Option B: Vercel CLI
```bash
npm i -g vercel
vercel --prod
```

## Supported File Types

- **JPEG / JPG** (`image/jpeg`)
- **PNG** (`image/png`)
- **WebP** (`image/webp`) — decoded in the browser and embedded cleanly into the PDF
- **Other browser-decodable raster formats** (e.g., BMP, static GIF, AVIF where supported by the browser)

### HEIC / HEIF Photos

Most desktop and Android browsers (and some environments) cannot natively decode `.heic` / `.heif` files. If you select a HEIC/HEIF file that your browser cannot decode, Pic2PDF reports a clear error explaining that it must be converted to JPEG or PNG first.

- **iPhone / iPad tip:** When selecting from the iOS Photo Library via Safari, iOS normally converts HEIC photos to JPEG automatically. If you pick raw `.heic` files from the Files app, you can convert them first or set **Settings > Camera > Formats > Most Compatible** on iOS.

## Privacy Behavior

- **100% Client-Side**: All image decoding, resizing, and PDF generation run strictly inside your browser (with PDF assembly offloaded to a Web Worker when supported, falling back to the main thread if unavailable).
- **Zero Uploads & Zero Tracking**: No photos, filenames, or PDFs are ever sent to a server. No analytics, accounts, cookies, or external APIs are used.
- **Session-Only Memory**: Selected photos live only in memory for the current session and are not saved to `localStorage` or `IndexedDB`. Temporary object URLs and canvases are released promptly when images are removed or exported.

## Known Limitations

- **Device Memory Limits**: Very large batches (for example, 200+ uncompressed 12MP–48MP photos on a mobile device with limited RAM) can still reach browser memory limits, especially in **High quality** mode. If this happens, switch to **Balanced** or **Smaller file**, close other open tabs, or split the batch into smaller PDFs.
- **iOS Safari Downloads & Standalone PWA Mode**: On iPhone and iPad, Safari may open generated `blob:` PDFs or require using the native **Save to Files / Share** sheet rather than saving directly to a Downloads folder. Pic2PDF provides a **Save to Files / Share** action (via the Web Share API when supported) alongside **Download PDF** and **Open in browser**.
- **Mobile Gallery Picker Per-Pick Limit (100 photos)**: Some mobile operating systems (such as Android's built-in Photo Picker) limit a single gallery selection to 100 photos. Pic2PDF itself has no limit — use **Browse Files** to select from folders without the gallery cap, or tap **Add Images** repeatedly to append additional batches into the same PDF.
- **Animated Images**: Only the first frame of animated WebP/GIF files is rendered onto the PDF page.



Designed By Nav With Love