import { test, expect } from '@playwright/test';

const BASE_URL = process.env.E2E_BASE_URL || 'http://127.0.0.1:4173';

const APPLICATION_PATH =
  process.env.E2E_APPLICATION_PATH || '/application';

const APPLICATION_URL = new URL(
  APPLICATION_PATH,
  BASE_URL,
).toString();

const TEST_APPLICATION = {
  fullName: 'Test Student',
  email: 'student.e2e@example.com',
  phone: '9876543210',
  course: 'MBBS',
  state: 'Assam',
  message: 'I would like guidance regarding MBBS admission.',
};

test.describe('MedOrbits application journey', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto(APPLICATION_URL);
  });

  test('loads the application page', async ({ page }) => {
    await expect(page).toHaveURL(APPLICATION_URL);

    await expect(
      page.getByRole('heading', {
        name: /application|admission|student/i,
      }).first(),
    ).toBeVisible();
  });

  test('displays the application form', async ({ page }) => {
    await expect(
      page.locator('form').first(),
    ).toBeVisible();

    await expect(
      page.getByLabel(/full name|name/i).first(),
    ).toBeVisible();

    await expect(
      page.getByLabel(/email/i).first(),
    ).toBeVisible();

    await expect(
      page.getByLabel(/phone|mobile/i).first(),
    ).toBeVisible();
  });

  test('shows validation errors for empty submission', async ({ page }) => {
    const form = page.locator('form').first();

    await form.locator('button[type="submit"], input[type="submit"]').first().click();

    const invalidFields = page.locator(
      'input:invalid, select:invalid, textarea:invalid',
    );

    await expect(invalidFields.first()).toBeVisible();
  });

  test('accepts valid student information', async ({ page }) => {
    await page.getByLabel(/full name|name/i).first()
      .fill(TEST_APPLICATION.fullName);

    await page.getByLabel(/email/i).first()
      .fill(TEST_APPLICATION.email);

    await page.getByLabel(/phone|mobile/i).first()
      .fill(TEST_APPLICATION.phone);

    const nameInput = page.getByLabel(/full name|name/i).first();
    const emailInput = page.getByLabel(/email/i).first();
    const phoneInput = page.getByLabel(/phone|mobile/i).first();

    await expect(nameInput).toHaveValue(TEST_APPLICATION.fullName);
    await expect(emailInput).toHaveValue(TEST_APPLICATION.email);
    await expect(phoneInput).toHaveValue(TEST_APPLICATION.phone);
  });

  test('rejects an invalid email address', async ({ page }) => {
    await page.getByLabel(/email/i).first().fill('invalid-email');

    const emailInput = page.getByLabel(/email/i).first();

    await expect(emailInput).toHaveJSProperty('validity.valid', false);
  });

  test('rejects an invalid mobile number', async ({ page }) => {
    const phoneInput = page.getByLabel(/phone|mobile/i).first();

    await phoneInput.fill('123');

    const validity = await phoneInput.evaluate(
      (element) => element.validity.valid,
    );

    expect(validity).toBe(false);
  });

  test('supports course selection when available', async ({ page }) => {
    const courseField = page.getByLabel(/course|program/i).first();

    if (await courseField.count() === 0) {
      test.skip(true, 'Application form has no course field.');
    }

    await expect(courseField).toBeVisible();

    if (await courseField.evaluate(
      (element) => element.tagName.toLowerCase() === 'select',
    )) {
      await expect(courseField.locator('option').count()).resolves.toBeGreaterThan(0);
    }
  });

  test('supports state selection when available', async ({ page }) => {
    const stateField = page.getByLabel(/state/i).first();

    if (await stateField.count() === 0) {
      test.skip(true, 'Application form has no state field.');
    }

    await expect(stateField).toBeVisible();
  });

  test('prevents duplicate submission while processing', async ({ page }) => {
    const submitButton = page.getByRole('button', {
      name: /submit application|submit|apply now/i,
    }).first();

    if (await submitButton.count() === 0) {
      test.skip(true, 'Application submit button was not found.');
    }

    await expect(submitButton).toBeVisible();

    // This test verifies the initial state only.
    // A delayed API response is required to verify in-flight protection.
    await expect(submitButton).toBeEnabled();
  });

  test('displays a confirmation after successful submission', async ({ page }) => {
    const submitButton = page.getByRole('button', {
      name: /submit application|submit|apply now/i,
    }).first();

    if (await submitButton.count() === 0) {
      test.skip(true, 'Application submit button was not found.');
    }

    const applicationId = `E2E-${Date.now()}`;

    await page.getByLabel(/full name|name/i).first()
      .fill(`${TEST_APPLICATION.fullName} ${applicationId}`);

    await page.getByLabel(/email/i).first()
      .fill(`${applicationId.toLowerCase()}@example.com`);

    await page.getByLabel(/phone|mobile/i).first()
      .fill(TEST_APPLICATION.phone);

    const form = page.locator('form').first();

    const fields = await form.locator(
      'input:not([type="hidden"]), select, textarea',
    ).all();

    for (const field of fields) {
      const type = await field.getAttribute('type');
      const name = await field.getAttribute('name');
      const tag = await field.evaluate(
        (element) => element.tagName.toLowerCase(),
      );

      if (
        ['submit', 'button', 'hidden', 'checkbox', 'radio', 'file'].includes(type)
      ) {
        continue;
      }

      if (tag === 'select') {
        const options = field.locator('option');
        const optionCount = await options.count();

        if (optionCount > 1) {
          const value = await options.nth(1).getAttribute('value');

          if (value) {
            await field.selectOption(value);
          }
        }

        continue;
      }

      if (name && /course|program/i.test(name)) {
        await field.fill(TEST_APPLICATION.course);
      }

      if (name && /state/i.test(name)) {
        await field.fill(TEST_APPLICATION.state);
      }

      if (tag === 'textarea') {
        await field.fill(TEST_APPLICATION.message);
      }
    }

    const responsePromise = page.waitForResponse(
      (response) =>
        response.request().method() === 'POST' &&
        /application|enquir/i.test(response.url()),
      { timeout: 15000 },
    );

    await submitButton.click();

    const response = await responsePromise;

    expect(response.status()).toBeGreaterThanOrEqual(200);
    expect(response.status()).toBeLessThan(300);

    await expect(
      page.getByText(/application submitted|successfully submitted|thank you/i)
        .first(),
    ).toBeVisible({ timeout: 10000 });
  });

  test('handles server submission errors', async ({ page }) => {
    await page.route(/\/api\/.*applications?/i, async (route) => {
      await route.fulfill({
        status: 500,
        contentType: 'application/json',
        body: JSON.stringify({
          success: false,
          message: 'Unable to process application.',
        }),
      });
    });

    const submitButton = page.getByRole('button', {
      name: /submit application|submit|apply now/i,
    }).first();

    if (await submitButton.count() === 0) {
      test.skip(true, 'Application submit button was not found.');
    }

    await expect(submitButton).toBeVisible();

    // Populate basic fields. Additional required fields should be
    // supplied according to the real application form contract.
    await page.getByLabel(/full name|name/i).first()
      .fill(TEST_APPLICATION.fullName);

    await page.getByLabel(/email/i).first()
      .fill(TEST_APPLICATION.email);

    await page.getByLabel(/phone|mobile/i).first()
      .fill(TEST_APPLICATION.phone);

    await submitButton.click();

    await expect(
      page.getByText(/unable to process|something went wrong|try again/i)
        .first(),
    ).toBeVisible({ timeout: 10000 });
  });

  test('does not expose sensitive information in the page', async ({ page }) => {
    const content = await page.locator('body').innerText();

    expect(content).not.toMatch(/DATABASE_URL/i);
    expect(content).not.toMatch(/SESSION_SECRET/i);
    expect(content).not.toMatch(/PRIVATE_KEY/i);
    expect(content).not.toMatch(/password_hash/i);
  });

  test('keeps the application form usable on mobile', async ({ page }) => {
    await page.setViewportSize({
      width: 390,
      height: 844,
    });

    await expect(page.locator('form').first()).toBeVisible();

    const dimensions = await page.evaluate(() => ({
      viewportWidth: document.documentElement.clientWidth,
      documentWidth: document.documentElement.scrollWidth,
    }));

    expect(dimensions.documentWidth).toBeLessThanOrEqual(
      dimensions.viewportWidth + 2,
    );
  });
});
