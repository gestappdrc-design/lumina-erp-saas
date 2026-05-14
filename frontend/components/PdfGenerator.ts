import { Invoice, CompanySettings, DocumentSettings, Partner } from '../types';
import { numberToWords } from '../utils/numberToWords';

/**
 * Convert hex color to RGB values for jsPDF
 * @param hex - Hex color string (e.g., "#4F46E5" or "4F46E5")
 * @returns [r, g, b] array
 */
const hexToRgb = (hex: string): [number, number, number] => {
  // Remove # if present
  const cleanHex = hex.replace('#', '');
  
  // Parse hex values
  const r = parseInt(cleanHex.substring(0, 2), 16);
  const g = parseInt(cleanHex.substring(2, 4), 16);
  const b = parseInt(cleanHex.substring(4, 6), 16);
  
  return [r, g, b];
};

/**
 * Detect the jsPDF image format from a data URL or URL.
 * Returns 'PNG' | 'JPEG' | 'WEBP' | 'GIF' (defaults to PNG).
 */
const detectImageFormat = (src: string): 'PNG' | 'JPEG' | 'WEBP' | 'GIF' => {
  if (!src) return 'PNG';
  const m = src.match(/^data:image\/([a-zA-Z0-9+.-]+)/i);
  const mime = (m ? m[1] : src.split('.').pop() || '').toLowerCase();
  if (mime === 'jpg' || mime === 'jpeg') return 'JPEG';
  if (mime === 'webp') return 'WEBP';
  if (mime === 'gif') return 'GIF';
  return 'PNG';
};

/**
 * Preload a logo URL (data URL or http[s] URL) and re-encode it as a clean
 * PNG data URL via canvas. This bypasses jsPDF's image-format quirks and
 * guarantees the logo appears in the PDF regardless of the source format
 * (PNG, JPEG, WebP, SVG rasterized, remote URL, etc.).
 *
 * Returns the original src on failure so the caller can still attempt
 * a raw addImage() fallback.
 */
export const preloadLogoAsPng = (src: string | undefined): Promise<string> => {
  return new Promise((resolve) => {
    if (!src) return resolve('');
    try {
      const img = new Image();
      // Allow remote logos to be drawn to canvas without tainting it.
      img.crossOrigin = 'anonymous';
      img.onload = () => {
        try {
          const canvas = document.createElement('canvas');
          canvas.width = img.naturalWidth || img.width || 256;
          canvas.height = img.naturalHeight || img.height || 256;
          const ctx = canvas.getContext('2d');
          if (!ctx) return resolve(src);
          ctx.drawImage(img, 0, 0);
          const png = canvas.toDataURL('image/png');
          resolve(png || src);
        } catch (err) {
          console.warn('[preloadLogoAsPng] canvas conversion failed, returning original src:', err);
          resolve(src);
        }
      };
      img.onerror = (err) => {
        console.warn('[preloadLogoAsPng] image load failed, returning original src:', err);
        resolve(src);
      };
      img.src = src;
    } catch (err) {
      console.warn('[preloadLogoAsPng] unexpected error:', err);
      resolve(src || '');
    }
  });
};

/**
 * Safely add a company logo to the PDF.
 * Tries several strategies so different logo sources (PNG/JPEG/WebP data URLs,
 * HTTP URLs, or corrupt data) don't break silently:
 *   1) addImage with auto-detected format
 *   2) addImage with 'PNG'
 *   3) addImage with 'JPEG'
 * Any failure is logged (with the logoUrl prefix) but non-fatal.
 */
const addLogoSafe = (
  doc: any,
  src: string | undefined,
  x: number,
  y: number,
  w: number,
  h: number,
  context: string = 'PDF'
): boolean => {
  if (!src) {
    console.warn(`[${context}] No logoUrl provided — skipping logo.`);
    return false;
  }
  const preview = typeof src === 'string' ? src.slice(0, 60) : String(src);
  const attempts: Array<'AUTO' | 'PNG' | 'JPEG' | 'WEBP'> = [
    detectImageFormat(src), 'PNG', 'JPEG', 'WEBP',
  ];
  const tried = new Set<string>();
  for (const fmt of attempts) {
    if (tried.has(fmt)) continue;
    tried.add(fmt);
    try {
      doc.addImage(src, fmt, x, y, w, h);
      return true;
    } catch (error) {
      // try next format
      console.debug(`[${context}] addImage(${fmt}) failed:`, (error as Error)?.message);
    }
  }
  console.warn(`[${context}] Failed to add logo after all format attempts. logoUrl starts with: "${preview}..."`);
  return false;
};

/**
 * Draw DGI Section with MeF, NIM, QR Code, and Digital Signature
 * @param doc - jsPDF document
 * @param normalizedData - DGI normalization data
 * @param yPos - Y position to start drawing
 * @param margin - Left margin
 * @param pageWidth - Width of the page
 * @param primaryColor - Primary color RGB
 * @returns New Y position after drawing the section
 */
