import { PDFDocument, type PDFPage, rgb, StandardFonts } from 'pdf-lib';
import type { EncodedPdfImage, PdfSettings } from '../types';
import { computePagePlacement } from './imageSizing';

/**
 * Pure pdf-lib wrapper (no DOM dependencies) safe to run inside a Web Worker
 * or on the main thread as a fallback.
 */
export class PdfDocumentSession {
  private readonly pdfDoc: Promise<PDFDocument>;
  private imageCount = 0;
  private pageCount = 0;
  private currentPage: PDFPage | null = null;
  private currentPageOrientation: 'portrait' | 'landscape' | undefined;
  private showPageNumbers = false;

  constructor(title: string) {
    this.pdfDoc = PDFDocument.create().then((doc) => {
      doc.setTitle(title.replace(/\.pdf$/i, ''));
      doc.setCreator('Pic2PDF');
      doc.setProducer('Pic2PDF (Client-side pdf-lib)');
      doc.setCreationDate(new Date());
      return doc;
    });
  }

  async addEncodedImage(image: EncodedPdfImage, settings: PdfSettings): Promise<void> {
    const doc = await this.pdfDoc;
    this.showPageNumbers = settings.showPageNumbers;

    const embedded =
      image.format === 'png'
        ? await doc.embedPng(image.bytes)
        : await doc.embedJpg(image.bytes);

    const imagesPerPage = settings.imagesPerPage ?? 1;
    const slotIndex = this.imageCount % imagesPerPage;
    const isNewPage = slotIndex === 0 || !this.currentPage;

    const placement = computePagePlacement({
      imageWidth: embedded.width || image.width,
      imageHeight: embedded.height || image.height,
      pageSize: settings.pageSize,
      orientation: settings.orientation,
      fitToPage: settings.fitToPage,
      margin: settings.margin,
      imagesPerPage,
      slotIndex,
      showPageNumbers: settings.showPageNumbers,
      pageOrientationOverride: isNewPage
        ? image.groupOrientation
        : this.currentPageOrientation,
    });

    if (isNewPage) {
      this.currentPage = doc.addPage([placement.pageWidth, placement.pageHeight]);
      this.currentPageOrientation =
        placement.pageWidth > placement.pageHeight ? 'landscape' : 'portrait';
      this.pageCount += 1;
    }

    this.currentPage!.drawImage(embedded, {
      x: placement.drawX,
      y: placement.drawY,
      width: placement.drawWidth,
      height: placement.drawHeight,
    });

    this.imageCount += 1;
  }

  getPageCount(): number {
    return this.pageCount;
  }

  async finalize(): Promise<Uint8Array> {
    const doc = await this.pdfDoc;
    if (this.pageCount === 0) {
      throw new Error('No valid images could be added to the PDF.');
    }

    if (this.showPageNumbers) {
      const font = await doc.embedFont(StandardFonts.Helvetica);
      const pages = doc.getPages();
      const total = pages.length;
      const fontSize = 9;

      for (let i = 0; i < total; i += 1) {
        const page = pages[i];
        const label = `${i + 1} / ${total}`;
        const textWidth = font.widthOfTextAtSize(label, fontSize);
        const pageWidth = page.getWidth();
        page.drawText(label, {
          x: Math.max(8, (pageWidth - textWidth) / 2),
          y: 6,
          size: fontSize,
          font,
          color: rgb(0.38, 0.42, 0.49),
        });
      }
    }

    return doc.save();
  }
}
