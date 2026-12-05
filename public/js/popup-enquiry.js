/**
 * MedOrbits - Popup Enquiry Form Manager
 * Shows a popup enquiry form after specified time on website
 * Can be cancelled and remembered
 */

class PopupEnquiryForm {
  constructor(options = {}) {
    this.delay = options.delay || 60000; // 1 minute default
    this.rememberId = options.rememberId || 'enquiry_form_shown';
    this.rememberDays = options.rememberDays || 3;
    this.cookieName = `${this.rememberId}_${this.rememberDays}d`;
    this.shown = false;
    this.timeout = null;
    this.formConfig = options.formConfig || this.defaultFormConfig();
  }

  /**
   * Default form configuration
   */
  defaultFormConfig() {
    return {
      title: '📝 Get Free Consultation',
      subtitle: 'Fill out this form to get in touch with our experts',
      fields: [
        {
          name: 'name',
          label: 'Full Name',
          type: 'text',
          placeholder: 'Enter your full name',
          required: true,
          icon: '👤'
        },
        {
          name: 'email',
          label: 'Email Address',
          type: 'email',
          placeholder: 'Enter your email',
          required: true,
          icon: '📧'
        },
        {
          name: 'phone',
          label: 'Phone Number',
          type: 'tel',
          placeholder: '+91 xxxxx xxxxx',
          required: true,
          icon: '📱'
        },
        {
          name: 'course',
          label: 'Interested In',
          type: 'select',
          options: [
            { value: '', text: 'Select a course' },
            { value: 'mbbs', text: 'MBBS' },
            { value: 'bds', text: 'BDS' },
            { value: 'nursing', text: 'Nursing' },
            { value: 'other', text: 'Other' }
          ],
          required: true,
          icon: '🎓'
        },
        {
          name: 'message',
          label: 'Message',
          type: 'textarea',
          placeholder: 'Tell us more about your query...',
          required: false,
          icon: '💬'
        }
      ],
      submitButtonText: 'Get Free Consultation',
      submitButtonColor: 'primary'
    };
  }

  /**
   * Initialize and start timer
   */
  init() {
    if (this.isRemembered()) {
      return;
    }

    this.timeout = setTimeout(() => {
      this.show();
    }, this.delay);

    // Reset timer on user activity
    document.addEventListener('mousemove', () => this.resetTimer());
    document.addEventListener('keypress', () => this.resetTimer());
    document.addEventListener('click', () => this.resetTimer());
  }

  /**
   * Reset timer
   */
  resetTimer() {
    if (!this.shown) {
      clearTimeout(this.timeout);
      this.timeout = setTimeout(() => {
        this.show();
      }, this.delay);
    }
  }

  /**
   * Show popup
   */
  show() {
    if (this.shown) return;

    this.shown = true;
    clearTimeout(this.timeout);

    const overlay = this.createOverlay();
    const modal = this.createModal();

    document.body.appendChild(overlay);
    document.body.appendChild(modal);

    // Animation
    setTimeout(() => {
      overlay.classList.add('show');
      modal.classList.add('show');
    }, 10);

    this.attachEventListeners(modal, overlay);
  }

  /**
   * Create overlay
   */
  createOverlay() {
    const overlay = document.createElement('div');
    overlay.id = 'enquiry-overlay';
    overlay.className = 'enquiry-overlay';
    overlay.style.cssText = `
      position: fixed;
      top: 0;
      left: 0;
      right: 0;
      bottom: 0;
      background-color: rgba(0, 0, 0, 0);
      z-index: 999;
      transition: background-color 0.3s ease;
      cursor: pointer;
    `;
    return overlay;
  }

