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

  function downloadBlob(blob, filename) {
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function exportText(text) {
    downloadBlob(
      new Blob([text + '\n\nVerify current admission, eligibility, fee and vacancy details with the relevant official authority.\n'], { type: 'text/plain;charset=utf-8' }),
      'medorbits-chat-summary.txt'
    );
  }

  function exportJson(text) {
    downloadBlob(
      new Blob([JSON.stringify({ platform: 'MedOrbits', generatedAt: new Date().toISOString(), summary: text }, null, 2)], { type: 'application/json;charset=utf-8' }),
      'medorbits-chat-summary.json'
    );
  }

  function exportPdf(text) {
    const win = window.open('', '_blank', 'noopener,noreferrer');
    if (!win) {
      alert('Allow pop-ups to export this chat summary as PDF.');
      return;
    }
    const safeText = text.replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);
    win.document.write(`<!doctype html><html><head><title>MedOrbits Chat Summary</title><style>body{font:16px/1.7 Arial;margin:40px;color:#241f27}h1{color:#397553}pre{white-space:pre-wrap;font:16px/1.7 Arial}.notice{margin-top:30px;color:#6d4c76}</style></head><body><h1>MedOrbits Chat Summary</h1><pre>${safeText}</pre><p class="notice">Verify current admission, eligibility, fee and vacancy details with the official authority.</p><script>window.onload=()=>{window.print()}<\/script></body></html>`);
    win.document.close();
  }

  function exportImage(text) {
    const canvas = document.createElement('canvas');
    canvas.width = 1000;
    canvas.height = 1400;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#fffdf8';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = '#35223a';
    ctx.fillRect(0, 0, canvas.width, 130);
    ctx.fillStyle = '#d8efad';
    ctx.font = 'bold 42px Arial';
    ctx.fillText('MedOrbits Chat Summary', 48, 82);
    ctx.fillStyle = '#2d2530';
    ctx.font = '24px Arial';
    const lines = [];
    text.split('\n').forEach((paragraph) => {
      let line = '';
      paragraph.split(' ').forEach((word) => {
        const candidate = line ? line + ' ' + word : word;
        if (ctx.measureText(candidate).width > 900) {
          lines.push(line);
          line = word;
        } else {
          line = candidate;
        }
      });
      lines.push(line);
    });
    let y = 180;
    lines.slice(0, 48).forEach((line) => {
      ctx.fillText(line, 50, y);
      y += 34;
    });
    canvas.toBlob((blob) => {
      if (blob) downloadBlob(blob, 'medorbits-chat-summary.jpg');
    }, 'image/jpeg', 0.92);
  }

  function submitEnquiry(message) {
    const name = window.prompt('Full name');
    if (!name) return;
    const email = window.prompt('Email address');
    if (!email) return;
    const phone = window.prompt('Phone number');
    if (!phone) return;

    fetch('/api/enquiry', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name,
        email,
        phone,
        interest: 'Chatbot assistance',
        course: 'General Enquiry',
        message: message.slice(0, 2000)
      })
    }).then((response) => response.json()).then((payload) => {
      alert(payload.success ? 'Your enquiry was submitted successfully.' : 'The enquiry could not be submitted.');
    }).catch(() => alert('The enquiry could not be submitted.'));
  }

  function createChatWidget() {
    if (document.querySelector('.med-chat-launcher')) return;

    const launcher = document.createElement('button');
    launcher.className = 'med-chat-launcher';
    launcher.type = 'button';
    launcher.setAttribute('aria-label', 'Open MedOrbits assistant');
    launcher.textContent = '💬';

    const panel = document.createElement('section');
    panel.className = 'med-chat-panel';
    panel.setAttribute('role', 'dialog');
    panel.setAttribute('aria-label', 'MedOrbits document assistant');
    panel.innerHTML = `
      <header class="med-chat-header">
        <div><strong>MedOrbits Assistant</strong><small>Education · colleges · careers · documents</small></div>
        <button class="med-chat-close" type="button" aria-label="Close assistant">×</button>
      </header>
      <div class="med-chat-messages" aria-live="polite">
        <div class="med-chat-message assistant">Hello! Ask about colleges, courses, admission requirements, official documents or jobs. I can also prepare TXT, JSON, PDF or JPEG summaries and submit an enquiry.</div>
      </div>
      <div>
        <div class="med-chat-actions">
          <button type="button" data-chat-action="download">TXT</button>
          <button type="button" data-chat-action="json">JSON</button>
          <button type="button" data-chat-action="pdf">PDF</button>
          <button type="button" data-chat-action="jpeg">JPEG</button>
          <button type="button" data-chat-action="enquiry">Submit form</button>
        </div>
        <form class="med-chat-form">
          <label class="med-chat-attachment" title="Attach text file">📎<input type="file" accept=".txt,.json,.csv,.html,.md,text/plain,application/json" /></label>
          <input type="text" name="message" maxlength="12000" placeholder="Ask MedOrbits…" aria-label="Chat message">
          <button type="submit" aria-label="Send message">➤</button>
          <div class="med-chat-file" hidden></div>
        </form>
      </div>
    `;

    document.body.append(launcher, panel);
    const messages = panel.querySelector('.med-chat-messages');
    const form = panel.querySelector('.med-chat-form');
    const input = form.querySelector('input[name="message"]');
    const fileInput = form.querySelector('input[type="file"]');
    const fileStatus = form.querySelector('.med-chat-file');
    let attachmentText = '';
    let latestAnswer = '';
    let context = [];

    launcher.addEventListener('click', () => {
      panel.classList.toggle('open');
      if (panel.classList.contains('open')) input.focus();
    });
    panel.querySelector('.med-chat-close').addEventListener('click', () => panel.classList.remove('open'));

    fileInput.addEventListener('change', async () => {
      const file = fileInput.files[0];
      if (!file) return;
      if (file.size > 1024 * 1024) {
        fileStatus.hidden = false;
        fileStatus.textContent = 'Attachment exceeds 1 MB.';
        fileInput.value = '';
        return;
      }
      attachmentText = await file.text();
      fileStatus.hidden = false;
      fileStatus.textContent = `Attached: ${file.name}`;
    });

    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      const message = input.value.trim();
      if (!message) return;
      input.value = '';

      const user = document.createElement('div');
      user.className = 'med-chat-message user';
      user.textContent = message;
      messages.appendChild(user);

      const assistant = document.createElement('div');
      assistant.className = 'med-chat-message assistant';
      assistant.textContent = 'Working…';
      messages.appendChild(assistant);
      messages.scrollTop = messages.scrollHeight;

      const fullMessage = attachmentText
        ? `${message}\n\nAttached document content:\n${attachmentText.slice(0, 12000)}`
        : message;

      try {
        const response = await fetch('/api/chat', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ message: fullMessage, context })
        });
        const payload = await response.json();
        if (!payload.success) throw new Error(payload.error || 'Chat request failed.');
        latestAnswer = payload.text;
        assistant.textContent = latestAnswer;
        context.push({ role: 'user', content: message }, { role: 'assistant', content: latestAnswer });
        context = context.slice(-8);
      } catch (error) {
        assistant.textContent = 'The assistant is temporarily unavailable. Please use the global college, course or jobs pages.';
      }
      messages.scrollTop = messages.scrollHeight;
    });

    panel.querySelectorAll('[data-chat-action]').forEach((button) => {
      button.addEventListener('click', () => {
        const action = button.dataset.chatAction;
        if (action === 'enquiry') {
          submitEnquiry(latestAnswer || 'I need assistance from the MedOrbits team.');
          return;
        }
        if (!latestAnswer) {
          alert('Ask a question first, then export the answer.');
          return;
        }
        if (action === 'download') exportText(latestAnswer);
        if (action === 'json') exportJson(latestAnswer);
        if (action === 'pdf') exportPdf(latestAnswer);
        if (action === 'jpeg') exportImage(latestAnswer);
      });
    });
  }

  function loadRelatedDownloads() {
    const relevantPath = /^\/(education|career|official-documents)\/|^\/support\/document-upload-help|^\/account\/(documents|my-documents|applications|my-applications)|^\/pages\/(admission|apply|medical-admissions|admissions|study-abroad)/;
    if (!relevantPath.test(location.pathname) || window.MedOrbitsDocs) return;
    const script = document.createElement('script');
    script.src = '/assets/js/md-documents.js';
    script.defer = true;
    document.body.appendChild(script);
  }

  document.addEventListener('DOMContentLoaded', () => {
    makeCardsClickable();
    improveImages();
    improveNavigation();
    createChatWidget();
    loadRelatedDownloads();
  });
})();