const drawDGISection = (
  doc: any,
  normalizedData: any,
  yPos: number,
  margin: number,
  pageWidth: number,
  primaryColor: [number, number, number]
): number => {
  const rightMargin = 20;
  let currentY = yPos;

  // DGI Certification Banner (sans emoji)
  doc.setFillColor(220, 252, 231); // Light green background
  doc.rect(margin, currentY, pageWidth - margin - rightMargin, 12, 'F');
  
  doc.setFontSize(11);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(22, 101, 52); // Dark green
  doc.text('FACTURE NORMALISEE DGI', margin + 5, currentY + 8);
  
  doc.setFontSize(8);
  doc.setFont('helvetica', 'normal');
  const normalizedDate = normalizedData.normalizedAt ? new Date(normalizedData.normalizedAt).toLocaleString('fr-FR') : '';
  doc.text('Normalisee le ' + normalizedDate, pageWidth - rightMargin, currentY + 8, { align: 'right' });
  
  currentY += 17;

  // Background box for DGI data
  doc.setFillColor(249, 250, 251); // Very light gray
  doc.rect(margin, currentY, pageWidth - margin - rightMargin, 42, 'F');
  
  doc.setDrawColor(229, 231, 235); // Border
  doc.setLineWidth(0.5);
  doc.rect(margin, currentY, pageWidth - margin - rightMargin, 42);

  currentY += 5;

  // Two-column layout for DGI data
  const col1X = margin + 5;
  const col2X = pageWidth / 2 + 5;
  const labelColor = [75, 85, 99] as [number, number, number];
  const valueColor = [17, 24, 39] as [number, number, number];

  // Column 1: MeF
  doc.setFontSize(7);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(...labelColor);
  doc.text('MATRICULE FISCAL (MeF)', col1X, currentY);
  
  doc.setFontSize(9);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(...valueColor);
  const mef = normalizedData.dgiSignature?.certificateNumber || 'N/A';
  doc.text(mef, col1X, currentY + 5);

  // Column 1: NIM
  currentY += 12;
  doc.setFontSize(7);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(...labelColor);
  doc.text('NUMERO D\'IDENTIFICATION (NIM)', col1X, currentY);
  
  doc.setFontSize(9);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(...valueColor);
  const nim = normalizedData.nim || 'N/A';
  doc.text(nim, col1X, currentY + 5);

  // Column 2: DGI Code
  currentY -= 12; // Reset to top for column 2
  doc.setFontSize(7);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(...labelColor);
  doc.text('CODE DGI UNIQUE', col2X, currentY);
  
  doc.setFontSize(9);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(...valueColor);
  const dgiCode = normalizedData.dgiReference || normalizedData.dgiSignature?.signatureReference || 'N/A';
  doc.text(dgiCode, col2X, currentY + 5);

  // QR Code Box
  const qrSize = 20;
  const qrX = col2X;
  const qrY = currentY + 10;
  
  doc.setDrawColor(156, 163, 175);
  doc.setLineWidth(0.5);
  doc.rect(qrX, qrY, qrSize, qrSize);
  
  // QR Code grid pattern
  doc.setFillColor(17, 24, 39);
  const cellSize = 2;
  for (let i = 0; i < 3; i++) {
    for (let j = 0; j < 3; j++) {
      if ((i + j) % 2 === 0) {
        doc.rect(qrX + 2 + i * cellSize, qrY + 2 + j * cellSize, cellSize, cellSize, 'F');
        doc.rect(qrX + qrSize - 8 + i * cellSize, qrY + 2 + j * cellSize, cellSize, cellSize, 'F');
        doc.rect(qrX + 2 + i * cellSize, qrY + qrSize - 8 + j * cellSize, cellSize, cellSize, 'F');
      }
    }
  }
  
  doc.setFontSize(5);
  doc.setTextColor(107, 114, 128);
  doc.text('QR CODE', qrX + qrSize / 2, qrY + qrSize + 3, { align: 'center' });
  doc.text('DGI', qrX + qrSize / 2, qrY + qrSize + 6, { align: 'center' });

  currentY += 44;

  // Digital Signature Section
  doc.setDrawColor(229, 231, 235);
  doc.setLineWidth(0.3);
  doc.line(margin, currentY, pageWidth - rightMargin, currentY);
  currentY += 4;

  doc.setFontSize(7);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(...labelColor);
  doc.text('SIGNATURE ELECTRONIQUE DGI', margin + 5, currentY);
  
  currentY += 4;
  doc.setFontSize(6);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(75, 85, 99);
  
  const signature = normalizedData.dgiSignature?.signatureValue || 'N/A';
  const maxWidth = pageWidth - margin - rightMargin - 10;
  const signatureLines = doc.splitTextToSize(signature, maxWidth);
  
  signatureLines.forEach((line: string, index: number) => {
    doc.text(line, margin + 5, currentY + (index * 3.5));
  });
  
  currentY += signatureLines.length * 3.5 + 3;

  // Validation info
  doc.setFontSize(6);
  doc.setFont('helvetica', 'italic');
  doc.setTextColor(107, 114, 128);
  doc.text('Cette facture a ete normalisee et certifiee par la Direction Generale des Impots (DGI).', margin + 5, currentY);
  
  currentY += 4;
  
  if (normalizedData.dgiQRCode?.verificationUrl) {
    doc.setFontSize(6);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(...primaryColor);
    doc.text('Verification en ligne: ' + normalizedData.dgiQRCode.verificationUrl, margin + 5, currentY);
    currentY += 3;
  }

  currentY += 3; // Extra spacing after DGI section

  return currentY;
};

/**
 * Render a full annex page with DGI normalization data.
 * This page accompanies the main invoice PDF as a separate sheet so that
 * the supplier-facing invoice stays clean while the normalization certificate
 * is still printed and handed over to the client.
 */
const drawDGIAnnexPage = (
  doc: any,
  invoice: Invoice,
  companySettings: CompanySettings,
  normalizedData: any,
  primaryColor: [number, number, number],
  formatCurrency: (amount: number, currency: string) => string
): void => {
  const pageWidth = doc.internal.pageSize.getWidth();
  const margin = 20;
  const rightMargin = 20;

  doc.addPage();
  let yPos = margin;

  // Top accent line
  doc.setDrawColor(...primaryColor);
  doc.setLineWidth(2);
  doc.line(margin, yPos, pageWidth - rightMargin, yPos);
  yPos += 8;

  // Company header (compact)
  let logoWidth = 0;
  if (companySettings.logoUrl) {
    const logoSize = 22;
    if (addLogoSafe(doc, companySettings.logoUrl, margin, yPos, logoSize, logoSize, 'PDF Annex')) {
      logoWidth = logoSize;
    }
  }
  const textStartX = margin + (logoWidth > 0 ? logoWidth + 6 : 0);
  doc.setFontSize(12);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(30, 30, 30);
  doc.text(companySettings.name || '', textStartX, yPos + 6);
  doc.setFontSize(8);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(100, 100, 100);
  if (companySettings.address) {
    const addrLines = companySettings.address.split('\n').filter(l => l.trim()).slice(0, 2);
    let ty = yPos + 11;
    addrLines.forEach(line => { doc.text(line, textStartX, ty); ty += 3.5; });
  }

  yPos += 26;

  // Annex banner
  doc.setFillColor(...primaryColor);
  doc.rect(margin, yPos, pageWidth - margin - rightMargin, 14, 'F');
  doc.setFontSize(14);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(255, 255, 255);
  doc.text('ANNEXE - CERTIFICATION DGI', margin + 5, yPos + 9);
  doc.setFontSize(9);
  doc.setFont('helvetica', 'normal');
  doc.text('Feuille jointe a la facture', pageWidth - rightMargin, yPos + 9, { align: 'right' });
  yPos += 20;

  // Reference to the main invoice
  doc.setFillColor(249, 250, 251);
  doc.rect(margin, yPos, pageWidth - margin - rightMargin, 22, 'F');
  doc.setDrawColor(229, 231, 235);
  doc.setLineWidth(0.3);
  doc.rect(margin, yPos, pageWidth - margin - rightMargin, 22);

  doc.setFontSize(8);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(75, 85, 99);
  doc.text('FACTURE DE REFERENCE', margin + 5, yPos + 6);
  doc.setFontSize(11);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(17, 24, 39);
  doc.text(invoice.reference || '', margin + 5, yPos + 12);

  doc.setFontSize(8);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(100, 100, 100);
  doc.text(`Client: ${invoice.partnerName || ''}`, margin + 5, yPos + 17);
  doc.text(
    `Montant TTC: ${formatCurrency(invoice.total || 0, invoice.currency || 'USD')}`,
    pageWidth - rightMargin - 5,
    yPos + 17,
    { align: 'right' }
  );
  yPos += 28;

  // Delegate to the existing DGI block renderer
  drawDGISection(doc, normalizedData, yPos, margin, pageWidth, primaryColor);
};

