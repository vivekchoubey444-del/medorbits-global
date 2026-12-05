/**
 * MedOrbits - Comprehensive Utilities
 * String, Array, Date, Validation, and more utilities
 */

class StringUtils {
  /**
   * Capitalize first letter
   */
  static capitalize(str) {
    return str.charAt(0).toUpperCase() + str.slice(1);
  }

  /**
   * Capitalize all words
   */
  static titleCase(str) {
    return str.replace(/\w\S*/g, txt => this.capitalize(txt));
  }

  /**
   * Convert to slug
   */
  static toSlug(str) {
    return str.toLowerCase()
      .trim()
      .replace(/[^\w\s-]/g, '')
      .replace(/[\s_-]+/g, '-')
      .replace(/^-+|-+$/g, '');
  }

  /**
   * Truncate string
   */
  static truncate(str, length = 50, suffix = '...') {
    if (str.length <= length) return str;
    return str.substring(0, length - suffix.length) + suffix;
  }

  /**
   * Remove extra whitespace
   */
  static removeExtraSpaces(str) {
    return str.replace(/\s+/g, ' ').trim();
  }

  /**
   * Reverse string
   */
  static reverse(str) {
    return str.split('').reverse().join('');
  }

  /**
   * Check if string is palindrome
   */
  static isPalindrome(str) {
    const cleaned = str.toLowerCase().replace(/\s/g, '');
    return cleaned === this.reverse(cleaned);
  }

  /**
   * Count occurrences
   */
  static countOccurrences(str, substring) {
    return str.split(substring).length - 1;
  }

  /**
   * Replace all occurrences
   */
  static replaceAll(str, find, replace) {
    return str.split(find).join(replace);
  }

  /**
   * Check if email is valid
   */
  static isValidEmail(email) {
    const regex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    return regex.test(email);
  }

  /**
   * Check if phone is valid
   */
  static isValidPhone(phone) {
    const regex = /^[0-9]{10,}$/;
    return regex.test(phone.replace(/\D/g, ''));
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
   * Check if password is strong
   */
  static isStrongPassword(password) {
    const regex = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[@$!%*?&])[A-Za-z\d@$!%*?&]{8,}$/;
    return regex.test(password);
  }

  /**
   * Generate random string
   */
  static generateRandom(length = 8) {
    const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
    let result = '';
    for (let i = 0; i < length; i++) {
      result += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    return result;
  }

  /**
   * Generate UUID
   */
  static generateUUID() {
    return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, function (c) {
      const r = Math.random() * 16 | 0;
      const v = c === 'x' ? r : (r & 0x3 | 0x8);
      return v.toString(16);
    });
  }

  /**
   * Hash string (simple)
   */
  static simpleHash(str) {
    let hash = 0;
    for (let i = 0; i < str.length; i++) {
      const char = str.charCodeAt(i);
      hash = ((hash << 5) - hash) + char;
      hash = hash & hash;
    }
    return hash.toString(16);
  }

  /**
   * Check if string contains
   */
  static contains(str, substring, caseSensitive = false) {
    if (!caseSensitive) {
      return str.toLowerCase().includes(substring.toLowerCase());
    }
    return str.includes(substring);
  }

  /**
   * Extract numbers
   */
  static extractNumbers(str) {
    return str.match(/\d+/g) || [];
  }

  /**
   * Extract emails
   */
  static extractEmails(str) {
    return str.match(/[^\s@]+@[^\s@]+\.[^\s@]+/g) || [];
  }

  /**
   * Extract URLs
   */
  static extractURLs(str) {
    return str.match(/https?:\/\/[^\s]+/g) || [];
  }

  /**
   * Levenshtein distance (string similarity)
   */
  static levenshteinDistance(str1, str2) {
    const track = Array(str2.length + 1).fill(null).map(() =>
      Array(str1.length + 1).fill(0)
    );

    for (let i = 0; i <= str1.length; i += 1) {
      track[0][i] = i;
    }

    for (let j = 0; j <= str2.length; j += 1) {
      track[j][0] = j;
    }

    for (let j = 1; j <= str2.length; j += 1) {
      for (let i = 1; i <= str1.length; i += 1) {
        const indicator = str1[i - 1] === str2[j - 1] ? 0 : 1;
        track[j][i] = Math.min(
          track[j][i - 1] + 1,
          track[j - 1][i] + 1,
          track[j - 1][i - 1] + indicator
        );
      }
    }

    return track[str2.length][str1.length];
  }
}

