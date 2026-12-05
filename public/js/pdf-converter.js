/**
 * MedOrbits - PDF Converter & Generator
 * Convert HTML/images to PDF and generate documents
 */

class PDFConverter {
  /**
   * Convert HTML to PDF (requires jsPDF and html2canvas)
   */
  static async htmlToPDF(element, filename = 'document.pdf', options = {}) {
    try {
      if (typeof html2canvas === 'undefined' || typeof jsPDF === 'undefined') {
        throw new Error('Required libraries not loaded. Include html2canvas and jsPDF.');
      }

      const canvas = await html2canvas(element, {
        scale: options.scale || 2,
        useCORS: true,
        logging: false,
        ...options
      });

      const pdf = new jsPDF({
        orientation: options.orientation || 'p',
        unit: 'mm',
        format: options.format || 'a4'
      });

      const imgWidth = pdf.internal.pageSize.getWidth();
      const imgHeight = (canvas.height * imgWidth) / canvas.width;
      let heightLeft = imgHeight;
      let position = 0;

      const imgData = canvas.toDataURL('image/png');
      let pageHeight = pdf.internal.pageSize.getHeight();

      while (heightLeft >= 0) {
        pdf.addImage(imgData, 'PNG', 0, position, imgWidth, imgHeight);
        heightLeft -= pageHeight;
        position -= pageHeight;
        if (heightLeft > 0) {
          pdf.addPage();
        }
      }

      pdf.save(filename);
      return true;
    } catch (error) {
      console.error('PDF conversion error:', error);
      throw error;
    }
  }

  /**
   * Generate PDF from text
   */
  static textToPDF(text, filename = 'document.pdf', options = {}) {
    try {
      if (typeof jsPDF === 'undefined') {
        throw new Error('jsPDF library not loaded.');
      }

      const pdf = new jsPDF({
        orientation: options.orientation || 'p',
        unit: 'mm',
        format: options.format || 'a4'
      });

      const pageHeight = pdf.internal.pageSize.getHeight();
      const pageWidth = pdf.internal.pageSize.getWidth();
      const margin = options.margin || 10;
      const fontSize = options.fontSize || 12;

      pdf.setFontSize(fontSize);

      const lines = pdf.splitTextToSize(text, pageWidth - (margin * 2));
      let yPosition = margin;

      lines.forEach((line, index) => {
        if (yPosition > pageHeight - margin) {
          pdf.addPage();
          yPosition = margin;
        }
        pdf.text(line, margin, yPosition);
        yPosition += fontSize / 2;
      });

      pdf.save(filename);
      return true;
    } catch (error) {
      console.error('PDF generation error:', error);
      throw error;
    }
  }

  /**
   * Generate PDF from table
   */
  static tableToPDF(tableElement, filename = 'table.pdf', options = {}) {
    try {
      if (typeof jsPDF === 'undefined' || typeof autoTable === 'undefined') {
        throw new Error('Required libraries not loaded. Include jsPDF and autoTable.');
      }

      const pdf = new jsPDF({
        orientation: options.orientation || 'p',
        unit: 'mm',
        format: options.format || 'a4'
      });

      const rows = [];
      const headers = [];
      let isFirstRow = true;

      tableElement.querySelectorAll('tr').forEach(row => {
        const cells = [];
        row.querySelectorAll('td, th').forEach(cell => {
          cells.push(cell.textContent.trim());
        });

        if (isFirstRow) {
          headers.push(...cells);
          isFirstRow = false;
        } else {
          rows.push(cells);
        }
      });

      pdf.autoTable({
        head: [headers],
        body: rows,
        margin: options.margin || 10,
        startY: options.startY || 10,
        ...options
      });

      pdf.save(filename);
      return true;
    } catch (error) {
      console.error('PDF generation error:', error);
      throw error;
    }
  }

  /**
   * Merge multiple PDFs
   */
  static async mergePDFs(pdfUrls, filename = 'merged.pdf') {
    try {
      if (typeof PDFDocument === 'undefined') {
        throw new Error('PDFKit library not loaded.');
      }

      // This is a simplified version - full PDF merging requires server-side processing
      console.warn('PDF merging should be done server-side for better performance');
      return false;
    } catch (error) {
      console.error('PDF merge error:', error);
      throw error;
    }
  }