  /**
   * Create modal
   */
  createModal() {
    const modal = document.createElement('div');
    modal.id = 'enquiry-modal';
    modal.className = 'enquiry-modal';
    modal.style.cssText = `
      position: fixed;
      top: 50%;
      left: 50%;
      transform: translate(-50%, -50%) scale(0.9);
      width: 90%;
      max-width: 500px;
      background: white;
      border-radius: 12px;
      box-shadow: 0 20px 60px rgba(0, 0, 0, 0.3);
      z-index: 1000;
      opacity: 0;
      transition: all 0.3s ease;
      max-height: 90vh;
      overflow-y: auto;
    `;

    modal.innerHTML = this.getModalHTML();
    return modal;
  }

  /**
   * Get modal HTML
   */
  getModalHTML() {
    const { title, subtitle, fields, submitButtonText, submitButtonColor } = this.formConfig;

    let fieldsHTML = '';
    fields.forEach((field) => {
      fieldsHTML += this.getFieldHTML(field);
    });

    return `
      <div style="padding: 2rem;">
        <!-- Close Button -->
        <button class="enquiry-close-btn" style="
          position: absolute;
          top: 1rem;
          right: 1rem;
          background: none;
          border: none;
          font-size: 1.5rem;
          cursor: pointer;
          color: #666;
          width: 2rem;
          height: 2rem;
          display: flex;
          align-items: center;
          justify-content: center;
          border-radius: 50%;
          transition: all 0.2s;
        " onmouseover="this.style.backgroundColor='#f0f0f0'" onmouseout="this.style.backgroundColor='transparent'">
          ✕
        </button>

        <!-- Header -->
        <h2 style="
          margin: 0 0 0.5rem 0;
          font-size: 1.5rem;
          color: #1a1a2e;
          font-weight: 700;
        ">${title}</h2>
        <p style="
          margin: 0 0 1.5rem 0;
          color: #666;
          font-size: 0.95rem;
        ">${subtitle}</p>

        <!-- Form -->
        <form id="enquiry-form" style="margin: 0;">
          ${fieldsHTML}

          <!-- Submit Button -->
          <button type="submit" class="btn btn-${submitButtonColor}" style="
            width: 100%;
            padding: 1rem;
            font-size: 1rem;
            font-weight: 600;
            margin-top: 1.5rem;
            border: none;
            border-radius: 8px;
            cursor: pointer;
            transition: all 0.3s ease;
          ">
            ${submitButtonText}
          </button>

          <!-- Privacy Notice -->
          <p style="
            margin-top: 1rem;
            font-size: 0.75rem;
            color: #999;
            text-align: center;
          ">
            We respect your privacy. We'll never spam you.
          </p>
        </form>
      </div>
    `;
  }

  /**
   * Get field HTML
   */
  getFieldHTML(field) {
    let fieldHTML = '';

    if (field.type === 'select') {
      fieldHTML = `
        <div class="form-group" style="margin-bottom: 1.2rem;">
          <label style="
            display: block;
            margin-bottom: 0.5rem;
            font-weight: 600;
            color: #1a1a2e;
            font-size: 0.95rem;
          ">
            ${field.icon} ${field.label}
          </label>
          <select name="${field.name}" ${field.required ? 'required' : ''} style="
            width: 100%;
            padding: 0.75rem;
            border: 1px solid #ddd;
            border-radius: 8px;
            font-size: 0.95rem;
            font-family: inherit;
            transition: all 0.3s ease;
          " onchange="this.style.borderColor='#0066cc'" onfocus="this.style.borderColor='#0066cc'" onblur="this.style.borderColor='#ddd'">
            ${field.options.map(opt => `<option value="${opt.value}">${opt.text}</option>`).join('')}
          </select>
        </div>
      `;
    } else if (field.type === 'textarea') {
      fieldHTML = `
        <div class="form-group" style="margin-bottom: 1.2rem;">
          <label style="
            display: block;
            margin-bottom: 0.5rem;
            font-weight: 600;
            color: #1a1a2e;
            font-size: 0.95rem;
          ">
            ${field.icon} ${field.label}
          </label>
          <textarea name="${field.name}" placeholder="${field.placeholder}" ${field.required ? 'required' : ''} style="
            width: 100%;
            padding: 0.75rem;
            border: 1px solid #ddd;
            border-radius: 8px;
            font-size: 0.95rem;
            font-family: inherit;
            min-height: 80px;
            resize: vertical;
            transition: all 0.3s ease;
          " onfocus="this.style.borderColor='#0066cc'" onblur="this.style.borderColor='#ddd'"></textarea>
        </div>
      `;
    } else {
      fieldHTML = `
        <div class="form-group" style="margin-bottom: 1.2rem;">
          <label style="
            display: block;
            margin-bottom: 0.5rem;
            font-weight: 600;
            color: #1a1a2e;
            font-size: 0.95rem;
          ">
            ${field.icon} ${field.label}
          </label>
          <input type="${field.type}" name="${field.name}" placeholder="${field.placeholder}" ${field.required ? 'required' : ''} style="
            width: 100%;
            padding: 0.75rem;
            border: 1px solid #ddd;
            border-radius: 8px;
            font-size: 0.95rem;
            font-family: inherit;
            transition: all 0.3s ease;
          " onfocus="this.style.borderColor='#0066cc'" onblur="this.style.borderColor='#ddd'" />
        </div>
      `;
    }

    return fieldHTML;
  }