/**
 * Generate a PDF invoice using jsPDF directly (no html2canvas dependency)
 * This is a robust solution that guarantees content will be present in the PDF
 */
export const generateInvoicePDF = (
  invoice: Invoice,
  partner: Partner | undefined,
  companySettings: CompanySettings,
  docSettings: DocumentSettings,
  formatCurrency: (amount: number, currency: string) => string,
  normalizedData?: any, // Données DGI si la facture est normalisée
  copyLabel: 'ORIGINAL' | 'DUPLICATA' = 'ORIGINAL'
): void => {
  try {
    // Access jsPDF from window (loaded via CDN in index.html)
    // jsPDF UMD module exposes itself as window.jspdf.jsPDF
    const jsPDF = (window as any).jspdf?.jsPDF;
    
    if (!jsPDF) {
      console.error('[PDF] jsPDF not found. window.jspdf =', (window as any).jspdf);
      throw new Error('jsPDF library not loaded. Please check that jsPDF CDN script is loaded.');
    }

    // Get primary color from settings
    const primaryColor = hexToRgb(docSettings.primaryColor || '#4F46E5');

    // Create PDF document
    const doc = new jsPDF({
      orientation: 'portrait',
      unit: 'mm',
      format: 'a4'
    });

    // Route to appropriate template renderer
    // Use the single modern template
    generateModernTemplate(doc, invoice, partner, companySettings, docSettings, primaryColor, formatCurrency, normalizedData, copyLabel);

    // If the invoice has been DGI-normalized, render the certification
    // details on a dedicated annex page so the main invoice stays clean.
    if (normalizedData) {
      drawDGIAnnexPage(doc, invoice, companySettings, normalizedData, primaryColor, formatCurrency);
    }

    // Add repeating footer (Payment Info + Terms & Conditions) to all pages
    addRepeatingFooter(doc, companySettings, docSettings, primaryColor, invoice.notes);

    // Add page numbers to all pages
    addPageNumbers(doc);

    // Save the PDF
    doc.save(`${invoice.reference}.pdf`);
    
    console.info(`[PDF] PDF generated successfully using MODERN template`);

  } catch (error) {
    console.error('[PDF] Generation error:', error);
    throw error;
  }
};

/**
 * Add page numbers to all pages in the document
 */
const addPageNumbers = (doc: any): void => {
  const pageCount = doc.internal.getNumberOfPages();
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  
  for (let i = 1; i <= pageCount; i++) {
    doc.setPage(i);
    
    // Page number styling
    doc.setFontSize(8);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(120, 120, 120);
    
    // Position at bottom center
    const pageText = `Page ${i}/${pageCount}`;
    const textWidth = doc.getTextWidth(pageText);
    const xPos = (pageWidth - textWidth) / 2;
    const yPos = pageHeight - 5; // 5 units from bottom, below the footer line
    
    doc.text(pageText, xPos, yPos);
  }
};

/**
 * Add repeating footer (Payment Info + Terms & Conditions) to all pages
 */
const addRepeatingFooter = (
  doc: any,
  companySettings: CompanySettings,
  docSettings: DocumentSettings,
  primaryColor: [number, number, number],
  invoiceNotes?: string
): void => {
  const pageCount = doc.internal.getNumberOfPages();
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 20;
  const rightMargin = 20;
  const footerStartY = pageHeight - 30; // Start footer 30 units from bottom
  const columnWidth = (pageWidth - margin - rightMargin - 10) / 2; // Two columns with 10mm gap
  const rightColumnX = margin + columnWidth + 10; // Right column starts after gap
  
  for (let i = 1; i <= pageCount; i++) {
    doc.setPage(i);
    
    // ===== LEFT COLUMN: Payment Info =====
    let leftY = footerStartY;
    
    // Section title
    doc.setFontSize(9);
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(...primaryColor);
    doc.text('Payment Info', margin, leftY);
    
    leftY += 5;
    
    // Bank Reference
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(60, 60, 60);
    doc.setFontSize(8);
    
    if (companySettings.bankReference) {
      doc.setFont('helvetica', 'bold');
      doc.text('Account:', margin, leftY);
      doc.setFont('helvetica', 'normal');
      doc.text(companySettings.bankReference, margin + 18, leftY);
      leftY += 4;
    }

    // Legal Information - compact format
    doc.setFontSize(7);
    doc.setTextColor(100, 100, 100);
    
    if (companySettings.rccm) {
      doc.text(`RCCM: ${companySettings.rccm}`, margin, leftY);
      leftY += 3.5;
    }
    if (companySettings.idNat) {
      doc.text(`ID Nat: ${companySettings.idNat}`, margin, leftY);
      leftY += 3.5;
    }
    if (companySettings.nif) {
      doc.text(`NIF: ${companySettings.nif}`, margin, leftY);
      leftY += 3.5;
    }
    if (companySettings.tvaNum) {
      doc.text(`TVA: ${companySettings.tvaNum}`, margin, leftY);
      leftY += 3.5;
    }
    if (companySettings.capitalSocial) {
      doc.text(`Capital: ${companySettings.capitalSocial}`, margin, leftY);
    }

    // ===== RIGHT COLUMN: Payment Instructions =====
    let rightY = footerStartY;
    
    // Section title
    doc.setFontSize(9);
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(...primaryColor);
    doc.text('Payment Instructions', rightColumnX, rightY);
    
    rightY += 5;
    
    // Instructions text
    doc.setFontSize(8);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(60, 60, 60);
    
    // Priority: invoice notes > docSettings.footerNotes > default message
    const termsText = invoiceNotes || docSettings.footerNotes || 'Thank you for your business. Payment terms and conditions apply as per agreement.';
    const termsLines = doc.splitTextToSize(termsText, columnWidth);
    doc.text(termsLines, rightColumnX, rightY);

    // Footer line with primary color from settings
    const footerLineY = pageHeight - 10; // Reduced from 15 to 10 to be closer to bottom
    doc.setDrawColor(...primaryColor);
    doc.setLineWidth(2);
    doc.line(margin, footerLineY, pageWidth - rightMargin, footerLineY);
  }
};

/**
 * MODERN TEMPLATE - Clean, minimalist design with orange accent
 */
