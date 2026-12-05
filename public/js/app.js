/**
 * MedOrbits - Global JavaScript
 * Handles animations, interactions, and utility functions
 */

// ===========================
// Utility Functions
// ===========================

const Utils = {
  /**
   * Debounce function to prevent excessive function calls
   */
  debounce(func, delay) {
    let timeoutId;
    return function (...args) {
      clearTimeout(timeoutId);
      timeoutId = setTimeout(() => func(...args), delay);
    };
  },

  /**
   * Throttle function to limit function calls
   */
  throttle(func, limit) {
    let lastFunc;
    let lastRan;
    return function (...args) {
      if (!lastRan) {
        func(...args);
        lastRan = Date.now();
      } else {
        clearTimeout(lastFunc);
        lastFunc = setTimeout(() => {
          if ((Date.now() - lastRan) >= limit) {
            func(...args);
            lastRan = Date.now();
          }
        }, limit - (Date.now() - lastRan));
      }
    };
  },

  /**
   * Get query parameter from URL
   */
  getQueryParam(param) {
    const urlParams = new URLSearchParams(window.location.search);
    return urlParams.get(param);
  },

  /**
   * Show notification
   */
  notify(message, type = 'info', duration = 3000) {
    const notification = document.createElement('div');
    notification.className = `alert alert-${type}`;
    notification.innerHTML = `
      <span>${message}</span>
      <button onclick="this.parentElement.remove()" style="border:none;background:none;cursor:pointer;font-size:1.2rem;">×</button>
    `;
    document.body.appendChild(notification);
    setTimeout(() => notification.remove(), duration);
  },

  /**
   * Validate email
   */
  validateEmail(email) {
    const regex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    return regex.test(email);
  },

  /**
   * Format currency
   */
  formatCurrency(amount, currency = 'INR') {
    return new Intl.NumberFormat('en-IN', {
      style: 'currency',
      currency: currency,
    }).format(amount);
  },

  /**
   * Format date
   */
  formatDate(date, format = 'DD/MM/YYYY') {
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
    };

    return formats[format] || formats['DD/MM/YYYY'];
  },

  /**
   * Clone object
   */
  cloneObject(obj) {
    return JSON.parse(JSON.stringify(obj));
  },

  /**
   * Check if object is empty
   */
  isEmpty(obj) {
    return Object.keys(obj).length === 0;
  },

  /**
   * Store data in localStorage
   */
  localStorage: {
    set(key, value) {
      try {
        window.localStorage.setItem(key, JSON.stringify(value));
        return true;
      } catch (e) {
        console.error('LocalStorage error:', e);
        return false;
      }
    },

    get(key) {
      try {
        const item = window.localStorage.getItem(key);
        return item ? JSON.parse(item) : null;
      } catch (e) {
        console.error('LocalStorage error:', e);
        return null;
      }
    },

    remove(key) {
      try {
        window.localStorage.removeItem(key);
        return true;
      } catch (e) {
        console.error('LocalStorage error:', e);
        return false;
      }
    },

    clear() {
      try {
        window.localStorage.clear();
        return true;
      } catch (e) {
        console.error('LocalStorage error:', e);
        return false;
      }
    },
  },
};

// ===========================
// Animation on Scroll
// ===========================

const AnimationOnScroll = {
  observe() {
    const options = {
      threshold: 0.1,
      rootMargin: '0px 0px -100px 0px',
    };

    const observer = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          entry.target.style.animation = `${entry.target.dataset.animation || 'slideInUp'} 0.6s ease forwards`;
          entry.target.style.opacity = '1';
          observer.unobserve(entry.target);
        }
      });
    }, options);

    document.querySelectorAll('[data-animation]').forEach((el) => {
      el.style.opacity = '0';
      observer.observe(el);
    });
  },
};

// ===========================
// Counter Animation
// ===========================

const Counter = {
  animate(element, target, duration = 2000) {
    const start = 0;
    const range = target - start;
    const increment = target / (duration / 16);
    let current = start;

    const timer = setInterval(() => {
      current += increment;
      if (current >= target) {
        element.textContent = target.toLocaleString();
        clearInterval(timer);
      } else {
        element.textContent = Math.floor(current).toLocaleString();
      }
    }, 16);
  },

  animateAll() {
    document.querySelectorAll('[data-counter]').forEach((el) => {
      const target = parseInt(el.dataset.counter);
      this.animate(el, target);
    });
  },
};

