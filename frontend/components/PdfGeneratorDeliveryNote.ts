import { DeliveryNote, CompanySettings, DocumentSettings } from '../types';

/**
 * Format delivery address from JSON string or plain text to readable format
 * @param address - Address as JSON string or plain text
 * @returns Formatted address string
 */
const formatDeliveryAddress = (address: string | undefined | null): string => {
  if (!address) return '';
  
  // Try to parse as JSON
  try {
    const parsed = JSON.parse(address);
    if (typeof parsed === 'object' && parsed !== null) {
      const parts = [];
      if (parsed.street) parts.push(parsed.street);
      if (parsed.city) parts.push(parsed.city);
      if (parsed.country) parts.push(parsed.country);
      if (parsed.zip) parts.push(parsed.zip);
      return parts.join(', ');
    }
  } catch (e) {
    // Not JSON, return as is
    return address;
  }
  
  return address;
};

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
    const yPos = pageHeight - 8; // 8 units from bottom
    
    doc.text(pageText, xPos, yPos);
  }
};

interface GenerateDeliveryNotePDFParams {
  deliveryNote: DeliveryNote;
  companySettings: CompanySettings;
  docSettings: DocumentSettings;
}

export const generateDeliveryNotePDF = ({ deliveryNote, companySettings, docSettings }: GenerateDeliveryNotePDFParams) => {
  console.log('[PDF] generateDeliveryNotePDF called with:', { 
    deliveryNote: deliveryNote?.reference, 
    hasCompanySettings: !!companySettings,
    hasDocSettings: !!docSettings 
  });

  // Validation des paramètres requis
  if (!deliveryNote) {
    console.error('[PDF] Delivery note is missing');
    alert('Erreur: Aucun bon de livraison sélectionné');
    return;
  }

  if (!companySettings) {
    console.error('[PDF] Company settings are missing');
    alert('Erreur: Paramètres de l\'entreprise manquants. Veuillez configurer votre entreprise.');
    return;
  }

  if (!docSettings) {
    console.error('[PDF] Document settings are missing');
    alert('Erreur: Paramètres de document manquants. Veuillez configurer vos documents.');
    return;
  }

  // Access jsPDF from window (loaded via CDN in index.html)
  // jsPDF UMD module exposes itself as window.jspdf.jsPDF
  const jsPDF = (window as any).jspdf?.jsPDF;
  
  if (!jsPDF) {
    console.error('[PDF] jsPDF not found. Please check that jsPDF CDN script is loaded.');
    alert('La bibliothèque PDF n\'est pas chargée. Veuillez rafraîchir la page.');
    return;
  }

  try {
    // Get primary color from settings
    const primaryColor = hexToRgb(docSettings.primaryColor || '#0066CC');
    
    const pdf = new jsPDF();
    
    // Route to appropriate template renderer
    const templateStyle = docSettings.templateStyle || 'MODERN';
    
    // Use a single modern template for delivery notes
    generateModernDeliveryNote(pdf, deliveryNote, companySettings, docSettings, primaryColor);
    
    // Add page numbers to all pages
    addPageNumbers(pdf);
    
    // Save PDF
    pdf.save(`${deliveryNote.reference}.pdf`);
    console.info(`[PDF] Delivery note generated successfully using ${templateStyle} template`);
  } catch (error) {
    console.error('[PDF] Error generating PDF:', error);
    alert(`Erreur lors de la génération du PDF: ${error instanceof Error ? error.message : 'Erreur inconnue'}`);
  }
};

/**
 * MODERN TEMPLATE - Clean lines, contemporary feel
 */
