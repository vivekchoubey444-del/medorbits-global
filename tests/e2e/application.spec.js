'use strict';

/**
 * =============================================================================
 * MEDORBITS GLOBAL
 * File: tests/e2e/application.spec.js
 * Version: 1.0.0
 *
 * Purpose:
 *   End-to-end tests for the application management workflow.
 *
 * Framework:
 *   Playwright
 *
 * Run:
 *   npx playwright test tests/e2e/application.spec.js
 *
 * =============================================================================
 */

const { test, expect } = require('@playwright/test');

const BASE_URL = (
  process.env.E2E_BASE_URL || 'http://127.0.0.1:3000'
).replace(/\/+$/, '');

const APPLICATION_PATH =
  process.env.E2E_APPLICATION_PATH || '/application';

const APPLICATION_URL = `${BASE_URL}${APPLICATION_PATH}`;

const TEST_TIMEOUT = Number(
  process.env.E2E_TEST_TIMEOUT || 30000
);

const TEST_APPLICATION = {
  fullName: 'MedOrbits E2E Test User',
  email: `e2e-${Date.now()}@example.com`,
  phone: '9876543210',
  course: 'MBBS',
  message: 'E2E application submission test.',
};

test.describe('MedOrbits Application Workflow', () => {
  test.setTimeout(TEST_TIMEOUT);

  test.beforeEach(async ({ page }) => {
    await page.goto(APPLICATION_URL, {
      waitUntil: 'domcontentloaded',
    });
  });

  test('application page loads successfully', async ({ page }) => {
    await expect(page).toHaveURL(
      new RegExp(`${escapeRegex(APPLICATION_PATH)}(?:[/?#].*)?$`)
    );

    await expect(page.locator('body')).toBeVisible();

    await expect(
      page.getByRole('heading', {
        name: /application|admission|apply/i,
      }).first()
    ).toBeVisible();
  });

  test('application form is available', async ({ page }) => {
    const form = page.locator('form').first();

    await expect(form).toBeVisible();

    await expect(
      form.locator('input, select, textarea').first()
    ).toBeVisible();
  });

  test('required fields are validated', async ({ page }) => {
    const form = page.locator('form').first();

    const submitButton = form.locator(
      'button[type="submit"], input[type="submit"]'
    ).first();

    await expect(submitButton).toBeVisible();

    await submitButton.click();

    const invalidField = form.locator(':invalid').first();

    await expect(invalidField).toBeVisible();
  });

  test('email field rejects invalid email addresses', async ({ page }) => {
    const emailField = page.locator(
      'input[type="email"]'
    ).first();

    await expect(emailField).toBeVisible();

    await emailField.fill('invalid-email');

    const validity = await emailField.evaluate(
      (element) => element.validity.valid
    );

    expect(validity).toBe(false);
  });

  test('phone field accepts valid phone input', async ({ page }) => {
    const phoneField = page.locator(
      'input[type="tel"], input[name*="phone" i]'
    ).first();

    await expect(phoneField).toBeVisible();

    await phoneField.fill(TEST_APPLICATION.phone);

    await expect(phoneField).toHaveValue(
      TEST_APPLICATION.phone
    );
  });

  test('application fields accept valid information', async ({ page }) => {
    await fillApplicationForm(page, TEST_APPLICATION);

    const form = page.locator('form').first();

    const invalidFields = await form.locator(':invalid').count();

    expect(invalidFields).toBe(0);
  });

  test('application submission handles the server response', async ({
    page,
  }) => {
    await fillApplicationForm(page, TEST_APPLICATION);

    const form = page.locator('form').first();

    const submitButton = form.locator(
      'button[type="submit"], input[type="submit"]'
    ).first();

    await expect(submitButton).toBeEnabled();

    const responsePromise = page.waitForResponse(
      (response) => {
        const request = response.request();

        return (
          ['POST'].includes(request.method()) &&
          response.url().includes('/api/')
        );
      },
      { timeout: 15000 }
    ).catch(() => null);

    await submitButton.click();

    const response = await responsePromise;

    if (response) {
      expect([200, 201, 202, 400, 409, 422]).toContain(
        response.status()
      );
    }

    await expect(
      page.getByText(
        /application submitted|successfully submitted|thank you|application received/i
      ).first()
    ).toBeVisible({ timeout: 15000 }).catch(async () => {
      const errorMessage = page.getByText(
        /something went wrong|submission failed|unable to submit/i
      ).first();

      await expect(errorMessage).toBeVisible({
        timeout: 3000,
      });
    });
  });

  test('submission does not silently accept an invalid form', async ({
    page,
  }) => {
    const form = page.locator('form').first();

    const submitButton = form.locator(
      'button[type="submit"], input[type="submit"]'
    ).first();

    await submitButton.click();

    await expect(
      form.locator(':invalid').first()
    ).toBeVisible();
  });

  test('form fields have accessible labels', async ({ page }) => {
    const fields = page.locator(
      'form input:not([type="hidden"]), form select, form textarea'
    );

    const count = await fields.count();

    expect(count).toBeGreaterThan(0);

    for (let index = 0; index < count; index += 1) {
      const field = fields.nth(index);

      const accessibleName = await field.evaluate((element) => {
        const id = element.id;

        const associatedLabel = id
          ? document.querySelector(`label[for="${CSS.escape(id)}"]`)
          : null;

        const wrappingLabel = element.closest('label');

        return Boolean(
          associatedLabel ||
          wrappingLabel ||
          element.getAttribute('aria-label') ||
          element.getAttribute('aria-labelledby')
        );
      });

      expect(
        accessibleName,
        `Form field at index ${index} has no accessible label`
      ).toBe(true);
    }
  });

  test('page does not expose uncaught JavaScript errors', async ({
    page,
  }) => {
    const errors = [];

    page.on('pageerror', (error) => {
      errors.push(error.message);
    });

    await page.reload({
      waitUntil: 'domcontentloaded',
    });

    await page.waitForLoadState('load');

    expect(errors).toEqual([]);
  });

  test('application page has no broken internal navigation links', async ({
    page,
  }) => {
    const links = page.locator('a[href]');

    const count = await links.count();

    for (let index = 0; index < count; index += 1) {
      const href = await links.nth(index).getAttribute('href');

      if (
        !href ||
        href.startsWith('#') ||
        href.startsWith('mailto:') ||
        href.startsWith('tel:') ||
        href.startsWith('javascript:')
      ) {
        continue;
      }

      const target = new URL(href, page.url());

      if (target.origin !== new URL(page.url()).origin) {
        continue;
      }

      const response = await page.request.get(target.toString());

      expect(
        response.status(),
        `Broken internal link: ${href}`
      ).toBeLessThan(400);
    }
  });
});