const generateModernTemplate = (
  doc: any,
  invoice: Invoice,
  partner: Partner | undefined,
  companySettings: CompanySettings,
  docSettings: DocumentSettings,
  primaryColor: [number, number, number],
  formatCurrency: (amount: number, currency: string) => string,
  normalizedData?: any,
  copyLabel: 'ORIGINAL' | 'DUPLICATA' = 'ORIGINAL'
): void => {
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 20;
  const rightMargin = 20;
  let yPos = margin;

  // Orange accent color
  const orangeColor: [number, number, number] = [234, 65, 12]; // #EA410C

  // Add DRAFT watermark if status is DRAFT
  if (invoice.status === 'DRAFT') {
    doc.saveGraphicsState();
    doc.setGState(new doc.GState({ opacity: 0.1 }));
    doc.setTextColor(200, 200, 200);
    doc.setFontSize(60);
    doc.setFont('helvetica', 'bold');
    
    const rows = 6;
    const cols = 3;
    const verticalSpacing = pageHeight / rows;
    const horizontalSpacing = pageWidth / cols;
    
    for (let row = 0; row < rows; row++) {
      for (let col = 0; col < cols; col++) {
        const x = (col * horizontalSpacing) + (horizontalSpacing / 2);
        const y = (row * verticalSpacing) + (verticalSpacing / 2);
        doc.text('DRAFT', x, y, { align: 'center', angle: 45 });
      }
    }
    doc.restoreGraphicsState();
  }

  const taxRate = invoice.subtotal > 0 ? ((invoice.taxAmount / Math.max(1, invoice.subtotal - (invoice.discountAmount || 0))) * 100).toFixed(2) : '0.00';

  // --- HEADER LINE (Top accent line matching footer) ---
  doc.setDrawColor(...primaryColor);
  doc.setLineWidth(2);
  doc.line(margin, yPos, pageWidth - rightMargin, yPos);
  yPos += 5; // Space after the header line

  // --- ORIGINAL / DUPLICATE STAMP (top-right, sales invoices only) ---
  if (invoice.type !== 'ORDER') {
    const stampText = copyLabel === 'ORIGINAL' ? 'ORIGINAL INVOICE' : 'DUPLICATE';
    const stampColor: [number, number, number] = copyLabel === 'ORIGINAL' ? primaryColor : [185, 28, 28];
    doc.setDrawColor(...stampColor);
    doc.setTextColor(...stampColor);
    doc.setFontSize(8);
    doc.setFont('helvetica', 'bold');
    const stampWidth = doc.getTextWidth(stampText) + 6;
    const stampX = pageWidth - rightMargin - stampWidth;
    const stampY = yPos;
    doc.setLineWidth(0.4);
    doc.rect(stampX, stampY, stampWidth, 6);
    doc.text(stampText, stampX + stampWidth / 2, stampY + 4, { align: 'center' });
    doc.setFont('helvetica', 'normal');
  }

  // --- HEADER SECTION ---
  // Logo (Left side)
  let logoWidth = 0;
  if (companySettings.logoUrl) {
    const logoSize = 35; // Large and visible logo
    if (addLogoSafe(doc, companySettings.logoUrl, margin, yPos, logoSize, logoSize, 'PDF Invoice')) {
      logoWidth = logoSize;
    }
  }

  // Company information (Right of logo)
  const textStartX = margin + (logoWidth > 0 ? logoWidth + 8 : 0);
  const availableWidth = (pageWidth - rightMargin) - textStartX - 60; // Increased space (reduced from 80 to 60)
  
  let textY = yPos + 5; // Start position for text
  
  // Company Name
  doc.setFontSize(13);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(30, 30, 30);
  const companyNameLines = doc.splitTextToSize(companySettings.name, availableWidth);
  doc.text(companyNameLines[0], textStartX, textY);
  textY += 5;
  
  if (companyNameLines.length > 1 && companyNameLines[1]) {
    doc.setFontSize(12);
    doc.text(companyNameLines[1], textStartX, textY);
    textY += 5;
  }

  // Company Address - Display all lines properly
  doc.setFontSize(8);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(100, 100, 100);
  const addressLines = companySettings.address.split('\n').filter(line => line.trim());
  
  addressLines.forEach(line => {
    const wrappedLines = doc.splitTextToSize(line, availableWidth);
    wrappedLines.forEach((wrappedLine: string) => {
      doc.text(wrappedLine, textStartX, textY);
      textY += 3.5;
    });
  });

  // Company Email
  if (companySettings.email) {
    const emailLines = doc.splitTextToSize(companySettings.email, availableWidth);
    emailLines.forEach((emailLine: string) => {
      doc.text(emailLine, textStartX, textY);
      textY += 3.5;
    });
  }
  
  // Company Phone
  if (companySettings.phone) {
    const phoneLines = doc.splitTextToSize(companySettings.phone, availableWidth);
    phoneLines.forEach((phoneLine: string) => {
      doc.text(phoneLine, textStartX, textY);
      textY += 3.5;
    });
  }

  // Document title based on type
  const isCreditNote = invoice.type === 'CREDIT_NOTE';
  const isDebitNote = invoice.type === 'DEBIT_NOTE';
  const documentTitle = invoice.type === 'ORDER' ? 'PURCHASE ORDER' : 
                        invoice.type === 'QUOTE' ? 'QUOTE' :
                        invoice.type === 'PROFORMA' ? 'PROFORMA' :
                        isCreditNote ? 'AVOIR / CREDIT NOTE' :
                        isDebitNote  ? 'NOTE DE DÉBIT / DEBIT NOTE' : 'INVOICE';
  
  doc.setFontSize(isCreditNote || isDebitNote ? 22 : 28);
  doc.setFont('helvetica', 'bold');
  // Credit/debit notes use distinctive colors to prevent confusion with invoices
  if (isCreditNote) {
    doc.setTextColor(185, 28, 28); // red-700
  } else if (isDebitNote) {
    doc.setTextColor(4, 120, 87);  // emerald-700
  } else {
    doc.setTextColor(...primaryColor); // Use primary color from settings
  }
  doc.text(documentTitle, pageWidth - rightMargin, yPos + 40, { align: 'right' });

  // Banner with the original invoice reference (credit / debit notes only)
  if (isCreditNote || isDebitNote) {
    doc.setFontSize(8);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(120, 120, 120);
    // The backend stores the parent ref inside notes:
    //   Credit: "Avoir sur facture <REF>. Motif..."
    //   Debit : "Correction de la facture <REF>. Motif..."
    const parentMatch = (invoice.notes || '').match(/facture\s+(\S+)/i);
    if (parentMatch) {
      const label = isCreditNote
        ? `Annule la facture ${parentMatch[1]}`
        : `Corrige la facture ${parentMatch[1]}`;
      doc.text(label, pageWidth - rightMargin, yPos + 46, { align: 'right' });
    }
    doc.setTextColor(30, 30, 30);
  }

  yPos += 55; // Reduced spacing between title and client info block

  // --- INVOICE TO & INVOICE INFO ---
  // Left: Invoice To / Order From
  const toLabel = invoice.type === 'ORDER' ? 'Order From:' : 'Invoice To:';
  doc.setFontSize(9);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(60, 60, 60);
  doc.text(toLabel, margin, yPos);

  doc.setFontSize(10);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(30, 30, 30);
  doc.text(invoice.partnerName || 'N/A', margin, yPos + 5);

  if (partner) {
    let infoYPos = yPos + 10;
    doc.setFontSize(8);
    doc.setTextColor(100, 100, 100);
    
    // Adresse complète
    if (partner.address?.street) {
      doc.text(partner.address.street, margin, infoYPos);
      infoYPos += 4;
    }
    
    // Ville, Code postal
    const cityZip = [partner.address?.city, partner.address?.zip].filter(Boolean).join(', ');
    if (cityZip) {
      doc.text(cityZip, margin, infoYPos);
      infoYPos += 4;
    }
    
    // Pays
    if (partner.address?.country) {
      doc.text(partner.address.country, margin, infoYPos);
      infoYPos += 4;
    }
    
    // Email
    if (partner.email) {
      doc.setFont('helvetica', 'bold');
      doc.text('Email: ', margin, infoYPos);
      doc.setFont('helvetica', 'normal');
      doc.text(partner.email, margin + 12, infoYPos);
      infoYPos += 4;
    }
    
    // Téléphone
    if (partner.phone) {
      doc.setFont('helvetica', 'bold');
      doc.text('Tel: ', margin, infoYPos);
      doc.setFont('helvetica', 'normal');
      doc.text(partner.phone, margin + 12, infoYPos);
      infoYPos += 4;
    }
    
    // Numéro fiscal / Tax ID
    if (partner.taxId) {
      doc.setFont('helvetica', 'bold');
      doc.text('Tax ID: ', margin, infoYPos);
      doc.setFont('helvetica', 'normal');
      doc.text(partner.taxId, margin + 12, infoYPos);
      infoYPos += 4;
    }
  }

  // Right: Document Details
  const detailsX = pageWidth - 80;
  let detailsY = yPos;
  
  // Reference label based on document type
  const refLabel = invoice.type === 'ORDER' ? 'PO#' : 
                   invoice.type === 'QUOTE' ? 'Quote#' :
                   invoice.type === 'PROFORMA' ? 'Proforma#' :
                   invoice.type === 'CREDIT_NOTE' ? 'Credit Note#' :
                   invoice.type === 'DEBIT_NOTE'  ? 'Debit Note#' : 'Invoice#';
  
  doc.setFontSize(9);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(60, 60, 60);
  doc.text(refLabel, detailsX, detailsY);
  doc.setFont('helvetica', 'normal');
  doc.text(invoice.reference, pageWidth - rightMargin, detailsY, { align: 'right' });

  // Show original DRAFT reference if available (for traceability)
  if (invoice.draftReference) {
    detailsY += 4;
    doc.setFontSize(8);
    doc.setFont('helvetica', 'italic');
    doc.setTextColor(100, 100, 100);
    doc.text('Draft Ref:', detailsX, detailsY);
    doc.text(invoice.draftReference, pageWidth - rightMargin, detailsY, { align: 'right' });
    doc.setFontSize(9);
    doc.setTextColor(60, 60, 60);
  }

  detailsY += 5;
  doc.setFont('helvetica', 'bold');
  doc.text('Date:', detailsX, detailsY);
  doc.setFont('helvetica', 'normal');
  doc.text(invoice.date || '', pageWidth - rightMargin, detailsY, { align: 'right' });

  detailsY += 5;
  doc.setFont('helvetica', 'bold');
  doc.text('Due Date:', detailsX, detailsY);
  doc.setFont('helvetica', 'normal');
  doc.text(invoice.dueDate || '', pageWidth - rightMargin, detailsY, { align: 'right' });

  if (invoice.externalReference) {
    detailsY += 5;
    doc.setFont('helvetica', 'bold');
    doc.text('Reference:', detailsX, detailsY);
    doc.setFont('helvetica', 'normal');
    doc.text(invoice.externalReference, pageWidth - rightMargin, detailsY, { align: 'right' });
  }

  if (invoice.proformaReference) {
    detailsY += 5;
    doc.setFont('helvetica', 'bold');
    doc.text('Proforma Ref:', detailsX, detailsY);
    doc.setFont('helvetica', 'normal');
    doc.text(invoice.proformaReference, pageWidth - rightMargin, detailsY, { align: 'right' });
  }

  if (invoice.paymentMethod) {
    detailsY += 5;
    doc.setFont('helvetica', 'bold');
    doc.text('Payment Method:', detailsX, detailsY);
    doc.setFont('helvetica', 'normal');
    // Convert payment method to readable label
    const paymentLabels: Record<string, string> = {
      'CASH': 'Cash',
      'BANK_TRANSFER': 'Bank Transfer',
      'MOBILE_MONEY': 'Mobile Money',
      'CARD': 'Card',
      'CHEQUE': 'Cheque',
      'CHECK': 'Check'
    };
    const paymentLabel = paymentLabels[invoice.paymentMethod] || invoice.paymentMethod.replace('_', ' ');
    doc.text(paymentLabel, pageWidth - rightMargin, detailsY, { align: 'right' });
  }

  yPos += 40;

  // --- ITEMS TABLE ---
  // Table header background with primary color from settings
  doc.setFillColor(...primaryColor);
  doc.rect(margin, yPos, pageWidth - margin - rightMargin, 8, 'F');
  
  // Table headers in white text
  doc.setFontSize(9);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(255, 255, 255); // White text
  
  const slCol = margin + 5;
  const descCol = margin + 15;
  const unitCol = pageWidth - rightMargin - 105;
  const priceCol = pageWidth - rightMargin - 75;
  const qtyCol = pageWidth - rightMargin - 45;
  const totalCol = pageWidth - rightMargin - 25;

  doc.text('SL.', slCol, yPos + 5);
  doc.text('Item Description', descCol, yPos + 5);
  doc.text('Unit', unitCol, yPos + 5);
  doc.text('Price', priceCol, yPos + 5);
  doc.text('Qty.', qtyCol, yPos + 5);
  doc.text('Total', totalCol, yPos + 5);

  yPos += 8;

  // Table border line
  doc.setDrawColor(220, 220, 220);
  doc.setLineWidth(0.3);
  doc.line(margin, yPos, pageWidth - rightMargin, yPos);

  yPos += 5;

  // Table rows
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(40, 40, 40);
  doc.setFontSize(9);

  invoice.items.forEach((item, index) => {
    if (yPos > pageHeight - 80) {
      doc.addPage();
      yPos = margin;
    }

    doc.text((index + 1).toString(), slCol, yPos);
    
    const nameLines = doc.splitTextToSize(item.productName || 'N/A', 75);
    doc.text(nameLines, descCol, yPos);

    doc.text((item as any).unit || '-', unitCol, yPos);
    doc.text(formatCurrency(item.unitPrice || 0, invoice.currency), priceCol, yPos);
    doc.text((item.quantity || 0).toString(), qtyCol, yPos);
    doc.text(formatCurrency(item.total || 0, invoice.currency), totalCol, yPos);

    yPos += Math.max(5, nameLines.length * 4.5);

    // Separator line
    doc.setDrawColor(240, 240, 240);
    doc.line(margin, yPos, pageWidth - rightMargin, yPos);
    yPos += 5;
  });

  yPos += 5;

  // --- TOTALS SECTION ---
  const totalsX = pageWidth - rightMargin - 70;
  const totalsLabelX = totalsX - 5;
  const totalsValueX = pageWidth - rightMargin - 5;

  doc.setFontSize(9);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(80, 80, 80);

  // Sub Total
  doc.text('Sub Total:', totalsLabelX, yPos, { align: 'right' });
  doc.text(formatCurrency(invoice.subtotal, invoice.currency), totalsValueX, yPos, { align: 'right' });
  yPos += 5;

  // Discount (if applicable)
  const discountAmount = Number(invoice.discountAmount || 0);
  if (discountAmount > 0) {
    const discountLabel = invoice.discountType === 'PERCENT'
      ? `Discount (${Number(invoice.discountValue || 0)}%):`
      : 'Discount:';
    doc.setTextColor(185, 28, 28);
    doc.text(discountLabel, totalsLabelX, yPos, { align: 'right' });
    doc.text(`- ${formatCurrency(discountAmount, invoice.currency)}`, totalsValueX, yPos, { align: 'right' });
    yPos += 5;
    doc.setTextColor(80, 80, 80);
    doc.text('Net amount:', totalsLabelX, yPos, { align: 'right' });
    doc.text(formatCurrency((invoice.subtotal || 0) - discountAmount, invoice.currency), totalsValueX, yPos, { align: 'right' });
    yPos += 5;
  }

  // Tax (hidden for Purchase Orders)
  if (invoice.type !== 'ORDER') {
    doc.text(`Tax rate (VAT):`, totalsLabelX, yPos, { align: 'right' });
    doc.text(`${taxRate}%`, totalsValueX, yPos, { align: 'right' });
    yPos += 5;
    doc.text(`Tax amount (VAT):`, totalsLabelX, yPos, { align: 'right' });
    doc.text(formatCurrency(invoice.taxAmount || 0, invoice.currency), totalsValueX, yPos, { align: 'right' });
    yPos += 8;
  } else {
    yPos += 3;
  }

  // Total (highlighted)
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(30, 30, 30);
  doc.text('Total:', totalsLabelX, yPos, { align: 'right' });
  doc.text(formatCurrency(invoice.total, invoice.currency), totalsValueX, yPos, { align: 'right' });
  yPos += 10;

  // --- TOTAL IN WORDS (sales invoices only) ---
  if (invoice.type !== 'ORDER') {
    const wordsEN = numberToWords(invoice.total || 0, invoice.currency, 'en');
    const boxX = margin;
    const boxWidth = pageWidth - margin - rightMargin;
    doc.setDrawColor(229, 231, 235);
    doc.setFillColor(250, 250, 250);
    doc.setLineWidth(0.3);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(60, 60, 60);
    const fullEN = 'Amount in words: ' + wordsEN + '.';
    const linesEN = doc.splitTextToSize(fullEN, boxWidth - 6);

    const boxHeight = 3 + linesEN.length * 4 + 3;
    doc.rect(boxX, yPos, boxWidth, boxHeight, 'FD');

    let innerY = yPos + 4;
    linesEN.forEach((ln: string) => {
      doc.text(ln, boxX + 3, innerY);
      innerY += 4;
    });
    yPos += boxHeight + 6;
  }

  // --- SIGNATURE & STAMP ZONE ---
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(100, 100, 100);
  const sigBoxWidth = (pageWidth - margin - rightMargin - 10) / 2;
  const sigBoxHeight = 22;
  const leftBoxX = margin;
  const rightBoxX = margin + sigBoxWidth + 10;

  doc.text(invoice.type === 'ORDER' ? 'Supplier signature & stamp' : 'Client signature & stamp', leftBoxX, yPos);
  doc.text('Authorized signature & company stamp', pageWidth - rightMargin, yPos, { align: 'right' });
  yPos += 2;

  doc.setDrawColor(156, 163, 175);
  doc.setLineDashPattern([1, 1], 0);
  doc.setLineWidth(0.3);
  doc.rect(leftBoxX, yPos, sigBoxWidth, sigBoxHeight);
  doc.rect(rightBoxX, yPos, sigBoxWidth, sigBoxHeight);
  doc.setLineDashPattern([], 0);

  // Note: DGI normalization data is rendered on a separate annex page
  // by drawDGIAnnexPage() after the main invoice content.
  // Payment Info and Terms & Conditions are added to all pages by addRepeatingFooter()
};


