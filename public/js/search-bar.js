/**
 * MedOrbits - Search Bar Component
 * Complete search interface with autocomplete, suggestions, and filters
 */

class SearchBar {
  constructor(containerId, options = {}) {
    this.container = document.getElementById(containerId);
    if (!this.container) {
      throw new Error(`Container not found: ${containerId}`);
    }

    this.searchEngine = options.searchEngine || null;
    this.debounceDelay = options.debounceDelay || 300;
    this.minChars = options.minChars || 2;
    this.maxSuggestions = options.maxSuggestions || 10;
    this.placeholder = options.placeholder || 'Search...';
    this.showHistory = options.showHistory !== false;
    this.showFilters = options.showFilters || false;
    this.filters = options.filters || {};
    this.onSearch = options.onSearch || null;
    this.onSelect = options.onSelect || null;

    this.debounceTimeout = null;
    this.currentQuery = '';
    this.currentResults = [];

    this.render();
    this.attachEventListeners();
  }

  /**
   * Render search bar
   */
  render() {
    this.container.innerHTML = `
      <div class="search-bar-wrapper" style="
        position: relative;
        display: flex;
        gap: 1rem;
        align-items: center;
      ">
        <!-- Search Input -->
        <div class="search-input-wrapper" style="
          position: relative;
          flex: 1;
          min-width: 200px;
        ">
          <input
            type="text"
            class="search-input"
            id="search-input"
            placeholder="${this.placeholder}"
            autocomplete="off"
            style="
              width: 100%;
              padding: 0.75rem 2.5rem 0.75rem 1rem;
              border: 2px solid #e2e8f0;
              border-radius: 8px;
              font-size: 0.95rem;
              transition: all 0.3s ease;
              font-family: inherit;
            "
          />
          <span class="search-icon" style="
            position: absolute;
            right: 1rem;
            top: 50%;
            transform: translateY(-50%);
            color: #0066cc;
            font-size: 1.1rem;
            pointer-events: none;
          ">🔍</span>
        </div>

        <!-- Advanced Search Toggle (if filters enabled) -->
        ${this.showFilters ? `
          <button
            class="search-filter-toggle"
            id="filter-toggle"
            title="Advanced Search"
            style="
              background: #f0f0f0;
              border: none;
              padding: 0.75rem 1rem;
              border-radius: 8px;
              cursor: pointer;
              font-size: 1.1rem;
              transition: all 0.3s ease;
            "
          >
            ⚙️
          </button>
        ` : ''}

        <!-- Clear Button (hidden by default) -->
        <button
          class="search-clear"
          id="search-clear"
          style="
            display: none;
            background: none;
            border: none;
            font-size: 1.2rem;
            cursor: pointer;
            color: #999;
            padding: 0;
            transition: color 0.3s ease;
          "
          title="Clear"
        >
          ✕
        </button>
      </div>

      <!-- Dropdown Container -->
      <div
        class="search-dropdown"
        id="search-dropdown"
        style="
          display: none;
          position: absolute;
          top: 100%;
          left: 0;
          right: 0;
          background: white;
          border: 1px solid #e2e8f0;
          border-radius: 8px;
          box-shadow: 0 10px 30px rgba(0,0,0,0.1);
          max-height: 500px;
          overflow-y: auto;
          z-index: 1000;
          margin-top: 0.5rem;
        "
      ></div>

      <!-- Filters Panel (hidden by default) -->
      ${this.showFilters ? `
        <div
          class="search-filters"
          id="search-filters"
          style="
            display: none;
            position: absolute;
            top: 100%;
            right: 0;
            background: white;
            border: 1px solid #e2e8f0;
            border-radius: 8px;
            box-shadow: 0 10px 30px rgba(0,0,0,0.1);
            padding: 1rem;
            min-width: 250px;
            z-index: 1001;
            margin-top: 0.5rem;
          "
        >
          <div id="filters-container"></div>
        </div>
      ` : ''}

      <style>
        .search-input:focus {
          border-color: #0066cc;
          box-shadow: 0 0 0 3px rgba(0, 102, 204, 0.1);
        }

        .search-dropdown::-webkit-scrollbar {
          width: 6px;
        }

        .search-dropdown::-webkit-scrollbar-track {
          background: #f1f1f1;
        }

        .search-dropdown::-webkit-scrollbar-thumb {
          background: #0066cc;
          border-radius: 3px;
        }

        .search-result-item {
          padding: 0.75rem 1rem;
          border-bottom: 1px solid #f0f0f0;
          cursor: pointer;
          transition: background-color 0.2s;
        }

        .search-result-item:hover {
          background-color: #f8f9fa;
        }

        .search-result-item:last-child {
          border-bottom: none;
        }

        .search-result-title {
          font-weight: 600;
          color: #1a1a2e;
          margin-bottom: 0.25rem;
        }

        .search-result-description {
          font-size: 0.85rem;
          color: #666;
          white-space: nowrap;
          overflow: hidden;
          text-overflow: ellipsis;
        }

        .search-result-score {
          display: inline-block;
          font-size: 0.75rem;
          background: #e3f2fd;
          color: #0066cc;
          padding: 0.2rem 0.5rem;
          border-radius: 4px;
          margin-top: 0.25rem;
        }

        .search-history-item {
          padding: 0.5rem 1rem;
          cursor: pointer;
          transition: background-color 0.2s;
          font-size: 0.9rem;
          color: #666;
          display: flex;
          justify-content: space-between;
          align-items: center;
        }

        .search-history-item:hover {
          background-color: #f8f9fa;
        }

        .search-suggestion {
          padding: 0.5rem 1rem;
          cursor: pointer;
          color: #0066cc;
          font-size: 0.9rem;
          transition: background-color 0.2s;
        }

        .search-suggestion:hover {
          background-color: #f8f9fa;
        }

        .search-section-header {
          padding: 0.5rem 1rem;
          font-size: 0.75rem;
          font-weight: 700;
          text-transform: uppercase;
          color: #999;
          background: #f8f9fa;
        }
      </style>
    `;

    // Wrap in position relative if needed
    if (this.container.style.position !== 'absolute' && this.container.style.position !== 'fixed') {
      this.container.style.position = 'relative';
    }
  }