class ArrayUtils {
  /**
   * Remove duplicates
   */
  static removeDuplicates(arr) {
    return [...new Set(arr)];
  }

  /**
   * Shuffle array
   */
  static shuffle(arr) {
    const array = [...arr];
    for (let i = array.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [array[i], array[j]] = [array[j], array[i]];
    }
    return array;
  }

  /**
   * Sort by property
   */
  static sortBy(arr, property, ascending = true) {
    return arr.sort((a, b) => {
      if (a[property] < b[property]) return ascending ? -1 : 1;
      if (a[property] > b[property]) return ascending ? 1 : -1;
      return 0;
    });
  }

  /**
   * Group by property
   */
  static groupBy(arr, property) {
    return arr.reduce((groups, item) => {
      const key = item[property];
      if (!groups[key]) groups[key] = [];
      groups[key].push(item);
      return groups;
    }, {});
  }

  /**
   * Flatten array
   */
  static flatten(arr, depth = Infinity) {
    return arr.reduce((flat, item) => {
      return flat.concat(
        depth > 1 && Array.isArray(item)
          ? this.flatten(item, depth - 1)
          : item
      );
    }, []);
  }

  /**
   * Chunk array
   */
  static chunk(arr, size) {
    const chunks = [];
    for (let i = 0; i < arr.length; i += size) {
      chunks.push(arr.slice(i, i + size));
    }
    return chunks;
  }

  /**
   * Find common elements
   */
  static intersection(...arrays) {
    return arrays[0].filter(item =>
      arrays.every(arr => arr.includes(item))
    );
  }

  /**
   * Find unique elements
   */
  static difference(arr1, arr2) {
    return arr1.filter(item => !arr2.includes(item));
  }

  /**
   * Sum array
   */
  static sum(arr) {
    return arr.reduce((a, b) => a + b, 0);
  }

  /**
   * Average array
   */
  static average(arr) {
    return this.sum(arr) / arr.length;
  }

  /**
   * Min value
   */
  static min(arr) {
    return Math.min(...arr);
  }

  /**
   * Max value
   */
  static max(arr) {
    return Math.max(...arr);
  }

  /**
   * Range
   */
  static range(start, end, step = 1) {
    const arr = [];
    for (let i = start; i <= end; i += step) {
      arr.push(i);
    }
    return arr;
  }

  /**
   * Zip arrays
   */
  static zip(...arrays) {
    const minLength = Math.min(...arrays.map(arr => arr.length));
    return Array.from({ length: minLength }, (_, i) =>
      arrays.map(arr => arr[i])
    );
  }
}

class DateUtils {
  /**
   * Format date
   */
  static format(date, format = 'DD/MM/YYYY') {
    const d = new Date(date);
    const year = d.getFullYear();
    const month = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    const hours = String(d.getHours()).padStart(2, '0');
    const minutes = String(d.getMinutes()).padStart(2, '0');
    const seconds = String(d.getSeconds()).padStart(2, '0');

    const formats = {
      'DD/MM/YYYY': `${day}/${month}/${year}`,
      'YYYY-MM-DD': `${year}-${month}-${day}`,
      'DD/MM/YYYY HH:MM': `${day}/${month}/${year} ${hours}:${minutes}`,
      'DD/MM/YYYY HH:MM:SS': `${day}/${month}/${year} ${hours}:${minutes}:${seconds}`,
      'MM/DD/YYYY': `${month}/${day}/${year}`,
    };

    return formats[format] || formats['DD/MM/YYYY'];
  }

  /**
   * Parse date string
   */
  static parse(dateString) {
    return new Date(dateString);
  }

  /**
   * Add days
   */
  static addDays(date, days) {
    const result = new Date(date);
    result.setDate(result.getDate() + days);
    return result;
  }

  /**
   * Add months
   */
  static addMonths(date, months) {
    const result = new Date(date);
    result.setMonth(result.getMonth() + months);
    return result;
  }

  /**
   * Add years
   */
  static addYears(date, years) {
    const result = new Date(date);
    result.setFullYear(result.getFullYear() + years);
    return result;
  }

  /**
   * Difference in days
   */
  static daysBetween(date1, date2) {
    const oneDay = 24 * 60 * 60 * 1000;
    return Math.round(Math.abs((date1 - date2) / oneDay));
  }

  /**
   * Is date today
   */
  static isToday(date) {
    const today = new Date();
    return date.toDateString() === today.toDateString();
  }

  /**
   * Is date in past
   */
  static isPast(date) {
    return date < new Date();
  }