  /**
   * Attach event listeners
   */
  attachEventListeners(modal, overlay) {
    const closeBtn = modal.querySelector('.enquiry-close-btn');
    const form = modal.querySelector('#enquiry-form');

    // Close button
    closeBtn.addEventListener('click', () => this.close(modal, overlay));

    // Overlay click to close
    overlay.addEventListener('click', () => this.close(modal, overlay));

    // Prevent closing on modal click
    modal.addEventListener('click', (e) => e.stopPropagation());

    // Form submission
    form.addEventListener('submit', (e) => this.handleSubmit(e, modal, overlay));
  }

  /**
   * Handle form submission
   */
  async handleSubmit(e, modal, overlay) {
    e.preventDefault();

    const form = e.target;
    const formData = new FormData(form);
    const data = Object.fromEntries(formData);

    try {
      // Send to server
      const response = await fetch('/api/enquiry', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data)
      });

      if (response.ok) {
        // Show success message
        const form = modal.querySelector('#enquiry-form');
        form.innerHTML = `
          <div style="text-align: center; padding: 2rem 0;">
            <div style="font-size: 3rem; margin-bottom: 1rem;">✓</div>
            <h3 style="color: #51cf66; margin-bottom: 0.5rem;">Thank You!</h3>
            <p style="color: #666;">We'll contact you soon with personalized recommendations.</p>
          </div>
        `;

        setTimeout(() => this.close(modal, overlay), 2000);
        this.rememberDismissal();
      } else {
        alert('Error submitting form. Please try again.');
      }
    } catch (error) {
      console.error('Form submission error:', error);
      alert('Error submitting form. Please check your connection.');
    }
  }

  /**
   * Close popup
   */
  close(modal, overlay) {
    overlay.classList.remove('show');
    modal.classList.remove('show');

    setTimeout(() => {
      modal.remove();
      overlay.remove();
    }, 300);

    this.rememberDismissal();
  }

  /**
   * Remember dismissal
   */
  rememberDismissal() {
    const expiryDate = new Date();
    expiryDate.setDate(expiryDate.getDate() + this.rememberDays);

    document.cookie = `${this.cookieName}=true; expires=${expiryDate.toUTCString()}; path=/`;
  }

  /**
   * Check if already shown/dismissed
   */
  isRemembered() {
    return document.cookie.includes(this.cookieName);
  }

  /**
   * Forget dismissal
   */
  forget() {
    document.cookie = `${this.cookieName}=; expires=Thu, 01 Jan 1970 00:00:00 UTC; path=/;`;
  }
}

window.PopupEnquiryForm = PopupEnquiryForm;
