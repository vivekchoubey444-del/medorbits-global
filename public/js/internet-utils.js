/**
 * MedOrbits - Internet Resource Loader
 * Load and manage resources from internet with caching
 */

class ResourceLoader {
  static cache = new Map();
  static pendingRequests = new Map();

  /**
   * Load resource with caching and deduplication
   */
  static async loadResource(url, options = {}) {
    const cacheKey = `${url}`;
    const cacheTimeout = options.cacheTimeout || 3600000; // 1 hour default

    // Return cached version if available and not expired
    if (this.cache.has(cacheKey)) {
      const cached = this.cache.get(cacheKey);
      if (Date.now() - cached.timestamp < cacheTimeout) {
        return cached.data;
      } else {
        this.cache.delete(cacheKey);
      }
    }

    // Return pending request if already loading
    if (this.pendingRequests.has(cacheKey)) {
      return this.pendingRequests.get(cacheKey);
    }

    // Load resource
    const request = this.fetch(url, options);
    this.pendingRequests.set(cacheKey, request);

    try {
      const data = await request;
      this.cache.set(cacheKey, { data, timestamp: Date.now() });
      this.pendingRequests.delete(cacheKey);
      return data;
    } catch (error) {
      this.pendingRequests.delete(cacheKey);
      throw error;
    }
  }

  /**
   * Fetch resource
   */
  static async fetch(url, options = {}) {
    try {
      const response = await fetch(url, {
        headers: options.headers || {},
        timeout: options.timeout || 10000,
        ...options
      });

      if (!response.ok) {
        throw new Error(`HTTP ${response.status}: ${response.statusText}`);
      }

      const contentType = response.headers.get('content-type');

      if (contentType?.includes('application/json')) {
        return response.json();
      } else if (contentType?.includes('text')) {
        return response.text();
      } else if (contentType?.includes('image')) {
        return response.blob();
      } else {
        return response.blob();
      }
    } catch (error) {
      console.error('Resource loading error:', error);
      throw error;
    }
  }

  /**
   * Load JSON from API
   */
  static async loadJSON(url, options = {}) {
    return this.loadResource(url, { ...options, cacheTimeout: options.cacheTimeout || 1800000 });
  }

  /**
   * Load image with preview
   */
  static async loadImage(url, options = {}) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.crossOrigin = options.crossOrigin || 'anonymous';
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error(`Failed to load image: ${url}`));
      img.src = url;
    });
  }

  /**
   * Load multiple resources in parallel
   */
  static async loadMultiple(urls, options = {}) {
    const results = {};
    const promises = urls.map(async (url) => {
      try {
        results[url] = await this.loadResource(url, options);
      } catch (error) {
        results[url] = { error: error.message };
      }
    });

    await Promise.all(promises);
    return results;
  }

  /**
   * Clear cache
   */
  static clearCache(url = null) {
    if (url) {
      this.cache.delete(url);
    } else {
      this.cache.clear();
    }
  }

  /**
   * Clear expired cache entries
   */
  static clearExpiredCache(timeout = 3600000) {
    const now = Date.now();
    for (const [key, value] of this.cache.entries()) {
      if (now - value.timestamp > timeout) {
        this.cache.delete(key);
      }
    }
  }

  /**
   * Get cache stats
   */
  static getCacheStats() {
    return {
      size: this.cache.size,
      pending: this.pendingRequests.size,
      items: Array.from(this.cache.keys())
    };
  }
}

/**
 * Internet Search & Browse Utilities
 */
class InternetUtils {
  /**
   * Search on Google
   */
  static searchGoogle(query) {
    const encodedQuery = encodeURIComponent(query);
    window.open(`https://www.google.com/search?q=${encodedQuery}`, '_blank');
  }

  /**
   * Search on Wikipedia
   */
  static searchWikipedia(query) {
    const encodedQuery = encodeURIComponent(query);
    window.open(`https://en.wikipedia.org/w/api.php?action=opensearch&search=${encodedQuery}`, '_blank');
  }

  /**
   * Translate text
   */
  static translate(text, targetLang = 'en') {
    const encoded = encodeURIComponent(text);
    window.open(
      `https://translate.google.com/?text=${encoded}&tl=${targetLang}`,
      '_blank'
    );
  }

