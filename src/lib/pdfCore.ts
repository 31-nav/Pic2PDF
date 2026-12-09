import { PDFDocument } from 'pdf-lib';
import type { EncodedPdfImage, PdfSettings } from '../types';
import { computePagePlacement } from './imageSizing';

/**
 * Pure pdf-lib wrapper (no DOM dependencies) safe to run inside a Web Worker
 * or on the main thread as a fallback.
 */
export class PdfDocumentSession {
  private readonly pdfDoc: Promise<PDFDocument>;
  private pageCount = 0;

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
    const embedded =
      image.format === 'png'
        ? await doc.embedPng(image.bytes)
        : await doc.embedJpg(image.bytes);

    const placement = computePagePlacement({
      imageWidth: embedded.width || image.width,
      imageHeight: embedded.height || image.height,
      pageSize: settings.pageSize,
      orientation: settings.orientation,
      fitToPage: settings.fitToPage,
      margin: settings.margin,
    });

    const page = doc.addPage([placement.pageWidth, placement.pageHeight]);
    page.drawImage(embedded, {
      x: placement.drawX,
      y: placement.drawY,
      width: placement.drawWidth,
      height: placement.drawHeight,
    });

    this.pageCount += 1;
  }

  getPageCount(): number {
    return this.pageCount;
  }

  async finalize(): Promise<Uint8Array> {
    const doc = await this.pdfDoc;
    if (this.pageCount === 0) {
      throw new Error('No valid images could be added to the PDF.');
    }
    return doc.save();
  }
}
