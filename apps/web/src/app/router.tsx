import {
  createBrowserRouter,
  Navigate,
  type RouteObject,
} from 'react-router-dom';

import App from './app';

type AppRoute = {
  path: string;
  label: string;
  description: string;
};

export const publicRoutes: AppRoute[] = [
  {
    path: '/',
    label: 'Home',
    description: 'MedOrbits Global homepage.',
  },
  {
    path: '/courses',
    label: 'Courses',
    description: 'Explore educational courses and programmes.',
  },
  {
    path: '/colleges',
    label: 'Colleges',
    description: 'Explore colleges and institutions.',
  },
  {
    path: '/universities',
    label: 'Universities',
    description: 'Explore universities and higher education.',
  },
  {
    path: '/admissions',
    label: 'Admissions',
    description: 'Explore admission guidance and processes.',
  },
  {
    path: '/careers',
    label: 'Careers',
    description: 'Explore career guidance and opportunities.',
  },
  {
    path: '/scholarships',
    label: 'Scholarships',
    description: 'Explore scholarship and financial assistance information.',
  },
  {
    path: '/about',
    label: 'About',
    description: 'Learn about MedOrbits Global.',
  },
  {
    path: '/contact',
    label: 'Contact',
    description: 'Contact the MedOrbits team.',
  },
];

function NotFoundPage() {
  return (
    <main className="route-error" aria-labelledby="not-found-title">
      <p className="route-error__code">404</p>

      <h1 id="not-found-title">Page not found</h1>

      <p>
        The page you are looking for does not exist or may have been moved.
      </p>

      <a href="/" className="app-button">
        Return to Home
      </a>
    </main>
  );
}

/**
 * Temporary route configuration.
 *
 * App currently contains the application shell and homepage.
 * Individual page components can replace these route elements
 * as their implementations become available.
 */
const routes: RouteObject[] = [
  {
    path: '/',
    element: <App />,
  },
  {
    path: '*',
    element: <NotFoundPage />,
  },
];

export const router = createBrowserRouter(routes, {
  basename: '/',
});

export default router;