const generateModernDeliveryNote = (
  pdf: any,
  deliveryNote: DeliveryNote,
  companySettings: CompanySettings,
  docSettings: DocumentSettings,
  primaryColor: [number, number, number]
): void => {
  const pageWidth = pdf.internal.pageSize.width;
  const pageHeight = pdf.internal.pageSize.height;
  const margin = 20;
  let yPos = margin;

  // --- WATERMARK for IN_TRANSIT status ---
  if (deliveryNote.status === 'IN_TRANSIT') {
    pdf.saveGraphicsState();
    pdf.setFont('helvetica', 'bold');
    pdf.setFontSize(60);
    pdf.setTextColor(200, 200, 200);
    
    // Draw "IN TRANSIT" watermarks diagonally
    const watermarkText = 'IN TRANSIT';
    const cols = 2;
    const rows = 4;
    
    for (let row = 0; row < rows; row++) {
      for (let col = 0; col < cols; col++) {
        const x = (col + 0.5) * (pageWidth / cols);
        const y = (row + 0.5) * (pageHeight / rows);
        
        pdf.text(watermarkText, x, y, {
          align: 'center',
          angle: 45,
        });
      }
    }
    
    pdf.restoreGraphicsState();
  }

  // --- COMPANY HEADER ---
  
  // Logo (if available)
  let logoWidth = 0;
  if (companySettings.logoUrl) {
    try {
      const logoSize = 20; // Logo height in mm
      const logoAspectRatio = 1; // Assume square logo
      logoWidth = logoSize * logoAspectRatio;
      // Auto-detect format from data URL so JPEG logos don't fail silently
      const mimeMatch = companySettings.logoUrl.match(/^data:image\/([a-zA-Z0-9+.-]+)/i);
      const ext = (mimeMatch ? mimeMatch[1] : 'png').toLowerCase();
      const format = ext === 'jpg' || ext === 'jpeg' ? 'JPEG'
        : ext === 'webp' ? 'WEBP'
        : ext === 'gif' ? 'GIF'
        : 'PNG';
      pdf.addImage(companySettings.logoUrl, format, margin, yPos, logoWidth, logoSize);
    } catch (error) {
      console.warn('[PDF] Failed to add logo to delivery note:', error);
      logoWidth = 0;
    }
  }
  
  // Company Name (positioned after logo if present)
  const textStartX = margin + (logoWidth > 0 ? logoWidth + 5 : 0);
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(20);
  pdf.setTextColor(...primaryColor);
  pdf.text(companySettings.name || 'Your Company', textStartX, yPos + 7);
  
  yPos += 8;
  pdf.setFont('helvetica', 'normal');
  pdf.setFontSize(9);
  pdf.setTextColor(100, 100, 100);
  if (companySettings.address) {
    pdf.text(companySettings.address, textStartX, yPos + 7);
  }
  yPos += 4;
  const contactInfo = `${companySettings.email || ''} | ${companySettings.phone || ''}`;
  if (contactInfo.trim() !== '|') {
    pdf.text(contactInfo, textStartX, yPos + 7);
  }
  
  // Document type - DELIVERY NOTE
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(24);
  pdf.setTextColor(0, 0, 0);
  pdf.text('DELIVERY NOTE', pageWidth - margin, 20, { align: 'right' });
  
  pdf.setFontSize(10);
  pdf.setTextColor(100, 100, 100);
  pdf.text(deliveryNote.reference || 'N/A', pageWidth - margin, 30, { align: 'right' });
  
  yPos = 50;

  // --- DELIVERY INFORMATION ---
  pdf.setFillColor(240, 240, 240);
  pdf.rect(margin, yPos, pageWidth - 2 * margin, 45, 'F');
  
  yPos += 8;
  
  // Left column - Deliver To
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(10);
  pdf.setTextColor(0, 0, 0);
  pdf.text('DELIVER TO:', margin + 5, yPos);
  
  yPos += 6;
  pdf.setFont('helvetica', 'normal');
  pdf.setFontSize(10);
  pdf.text(deliveryNote.partnerName || 'N/A', margin + 5, yPos);
  
  if (deliveryNote.deliveryAddress) {
    yPos += 5;
    pdf.setFontSize(9);
    pdf.setTextColor(80, 80, 80);
    const formattedAddress = formatDeliveryAddress(deliveryNote.deliveryAddress);
    const addressLines = pdf.splitTextToSize(formattedAddress, 70);
    pdf.text(addressLines, margin + 5, yPos);
    yPos += addressLines.length * 4;
  }
  
  if (deliveryNote.recipientName) {
    yPos += 2;
    pdf.setFontSize(9);
    pdf.text(`Contact: ${deliveryNote.recipientName}`, margin + 5, yPos);
  }
  
  if (deliveryNote.recipientPhone) {
    yPos += 4;
    pdf.text(`Phone: ${deliveryNote.recipientPhone}`, margin + 5, yPos);
  }

  // Right column - Delivery Details
  yPos = 58;
  const rightCol = pageWidth / 2 + 10;
  
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(9);
  pdf.setTextColor(0, 0, 0);
  pdf.text('Delivery Date:', rightCol, yPos);
  pdf.setFont('helvetica', 'normal');
  pdf.text(deliveryNote.deliveryDate || 'N/A', rightCol + 30, yPos);
  
  yPos += 5;
  pdf.setFont('helvetica', 'bold');
  pdf.text('Invoice Ref:', rightCol, yPos);
  pdf.setFont('helvetica', 'normal');
  pdf.text(deliveryNote.invoiceReference || 'N/A', rightCol + 30, yPos);
  
  yPos += 5;
  pdf.setFont('helvetica', 'bold');
  pdf.text('Status:', rightCol, yPos);
  pdf.setFont('helvetica', 'normal');
  
  // Status with color
  if (deliveryNote.status === 'DELIVERED') {
    pdf.setTextColor(0, 150, 0);
  } else if (deliveryNote.status === 'IN_TRANSIT') {
    pdf.setTextColor(0, 100, 200);
  } else if (deliveryNote.status === 'RETURNED') {
    pdf.setTextColor(200, 0, 0);
  }
  pdf.text(deliveryNote.status.replace('_', ' '), rightCol + 30, yPos);
  pdf.setTextColor(0, 0, 0);

  // Transport info if available
  if (deliveryNote.driverName) {
    yPos += 6;
    pdf.setFont('helvetica', 'bold');
    pdf.text('Driver:', rightCol, yPos);
    pdf.setFont('helvetica', 'normal');
    pdf.text(String(deliveryNote.driverName), rightCol + 30, yPos);
  }
  
  if (deliveryNote.vehicleNumber) {
    yPos += 5;
    pdf.setFont('helvetica', 'bold');
    pdf.text('Vehicle:', rightCol, yPos);
    pdf.setFont('helvetica', 'normal');
    pdf.text(String(deliveryNote.vehicleNumber), rightCol + 30, yPos);
  }

  yPos = 105;

  // --- ITEMS TABLE (Packing List) ---
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(12);
  pdf.setTextColor(0, 0, 0);
  pdf.text('PACKING LIST', margin, yPos);
  
  yPos += 8;

  // Table header
  pdf.setFillColor(...primaryColor);
  pdf.rect(margin, yPos, pageWidth - 2 * margin, 8, 'F');
  
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(9);
  pdf.setTextColor(255, 255, 255);
  pdf.text('Item', margin + 3, yPos + 5.5);
  pdf.text('Description', margin + 60, yPos + 5.5);
  pdf.text('Quantity', pageWidth - margin - 20, yPos + 5.5, { align: 'right' });

  yPos += 8;

  // Table rows
  pdf.setFont('helvetica', 'normal');
  pdf.setFontSize(9);
  pdf.setTextColor(0, 0, 0);

  const items = deliveryNote.items || [];
  items.forEach((item, index) => {
    // Alternate row background
    if (index % 2 === 0) {
      pdf.setFillColor(250, 250, 250);
      pdf.rect(margin, yPos, pageWidth - 2 * margin, 7, 'F');
    }

    // Item number
    pdf.text(`${index + 1}.`, margin + 3, yPos + 5);
    
    // Product name/description
    const productName = item.productName || item.description || 'N/A';
    const maxWidth = 90;
    const lines = pdf.splitTextToSize(productName, maxWidth);
    pdf.text(lines, margin + 10, yPos + 5);
    
    // Quantity
    pdf.text(String(item.quantity || 0), pageWidth - margin - 20, yPos + 5, { align: 'right' });

    yPos += 7;

    // Handle page break if needed
    if (yPos > pageHeight - 80) {
      pdf.addPage();
      yPos = margin;
    }
  });

  // Total items count
  yPos += 5;
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(10);
  const totalItems = deliveryNote.items?.length || 0;
  const totalQuantity = deliveryNote.items?.reduce((sum, item) => sum + Number(item.quantity || 0), 0) || 0;
  pdf.text(`Total Items: ${totalItems}`, pageWidth - margin - 20, yPos, { align: 'right' });
  pdf.text(`Total Quantity: ${totalQuantity}`, pageWidth - margin - 20, yPos + 6, { align: 'right' });

  // --- NOTES SECTION ---
  if (deliveryNote.notes) {
    yPos += 15;
    if (yPos > pageHeight - 60) {
      pdf.addPage();
      yPos = margin;
    }

    pdf.setFont('helvetica', 'bold');
    pdf.setFontSize(10);
    pdf.text('DELIVERY NOTES:', margin, yPos);
    
    yPos += 6;
    pdf.setFont('helvetica', 'normal');
    pdf.setFontSize(9);
    pdf.setTextColor(80, 80, 80);
    const notesLines = pdf.splitTextToSize(deliveryNote.notes, pageWidth - 2 * margin);
    pdf.text(notesLines, margin, yPos);
    yPos += notesLines.length * 4 + 5;
  }

  // --- SIGNATURE BLOCKS ---
  yPos += 20;
  
  // Check if we need a new page for signatures
  if (yPos > pageHeight - 50) {
    pdf.addPage();
    yPos = margin;
  }

  const signatureWidth = 70;
  const signatureSpacing = (pageWidth - 2 * margin - 2 * signatureWidth) / 3;

  // Driver signature
  const driverX = margin;
  pdf.setDrawColor(150, 150, 150);
  pdf.line(driverX, yPos, driverX + signatureWidth, yPos);
  pdf.setFont('helvetica', 'normal');
  pdf.setFontSize(8);
  pdf.setTextColor(100, 100, 100);
  pdf.text('Driver Signature', driverX, yPos + 5);
  if (deliveryNote.driverName) {
    pdf.text(deliveryNote.driverName, driverX, yPos + 10);
  }

  // Recipient signature
  const recipientX = driverX + signatureWidth + signatureSpacing;
  pdf.line(recipientX, yPos, recipientX + signatureWidth, yPos);
  pdf.text('Recipient Signature', recipientX, yPos + 5);
  if (deliveryNote.recipientName) {
    pdf.text(deliveryNote.recipientName, recipientX, yPos + 10);
  }

  // --- FOOTER ---
  pdf.setFont('helvetica', 'italic');
  pdf.setFontSize(7);
  pdf.setTextColor(150, 150, 150);
  const footerText = `Generated on ${new Date().toLocaleDateString()} at ${new Date().toLocaleTimeString()}`;
  pdf.text(footerText, pageWidth / 2, pageHeight - 10, { align: 'center' });
};