  /**
   * Is date in future
   */
  static isFuture(date) {
    return date > new Date();
  }

  /**
   * Get time remaining
   */
  static getTimeRemaining(futureDate) {
    const now = new Date().getTime();
    const future = new Date(futureDate).getTime();
    const distance = future - now;

    return {
      days: Math.floor(distance / (1000 * 60 * 60 * 24)),
      hours: Math.floor((distance % (1000 * 60 * 60 * 24)) / (1000 * 60 * 60)),
      minutes: Math.floor((distance % (1000 * 60 * 60)) / (1000 * 60)),
      seconds: Math.floor((distance % (1000 * 60)) / 1000)
    };
  }
}

class ValidationUtils {
  /**
   * Validate required
   */
  static required(value) {
    return value !== null && value !== undefined && value !== '';
  }

  /**
   * Validate min length
   */
  static minLength(value, length) {
    return String(value).length >= length;
  }

  /**
   * Validate max length
   */
  static maxLength(value, length) {
    return String(value).length <= length;
  }

  /**
   * Validate min value
   */
  static min(value, min) {
    return Number(value) >= min;
  }

  /**
   * Validate max value
   */
  static max(value, max) {
    return Number(value) <= max;
  }

  /**
   * Validate pattern
   */
  static pattern(value, regex) {
    return regex.test(value);
  }

  /**
   * Validate email
   */
  static email(value) {
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
  }

  /**
   * Validate URL
   */
  static url(value) {
    try {
      new URL(value);
      return true;
    } catch {
      return false;
    }
  }

  /**
   * Validate phone
   */
  static phone(value) {
    return /^[0-9]{10,}$/.test(value.replace(/\D/g, ''));
  }

  /**
   * Validate credit card
   */
  static creditCard(value) {
    const sanitized = value.replace(/\s/g, '');
    return /^\d{13,19}$/.test(sanitized) && this.luhnCheck(sanitized);
  }

  /**
   * Luhn algorithm for credit card validation
   */
  static luhnCheck(num) {
    let sum = 0;
    let isEven = false;

    for (let i = num.length - 1; i >= 0; i--) {
      let digit = parseInt(num[i], 10);

      if (isEven) {
        digit *= 2;
        if (digit > 9) digit -= 9;
      }

      sum += digit;
      isEven = !isEven;
    }

    return sum % 10 === 0;
  }

  /**
   * Validate date
   */
  static date(value) {
    return !isNaN(new Date(value).getTime());
  }

  /**
   * Validate number
   */
  static number(value) {
    return !isNaN(value) && isFinite(value);
  }

  /**
   * Validate integer
   */
  static integer(value) {
    return this.number(value) && Number.isInteger(Number(value));
  }
}

class StorageUtils {
  /**
   * Session storage
   */
  static session = {
    set: (key, value) => sessionStorage.setItem(key, JSON.stringify(value)),
    get: (key) => {
      const item = sessionStorage.getItem(key);
      return item ? JSON.parse(item) : null;
    },
    remove: (key) => sessionStorage.removeItem(key),
    clear: () => sessionStorage.clear()
  };

  /**
   * Local storage
   */
  static local = {
    set: (key, value) => localStorage.setItem(key, JSON.stringify(value)),
    get: (key) => {
      const item = localStorage.getItem(key);
      return item ? JSON.parse(item) : null;
    },
    remove: (key) => localStorage.removeItem(key),
    clear: () => localStorage.clear()
  };

  /**
   * Index DB
   */
  static async indexDB(storeName, operation, data = null) {
    return new Promise((resolve, reject) => {
      const request = indexedDB.open('MedOrbits', 1);

      request.onsuccess = () => {
        const db = request.result;
        const transaction = db.transaction([storeName], 'readwrite');
        const store = transaction.objectStore(storeName);

        let result;
        switch (operation) {
          case 'add':
            result = store.add(data);
            break;
          case 'put':
            result = store.put(data);
            break;
          case 'delete':
            result = store.delete(data);
            break;
          case 'get':
            result = store.get(data);
            break;
          case 'getAll':
            result = store.getAll();
            break;
        }

        result.onsuccess = () => resolve(result.result);
        result.onerror = () => reject(result.error);
      };

      request.onerror = () => reject(request.error);
    });
  }
}

window.StringUtils = StringUtils;
window.ArrayUtils = ArrayUtils;
window.DateUtils = DateUtils;
window.ValidationUtils = ValidationUtils;
window.StorageUtils = StorageUtils;