/**
 * =====================================================================
 * PARTNER STATEMENT PDF GENERATION
 * =====================================================================
 * Generate professional account statements using the same templates
 * as invoices, with company branding and styling
 */

import { PartnerStatement, CurrencyStatement, Partner as PartnerType } from '../types';

export const generateStatementPDF = (
  statement: PartnerStatement,
  partner: PartnerType,
  companySettings: CompanySettings,
  docSettings: DocumentSettings,
  formatCurrency: (amount: number, currency: string) => string
): void => {
  try {
    const jsPDF = (window as any).jspdf?.jsPDF;
    
    if (!jsPDF) {
      console.error('[PDF Statement] jsPDF not found');
      throw new Error('jsPDF library not loaded');
    }

    const primaryColor = hexToRgb(docSettings.primaryColor || '#4F46E5');
    const doc = new jsPDF({
      orientation: 'landscape',
      unit: 'mm',
      format: 'a4'
    });

    const templateStyle = docSettings.templateStyle || 'MODERN';
    
    console.log('[PDF Statement] Generating with template:', templateStyle);
    
    // Generate statement using selected template (with backward compatibility)
    switch (templateStyle as string) {
      case 'MODERN_ORANGE':
      case 'MODERN':
        generateModernStatementTemplate(doc, statement, partner, companySettings, docSettings, primaryColor, formatCurrency);
        break;
      case 'BLUE_CORPORATE':
      case 'CORPORATE':
        generateCorporateStatementTemplate(doc, statement, partner, companySettings, docSettings, primaryColor, formatCurrency);
        break;
      case 'GREEN_MINIMAL':
      case 'MINIMALIST':
        generateMinimalistStatementTemplate(doc, statement, partner, companySettings, docSettings, primaryColor, formatCurrency);
        break;
      case 'PURPLE_CREATIVE':
      case 'CREATIVE':
        generateCreativeStatementTemplate(doc, statement, partner, companySettings, docSettings, primaryColor, formatCurrency);
        break;
      case 'DARK_ELEGANT':
      case 'ELEGANT':
        generateElegantStatementTemplate(doc, statement, partner, companySettings, docSettings, primaryColor, formatCurrency);
        break;
      case 'RED_DYNAMIC':
      case 'BOLD':
        generateBoldStatementTemplate(doc, statement, partner, companySettings, docSettings, primaryColor, formatCurrency);
        break;
      case 'TEAL_FRESH':
        generateMinimalistStatementTemplate(doc, statement, partner, companySettings, docSettings, primaryColor, formatCurrency);
        break;
      case 'GRADIENT_PRO':
        generateElegantStatementTemplate(doc, statement, partner, companySettings, docSettings, primaryColor, formatCurrency);
        break;
      case 'CLASSIC_GRAY':
      case 'CLASSIC':
        generateClassicStatementTemplate(doc, statement, partner, companySettings, docSettings, primaryColor, formatCurrency);
        break;
      case 'LUXURY_GOLD':
      case 'PROFESSIONAL':
        generateProfessionalStatementTemplate(doc, statement, partner, companySettings, docSettings, primaryColor, formatCurrency);
        break;
      default:
        generateModernStatementTemplate(doc, statement, partner, companySettings, docSettings, primaryColor, formatCurrency);
    }

    // Add page numbers to all pages
    addPageNumbers(doc);

    const fileName = `statement_${partner.name.replace(/\s+/g, '_')}_${statement.periodStart}_${statement.periodEnd}.pdf`;
    doc.save(fileName);
    
    console.info('[PDF Statement] Generated successfully');

  } catch (error) {
    console.error('[PDF Statement] Generation error:', error);
    throw error;
  }
};