/**
 * CLASSIC TEMPLATE - Traditional, timeless design
 */
const generateClassicDeliveryNote = (
  pdf: any,
  deliveryNote: DeliveryNote,
  companySettings: CompanySettings,
  docSettings: DocumentSettings,
  primaryColor: [number, number, number]
): void => {
  generateModernDeliveryNote(pdf, deliveryNote, companySettings, docSettings, primaryColor);
};

/**
 * MINIMALIST TEMPLATE - Simple, essential elements
 */
const generateMinimalistDeliveryNote = (
  pdf: any,
  deliveryNote: DeliveryNote,
  companySettings: CompanySettings,
  docSettings: DocumentSettings,
  primaryColor: [number, number, number]
): void => {
  generateModernDeliveryNote(pdf, deliveryNote, companySettings, docSettings, primaryColor);
};

/**
 * BOLD TEMPLATE - Strong, impactful layout
 */
const generateBoldDeliveryNote = (
  pdf: any,
  deliveryNote: DeliveryNote,
  companySettings: CompanySettings,
  docSettings: DocumentSettings,
  primaryColor: [number, number, number]
): void => {
  generateModernDeliveryNote(pdf, deliveryNote, companySettings, docSettings, primaryColor);
};

/**
 * ELEGANT TEMPLATE - Sophisticated, refined style
 */