  /**
   * Attach event listeners
   */
  attachEventListeners() {
    const input = this.container.querySelector('#search-input');
    const clearBtn = this.container.querySelector('#search-clear');
    const dropdown = this.container.querySelector('#search-dropdown');
    const filterToggle = this.container.querySelector('#filter-toggle');

    // Input events
    input.addEventListener('input', (e) => this.handleInput(e));
    input.addEventListener('focus', () => this.showDropdown());
    input.addEventListener('keydown', (e) => this.handleKeydown(e));

    // Clear button
    if (clearBtn) {
      clearBtn.addEventListener('click', () => this.clear());
    }

    // Filter toggle
    if (filterToggle) {
      filterToggle.addEventListener('click', () => this.toggleFilters());
    }

    // Close dropdown on outside click
    document.addEventListener('click', (e) => {
      if (!this.container.contains(e.target)) {
        this.hideDropdown();
      }
    });
  }

  /**
   * Handle input
   */
  handleInput(e) {
    const query = e.target.value;
    this.currentQuery = query;

    // Show/hide clear button
    const clearBtn = this.container.querySelector('#search-clear');
    if (clearBtn) {
      clearBtn.style.display = query ? 'block' : 'none';
    }

    if (query.length < this.minChars) {
      if (query.length === 0 && this.showHistory) {
        this.showHistory();
      } else {
        this.hideDropdown();
      }
      return;
    }

    clearTimeout(this.debounceTimeout);
    this.debounceTimeout = setTimeout(() => {
      this.performSearch(query);
    }, this.debounceDelay);
  }

  /**
   * Handle keyboard navigation
   */
  handleKeydown(e) {
    const dropdown = this.container.querySelector('#search-dropdown');
    const items = dropdown.querySelectorAll('.search-result-item, .search-suggestion, .search-history-item');

    switch (e.key) {
      case 'Enter':
        e.preventDefault();
        if (this.onSearch) {
          this.onSearch(this.currentQuery);
        }
        break;

      case 'Escape':
        this.hideDropdown();
        break;

      case 'ArrowDown':
        e.preventDefault();
        if (items.length > 0) {
          items[0].focus();
          items[0].style.backgroundColor = '#f8f9fa';
        }
        break;

      case 'ArrowUp':
        e.preventDefault();
        if (items.length > 0) {
          items[items.length - 1].focus();
        }
        break;
    }
  }