/**
 * Fill application fields using common form naming conventions.
 *
 * Adapt selectors if the actual application form uses different names.
 */
async function fillApplicationForm(page, application) {
  await fillFirstAvailable(page, [
    'input[name="fullName"]',
    'input[name="full_name"]',
    'input[name="name"]',
    'input[autocomplete="name"]',
  ], application.fullName);

  await fillFirstAvailable(page, [
    'input[type="email"]',
    'input[name="email"]',
  ], application.email);

  await fillFirstAvailable(page, [
    'input[type="tel"]',
    'input[name="phone"]',
    'input[name="mobile"]',
  ], application.phone);

  await selectFirstAvailable(page, [
    'select[name="course"]',
    'select[name="program"]',
    'select[name="course_id"]',
  ], application.course);

  const messageField = page.locator(
    'textarea[name="message"], textarea[name="remarks"]'
  ).first();

  if (await messageField.count()) {
    await messageField.fill(application.message);
  }
}

async function fillFirstAvailable(page, selectors, value) {
  for (const selector of selectors) {
    const field = page.locator(selector).first();

    if (await field.count()) {
      await field.fill(value);
      return;
    }
  }

  throw new Error(
    `Required application field not found: ${selectors.join(', ')}`
  );
}

async function selectFirstAvailable(page, selectors, value) {
  for (const selector of selectors) {
    const field = page.locator(selector).first();

    if (!(await field.count())) {
      continue;
    }

    const options = await field.locator('option').allTextContents();

    const matchingOption = options.find(
      (option) => option.trim().toLowerCase() === value.toLowerCase()
    );

    if (matchingOption) {
      await field.selectOption({
        label: matchingOption.trim(),
      });
      return;
    }

    const optionValues = await field.locator('option').evaluateAll(
      (elements) => elements.map((element) => element.value)
    );

    const matchingValue = optionValues.find(
      (option) => option.toLowerCase() === value.toLowerCase()
    );

    if (matchingValue) {
      await field.selectOption(matchingValue);
      return;
    }

    throw new Error(
      `Course option "${value}" was not found in ${selector}`
    );
  }

  // A custom course selector may be implemented using buttons or comboboxes.
  throw new Error(
    `Course selector not found: ${selectors.join(', ')}`
  );
}

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}