  /**
   * Check if URL is valid
   */
  static isValidURL(url) {
    try {
      new URL(url);
      return true;
    } catch {
      return false;
    }
  }

  /**
   * Get domain from URL
   */
  static getDomain(url) {
    try {
      return new URL(url).hostname;
    } catch {
      return null;
    }
  }

  /**
   * Check if URL is accessible
   */
  static async isURLAccessible(url) {
    try {
      const response = await fetch(url, { method: 'HEAD', mode: 'no-cors' });
      return true;
    } catch {
      return false;
    }
  }

  /**
   * Get metadata from URL
   */
  static async getURLMetadata(url) {
    try {
      const html = await ResourceLoader.loadResource(url);
      const parser = new DOMParser();
      const doc = parser.parseFromString(html, 'text/html');

      return {
        title: doc.querySelector('title')?.textContent || '',
        description: doc.querySelector('meta[name="description"]')?.content || '',
        image: doc.querySelector('meta[property="og:image"]')?.content ||
                doc.querySelector('meta[name="image"]')?.content || '',
        url: url,
        domain: this.getDomain(url)
      };
    } catch (error) {
      console.error('Error fetching metadata:', error);
      return null;
    }
  }

  /**
   * Parse QR code
   */
  static async parseQRCode(imageUrl) {
    // Requires QR code library
    if (typeof jsQR === 'undefined') {
      console.warn('QR code library not loaded');
      return null;
    }

    try {
      const img = await ResourceLoader.loadImage(imageUrl);
      const canvas = document.createElement('canvas');
      canvas.width = img.width;
      canvas.height = img.height;
      const ctx = canvas.getContext('2d');
      ctx.drawImage(img, 0, 0);

      const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
      const code = jsQR(imageData.data, imageData.width, imageData.height);

      return code ? code.data : null;
    } catch (error) {
      console.error('QR code parsing error:', error);
      return null;
    }
  }

  /**
   * Generate QR code
   */
  static generateQRCode(text, size = 200) {
    if (typeof QRCode === 'undefined') {
      console.warn('QR code library not loaded');
      return null;
    }

    const container = document.createElement('div');
    new QRCode(container, {
      text: text,
      width: size,
      height: size,
      colorDark: '#000000',
      colorLight: '#ffffff'
    });

    return container.querySelector('canvas')?.toDataURL();
  }

  /**
   * Fetch weather data
   */
  static async getWeather(city, apiKey) {
    try {
      const url = `https://api.openweathermap.org/data/2.5/weather?q=${city}&appid=${apiKey}&units=metric`;
      return ResourceLoader.loadJSON(url);
    } catch (error) {
      console.error('Weather fetch error:', error);
      return null;
    }
  }

  /**
   * Fetch currency rates
   */
  static async getCurrencyRates(baseCurrency = 'USD') {
    try {
      const url = `https://api.exchangerate-api.com/v4/latest/${baseCurrency}`;
      return ResourceLoader.loadJSON(url);
    } catch (error) {
      console.error('Currency rate fetch error:', error);
      return null;
    }
  }

  /**
   * Check IP geolocation
   */
  static async getIPGeolocation() {
    try {
      const url = 'https://ipapi.co/json/';
      return ResourceLoader.loadJSON(url);
    } catch (error) {
      console.error('Geolocation fetch error:', error);
      return null;
    }
  }

  /**
   * Get system information
   */
  static getSystemInfo() {
    return {
      userAgent: navigator.userAgent,
      language: navigator.language,
      timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
      cookieEnabled: navigator.cookieEnabled,
      onLine: navigator.onLine,
      deviceMemory: navigator.deviceMemory,
      hardwareConcurrency: navigator.hardwareConcurrency,
      screen: {
        width: screen.width,
        height: screen.height,
        colorDepth: screen.colorDepth,
        pixelDepth: screen.pixelDepth
      }
    };
  }

  /**
   * Check network connectivity
   */
  static isOnline() {
    return navigator.onLine;
  }

  /**
   * Listen to online/offline events
   */
  static onlineOfflineListener(onOnline, onOffline) {
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);

    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }
}

window.ResourceLoader = ResourceLoader;
window.InternetUtils = InternetUtils;
