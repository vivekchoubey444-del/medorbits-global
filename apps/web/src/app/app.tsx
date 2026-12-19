import { useState } from 'react';

type NavigationItem = {
  label: string;
  href: string;
};

const navigationItems: NavigationItem[] = [
  { label: 'Home', href: '/' },
  { label: 'Courses', href: '/courses/' },
  { label: 'Colleges', href: '/colleges/' },
  { label: 'Admissions', href: '/admissions/' },
  { label: 'Careers', href: '/careers/' },
  { label: 'About', href: '/about/' },
];

function AppHeader() {
  const [menuOpen, setMenuOpen] = useState(false);

  return (
    <header className="app-header">
      <div className="app-header__inner">
        <a
          className="app-brand"
          href="/"
          aria-label="MedOrbits Global home"
        >
          <span className="app-brand__name">MedOrbits</span>
          <span className="app-brand__tagline">Global</span>
        </a>

        <button
          className="app-menu-toggle"
          type="button"
          aria-label={menuOpen ? 'Close navigation' : 'Open navigation'}
          aria-expanded={menuOpen}
          aria-controls="primary-navigation"
          onClick={() => setMenuOpen((previous) => !previous)}
        >
          <span aria-hidden="true">
            {menuOpen ? '✕' : '☰'}
          </span>
        </button>

        <nav
          id="primary-navigation"
          className={`app-navigation${menuOpen ? ' is-open' : ''}`}
          aria-label="Primary navigation"
        >
          {navigationItems.map((item) => (
            <a
              key={item.href}
              href={item.href}
              className="app-navigation__link"
              onClick={() => setMenuOpen(false)}
            >
              {item.label}
            </a>
          ))}

          <a className="app-navigation__action" href="/login/">
            Sign in
          </a>
        </nav>
      </div>
    </header>
  );
}

function AppFooter() {
  return (
    <footer className="app-footer">
      <div className="app-footer__inner">
        <p>
          <strong>MedOrbits Global</strong>
          <span>Study · Work · Grow</span>
        </p>

        <p>
          © {new Date().getFullYear()} MedOrbits Global.
          All rights reserved.
        </p>
      </div>
    </footer>
  );
}

export default function App() {
  return (
    <>
      <a className="skip-link" href="#main-content">
        Skip to main content
      </a>

      <div className="app">
        <AppHeader />

        <main id="main-content" className="app-main" tabIndex={-1}>
          <section className="app-placeholder" aria-labelledby="app-title">
            <p className="app-placeholder__eyebrow">
              MEDORBITS GLOBAL
            </p>

            <h1 id="app-title">
              Education. Admissions. Careers.
            </h1>

            <p className="app-placeholder__description">
              Explore educational opportunities, admission guidance,
              student services and career pathways through MedOrbits.
            </p>

            <div className="app-placeholder__actions">
              <a href="/courses/" className="app-button">
                Explore Courses
              </a>

              <a href="/contact/" className="app-button app-button--secondary">
                Contact Us
              </a>
            </div>
          </section>
        </main>

        <AppFooter />
      </div>
    </>
  );
}