  /**
   * Perform search
   */
  performSearch(query) {
    if (!this.searchEngine) {
      console.warn('SearchEngine not configured');
      return;
    }

    const results = this.searchEngine.search(query, {
      limit: this.maxSuggestions
    });

    this.currentResults = results;
    this.renderDropdown(results, query);
  }

  /**
   * Render dropdown results
   */
  renderDropdown(results, query) {
    const dropdown = this.container.querySelector('#search-dropdown');
    let html = '';

    if (results.length === 0) {
      html = `
        <div style="padding: 2rem; text-align: center; color: #999;">
          <div style="font-size: 2rem; margin-bottom: 0.5rem;">🔍</div>
          <p>No results found for "${query}"</p>
        </div>
      `;
    } else {
      html += `<div class="search-section-header">Results (${results.length})</div>`;
      
      results.forEach((result) => {
        const item = result.item;
        html += `
          <div class="search-result-item" data-index="${results.indexOf(result)}">
            <div class="search-result-title">${this.highlightQuery(item.title || '', query)}</div>
            ${item.description ? `
              <div class="search-result-description">
                ${this.highlightQuery(item.description, query)}
              </div>
            ` : ''}
            <div class="search-result-score">Score: ${result.score}</div>
          </div>
        `;
      });

      // Add suggestions
      const suggestions = this.searchEngine.getAutocomplete(query, 5);
      if (suggestions.length > 0) {
        html += `<div class="search-section-header">Suggestions</div>`;
        suggestions.forEach((suggestion) => {
          html += `
            <div class="search-suggestion">${suggestion}</div>
          `;
        });
      }
    }

    dropdown.innerHTML = html;
    this.attachDropdownListeners();
    this.showDropdown();
  }

  /**
   * Attach dropdown item listeners
   */
  attachDropdownListeners() {
    const dropdown = this.container.querySelector('#search-dropdown');
    const resultItems = dropdown.querySelectorAll('.search-result-item');
    const suggestions = dropdown.querySelectorAll('.search-suggestion');

    resultItems.forEach((item) => {
      item.addEventListener('click', (e) => {
        const index = parseInt(item.dataset.index);
        const result = this.currentResults[index];
        if (this.onSelect) {
          this.onSelect(result.item);
        }
        const input = this.container.querySelector('#search-input');
        input.value = result.item.title;
        this.hideDropdown();
      });
    });

    suggestions.forEach((item) => {
      item.addEventListener('click', () => {
        const input = this.container.querySelector('#search-input');
        input.value = item.textContent;
        input.focus();
        this.handleInput({ target: input });
      });
    });
  }

  /**
   * Highlight query in text
   */
  highlightQuery(text, query) {
    const regex = new RegExp(`(${query})`, 'gi');
    return text.replace(regex, '<strong style="background: #fff3cd;">$1</strong>');
  }

  /**
   * Show dropdown
   */
  showDropdown() {
    const dropdown = this.container.querySelector('#search-dropdown');
    if (dropdown) {
      dropdown.style.display = 'block';
    }
  }

  /**
   * Hide dropdown
   */
  hideDropdown() {
    const dropdown = this.container.querySelector('#search-dropdown');
    if (dropdown) {
      dropdown.style.display = 'none';
    }
  }

  /**
   * Clear search
   */
  clear() {
    const input = this.container.querySelector('#search-input');
    input.value = '';
    input.focus();
    this.currentQuery = '';
    this.currentResults = [];
    this.hideDropdown();

    const clearBtn = this.container.querySelector('#search-clear');
    if (clearBtn) {
      clearBtn.style.display = 'none';
    }
  }

  /**
   * Toggle filters
   */
  toggleFilters() {
    const filterPanel = this.container.querySelector('#search-filters');
    if (filterPanel) {
      filterPanel.style.display = filterPanel.style.display === 'none' ? 'block' : 'none';
    }
  }

  /**
   * Set search engine
   */
  setSearchEngine(engine) {
    this.searchEngine = engine;
  }

  /**
   * Get current results
   */
  getResults() {
    return this.currentResults;
  }
}

window.SearchBar = SearchBar;
