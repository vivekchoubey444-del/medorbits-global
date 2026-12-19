/**
 * =============================================================================
 * MEDORBITS GLOBAL
 * File: education/study-in-india/assets/js/study-in-india.js
 * Version: 2.0.0
 *
 * Purpose:
 *   Shared JavaScript functionality for the Study in India section.
 *
 * Features:
 *   - Accessible mobile navigation.
 *   - Menu toggle and close interactions.
 *   - Escape-key support.
 *   - Outside-click menu dismissal.
 *   - Automatic current-year display.
 *   - Client-side resource filtering.
 *   - Accessible search result announcements.
 *
 * HTML selectors:
 *   .menu-toggle
 *   .nav-links
 *   [data-year]
 *   [data-filter-search]
 *   [data-search-item]
 *   [data-search-status]
 *
 * Dependencies:
 *   None.
 *
 * Runtime:
 *   Modern browsers with ES2015+ support.
 * =============================================================================
 */

(() => {
  'use strict';

  /* ===========================================================================
   * CONFIGURATION
   * ======================================================================== */

  const CONFIG = Object.freeze({
    MENU_OPEN_CLASS: 'open',
    FILTER_HIDDEN_CLASS: 'hidden',

    MENU_OPEN_LABEL: 'CLOSE ×',
    MENU_CLOSED_LABEL: '☰ MENU',

    SELECTORS: Object.freeze({
      menuToggle: '.menu-toggle',
      navigation: '.nav-links',
      year: '[data-year]',
      search: '[data-filter-search]',
      searchItem: '[data-search-item]',
      searchStatus: '[data-search-status]',
    }),
  });

  /* ===========================================================================
   * DOM UTILITIES
   * ======================================================================== */

  function query(selector, parent = document) {
    return parent.querySelector(selector);
  }

  function queryAll(selector, parent = document) {
    return Array.from(parent.querySelectorAll(selector));
  }

  function normalizeText(value) {
    return String(value ?? '')
      .trim()
      .toLocaleLowerCase();
  }

  /* ===========================================================================
   * MOBILE NAVIGATION
   * ======================================================================== */

  function initializeNavigation() {
    const toggle = query(CONFIG.SELECTORS.menuToggle);
    const navigation = query(CONFIG.SELECTORS.navigation);

    if (!toggle || !navigation) {
      return;
    }

    let isOpen = navigation.classList.contains(
      CONFIG.MENU_OPEN_CLASS,
    );

    /**
     * Synchronize menu state and accessible attributes.
     */
    function updateMenuState(open) {
      isOpen = Boolean(open);

      navigation.classList.toggle(
        CONFIG.MENU_OPEN_CLASS,
        isOpen,
      );

      toggle.setAttribute(
        'aria-expanded',
        String(isOpen),
      );

      toggle.textContent = isOpen
        ? CONFIG.MENU_OPEN_LABEL
        : CONFIG.MENU_CLOSED_LABEL;
    }

    /**
     * Open the mobile navigation.
     */
    function openMenu() {
      updateMenuState(true);
    }

    /**
     * Close the mobile navigation.
     *
     * Focus is restored to the toggle when requested.
     */
    function closeMenu(restoreFocus = false) {
      if (!isOpen) {
        return;
      }

      updateMenuState(false);

      if (restoreFocus) {
        toggle.focus();
      }
    }

    /**
     * Toggle the navigation.
     */
    function toggleMenu() {
      updateMenuState(!isOpen);
    }

    // Synchronize initial accessible state.
    updateMenuState(isOpen);

    // Main menu control.
    toggle.addEventListener('click', toggleMenu);

    // Close navigation after selecting a link.
    queryAll('a', navigation).forEach((link) => {
      link.addEventListener('click', () => {
        closeMenu();
      });
    });

    // Close menu using Escape.
    document.addEventListener('keydown', (event) => {
      if (event.key === 'Escape' && isOpen) {
        closeMenu(true);
      }
    });

    // Close navigation when clicking outside it.
    document.addEventListener('click', (event) => {
      if (!isOpen) {
        return;
      }

      const target = event.target;

      if (!(target instanceof Node)) {
        return;
      }

      const clickedInsideNavigation =
        navigation.contains(target);

      const clickedToggle = toggle.contains(target);

      if (!clickedInsideNavigation && !clickedToggle) {
        closeMenu();
      }
    });

    // Close an expanded mobile menu when moving to desktop width.
    const desktopQuery = window.matchMedia(
      '(min-width: 769px)',
    );

    const handleViewportChange = (event) => {
      if (event.matches && isOpen) {
        closeMenu();
      }
    };

    if (typeof desktopQuery.addEventListener === 'function') {
      desktopQuery.addEventListener(
        'change',
        handleViewportChange,
      );
    } else {
      // Compatibility with older Safari versions.
      desktopQuery.addListener(handleViewportChange);
    }
  }

  /* ===========================================================================
   * AUTOMATIC COPYRIGHT YEAR
   * ======================================================================== */

  function initializeYear() {
    const currentYear = String(new Date().getFullYear());

    queryAll(CONFIG.SELECTORS.year).forEach((element) => {
      element.textContent = currentYear;
    });
  }

  /* ===========================================================================
   * RESOURCE SEARCH AND FILTERING
   * ======================================================================== */

  function initializeFiltering() {
    const search = query(CONFIG.SELECTORS.search);

    if (!search) {
      return;
    }

    const items = queryAll(CONFIG.SELECTORS.searchItem);
    const status = query(CONFIG.SELECTORS.searchStatus);

    if (items.length === 0) {
      if (status) {
        status.textContent = 'No resources are available.';
      }

      return;
    }

    /**
     * Determine whether an item matches the search query.
     */
    function matchesSearch(item, searchTerm) {
      if (!searchTerm) {
        return true;
      }

      const searchableAttribute =
        item.getAttribute('data-search-item') || '';

      const searchableContent = [
        searchableAttribute,
        item.textContent || '',
      ].join(' ');

      return normalizeText(searchableContent)
        .includes(searchTerm);
    }

    /**
     * Update resource visibility and search status.
     */
    function updateResults() {
      const searchTerm = normalizeText(search.value);

      let visibleCount = 0;

      items.forEach((item) => {
        const matched = matchesSearch(item, searchTerm);

        item.classList.toggle(
          CONFIG.FILTER_HIDDEN_CLASS,
          !matched,
        );

        item.setAttribute(
          'aria-hidden',
          String(!matched),
        );

        if (matched) {
          visibleCount += 1;
        }
      });

      updateSearchStatus(visibleCount, searchTerm);
    }

    /**
     * Announce the result count.
     */
    function updateSearchStatus(count, searchTerm) {
      if (!status) {
        return;
      }

      if (count === 0) {
        status.textContent = searchTerm
          ? 'No matching resources found.'
          : 'No resources available.';
        return;
      }

      status.textContent =
        `${count} resource${count === 1 ? '' : 's'} shown.`;
    }

    // Filter while the user types.
    search.addEventListener('input', updateResults);

    // Initial state.
    updateResults();
  }

  /* ===========================================================================
   * INITIALIZATION
   * ======================================================================== */

  function initialize() {
    initializeNavigation();
    initializeYear();
    initializeFiltering();
  }

  // Support deferred scripts and scripts loaded after DOM readiness.
  if (document.readyState === 'loading') {
    document.addEventListener(
      'DOMContentLoaded',
      initialize,
      { once: true },
    );
  } else {
    initialize();
  }
})();
