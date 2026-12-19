import { createGlobalStyle } from 'styled-components';

export const theme = {
  colors: {
    forest: {
      900: '#162D25',
      800: '#203C32',
      700: '#2D5143',
      600: '#3E6857',
    },

    champagne: {
      700: '#A98951',
      600: '#C5A46D',
      500: '#D8BC8B',
      300: '#EAD9B8',
    },

    background: {
      primary: '#F3EEE5',
      secondary: '#EAE2D5',
      tertiary: '#E2D8C8',
      muted: '#D8CEBF',
    },

    surface: {
      primary: '#F8F5EF',
      secondary: '#EEE7DC',
      elevated: '#E7DED0',
    },

    text: {
      primary: '#162D25',
      secondary: '#42564B',
      muted: '#718075',
      inverse: '#FFFFFF',
    },

    status: {
      success: '#237A57',
      warning: '#A56B18',
      danger: '#B33B42',
      info: '#376B91',
    },

    border: {
      subtle: '#DDD3C4',
      default: '#CFC3B1',
      strong: '#A99C89',
    },
  },

  typography: {
    fontFamily: {
      sans: '"DM Sans", Arial, sans-serif',
      display: '"Playfair Display", Georgia, serif',
      mono: 'Consolas, monospace',
    },

    fontSize: {
      xs: '0.75rem',
      sm: '0.875rem',
      base: '1rem',
      lg: '1.125rem',
      xl: '1.25rem',
      '2xl': '1.5rem',
      '3xl': '1.875rem',
      '4xl': '2.25rem',
    },

    fontWeight: {
      regular: 400,
      medium: 500,
      semibold: 600,
      bold: 700,
    },
  },

  spacing: {
    0: '0',
    1: '0.25rem',
    2: '0.5rem',
    3: '0.75rem',
    4: '1rem',
    5: '1.25rem',
    6: '1.5rem',
    8: '2rem',
    10: '2.5rem',
    12: '3rem',
    16: '4rem',
  },

  radius: {
    sm: '0.375rem',
    md: '0.625rem',
    lg: '1rem',
    xl: '1.5rem',
    full: '9999px',
  },

  shadows: {
    sm: '0 2px 8px rgba(22, 45, 37, 0.06)',
    md: '0 8px 24px rgba(22, 45, 37, 0.09)',
    lg: '0 16px 40px rgba(22, 45, 37, 0.12)',
  },

  layout: {
    maxWidth: '1440px',
    contentWidth: '1200px',
    headerHeight: '76px',
    sidebarWidth: '260px',
  },

  breakpoints: {
    mobile: '480px',
    tablet: '768px',
    laptop: '1024px',
    desktop: '1280px',
  },
} as const;

export type MedOrbitsTheme = typeof theme;