// ===========================
// Form Validation
// ===========================

const FormValidator = {
  rules: {
    required: (value) => value.trim() !== '' || 'This field is required',
    email: (value) => Utils.validateEmail(value) || 'Please enter a valid email',
    minLength: (length) => (value) => value.length >= length || `Minimum ${length} characters required`,
    maxLength: (length) => (value) => value.length <= length || `Maximum ${length} characters allowed`,
    password: (value) => {
      const regex = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[@$!%*?&])[A-Za-z\d@$!%*?&]{8,}$/;
      return regex.test(value) || 'Password must be at least 8 characters with uppercase, lowercase, number, and special character';
    },
    phone: (value) => {
      const regex = /^[0-9]{10}$/;
      return regex.test(value) || 'Please enter a valid 10-digit phone number';
    },
  },

  validate(form) {
    let isValid = true;
    const errors = {};

    form.querySelectorAll('[data-validate]').forEach((field) => {
      const rules = field.dataset.validate.split('|');
      const value = field.value;

      rules.forEach((rule) => {
        let validator = this.rules[rule];
        if (typeof validator === 'function') {
          const result = validator(value);
          if (result !== true) {
            isValid = false;
            errors[field.name] = result;
            this.showError(field, result);
          } else {
            this.clearError(field);
          }
        }
      });
    });

    return { isValid, errors };
  },

  showError(field, message) {
    field.classList.add('is-invalid');
    field.classList.remove('is-valid');
    let errorElement = field.parentElement.querySelector('.form-error');
    if (!errorElement) {
      errorElement = document.createElement('div');
      errorElement.className = 'form-error';
      field.parentElement.appendChild(errorElement);
    }
    errorElement.textContent = message;
  },

  clearError(field) {
    field.classList.remove('is-invalid');
    field.classList.add('is-valid');
    const errorElement = field.parentElement.querySelector('.form-error');
    if (errorElement) {
      errorElement.remove();
    }
  },

  validateOnInput(field) {
    const rules = field.dataset.validate?.split('|') || [];
    const value = field.value;

    if (rules.length === 0) return;

    rules.forEach((rule) => {
      const validator = this.rules[rule];
      if (validator) {
        const result = validator(value);
        if (result !== true) {
          this.showError(field, result);
        } else {
          this.clearError(field);
        }
      }
    });
  },
};

// ===========================
// API Handler
// ===========================

const API = {
  baseURL: window.API_BASE_URL || 'http://localhost:3000/api',

  async request(endpoint, options = {}) {
    const url = `${this.baseURL}${endpoint}`;
    const token = Utils.localStorage.get('accessToken');

    const config = {
      headers: {
        'Content-Type': 'application/json',
        ...options.headers,
      },
      ...options,
    };

    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }

    try {
      const response = await fetch(url, config);
      const data = await response.json();

      if (!response.ok) {
        if (response.status === 401) {
          // Token expired, redirect to login
          window.location.href = '/login';
        }
        throw new Error(data.error?.message || 'API request failed');
      }

      return data;
    } catch (error) {
      console.error('API error:', error);
      throw error;
    }
  },

  get(endpoint, options) {
    return this.request(endpoint, { method: 'GET', ...options });
  },

  post(endpoint, body, options) {
    return this.request(endpoint, {
      method: 'POST',
      body: JSON.stringify(body),
      ...options,
    });
  },

  put(endpoint, body, options) {
    return this.request(endpoint, {
      method: 'PUT',
      body: JSON.stringify(body),
      ...options,
    });
  },

  delete(endpoint, options) {
    return this.request(endpoint, { method: 'DELETE', ...options });
  },
};

// ===========================
// Modal Handler
// ===========================

const Modal = {
  show(selector) {
    const modal = document.querySelector(selector);
    if (modal) {
      modal.style.display = 'flex';
      modal.classList.add('fade-in');
      document.body.style.overflow = 'hidden';
    }
  },

  hide(selector) {
    const modal = document.querySelector(selector);
    if (modal) {
      modal.style.display = 'none';
      modal.classList.remove('fade-in');
      document.body.style.overflow = 'auto';
    }
  },

  init() {
    document.querySelectorAll('[data-modal-toggle]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const targetSelector = btn.dataset.modalToggle;
        const modal = document.querySelector(targetSelector);
        if (modal) {
          if (modal.style.display === 'flex') {
            this.hide(targetSelector);
          } else {
            this.show(targetSelector);
          }
        }
      });
    });

    document.querySelectorAll('[data-modal-close]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const modal = btn.closest('[role="dialog"]');
        if (modal) {
          this.hide(`.${modal.className.split(' ')[0]}`);
        }
      });
    });
  },
};