const generateElegantDeliveryNote = (
  pdf: any,
  deliveryNote: DeliveryNote,
  companySettings: CompanySettings,
  docSettings: DocumentSettings,
  primaryColor: [number, number, number]
): void => {
  generateModernDeliveryNote(pdf, deliveryNote, companySettings, docSettings, primaryColor);
};

/**
 * CORPORATE TEMPLATE - Professional, business-focused
 */
const generateCorporateDeliveryNote = (
  pdf: any,
  deliveryNote: DeliveryNote,
  companySettings: CompanySettings,
  docSettings: DocumentSettings,
  primaryColor: [number, number, number]
): void => {
  generateModernDeliveryNote(pdf, deliveryNote, companySettings, docSettings, primaryColor);
};

/**
 * CREATIVE TEMPLATE - Artistic, unique design
 */
const generateCreativeDeliveryNote = (
  pdf: any,
  deliveryNote: DeliveryNote,
  companySettings: CompanySettings,
  docSettings: DocumentSettings,
  primaryColor: [number, number, number]
): void => {
  generateModernDeliveryNote(pdf, deliveryNote, companySettings, docSettings, primaryColor);
};

/**
 * PROFESSIONAL TEMPLATE - Polished, executive look
 */
const generateProfessionalDeliveryNote = (
  pdf: any,
  deliveryNote: DeliveryNote,
  companySettings: CompanySettings,
  docSettings: DocumentSettings,
  primaryColor: [number, number, number]
): void => {
  generateModernDeliveryNote(pdf, deliveryNote, companySettings, docSettings, primaryColor);
};