export const GlobalStyles = createGlobalStyle`
  :root {
    color-scheme: light;

    --color-forest-900: #162D25;
    --color-forest-800: #203C32;
    --color-forest-700: #2D5143;

    --color-champagne-600: #C5A46D;
    --color-champagne-500: #D8BC8B;

    --color-bg-primary: #F3EEE5;
    --color-bg-secondary: #EAE2D5;

    --color-surface: #F8F5EF;
    --color-surface-secondary: #EEE7DC;

    --color-text-primary: #162D25;
    --color-text-secondary: #42564B;
    --color-text-muted: #718075;

    --color-border: #DDD3C4;

    --font-sans: "DM Sans", Arial, sans-serif;
    --font-display: "Playfair Display", Georgia, serif;

    --container-width: 1200px;
    --header-height: 76px;

    --radius-sm: 6px;
    --radius-md: 10px;
    --radius-lg: 16px;
    --radius-xl: 24px;

    --shadow-sm: 0 2px 8px rgba(22, 45, 37, 0.06);
    --shadow-md: 0 8px 24px rgba(22, 45, 37, 0.09);

    font-family: var(--font-sans);
    font-synthesis: none;
    text-rendering: optimizeLegibility;
    -webkit-font-smoothing: antialiased;
    -moz-osx-font-smoothing: grayscale;

    background: var(--color-bg-primary);
    color: var(--color-text-primary);
  }

  *,
  *::before,
  *::after {
    box-sizing: border-box;
  }

  html {
    min-width: 320px;
    min-height: 100%;
    scroll-behavior: smooth;
    scroll-padding-top: calc(var(--header-height) + 16px);
  }

  body {
    min-width: 320px;
    min-height: 100vh;
    margin: 0;
    background: var(--color-bg-primary);
    color: var(--color-text-primary);
    font-family: var(--font-sans);
    font-size: 16px;
    line-height: 1.6;
    overflow-x: hidden;
  }

  body,
  button,
  input,
  select,
  textarea {
    font-family: var(--font-sans);
  }

  button,
  input,
  select,
  textarea {
    font-size: inherit;
  }

  button,
  a {
    -webkit-tap-highlight-color: transparent;
  }

  button {
    cursor: pointer;
  }

  button:disabled {
    cursor: not-allowed;
    opacity: 0.6;
  }

  a {
    color: inherit;
    text-decoration: none;
  }

  img,
  picture,
  video,
  canvas,
  svg {
    display: block;
    max-width: 100%;
  }

  img {
    height: auto;
  }

  h1,
  h2,
  h3,
  h4,
  h5,
  h6 {
    margin-top: 0;
    color: var(--color-forest-900);
    font-family: var(--font-display);
    font-weight: 600;
    line-height: 1.2;
    overflow-wrap: anywhere;
  }

  p {
    margin-top: 0;
    overflow-wrap: anywhere;
  }

  input,
  textarea,
  select {
    max-width: 100%;
  }

  :focus-visible {
    outline: 3px solid var(--color-champagne-600);
    outline-offset: 3px;
  }

  ::selection {
    background: var(--color-champagne-500);
    color: var(--color-forest-900);
  }

  .app {
    display: flex;
    min-height: 100vh;
    flex-direction: column;
    background: var(--color-bg-primary);
  }

  .app-main {
    width: 100%;
    flex: 1;
  }

  .app-button {
    display: inline-flex;
    min-height: 44px;
    align-items: center;
    justify-content: center;
    gap: 8px;
    padding: 11px 20px;
    border: 1px solid var(--color-forest-900);
    border-radius: var(--radius-md);
    background: var(--color-forest-900);
    color: #FFFFFF;
    font-weight: 600;
    text-align: center;
    transition:
      background 180ms ease,
      border-color 180ms ease,
      transform 180ms ease;
  }

  .app-button:hover {
    border-color: var(--color-forest-700);
    background: var(--color-forest-700);
  }

  .app-button:active {
    transform: translateY(1px);
  }

  .app-button--secondary {
    border-color: var(--color-champagne-600);
    background: transparent;
    color: var(--color-forest-900);
  }

  .app-button--secondary:hover {
    background: var(--color-champagne-300);
    color: var(--color-forest-900);
  }

  .skip-link {
    position: fixed;
    z-index: 9999;
    top: 12px;
    left: 12px;
    padding: 10px 16px;
    transform: translateY(-150%);
    border-radius: var(--radius-md);
    background: var(--color-forest-900);
    color: #FFFFFF;
  }

  .skip-link:focus {
    transform: translateY(0);
  }

  .app-loading {
    display: grid;
    min-height: 60vh;
    place-items: center;
    padding: 24px;
    color: var(--color-text-secondary);
    text-align: center;
  }

  .route-error,
  .route-page {
    width: min(100% - 32px, var(--container-width));
    margin-inline: auto;
    padding-block: 64px;
  }

  .route-error {
    min-height: 60vh;
    text-align: center;
  }

  .route-error__code {
    color: var(--color-champagne-700);
    font-size: clamp(3rem, 10vw, 6rem);
    font-weight: 700;
  }

  .route-page__eyebrow {
    color: var(--color-champagne-700);
    font-size: 0.8rem;
    font-weight: 700;
    letter-spacing: 0.15em;
  }

  .app-placeholder {
    width: min(100% - 32px, var(--container-width));
    margin-inline: auto;
    padding-block: clamp(64px, 10vw, 120px);
    text-align: center;
  }

  .app-placeholder__eyebrow {
    color: var(--color-champagne-700);
    font-size: 0.8rem;
    font-weight: 700;
    letter-spacing: 0.16em;
  }

  .app-placeholder h1 {
    max-width: 900px;
    margin-inline: auto;
    font-size: clamp(2rem, 6vw, 4.5rem);
  }

  .app-placeholder__description {
    max-width: 650px;
    margin: 20px auto 28px;
    color: var(--color-text-secondary);
  }

  .app-placeholder__actions {
    display: flex;
    flex-wrap: wrap;
    justify-content: center;
    gap: 12px;
  }

  .app-header {
    position: relative;
    z-index: 100;
    width: 100%;
    min-height: var(--header-height);
    background: var(--color-forest-900);
    color: #FFFFFF;
  }

  .app-header__inner {
    display: flex;
    width: min(100% - 32px, var(--container-width));
    min-height: var(--header-height);
    align-items: center;
    justify-content: space-between;
    gap: 20px;
    margin-inline: auto;
  }

  .app-brand {
    display: flex;
    align-items: baseline;
    gap: 7px;
    color: #FFFFFF;
  }

  .app-brand__name {
    font-family: var(--font-display);
    font-size: 1.4rem;
    font-weight: 700;
  }

  .app-brand__tagline {
    color: var(--color-champagne-500);
    font-size: 0.8rem;
  }

  .app-navigation {
    display: flex;
    align-items: center;
    gap: 22px;
  }

  .app-navigation__link {
    color: #F3EEE5;
    font-size: 0.9rem;
  }

  .app-navigation__link:hover {
    color: var(--color-champagne-500);
  }

  .app-navigation__action {
    padding: 9px 16px;
    border: 1px solid var(--color-champagne-500);
    border-radius: var(--radius-md);
    color: #FFFFFF;
  }

  .app-menu-toggle {
    display: none;
    min-width: 44px;
    min-height: 44px;
    border: 1px solid rgba(255, 255, 255, 0.25);
    border-radius: var(--radius-md);
    background: transparent;
    color: #FFFFFF;
  }

  .app-footer {
    margin-top: auto;
    background: var(--color-forest-900);
    color: #F3EEE5;
  }

  .app-footer__inner {
    display: flex;
    width: min(100% - 32px, var(--container-width));
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 16px;
    margin-inline: auto;
    padding-block: 24px;
  }

  .app-footer__inner p {
    margin: 0;
  }

  .app-footer__inner span {
    display: block;
    color: var(--color-champagne-500);
    font-size: 0.85rem;
  }

  @media (max-width: 768px) {
    :root {
      --header-height: 68px;
    }

    .app-menu-toggle {
      display: inline-flex;
      align-items: center;
      justify-content: center;
    }

    .app-navigation {
      position: absolute;
      top: 100%;
      right: 0;
      left: 0;
      display: none;
      align-items: stretch;
      flex-direction: column;
      gap: 0;
      padding: 12px 16px 20px;
      background: var(--color-forest-900);
    }

    .app-navigation.is-open {
      display: flex;
    }

    .app-navigation__link,
    .app-navigation__action {
      padding: 12px;
    }

    .app-footer__inner {
      align-items: flex-start;
      flex-direction: column;
    }
  }

  @media (max-width: 480px) {
    .app-placeholder__actions {
      align-items: stretch;
      flex-direction: column;
    }

    .app-placeholder__actions .app-button {
      width: 100%;
    }

    .route-error,
    .route-page {
      padding-block: 40px;
    }
  }

  @media (prefers-reduced-motion: reduce) {
    *,
    *::before,
    *::after {
      scroll-behavior: auto !important;
      animation-duration: 0.01ms !important;
      animation-iteration-count: 1 !important;
      transition-duration: 0.01ms !important;
    }
  }
`;

export default GlobalStyles;