// ===========================
// Dropdown Handler
// ===========================

const Dropdown = {
  init() {
    document.querySelectorAll('[data-dropdown]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const menu = btn.nextElementSibling;
        if (menu) {
          menu.style.display = menu.style.display === 'block' ? 'none' : 'block';
        }
      });
    });

    document.addEventListener('click', () => {
      document.querySelectorAll('[data-dropdown] + [role="menu"]').forEach((menu) => {
        menu.style.display = 'none';
      });
    });
  },
};

// ===========================
// Tab Handler
// ===========================

const Tabs = {
  init() {
    document.querySelectorAll('[data-tabs]').forEach((tabGroup) => {
      const buttons = tabGroup.querySelectorAll('[data-tab]');
      const contents = tabGroup.querySelectorAll('[data-tab-content]');

      buttons.forEach((btn) => {
        btn.addEventListener('click', () => {
          const tabName = btn.dataset.tab;

          buttons.forEach((b) => b.classList.remove('active'));
          contents.forEach((c) => c.style.display = 'none');

          btn.classList.add('active');
          const content = tabGroup.querySelector(`[data-tab-content="${tabName}"]`);
          if (content) {
            content.style.display = 'block';
          }
        });
      });

      // Show first tab by default
      if (buttons.length > 0) {
        buttons[0].click();
      }
    });
  },
};

// ===========================
// Navbar Mobile Toggle
// ===========================

const Navbar = {
  init() {
    const toggleBtn = document.querySelector('.mobile-toggle');
    const navbar = document.querySelector('.navbar-nav');

    if (toggleBtn && navbar) {
      toggleBtn.addEventListener('click', () => {
        navbar.style.display = navbar.style.display === 'flex' ? 'none' : 'flex';
      });
    }
  },
};

// ===========================
// Search Handler
// ===========================

const Search = {
  init() {
    const searchInput = document.querySelector('[data-search]');
    if (searchInput) {
      searchInput.addEventListener('input', Utils.debounce((e) => {
        const query = e.target.value.toLowerCase();
        this.filter(query);
      }, 300));
    }
  },

  filter(query) {
    const items = document.querySelectorAll('[data-searchable]');
    items.forEach((item) => {
      const text = item.textContent.toLowerCase();
      item.style.display = text.includes(query) ? 'block' : 'none';
    });
  },
};

// ===========================
// Lazy Load Images
// ===========================

const LazyLoad = {
  init() {
    if ('IntersectionObserver' in window) {
      const imageObserver = new IntersectionObserver((entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            const img = entry.target;
            img.src = img.dataset.src;
            img.classList.add('loaded');
            imageObserver.unobserve(img);
          }
        });
      });

      document.querySelectorAll('img[data-src]').forEach((img) => {
        imageObserver.observe(img);
      });
    }
  },
};

// ===========================
// Initialize All
// ===========================

document.addEventListener('DOMContentLoaded', () => {
  AnimationOnScroll.observe();
  Counter.animateAll();
  Modal.init();
  Dropdown.init();
  Tabs.init();
  Navbar.init();
  Search.init();
  LazyLoad.init();

  // Form validation on input
  document.querySelectorAll('[data-validate]').forEach((field) => {
    field.addEventListener('blur', () => {
      FormValidator.validateOnInput(field);
    });
  });

  // Form submission
  document.querySelectorAll('form[data-validate-form]').forEach((form) => {
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      const { isValid } = FormValidator.validate(form);

      if (isValid) {
        form.submit();
        // Or handle via AJAX if needed
      }
    });
  });

  // Smooth scroll for anchor links
  document.querySelectorAll('a[href^="#"]').forEach((link) => {
    link.addEventListener('click', (e) => {
      e.preventDefault();
      const target = document.querySelector(link.getAttribute('href'));
      if (target) {
        target.scrollIntoView({ behavior: 'smooth' });
      }
    });
  });
});

// Export for use in modules
window.Utils = Utils;
window.API = API;
window.FormValidator = FormValidator;
window.Modal = Modal;
window.Dropdown = Dropdown;
window.Tabs = Tabs;
window.Counter = Counter;
window.AnimationOnScroll = AnimationOnScroll;
