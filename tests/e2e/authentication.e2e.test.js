/**
 * MedOrbits -- Authentication E2E Tests
 * File: /tests/e2e/authentication.e2e.test.js
 * Release: 1.0.0
 *
 * Purpose:
 *   Validate login, authentication failures, protected routes,
 *   session persistence, and logout behavior.
 *
 * Requirements:
 *   npm install --save-dev @playwright/test
 *
 * Environment:
 *   E2E_BASE_URL
 *   E2E_LOGIN_PATH
 *   E2E_DASHBOARD_PATH
 *   E2E_LOGOUT_PATH
 *   E2E_USER_EMAIL
 *   E2E_USER_PASSWORD
 *   E2E_INVALID_PASSWORD
 *   E2E_EMAIL_SELECTOR
 *   E2E_PASSWORD_SELECTOR
 *   E2E_SUBMIT_SELECTOR
 *   E2E_LOGOUT_SELECTOR
 *   E2E_PROTECTED_PATH
 *   E2E_ALLOW_REMOTE_TEST_TARGET
 */

import { test, expect } from "@playwright/test";

// =============================================================================
// ENVIRONMENT
// =============================================================================

const BASE_URL =
  process.env.E2E_BASE_URL ||
  process.env.PLAYWRIGHT_BASE_URL ||
  "http://127.0.0.1:3000";

const LOGIN_PATH = process.env.E2E_LOGIN_PATH || "/login";

const DASHBOARD_PATH =
  process.env.E2E_DASHBOARD_PATH || "/dashboard";

const LOGOUT_PATH =
  process.env.E2E_LOGOUT_PATH || "";

const PROTECTED_PATH =
  process.env.E2E_PROTECTED_PATH || DASHBOARD_PATH;

const USER_EMAIL = process.env.E2E_USER_EMAIL || "";

const USER_PASSWORD = process.env.E2E_USER_PASSWORD || "";

const INVALID_PASSWORD =
  process.env.E2E_INVALID_PASSWORD || "InvalidPassword!123";

const EMAIL_SELECTOR =
  process.env.E2E_EMAIL_SELECTOR ||
  'input[type="email"], input[name="email"]';

const PASSWORD_SELECTOR =
  process.env.E2E_PASSWORD_SELECTOR ||
  'input[type="password"], input[name="password"]';

const SUBMIT_SELECTOR =
  process.env.E2E_SUBMIT_SELECTOR ||
  'button[type="submit"], input[type="submit"]';

const LOGOUT_SELECTOR =
  process.env.E2E_LOGOUT_SELECTOR ||
  '[data-testid="logout"], button:has-text("Logout"), a:has-text("Logout")';

const ALLOW_REMOTE =
  process.env.E2E_ALLOW_REMOTE_TEST_TARGET === "true";

// =============================================================================
// SAFETY
// =============================================================================

function resolveTarget() {
  let target;

  try {
    target = new URL(BASE_URL);
  } catch {
    throw new Error(
      `Invalid E2E_BASE_URL: ${BASE_URL}`
    );
  }

  const isLocalhost = [
    "localhost",
    "127.0.0.1",
    "::1",
  ].includes(target.hostname);

  if (!isLocalhost && !ALLOW_REMOTE) {
    throw new Error(
      "Refusing to run authentication tests against a remote host. " +
      "Set E2E_ALLOW_REMOTE_TEST_TARGET=true only for an approved test environment."
    );
  }

  if (
    /(^|\.)prod(uction)?(\.|$)/i.test(target.hostname) ||
    /(^|\.)live(\.|$)/i.test(target.hostname)
  ) {
    throw new Error(
      "Authentication E2E tests are blocked against production-like hosts."
    );
  }

  return target;
}

const TARGET = resolveTarget();

function normalizePath(value) {
  return value.startsWith("/") ? value : `/${value}`;
}

function routeUrl(path) {
  return new URL(normalizePath(path), TARGET.origin).toString();
}

function isAuthenticated() {
  return Boolean(USER_EMAIL && USER_PASSWORD);
}

// =============================================================================
// HELPERS
// =============================================================================

async function openLoginPage(page) {
  await page.goto(routeUrl(LOGIN_PATH));

  await expect(
    page.locator(EMAIL_SELECTOR).first()
  ).toBeVisible();

  await expect(
    page.locator(PASSWORD_SELECTOR).first()
  ).toBeVisible();
}

async function submitCredentials(page, email, password) {
  await page.locator(EMAIL_SELECTOR).first().fill(email);

  await page.locator(PASSWORD_SELECTOR).first().fill(password);

  await page.locator(SUBMIT_SELECTOR).first().click();
}

async function loginAsTestUser(page) {
  if (!isAuthenticated()) {
    throw new Error(
      "Set E2E_USER_EMAIL and E2E_USER_PASSWORD to run authenticated tests."
    );
  }

  await openLoginPage(page);

  await submitCredentials(
    page,
    USER_EMAIL,
    USER_PASSWORD
  );

  await expect(page).toHaveURL(
    new RegExp(
      `${normalizePath(DASHBOARD_PATH).replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?:[/?#]|$)`
    ),
    { timeout: 15_000 }
  );
}

function errorMessageLocator(page) {
  return page.locator(
    [
      '[role="alert"]',
      '[aria-live="assertive"]',
      '[data-testid="auth-error"]',
      ".error-message",
      ".alert-danger",
      ".form-error",
    ].join(", ")
  );
}