/**
 * MODERN STATEMENT TEMPLATE
 */
const generateModernStatementTemplate = (
  doc: any,
  statement: PartnerStatement,
  partner: PartnerType,
  companySettings: CompanySettings,
  docSettings: DocumentSettings,
  primaryColor: [number, number, number],
  formatCurrency: (amount: number, currency: string) => string
): void => {
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 15;
  let yPos = margin;

  // ====== HEADER WITH COMPANY INFO ======
  doc.setFillColor(...primaryColor);
  doc.rect(0, 0, pageWidth, 45, 'F');

  // Company Logo (if available)
  let logoWidth = 0;
  if (companySettings.logoUrl) {
    const logoSize = 30; // Logo size on colored background
    if (addLogoSafe(doc, companySettings.logoUrl, margin, 8, logoSize, logoSize, 'PDF Statement')) {
      logoWidth = logoSize + 8; // Logo width + spacing
    }
  }

  // Company Name & Info (positioned after logo if present)
  const textStartX = margin + logoWidth;
  
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(24);
  doc.setTextColor(255, 255, 255);
  doc.text(companySettings.name, textStartX, 20);

  // Company Address & Contact
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(255, 255, 255);
  doc.text(companySettings.address, textStartX, 28);
  doc.text(`${companySettings.email} | ${companySettings.phone}`, textStartX, 33);
  doc.text(`NIF: ${companySettings.nif}`, textStartX, 38);

  // Document Title
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(16);
  doc.setTextColor(255, 255, 255);
  doc.text('ACCOUNT STATEMENT', pageWidth - margin, 25, { align: 'right' });

  yPos = 55;

  // ====== PARTNER INFO & PERIOD ======
  doc.setFillColor(245, 245, 245);
  doc.roundedRect(margin, yPos, pageWidth - 2 * margin, 35, 2, 2, 'F');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(0, 0, 0);
  doc.text('PARTNER INFORMATION', margin + 5, yPos + 8);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.text(partner.name, margin + 5, yPos + 15);
  doc.setFontSize(9);
  doc.setTextColor(80, 80, 80);
  doc.text(partner.email, margin + 5, yPos + 21);
  doc.text(partner.phone, margin + 5, yPos + 26);
  doc.text(`Type: ${partner.type}`, margin + 5, yPos + 31);

  // Period (right side)
  const periodX = pageWidth - margin - 5;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(0, 0, 0);
  doc.text('STATEMENT PERIOD', periodX, yPos + 8, { align: 'right' });
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.text(`From: ${statement.periodStart}`, periodX, yPos + 15, { align: 'right' });
  doc.text(`To: ${statement.periodEnd}`, periodX, yPos + 21, { align: 'right' });
  doc.text(`Generated: ${new Date().toLocaleDateString()}`, periodX, yPos + 27, { align: 'right' });

  yPos += 45;

  // ====== LOOP THROUGH EACH CURRENCY ======
  statement.currencyStatements.forEach((currStmt, index) => {
    if (index > 0) {
      doc.addPage();
      yPos = margin;
    }

    // Currency Header Bar
    doc.setFillColor(...primaryColor);
    doc.rect(margin, yPos, pageWidth - 2 * margin, 12, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(14);
    doc.setTextColor(255, 255, 255);
    doc.text(`CURRENCY: ${currStmt.currency}`, margin + 5, yPos + 8);

    // Closing Balance
    const balanceText = `Balance: ${formatCurrency(currStmt.closingBalance, currStmt.currency)}`;
    doc.text(balanceText, pageWidth - margin - 5, yPos + 8, { align: 'right' });

    yPos += 18;

    // Summary Row
    doc.setFillColor(245, 245, 245);
    doc.rect(margin, yPos, (pageWidth - 2 * margin) / 3 - 2, 18, 'F');
    doc.rect(margin + (pageWidth - 2 * margin) / 3 + 1, yPos, (pageWidth - 2 * margin) / 3 - 2, 18, 'F');
    doc.rect(margin + 2 * (pageWidth - 2 * margin) / 3 + 2, yPos, (pageWidth - 2 * margin) / 3 - 2, 18, 'F');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    doc.setTextColor(100, 100, 100);
    doc.text('TOTAL INVOICED', margin + 5, yPos + 6);
    doc.text('TOTAL PAID', margin + (pageWidth - 2 * margin) / 3 + 6, yPos + 6);
    doc.text('CLOSING BALANCE', margin + 2 * (pageWidth - 2 * margin) / 3 + 7, yPos + 6);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(12);
    doc.setTextColor(220, 38, 38);
    doc.text(formatCurrency(currStmt.totalDebits, currStmt.currency), margin + 5, yPos + 14);
    doc.setTextColor(34, 197, 94);
    doc.text(formatCurrency(currStmt.totalCredits, currStmt.currency), margin + (pageWidth - 2 * margin) / 3 + 6, yPos + 14);
    doc.setTextColor(0, 0, 0);
    doc.text(formatCurrency(currStmt.closingBalance, currStmt.currency), margin + 2 * (pageWidth - 2 * margin) / 3 + 7, yPos + 14);

    yPos += 25;

    // Table Header - Optimized for landscape A4 (297mm width)
    const tableWidth = pageWidth - 2 * margin;
    const colWidths = [25, 35, 80, 40, 40, 42]; // Total = 262mm fits within 267mm available
    const colX = [
      margin,                    // DATE (15mm)
      margin + 25,              // REFERENCE (40mm)
      margin + 60,              // DESCRIPTION (75mm)
      margin + 140,             // DEBIT (155mm)
      margin + 180,             // CREDIT (195mm)
      margin + 220              // BALANCE (235mm, ends at 277mm)
    ];

    doc.setFillColor(240, 240, 240);
    doc.rect(margin, yPos, tableWidth, 8, 'F');
    
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    doc.setTextColor(60, 60, 60);
    doc.text('DATE', colX[0] + 2, yPos + 5.5);
    doc.text('REFERENCE', colX[1] + 2, yPos + 5.5);
    doc.text('DESCRIPTION', colX[2] + 2, yPos + 5.5);
    doc.text('DEBIT', colX[3] + colWidths[3] - 2, yPos + 5.5, { align: 'right' });
    doc.text('CREDIT', colX[4] + colWidths[4] - 2, yPos + 5.5, { align: 'right' });
    doc.text('BALANCE', colX[5] + colWidths[5] - 2, yPos + 5.5, { align: 'right' });

    yPos += 10;

    // Table Rows
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.setTextColor(0, 0, 0);

    currStmt.lines.forEach((line, lineIndex) => {
      if (yPos > pageHeight - 40) {
        doc.addPage();
        yPos = margin;
        
        // Repeat header on new page
        const tableWidth = pageWidth - 2 * margin;
        doc.setFillColor(240, 240, 240);
        doc.rect(margin, yPos, tableWidth, 8, 'F');
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(9);
        doc.setTextColor(60, 60, 60);
        doc.text('DATE', colX[0] + 2, yPos + 5.5);
        doc.text('REFERENCE', colX[1] + 2, yPos + 5.5);
        doc.text('DESCRIPTION', colX[2] + 2, yPos + 5.5);
        doc.text('DEBIT', colX[3] + colWidths[3] - 2, yPos + 5.5, { align: 'right' });
        doc.text('CREDIT', colX[4] + colWidths[4] - 2, yPos + 5.5, { align: 'right' });
        doc.text('BALANCE', colX[5] + colWidths[5] - 2, yPos + 5.5, { align: 'right' });
        yPos += 10;
      }

      // Zebra striping
      if (lineIndex % 2 === 0) {
        doc.setFillColor(250, 250, 250);
        doc.rect(margin, yPos - 3, pageWidth - 2 * margin, 6, 'F');
      }

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(9);
      doc.setTextColor(0, 0, 0);
      doc.text(line.date, colX[0] + 2, yPos + 2);
      
      // Reference with color
      if (line.type === 'INVOICE') {
        doc.setTextColor(59, 130, 246);
      } else {
        doc.setTextColor(34, 197, 94);
      }
      doc.text(line.reference, colX[1] + 2, yPos + 2);
      
      doc.setTextColor(60, 60, 60);
      const desc = line.description.length > 45 ? line.description.substring(0, 45) + '...' : line.description;
      doc.text(desc, colX[2] + 2, yPos + 2);
      
      // Debit (red)
      if (line.debit > 0) {
        doc.setTextColor(220, 38, 38);
        doc.text(formatCurrency(line.debit, currStmt.currency), colX[3] + colWidths[3] - 2, yPos + 2, { align: 'right' });
      }
      
      // Credit (green)
      if (line.credit > 0) {
        doc.setTextColor(34, 197, 94);
        doc.text(formatCurrency(line.credit, currStmt.currency), colX[4] + colWidths[4] - 2, yPos + 2, { align: 'right' });
      }
      
      // Balance
      doc.setFont('helvetica', 'bold');
      doc.setTextColor(0, 0, 0);
      doc.text(formatCurrency(line.balance, currStmt.currency), colX[5] + colWidths[5] - 2, yPos + 2, { align: 'right' });

      yPos += 6;
    });

    // Totals Footer
    yPos += 2;
    doc.setDrawColor(...primaryColor);
    doc.setLineWidth(0.5);
    doc.line(margin, yPos, pageWidth - margin, yPos);
    yPos += 6;

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    doc.setTextColor(0, 0, 0);
    doc.text('TOTALS:', colX[2] + 43, yPos, { align: 'right' });
    
    doc.setTextColor(220, 38, 38);
    doc.text(formatCurrency(currStmt.totalDebits, currStmt.currency), colX[3] + colWidths[3] - 2, yPos, { align: 'right' });
    
    doc.setTextColor(34, 197, 94);
    doc.text(formatCurrency(currStmt.totalCredits, currStmt.currency), colX[4] + colWidths[4] - 2, yPos, { align: 'right' });
    
    doc.setFontSize(10);
    doc.setTextColor(0, 0, 0);
    doc.text(formatCurrency(currStmt.closingBalance, currStmt.currency), colX[5] + colWidths[5] - 2, yPos, { align: 'right' });
  });

  // ====== FOOTER ======
  const finalYPos = pageHeight - 25;
  doc.setFontSize(7);
  doc.setTextColor(100, 100, 100);
  const legalText = `RCCM: ${companySettings.rccm} | ID Nat: ${companySettings.idNat} | NIF: ${companySettings.nif}`;
  doc.text(legalText, margin, finalYPos);

  if (docSettings.footerNotes) {
    doc.setFontSize(8);
    doc.setTextColor(130, 130, 130);
    // Translate to English and add spacing
    const footerText = docSettings.footerNotes.replace(/Merci pour votre confiance/gi, 'Thank you for your trust');
    doc.text(footerText, pageWidth / 2, pageHeight - 15, { align: 'center', maxWidth: pageWidth - 2 * margin });
  }
};

// TODO: Add other statement templates (Classic, Minimalist, etc.)
// For now, they will all use the Modern template
const generateClassicStatementTemplate = generateModernStatementTemplate;
const generateMinimalistStatementTemplate = generateModernStatementTemplate;
const generateBoldStatementTemplate = generateModernStatementTemplate;
const generateElegantStatementTemplate = generateModernStatementTemplate;
const generateCorporateStatementTemplate = generateModernStatementTemplate;
const generateCreativeStatementTemplate = generateModernStatementTemplate;
const generateProfessionalStatementTemplate = generateModernStatementTemplate;

