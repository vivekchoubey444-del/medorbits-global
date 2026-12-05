/**
 * MedOrbits - File Download Manager
 * Handle file downloads with progress tracking and multiple formats
 */

class FileDownloadManager {
  /**
   * Download file from URL
   */
  static async downloadFile(url, filename = null) {
    try {
      const response = await fetch(url);
      if (!response.ok) throw new Error('Download failed');

      const blob = await response.blob();
      this.saveBlob(blob, filename || this.getFilenameFromURL(url));
    } catch (error) {
      console.error('Download error:', error);
      throw error;
    }
  }

  /**
   * Download file with progress tracking
   */
  static async downloadFileWithProgress(url, onProgress, filename = null) {
    try {
      const response = await fetch(url);
      if (!response.ok) throw new Error('Download failed');

      const contentLength = response.headers.get('content-length');
      if (!contentLength) {
        return this.downloadFile(url, filename);
      }

      const reader = response.body.getReader();
      let receivedLength = 0;
      const chunks = [];

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        chunks.push(value);
        receivedLength += value.length;
        const progress = (receivedLength / contentLength) * 100;
        onProgress(progress);
      }

      const blob = new Blob(chunks);
      this.saveBlob(blob, filename || this.getFilenameFromURL(url));
    } catch (error) {
      console.error('Download error:', error);
      throw error;
    }
  }

  /**
   * Download data as file (CSV, JSON, etc.)
   */
  static downloadData(data, filename, format = 'json') {
    let blob;
    let type;

    switch (format.toLowerCase()) {
      case 'json':
        blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
        break;
      case 'csv':
        blob = new Blob([this.convertToCSV(data)], { type: 'text/csv' });
        break;
      case 'txt':
        blob = new Blob([String(data)], { type: 'text/plain' });
        break;
      case 'xml':
        blob = new Blob([this.convertToXML(data)], { type: 'application/xml' });
        break;
      default:
        blob = new Blob([String(data)], { type: 'text/plain' });
    }

    this.saveBlob(blob, `${filename}.${format}`);
  }

  /**
   * Save blob as file
   */
  static saveBlob(blob, filename) {
    const url = window.URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    window.URL.revokeObjectURL(url);
  }

  /**
   * Get filename from URL
   */
  static getFilenameFromURL(url) {
    return url.split('/').pop().split('?')[0] || 'download';
  }

  /**
   * Convert array of objects to CSV
   */
  static convertToCSV(data) {
    if (!Array.isArray(data) || data.length === 0) return '';

    const headers = Object.keys(data[0]);
    const csv = [
      headers.join(','),
      ...data.map(row =>
        headers.map(header => {
          const value = row[header];
          if (typeof value === 'string' && value.includes(',')) {
            return `"${value}"`;
          }
          return value;
        }).join(',')
      )
    ];

    return csv.join('\n');
  }

  /**
   * Convert object to XML
   */
  static convertToXML(data) {
    const xml = [];
    xml.push('<?xml version="1.0" encoding="UTF-8"?>');
    xml.push('<root>');

    const convert = (obj, depth = 1) => {
      const indent = '  '.repeat(depth);
      for (const key in obj) {
        if (typeof obj[key] === 'object') {
          xml.push(`${indent}<${key}>`);
          convert(obj[key], depth + 1);
          xml.push(`${indent}</${key}>`);
        } else {
          xml.push(`${indent}<${key}>${obj[key]}</${key}>`);
        }
      }
    };

    convert(data);
    xml.push('</root>');
    return xml.join('\n');
  }

  /**
   * Download HTML as file
   */
  static downloadHTML(element, filename) {
    const html = element.outerHTML;
    this.downloadData(html, filename, 'html');
  }

  /**
   * Download table as Excel
   */
  static downloadTableAsExcel(tableElement, filename) {
    const csv = this.convertTableToCSV(tableElement);
    this.downloadData(csv, filename, 'csv');
  }

  /**
   * Convert table to CSV
   */
  static convertTableToCSV(tableElement) {
    const rows = [];
    tableElement.querySelectorAll('tr').forEach(row => {
      const cols = [];
      row.querySelectorAll('td, th').forEach(col => {
        cols.push(`"${col.textContent.trim()}"`);
      });
      rows.push(cols.join(','));
    });
    return rows.join('\n');
  }

  /**
   * Download screenshot
   */
  static async downloadScreenshot(element, filename = 'screenshot.png') {
    try {
      const canvas = await html2canvas(element);
      const link = document.createElement('a');
      link.href = canvas.toDataURL('image/png');
      link.download = filename;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
    } catch (error) {
      console.error('Screenshot error:', error);
    }
  }
}

window.FileDownloadManager = FileDownloadManager;
