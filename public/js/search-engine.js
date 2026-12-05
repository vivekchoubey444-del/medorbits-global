/**
 * MedOrbits - Advanced Search Module
 * Full-text search with filters, autocomplete, and analytics
 */

class SearchEngine {
  constructor(options = {}) {
    this.data = [];
    this.index = new Map();
    this.searchHistory = [];
    this.maxHistorySize = options.maxHistorySize || 50;
    this.minChars = options.minChars || 2;
    this.fuzzyMatch = options.fuzzyMatch !== false;
    this.caseSensitive = options.caseSensitive || false;
  }

  /**
   * Index data for searching
   */
  indexData(items, fields = ['title', 'description', 'content']) {
    this.data = items;
    this.index.clear();

    items.forEach((item, index) => {
      fields.forEach((field) => {
        const value = this.getValue(item, field);
        if (value) {
          const tokens = this.tokenize(String(value));
          tokens.forEach((token) => {
            if (!this.index.has(token)) {
              this.index.set(token, []);
            }
            this.index.get(token).push(index);
          });
        }
      });
    });

    return this;
  }

  /**
   * Search indexed data
   */
  search(query, options = {}) {
    if (!query || query.length < this.minChars) {
      return [];
    }

    // Add to search history
    this.addToHistory(query);

    const filters = options.filters || {};
    const limit = options.limit || 50;
    const offset = options.offset || 0;

    let results = [];
    const tokens = this.tokenize(query);
    const scores = new Map();

    // Calculate relevance scores
    tokens.forEach((token) => {
      let matchingIndices = [];

      if (this.fuzzyMatch) {
        // Fuzzy matching
        this.index.forEach((indices, indexToken) => {
          if (this.levenshteinDistance(token, indexToken) <= 2) {
            matchingIndices.push(...indices);
          }
        });
      } else {
        // Exact matching
        matchingIndices = this.index.get(token) || [];
      }

      matchingIndices.forEach((idx) => {
        scores.set(idx, (scores.get(idx) || 0) + 1);
      });
    });

    // Convert to result objects
    results = Array.from(scores.entries())
      .map(([idx, score]) => ({
        item: this.data[idx],
        score,
        index: idx
      }))
      .sort((a, b) => b.score - a.score);

    // Apply filters
    results = this.applyFilters(results, filters);

    // Apply pagination
    return results.slice(offset, offset + limit);
  }

  /**
   * Advanced search with operators
   */
  advancedSearch(query, options = {}) {
    // Parse operators: +word (required), -word (excluded), "exact phrase"
    const required = new Set();
    const excluded = new Set();
    let searchTerms = [];
    let exactPhrase = '';

    const parts = query.match(/"[^"]+"|[^\s]+/g) || [];

    parts.forEach((part) => {
      if (part.startsWith('"') && part.endsWith('"')) {
        exactPhrase = part.slice(1, -1);
      } else if (part.startsWith('+')) {
        required.add(part.slice(1));
      } else if (part.startsWith('-')) {
        excluded.add(part.slice(1));
      } else {
        searchTerms.push(part);
      }
    });

    let results = this.search(searchTerms.join(' '), options);

    // Filter by required terms
    if (required.size > 0) {
      results = results.filter((result) => {
        return Array.from(required).every((term) =>
          this.itemContains(result.item, term)
        );
      });
    }

    // Filter by excluded terms
    if (excluded.size > 0) {
      results = results.filter((result) => {
        return !Array.from(excluded).some((term) =>
          this.itemContains(result.item, term)
        );
      });
    }

    // Filter by exact phrase
    if (exactPhrase) {
      results = results.filter((result) =>
        this.itemContains(result.item, exactPhrase, true)
      );
    }

    return results;
  }

  /**
   * Get autocomplete suggestions
   */
  getAutocomplete(query, limit = 10) {
    if (!query || query.length < this.minChars) {
      return [];
    }

    const suggestions = new Set();
    const tokens = this.tokenize(query);
    const lastToken = tokens[tokens.length - 1];

    this.index.forEach((indices, token) => {
      if (token.startsWith(lastToken) && suggestions.size < limit) {
        suggestions.add(token);
      } else if (this.fuzzyMatch && this.levenshteinDistance(lastToken, token) <= 1) {
        suggestions.add(token);
      }
    });

    return Array.from(suggestions).slice(0, limit);
  }

  /**
   * Get related search terms
   */
  getRelatedSearches(query) {
    const tokens = this.tokenize(query);
    const related = new Map();

    tokens.forEach((token) => {
      const results = this.search(token, { limit: 10 });
      results.forEach((result) => {
        const item = result.item;
        if (item.tags) {
          item.tags.forEach((tag) => {
            if (tag !== token) {
              related.set(tag, (related.get(tag) || 0) + 1);
            }
          });
        }
      });
    });

    return Array.from(related.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5)
      .map(([term]) => term);
  }

  /**
   * Get search history
   */
  getHistory() {
    return [...this.searchHistory];
  }

  /**
   * Add to search history
   */
  addToHistory(query) {
    const index = this.searchHistory.indexOf(query);
    if (index > -1) {
      this.searchHistory.splice(index, 1);
    }
    this.searchHistory.unshift(query);

    if (this.searchHistory.length > this.maxHistorySize) {
      this.searchHistory.pop();
    }
  }

  /**
   * Clear search history
   */
  clearHistory() {
    this.searchHistory = [];
  }

  /**
   * Tokenize text
   */
  tokenize(text) {
    const normalized = this.caseSensitive ? text : text.toLowerCase();
    return normalized
      .split(/[\s\-_.,!?;:'"()\[\]{}\/\\]+/)
      .filter((token) => token.length > 0);
  }

  /**
   * Get nested object value
   */
  getValue(obj, path) {
    return path.split('.').reduce((current, prop) => current?.[prop], obj);
  }

  /**
   * Check if item contains search term
   */
  itemContains(item, term, exact = false) {
    const str = JSON.stringify(item).toLowerCase();
    return exact ? str.includes(term.toLowerCase()) : str.includes(term.toLowerCase());
  }

  /**
   * Apply filters to results
   */
  applyFilters(results, filters) {
    return results.filter((result) => {
      return Object.entries(filters).every(([key, value]) => {
        const itemValue = this.getValue(result.item, key);
        if (Array.isArray(value)) {
          return value.includes(itemValue);
        }
        return itemValue === value;
      });
    });
  }

  /**
   * Levenshtein distance for fuzzy matching
   */
  levenshteinDistance(str1, str2) {
    const track = Array(str2.length + 1).fill(null).map(() =>
      Array(str1.length + 1).fill(0)
    );

    for (let i = 0; i <= str1.length; i++) {
      track[0][i] = i;
    }
    for (let j = 0; j <= str2.length; j++) {
      track[j][0] = j;
    }

    for (let j = 1; j <= str2.length; j++) {
      for (let i = 1; i <= str1.length; i++) {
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

  /**
   * Get search analytics
   */
  getAnalytics() {
    return {
      totalSearches: this.searchHistory.length,
      uniqueSearches: new Set(this.searchHistory).size,
      indexSize: this.data.length,
      tokenCount: this.index.size,
      topSearches: this.getTopSearches(5)
    };
  }

  /**
   * Get top searches
   */
  getTopSearches(limit = 10) {
    const counts = new Map();
    this.searchHistory.forEach((query) => {
      counts.set(query, (counts.get(query) || 0) + 1);
    });

    return Array.from(counts.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, limit)
      .map(([query, count]) => ({ query, count }));
  }
}

window.SearchEngine = SearchEngine;