// =============================================================================
// TEST SUITE
// =============================================================================

test.describe("MedOrbits Authentication", () => {
  test.beforeEach(async ({ page }) => {
    await page.setDefaultTimeout(10_000);
  });

  // ---------------------------------------------------------------------------
  // LOGIN PAGE
  // ---------------------------------------------------------------------------

  test("should load the login page", async ({ page }) => {
    await openLoginPage(page);

    await expect(
      page.locator(SUBMIT_SELECTOR).first()
    ).toBeVisible();
  });

  test("should display password input as masked", async ({ page }) => {
    await openLoginPage(page);

    await expect(
      page.locator(PASSWORD_SELECTOR).first()
    ).toHaveAttribute("type", "password");
  });

  // ---------------------------------------------------------------------------
  // FORM VALIDATION
  // ---------------------------------------------------------------------------

  test("should require an email address", async ({ page }) => {
    await openLoginPage(page);

    await page.locator(PASSWORD_SELECTOR).first().fill(
      "SomePassword123!"
    );

    await page.locator(SUBMIT_SELECTOR).first().click();

    const emailInput = page.locator(EMAIL_SELECTOR).first();

    const isInvalid = await emailInput.evaluate(
      (element) => !element.validity.valid
    );

    expect(isInvalid).toBeTruthy();
  });

  test("should require a password", async ({ page }) => {
    await openLoginPage(page);

    await page.locator(EMAIL_SELECTOR).first().fill(
      "test@example.test"
    );

    await page.locator(SUBMIT_SELECTOR).first().click();

    const passwordInput = page.locator(PASSWORD_SELECTOR).first();

    const isInvalid = await passwordInput.evaluate(
      (element) => !element.validity.valid
    );

    expect(isInvalid).toBeTruthy();
  });

  // ---------------------------------------------------------------------------
  // INVALID AUTHENTICATION
  // ---------------------------------------------------------------------------

  test("should reject invalid credentials", async ({ page }) => {
    test.skip(
      !USER_EMAIL,
      "Set E2E_USER_EMAIL to run invalid credential tests."
    );

    await openLoginPage(page);

    await submitCredentials(
      page,
      USER_EMAIL,
      INVALID_PASSWORD
    );

    await expect(
      errorMessageLocator(page).first()
    ).toBeVisible({ timeout: 10_000 });

    await expect(page).not.toHaveURL(
      routeUrl(DASHBOARD_PATH)
    );
  });

  // ---------------------------------------------------------------------------
  // AUTHENTICATED ACCESS
  // ---------------------------------------------------------------------------

  test("should authenticate a valid test user", async ({ page }) => {
    test.skip(
      !isAuthenticated(),
      "Set E2E_USER_EMAIL and E2E_USER_PASSWORD."
    );

    await loginAsTestUser(page);

    await expect(page).toHaveURL(
      new RegExp(
        normalizePath(DASHBOARD_PATH).replace(/[.*+?^${}()|[\]\\]/g, "\\$&")
      )
    );
  });

  test("should allow an authenticated user to access a protected page", async ({ page }) => {
    test.skip(
      !isAuthenticated(),
      "Set E2E_USER_EMAIL and E2E_USER_PASSWORD."
    );

    await loginAsTestUser(page);

    await page.goto(routeUrl(PROTECTED_PATH));

    await expect(page).not.toHaveURL(
      new RegExp(
        `${normalizePath(LOGIN_PATH).replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?:[/?#]|$)`
      )
    );
  });

  test("should preserve authentication after page reload", async ({ page }) => {
    test.skip(
      !isAuthenticated(),
      "Set E2E_USER_EMAIL and E2E_USER_PASSWORD."
    );

    await loginAsTestUser(page);

    await page.reload();

    await expect(page).not.toHaveURL(
      new RegExp(
        `${normalizePath(LOGIN_PATH).replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?:[/?#]|$)`
      )
    );
  });

  // ---------------------------------------------------------------------------
  // UNAUTHENTICATED ACCESS
  // ---------------------------------------------------------------------------

  test("should redirect unauthenticated users away from protected pages", async ({ page }) => {
    await page.goto(routeUrl(PROTECTED_PATH));

    await expect(page).toHaveURL(
      new RegExp(
        `${normalizePath(LOGIN_PATH).replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?:[/?#]|$)`
      ),
      { timeout: 10_000 }
    );
  });

  // ---------------------------------------------------------------------------
  // LOGOUT
  // ---------------------------------------------------------------------------

  test("should log out an authenticated user", async ({ page }) => {
    test.skip(
      !isAuthenticated(),
      "Set E2E_USER_EMAIL and E2E_USER_PASSWORD."
    );

    await loginAsTestUser(page);

    if (LOGOUT_PATH) {
      await page.goto(routeUrl(LOGOUT_PATH));
    } else {
      await page.locator(LOGOUT_SELECTOR).first().click();
    }

    await expect(page).toHaveURL(
      new RegExp(
        `${normalizePath(LOGIN_PATH).replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?:[/?#]|$)`
      ),
      { timeout: 10_000 }
    );

    await page.goto(routeUrl(PROTECTED_PATH));

    await expect(page).toHaveURL(
      new RegExp(
        `${normalizePath(LOGIN_PATH).replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?:[/?#]|$)`
      ),
      { timeout: 10_000 }
    );
  });
});