  /**
   * Generate invoice PDF
   */
  static generateInvoice(invoiceData, filename = 'invoice.pdf') {
    try {
      if (typeof jsPDF === 'undefined') {
        throw new Error('jsPDF library not loaded.');
      }

      const pdf = new jsPDF();
      const pageWidth = pdf.internal.pageSize.getWidth();
      const margin = 10;

      // Header
      pdf.setFontSize(20);
      pdf.text('INVOICE', margin, margin);

      pdf.setFontSize(10);
      pdf.text(`Invoice #: ${invoiceData.invoiceNumber}`, margin, margin + 10);
      pdf.text(`Date: ${invoiceData.date}`, margin, margin + 15);
      pdf.text(`Due Date: ${invoiceData.dueDate}`, margin, margin + 20);

      // From/To
      pdf.setFontSize(12);
      pdf.text('From:', margin, margin + 30);
      pdf.setFontSize(10);
      pdf.text(invoiceData.from, margin, margin + 35);

      pdf.setFontSize(12);
      pdf.text('Bill To:', pageWidth - margin - 50, margin + 30);
      pdf.setFontSize(10);
      pdf.text(invoiceData.to, pageWidth - margin - 50, margin + 35);

      // Items table
      const items = invoiceData.items || [];
      let yPosition = margin + 55;

      pdf.setFontSize(11);
      pdf.text('Description', margin, yPosition);
      pdf.text('Qty', margin + 80, yPosition);
      pdf.text('Price', margin + 100, yPosition);
      pdf.text('Total', margin + 130, yPosition);

      yPosition += 10;
      items.forEach(item => {
        pdf.text(item.description, margin, yPosition);
        pdf.text(String(item.quantity), margin + 80, yPosition);
        pdf.text(`$${item.price}`, margin + 100, yPosition);
        pdf.text(`$${item.total}`, margin + 130, yPosition);
        yPosition += 8;
      });

      // Totals
      yPosition += 5;
      pdf.setFontSize(12);
      pdf.text(`Subtotal: $${invoiceData.subtotal}`, pageWidth - margin - 50, yPosition);
      pdf.text(`Tax: $${invoiceData.tax}`, pageWidth - margin - 50, yPosition + 8);
      pdf.text(`Total: $${invoiceData.total}`, pageWidth - margin - 50, yPosition + 16);

      pdf.save(filename);
      return true;
    } catch (error) {
      console.error('Invoice generation error:', error);
      throw error;
    }
  }

  /**
   * Generate certificate
   */
  static generateCertificate(certificateData, filename = 'certificate.pdf') {
    try {
      if (typeof jsPDF === 'undefined') {
        throw new Error('jsPDF library not loaded.');
      }

      const pdf = new jsPDF({
        orientation: 'landscape',
        unit: 'mm',
        format: 'a4'
      });

      const pageWidth = pdf.internal.pageSize.getWidth();
      const pageHeight = pdf.internal.pageSize.getHeight();

      // Add decorative border
      pdf.setDrawColor(200, 150, 50);
      pdf.setLineWidth(2);
      pdf.rect(10, 10, pageWidth - 20, pageHeight - 20);

      // Certificate title
      pdf.setFontSize(40);
      pdf.setTextColor(0, 51, 102);
      pdf.text('CERTIFICATE', pageWidth / 2, 60, { align: 'center' });

      pdf.setFontSize(14);
      pdf.setTextColor(0, 0, 0);
      pdf.text('OF ACHIEVEMENT', pageWidth / 2, 75, { align: 'center' });

      // Certificate content
      pdf.setFontSize(12);
      pdf.text(`This is to certify that`, pageWidth / 2, 95, { align: 'center' });

      pdf.setFontSize(20);
      pdf.setTextColor(0, 51, 102);
      pdf.text(certificateData.name, pageWidth / 2, 110, { align: 'center' });

      pdf.setFontSize(12);
      pdf.setTextColor(0, 0, 0);
      pdf.text(`has successfully completed`, pageWidth / 2, 130, { align: 'center' });
      pdf.text(certificateData.course, pageWidth / 2, 140, { align: 'center' });

      pdf.text(`Date: ${certificateData.date}`, 30, pageHeight - 40);
      pdf.text(`Signature: _________________`, pageWidth - 70, pageHeight - 40);

      pdf.save(filename);
      return true;
    } catch (error) {
      console.error('Certificate generation error:', error);
      throw error;
    }
  }

  /**
   * Check if PDF libraries are available
   */
  static checkLibraries() {
    return {
      jsPDF: typeof jsPDF !== 'undefined',
      html2canvas: typeof html2canvas !== 'undefined',
      autoTable: typeof autoTable !== 'undefined'
    };
  }

  /**
   * Load required libraries
   */
  static loadLibraries() {
    const scripts = [
      'https://cdnjs.cloudflare.com/ajax/libs/html2canvas/1.4.1/html2canvas.min.js',
      'https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js',
      'https://cdnjs.cloudflare.com/ajax/libs/jspdf-autotable/3.5.31/jspdf.plugin.autotable.min.js'
    ];

    return Promise.all(scripts.map(src => {
      return new Promise((resolve, reject) => {
        const script = document.createElement('script');
        script.src = src;
        script.onload = resolve;
        script.onerror = reject;
        document.head.appendChild(script);
      });
    }));
  }
}

window.PDFConverter = PDFConverter;
