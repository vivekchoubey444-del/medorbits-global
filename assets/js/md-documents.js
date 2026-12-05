(function () {
  'use strict';

  if (window.MedOrbitsDocs) return;

  const INDEX_URL = '/data/document-index.json';
  const LIBRARY_URL = '/pages/document-library.html';
  const PANEL_LIMIT = 6;

  const ICONS = { pdf: '📄', docx: '📝', xlsx: '📊' };
  const STATUS = {
    verified: { label: 'Verified', className: 'reviewed' },
    content_reviewed: { label: 'Content reviewed', className: 'reviewed' },
    not_verified: { label: 'Draft · not verified', className: 'draft' }
  };

  // First matching rule wins. "category/subcategory" narrows to a sub-folder.
  const RULES = [
    {
      test: /^\/(education\/study-abroad|pages\/study-abroad)/,
      title: 'Study abroad downloads',
      categories: ['study-abroad', 'checklists/study-abroad'],
      sources: /External Affairs|Passport/i
    },
    {
      test: /^\/education\/(fees|fee-comparison|scholarship)/,
      title: 'Fee and funding downloads',
      categories: ['fee-guides'],
      sources: /Scholarship/i
    },
    {
      test: /^\/(education\/(admissions|counselling|application|apply|eligibility|forms|enquiry|submit-application)|pages\/(admission|apply|medical-admissions|admissions))/,
      title: 'Admission downloads',
      categories: ['admission-guides', 'checklists/admissions', 'checklists/applications'],
      sources: /Medical Commission|Counselling|NEET|Testing|Grants|DigiLocker/i
    },
    {
      test: /^\/education\/(entrance|enterence)/,
      title: 'Examination downloads',
      categories: ['checklists/examinations'],
      sources: /NEET|Testing|CBSE/i
    },
    {
      test: /^\/official-documents\//,
      title: 'Document checklists',
      categories: ['checklists/admissions', 'checklists/applications'],
      sources: /./
    },
    {
      test: /^\/education\//,
      title: 'Education downloads',
      categories: ['checklists/education', 'admission-guides'],
      sources: /Grants|Academic Bank|DigiLocker/i
    },
    {
      test: /^\/career\//,
      title: 'Career downloads',
      categories: ['career-resources', 'checklists/career'],
      sources: /Career Service/i
    },
    {
      test: /^\/(support\/document-upload-help|account\/(documents|my-documents|applications|my-applications))/,
      title: 'Application document checklists',
      categories: ['checklists/applications'],
      sources: /DigiLocker|Aadhaar/i
    }
  ];

  let indexPromise = null;

  function loadIndex() {
    if (!indexPromise) {
      indexPromise = fetch(INDEX_URL, { credentials: 'same-origin' })
        .then((response) => {
          if (!response.ok) throw new Error('Document index could not be loaded.');
          return response.json();
        })
        .catch((error) => {
          indexPromise = null;
          throw error;
        });
    }
    return indexPromise;
  }

  function escapeHtml(value) {
    return String(value == null ? '' : value).replace(/[&<>"']/g, (character) => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    })[character]);
  }

  function formatSize(bytes) {
    if (!bytes) return '';
    if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  }

  function cardHtml(doc) {
    const status = STATUS[doc.verificationStatus] || STATUS.not_verified;
    const type = String(doc.extension || '').toUpperCase();
    const size = formatSize(doc.sizeBytes);
    const description = doc.subcategory
      ? `${doc.categoryTitle} · ${doc.subcategory.replace(/-/g, ' ')}`
      : doc.description;

    return `<article class="md-docs-card">
      <span class="md-docs-icon" aria-hidden="true">${ICONS[doc.extension] || '📎'}</span>
      <h3>${escapeHtml(doc.title)}</h3>
      <p>${escapeHtml(description)}</p>
      <div class="md-docs-meta">
        <span class="md-docs-badge">${escapeHtml(type)}${size ? ' · ' + escapeHtml(size) : ''}</span>
        <span class="md-docs-badge ${status.className}">${escapeHtml(status.label)}</span>
      </div>
      <a class="md-docs-download" href="${escapeHtml(doc.url)}" download aria-label="Download ${escapeHtml(doc.title)} (${escapeHtml(type)}${size ? ', ' + escapeHtml(size) : ''})">⬇ Download</a>
    </article>`;
  }

  function sourcesHtml(sources) {
    if (!sources.length) return '';
    return `<div class="md-docs-sources">
      <h3>🏛️ Official sources</h3>
      <ul class="md-docs-source-list">${sources.map((source) =>
        `<li><a class="md-docs-source" href="${escapeHtml(source.url)}" target="_blank" rel="noopener noreferrer" title="${escapeHtml(source.purpose)}">${escapeHtml(source.name)} ↗</a></li>`
      ).join('')}</ul>
      <p class="md-docs-note">These links open the official websites. Get original certificates, bulletins and forms directly from them.</p>
    </div>`;
  }

  function matchesCategory(doc, spec) {
    const [category, subcategory] = spec.split('/');
    return doc.category === category && (!subcategory || doc.subcategory === subcategory);
  }

  function pickRoundRobin(groups, limit) {
    const picked = [];
    for (let position = 0; picked.length < limit; position += 1) {
      let added = false;
      for (const group of groups) {
        if (group[position] && picked.length < limit) {
          picked.push(group[position]);
          added = true;
        }
      }
      if (!added) break;
    }
    return picked;
  }

  /* ---------- Related downloads panel ---------- */

  function injectRelatedPanel(data) {
    if (document.querySelector('[data-md-related], [data-document-library]')) return;
    const rule = RULES.find((candidate) => candidate.test.test(location.pathname));
    if (!rule) return;

    const groups = rule.categories.map((spec) =>
      data.documents.filter((doc) => matchesCategory(doc, spec)));
    const docs = pickRoundRobin(groups, PANEL_LIMIT);
    if (!docs.length) return;

    const total = new Set(groups.flat().map((doc) => doc.id)).size;
    const sources = data.officialSources.filter((source) => rule.sources.test(source.name)).slice(0, 8);
    const firstCategory = rule.categories[0].split('/')[0];

    const section = document.createElement('section');
    section.className = 'md-docs';
    section.setAttribute('data-md-related', '');
    section.setAttribute('aria-labelledby', 'md-docs-title');
    section.innerHTML = `
      <h2 id="md-docs-title">📥 ${escapeHtml(rule.title)}</h2>
      <p class="md-docs-lead">Free MedOrbits planning resources for this topic. They are drafts for guidance only.</p>
      <div class="md-docs-grid">${docs.map(cardHtml).join('')}</div>
      <a class="md-docs-all" href="${LIBRARY_URL}?category=${encodeURIComponent(firstCategory)}">Browse all ${total} related documents →</a>
      ${sourcesHtml(sources)}
      <p class="md-docs-note">${escapeHtml(data.disclaimer)}</p>`;

    const footer = document.querySelector('footer');
    if (footer && footer.parentNode) footer.parentNode.insertBefore(section, footer);
    else (document.querySelector('main') || document.body).appendChild(section);
  }

  /* ---------- Full library page ---------- */

  function initLibrary(root, data) {
    const params = new URLSearchParams(location.search);
    const state = {
      query: (params.get('q') || '').slice(0, 100),
      category: params.get('category') || 'all'
    };
    if (state.category !== 'all' && !data.categories.some((category) => category.id === state.category)) {
      state.category = 'all';
    }

    root.classList.add('md-docs');
    root.innerHTML = `
      <h2 id="md-docs-title">Document library</h2>
      <p class="md-docs-lead">${data.total} downloadable MedOrbits resources. ${escapeHtml(data.disclaimer)}</p>
      <div class="md-docs-tools">
        <input class="md-docs-search" type="search" placeholder="Search documents, e.g. MBBS, visa, resume" aria-label="Search documents" value="${escapeHtml(state.query)}">
        <div class="md-docs-chips" role="group" aria-label="Filter by category"></div>
      </div>
      <p class="md-docs-count" aria-live="polite"></p>
      <div class="md-docs-grid"></div>
      ${sourcesHtml(data.officialSources)}`;

    const search = root.querySelector('.md-docs-search');
    const chips = root.querySelector('.md-docs-chips');
    const count = root.querySelector('.md-docs-count');
    const grid = root.querySelector('.md-docs-grid');

    function renderChips() {
      const options = [{ id: 'all', title: 'All', count: data.total }, ...data.categories];
      chips.innerHTML = options.map((option) =>
        `<button type="button" class="md-docs-chip" data-category="${escapeHtml(option.id)}" aria-pressed="${state.category === option.id}">${escapeHtml(option.title)} (${option.count})</button>`
      ).join('');
    }

    function render() {
      const query = state.query.trim().toLowerCase();
      const matches = data.documents.filter((doc) =>
        (state.category === 'all' || doc.category === state.category) &&
        (!query || `${doc.title} ${doc.subcategory} ${doc.keywords.join(' ')}`.toLowerCase().includes(query)));

      count.textContent = `${matches.length} document${matches.length === 1 ? '' : 's'} found`;
      grid.innerHTML = matches.length
        ? matches.map(cardHtml).join('')
        : '<p class="md-docs-empty">No documents match your search. Try a different word or choose All.</p>';
      renderChips();
    }

    search.addEventListener('input', () => {
      state.query = search.value;
      render();
    });
    chips.addEventListener('click', (event) => {
      const button = event.target.closest('[data-category]');
      if (!button) return;
      state.category = button.dataset.category;
      render();
    });

    render();
  }

  function ensureStyles() {
    if (document.querySelector('link[data-md-docs-css]')) return;
    const link = document.createElement('link');
    link.rel = 'stylesheet';
    link.href = '/assets/css/document-library.css';
    link.setAttribute('data-md-docs-css', '');
    document.head.appendChild(link);
  }

  function init() {
    const library = document.querySelector('[data-document-library]');
    const relevant = library || RULES.some((rule) => rule.test.test(location.pathname));
    if (!relevant) return;

    ensureStyles();
    loadIndex()
      .then((data) => {
        if (library) initLibrary(library, data);
        else injectRelatedPanel(data);
      })
      .catch((error) => {
        if (library) {
          library.innerHTML = '<p class="md-docs-empty">The document library is temporarily unavailable. Please try again shortly.</p>';
        }
        console.error(error);
      });
  }

  window.MedOrbitsDocs = { loadIndex, cardHtml };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
