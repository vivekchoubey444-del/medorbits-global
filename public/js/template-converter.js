/**
 * MedOrbits - Template Loader & Converter
 * Load and convert HTML templates from various sources
 */

class TemplateLoader {
  static templates = new Map();

  /**
   * Load template from URL
   */
  static async loadTemplate(url, cacheKey = null) {
    const key = cacheKey || url;

    if (this.templates.has(key)) {
      return this.templates.get(key);
    }

    try {
      const response = await fetch(url);
      if (!response.ok) throw new Error(`Failed to load template: ${url}`);

      const html = await response.text();
      this.templates.set(key, html);
      return html;
    } catch (error) {
      console.error('Template loading error:', error);
      throw error;
    }
  }

  /**
   * Load multiple templates
   */
  static async loadTemplates(urls) {
    const results = {};
    await Promise.all(
      urls.map(async (url) => {
        results[url] = await this.loadTemplate(url);
      })
    );
    return results;
  }

  /**
   * Render template with data
   */
  static render(template, data = {}) {
    let html = template;

    // Replace {{variable}} patterns
    Object.keys(data).forEach((key) => {
      const regex = new RegExp(`{{${key}}}`, 'g');
      html = html.replace(regex, data[key]);
    });

    // Replace {{#if condition}} patterns
    html = html.replace(/{{#if\s+(\w+)}}([\s\S]*?){{\/if}}/g, (match, condition, content) => {
      return data[condition] ? content : '';
    });

    // Replace {{#each array}} patterns
    html = html.replace(/{{#each\s+(\w+)}}([\s\S]*?){{\/each}}/g, (match, arrayName, content) => {
      const array = data[arrayName] || [];
      return array.map((item, index) => {
        let itemContent = content;
        Object.keys(item).forEach((key) => {
          const regex = new RegExp(`{{\\${key}}}`, 'g');
          itemContent = itemContent.replace(regex, item[key]);
        });
        // Add index support
        itemContent = itemContent.replace(/{{@index}}/g, index);
        itemContent = itemContent.replace(/{{@number}}/g, index + 1);
        return itemContent;
      }).join('');
    });

    return html;
  }

  /**
   * Render and insert template into DOM
   */
  static async renderToDOM(url, containerId, data = {}, cacheKey = null) {
    const template = await this.loadTemplate(url, cacheKey);
    const html = this.render(template, data);
    const container = document.getElementById(containerId);

    if (container) {
      container.innerHTML = html;
      return container;
    }

    throw new Error(`Container not found: ${containerId}`);
  }

  /**
   * Cache templates
   */
  static cacheTemplate(key, html) {
    this.templates.set(key, html);
  }

  /**
   * Clear template cache
   */
  static clearCache(key = null) {
    if (key) {
      this.templates.delete(key);
    } else {
      this.templates.clear();
    }
  }

  /**
   * Get cached template
   */
  static getTemplate(key) {
    return this.templates.get(key);
  }

  /**
   * Check if template is cached
   */
  static hasTemplate(key) {
    return this.templates.has(key);
  }
}

/**
 * Data Converter - Convert between different formats
 */
class DataConverter {
  /**
   * JSON to Object
   */
  static jsonToObject(json) {
    return JSON.parse(json);
  }

  /**
   * Object to JSON
   */
  static objectToJSON(obj, pretty = true) {
    return pretty ? JSON.stringify(obj, null, 2) : JSON.stringify(obj);
  }

  /**
   * JSON to CSV
   */
  static jsonToCSV(jsonArray) {
    if (!Array.isArray(jsonArray) || jsonArray.length === 0) return '';

    const headers = Object.keys(jsonArray[0]);
    const csv = [
      headers.join(','),
      ...jsonArray.map(obj =>
        headers.map(header => {
          const value = obj[header];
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
   * CSV to JSON
   */
  static csvToJSON(csv) {
    const lines = csv.trim().split('\n');
    if (lines.length === 0) return [];

    const headers = lines[0].split(',').map(h => h.trim());
    const result = [];

    for (let i = 1; i < lines.length; i++) {
      const obj = {};
      const cells = lines[i].split(',');

      headers.forEach((header, index) => {
        obj[header] = cells[index]?.trim() || '';
      });

      result.push(obj);
    }

    return result;
  }

  /**
   * JSON to XML
   */
  static jsonToXML(obj, rootName = 'root') {
    const xml = [];
    xml.push('<?xml version="1.0" encoding="UTF-8"?>');
    xml.push(`<${rootName}>`);

    const convert = (data, depth = 1) => {
      const indent = '  '.repeat(depth);

      if (Array.isArray(data)) {
        data.forEach((item, index) => {
          xml.push(`${indent}<item index="${index}">`);
          convert(item, depth + 1);
          xml.push(`${indent}</item>`);
        });
      } else if (typeof data === 'object' && data !== null) {
        Object.keys(data).forEach((key) => {
          xml.push(`${indent}<${key}>`);
          convert(data[key], depth + 1);
          xml.push(`${indent}</${key}>`);
        });
      } else {
        xml[xml.length - 1] = xml[xml.length - 1].replace('>', `>${data}<`);
      }
    };

    convert(obj);
    xml.push(`</${rootName}>`);
    return xml.join('\n');
  }

  /**
   * XML to JSON
   */
  static xmlToJSON(xmlString) {
    const parser = new DOMParser();
    const xmlDoc = parser.parseFromString(xmlString, 'text/xml');

    if (xmlDoc.getElementsByTagName('parsererror').length > 0) {
      throw new Error('Invalid XML');
    }

    return this.xmlElementToJSON(xmlDoc.documentElement);
  }

  static xmlElementToJSON(element) {
    const result = {};

    if (element.attributes.length > 0) {
      result._attributes = {};
      for (let attr of element.attributes) {
        result._attributes[attr.name] = attr.value;
      }
    }

    const children = Array.from(element.children);

    if (children.length === 0) {
      return element.textContent || null;
    }

    children.forEach((child) => {
      const childData = this.xmlElementToJSON(child);
      if (!result[child.tagName]) {
        result[child.tagName] = childData;
      } else if (Array.isArray(result[child.tagName])) {
        result[child.tagName].push(childData);
      } else {
        result[child.tagName] = [result[child.tagName], childData];
      }
    });

    return result;
  }

  /**
   * JSON to YAML (simple version)
   */
  static jsonToYAML(obj, indent = 0) {
    const lines = [];
    const prefix = '  '.repeat(indent);

    Object.keys(obj).forEach((key) => {
      const value = obj[key];

      if (typeof value === 'object' && value !== null) {
        lines.push(`${prefix}${key}:`);
        lines.push(this.jsonToYAML(value, indent + 1));
      } else if (typeof value === 'string') {
        lines.push(`${prefix}${key}: "${value}"`);
      } else {
        lines.push(`${prefix}${key}: ${value}`);
      }
    });

    return lines.join('\n');
  }

  /**
   * Base64 encode
   */
  static base64Encode(str) {
    return btoa(unescape(encodeURIComponent(str)));
  }

  /**
   * Base64 decode
   */
  static base64Decode(str) {
    return decodeURIComponent(escape(atob(str)));
  }

  /**
   * URL encode
   */
  static urlEncode(str) {
    return encodeURIComponent(str);
  }

  /**
   * URL decode
   */
  static urlDecode(str) {
    return decodeURIComponent(str);
  }

  /**
   * HTML encode
   */
  static htmlEncode(str) {
    const div = document.createElement('div');
    div.textContent = str;
    return div.innerHTML;
  }

  /**
   * HTML decode
   */
  static htmlDecode(str) {
    const textarea = document.createElement('textarea');
    textarea.innerHTML = str;
    return textarea.value;
  }

  /**
   * Markdown to HTML (simple version)
   */
  static markdownToHTML(markdown) {
    let html = markdown;

    // Headers
    html = html.replace(/^### (.*?)$/gm, '<h3>$1</h3>');
    html = html.replace(/^## (.*?)$/gm, '<h2>$1</h2>');
    html = html.replace(/^# (.*?)$/gm, '<h1>$1</h1>');

    // Bold
    html = html.replace(/\*\*(.*?)\*\*/gm, '<strong>$1</strong>');

    // Italic
    html = html.replace(/\*(.*?)\*/gm, '<em>$1</em>');

    // Links
    html = html.replace(/\[(.*?)\]\((.*?)\)/gm, '<a href="$2">$1</a>');

    // Line breaks
    html = html.replace(/\n/gm, '<br>');

    return html;
  }

  /**
   * HTML to Markdown (simple version)
   */
  static htmlToMarkdown(html) {
    let markdown = html;

    markdown = markdown.replace(/<h1>(.*?)<\/h1>/g, '# $1\n');
    markdown = markdown.replace(/<h2>(.*?)<\/h2>/g, '## $1\n');
    markdown = markdown.replace(/<h3>(.*?)<\/h3>/g, '### $1\n');
    markdown = markdown.replace(/<strong>(.*?)<\/strong>/g, '**$1**');
    markdown = markdown.replace(/<em>(.*?)<\/em>/g, '*$1*');
    markdown = markdown.replace(/<a href="(.*?)">(.*?)<\/a>/g, '[$2]($1)');
    markdown = markdown.replace(/<br>/g, '\n');
    markdown = markdown.replace(/<p>(.*?)<\/p>/g, '$1\n\n');

    return markdown;
  }
}

window.TemplateLoader = TemplateLoader;
window.DataConverter = DataConverter;
