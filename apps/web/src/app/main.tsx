import { StrictMode } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { RouterProvider } from 'react-router-dom';

import { router } from '../router';
import GlobalStyles from '../styles/theme';
import './styles.css';

const ROOT_ELEMENT_ID = 'root';

let reactRoot: Root | null = null;

function bootstrapApplication(): void {
  const rootElement = document.getElementById(ROOT_ELEMENT_ID);

  if (!rootElement) {
    throw new Error(`Application bootstrap failed: #${ROOT_ELEMENT_ID} element was not found.`);
  }

  if (reactRoot) {
    return;
  }

  try {
    reactRoot = createRoot(rootElement);

    reactRoot.render(
      <StrictMode>
        <GlobalStyles />
        <RouterProvider router={router} />
      </StrictMode>
    );
  } catch (error) {
    reactRoot = null;

    console.error('MedOrbits application bootstrap failed:', error);

    throw error;
  }
}

bootstrapApplication();