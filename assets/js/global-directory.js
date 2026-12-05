(function () {
  'use strict';

  async function loadDirectory() {
    const response = await fetch('/data/global-directory.json');
    if (!response.ok) throw new Error('Directory data could not be loaded');
    return response.json();
  }

  function card(item, type) {
    const title = item.name || item.title;
    const detail = type === 'colleges'
      ? `${item.city}, ${item.country} · ${item.area}`
      : type === 'courses'
        ? `${item.level} · ${item.field} · ${item.requirements}`
        : `${item.sector} · ${item.region} · ${item.requirements}`;
    return `<article class="global-card">
      <div class="global-card-mark">${type === 'colleges' ? '🏛️' : type === 'courses' ? '🎓' : '💼'}</div>
      <h2>${title}</h2>
      <p>${detail}</p>
      ${item.courses ? `<div class="tag-list">${item.courses.map((course) => `<span>${course}</span>`).join('')}</div>` : ''}
      <a class="global-source" href="${item.source}" target="_blank" rel="noopener noreferrer">${item.sourceLabel || 'Official source'} ↗</a>
    </article>`;
  }

  function createFilters(container, items, type) {
    const search = container.querySelector('[data-directory-search]');
    const country = container.querySelector('[data-directory-filter]');
    const output = container.querySelector('[data-directory-output]');
    const count = container.querySelector('[data-directory-count]');

    function render() {
      const query = (search?.value || '').trim().toLowerCase();
      const filter = (country?.value || 'all').toLower();
      const filtered = items.filter((item) => {
        const haystack = JSON.stringify(item).toLowerCase();
        return (!query || haystack.includes(query)) &&
          (filter === 'all' || haystack.includes(filter));
      });
      output.innerHTML = filtered.map((item) => card(item, type)).join('') ||
        '<p class="global-empty">No matching records found. Try a different search.</p>';
      if (count) count.textContent = `${filtered.length} record${filtered.length === 1 ? '' : 's'}`;
    }

    search?.addEventListener('input', render);
    country?.addEventListener('change', render);
    render();
  }

  async function init() {
    const root = document.querySelector('[data-global-directory]');
    if (!root) return;
    try {
      const data = await loadDirectory();
      const type = root.dataset.globalDirectory;
      createFilters(root, data[type], type);
      const disclaimer = document.querySelector('[data-directory-disclaimer]');
      if (disclaimer) disclaimer.textContent = data.disclaimer;
      document.querySelector('[data-directory-date]').textContent = `Data reviewed: ${data.updatedAt}`;
    } catch (error) {
      root.querySelector('[data-directory-output]').innerHTML =
        '<p class="global-empty">Directory data is temporarily unavailable.</p>';
      console.error(error);
    }
  }

  document.addEventListener('DOMContentLoaded', init);
})();
