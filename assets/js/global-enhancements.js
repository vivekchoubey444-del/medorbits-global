(function () {
  'strict';

  const imageMap = [
    { keys: ['medical', 'mbbs', 'doctor', 'health', 'hospital', 'nursing'], src: '/assets/images/education/medical-education.jpg' },
    { keys: ['career', 'job', 'recruit', 'work', 'internship'], src: '/assets/images/career/career-guidance.jpg' },
    { keys: ['education', 'course', 'student', 'college', 'university', 'admission'], src: '/assets/images/education/education-global.jpg' },
    { keys: ['abroad', 'international', 'study', 'destination'], src: '/assets/images/study-abroad/international-education.jpg' },
    { keys: ['payment', 'subscription', 'checkout'], src: '/assets/images/admissions/scholarship-guidance.jpg' },
    { keys: ['law', 'legal'], src: '/assets/images/education/law-education.jpg' },
    { keys: ['engineering', 'technology', 'computer'], src: '/assets/images/education/engineering-education.jpg' },
    { keys: ['business', 'management', 'finance'], src: '/assets/images/education/management-education.jpg' },
    { keys: ['nursing'], src: '/assets/images/education/nursing-education.jpg' },
    { keys: ['dental', 'bds'], src: '/assets/images/education/dental-education.jpg' },
    { keys: ['pharmacy', 'pharmaceutical'], src: '/assets/images/education/pharmacy-education.jpg' },
  ];

  function imageForElement(element) {
    const context = (element.textContent + ' ' + element.className + ' ' + location.pathname).toLowerCase();
    for (const rule of imageMap) {
      if (rule.keys.some((key) => context.includes(key))) return rule.src;
    }
    return '/assets/images/education/online-learning.jpg';
  }

  function makeCardsClickable() {
    const selector = '.card, .feature-card, .catalog-card, .resource-card, .pathway, .service-card, .course-card, .job-card, .college-card, .university-card, .destination-card, .article-card, .product-card, .stat-card';
    document.querySelectorAll(selector).forEach((card) => {
      if (card.dataset.enhancedCard === 'true') return;
      card.dataset.enhancedCard = 'true';

      const link = card.querySelector('a[href]');
      if (link) {
        card.setAttribute('role', 'link');
        card.setAttribute('tabindex', '0');
        card.addEventListener('click', (event) => {
          if (event.target.closest('a, button, input, select, textarea, label, summary')) return;
          link.click();
        });
        card.addEventListener('keydown', (event) => {
          if (event.key === 'Enter' || event.key === ' ') {
            event.preventDefault();
            link.click();
          }
        });
      }

      if (!card.querySelector('img')) {
        const image = document.createElement('img');
        image.className = 'smart-card-image';
        image.src = imageForElement(card);
        image.alt = '';
        image.loading = 'lazy';
        image.decoding = 'async';
        card.prepend(image);
      }
    });
  }

  function improveImages() {
    document.querySelectorAll('img').forEach((image) => {
      image.loading = image.loading || 'lazy';
      image.decoding = 'async';
      image.addEventListener('error', function () {
        if (!this.dataset.fallbackApplied) {
          this.dataset.fallbackApplied = 'true';
          this.src = '/assets/images/placeholders/image-placeholder.svg';
        }
      }, { once: true });
    });
  }

  function improveNavigation() {
    document.querySelectorAll('.nav-group').forEach((group) => {
      const trigger = group.querySelector('.nav-trigger');
      if (!trigger) return;
      trigger.addEventListener('click', () => {
        const open = group.classList.toggle('open');
        trigger.setAttribute('aria-expanded', String(open));
      });
    });
  }

  document.addEventListener('DOMContentLoaded', () => {
    makeCardsClickable();
    improveImages();
    improveNavigation();
  });
})();
