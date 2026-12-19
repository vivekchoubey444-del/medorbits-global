/**
 * =============================================================================
 * MEDORBITS GLOBAL
 * File: /function/__tests__/validation.test.ts
 * Version: 1.0.0
 *
 * Purpose:
 *   Unit tests for reusable application validation utilities.
 *
 * Test framework:
 *   Vitest
 *
 * Modules:
 *   - validation/common.ts
 *   - validation/email.ts
 *   - validation/phone.ts
 *   - validation/documents.ts
 *
 * Scope:
 *   - General input validation.
 *   - Email and phone validation.
 *   - Password validation.
 *   - Academic data validation.
 *   - URL validation.
 *   - Document and file validation.
 *
 * IMPORTANT:
 *   These tests define expected contracts.
 *   They do not replace backend validation or authorization.
 * =============================================================================
 */

import {
  describe,
  it,
  expect,
} from 'vitest';

/* -------------------------------------------------------------------------- */
/* COMMON VALIDATION                                                          */
/* -------------------------------------------------------------------------- */

import {
  isRequired,
  isValidName,
  isValidNumber,
  isValidInteger,
  isWithinRange,
  isValidDateValue,
  isValidPercentage,
  isValidPassword,
} from '../validation/common';

/* -------------------------------------------------------------------------- */
/* EMAIL VALIDATION                                                           */
/* -------------------------------------------------------------------------- */

import {
  isValidEmail,
  normalizeEmail,
} from '../validation/email';

/* -------------------------------------------------------------------------- */
/* PHONE VALIDATION                                                           */
/* -------------------------------------------------------------------------- */

import {
  isValidPhone,
  normalizePhone,
  isValidIndianMobile,
} from '../validation/phone';

/* -------------------------------------------------------------------------- */
/* DOCUMENT VALIDATION                                                       */
/* -------------------------------------------------------------------------- */

import {
  isAllowedFileType,
  isAllowedFileSize,
  isValidDocument,
  isValidFileName,
} from '../validation/documents';

/* =============================================================================
 * REQUIRED FIELD VALIDATION
 * =============================================================================
 */

describe('Required field validation', () => {
  it('should accept a non-empty string', () => {
    expect(isRequired('MedOrbits')).toBe(true);
  });

  it('should reject an empty string', () => {
    expect(isRequired('')).toBe(false);
  });

  it('should reject whitespace-only strings', () => {
    expect(isRequired('   ')).toBe(false);
  });

  it('should reject null', () => {
    expect(isRequired(null)).toBe(false);
  });

  it('should reject undefined', () => {
    expect(isRequired(undefined)).toBe(false);
  });

  it('should accept numeric zero', () => {
    expect(isRequired(0)).toBe(true);
  });

  it('should accept boolean false', () => {
    expect(isRequired(false)).toBe(true);
  });

  it('should reject empty arrays', () => {
    expect(isRequired([])).toBe(false);
  });

  it('should accept non-empty arrays', () => {
    expect(isRequired(['NEET'])).toBe(true);
  });
});

/* =============================================================================
 * NAME VALIDATION
 * =============================================================================
 */

describe('Name validation', () => {
  it('should accept a valid personal name', () => {
    expect(isValidName('Vivek Choubey')).toBe(true);
  });

  it('should accept a single name', () => {
    expect(isValidName('Vivek')).toBe(true);
  });

  it('should accept names containing Unicode letters', () => {
    expect(isValidName('राहुल कुमार')).toBe(true);
  });

  it('should accept names containing apostrophes', () => {
    expect(isValidName("O'Connor")).toBe(true);
  });

  it('should reject numeric-only names', () => {
    expect(isValidName('123456')).toBe(false);
  });

  it('should reject empty names', () => {
    expect(isValidName('')).toBe(false);
  });

  it('should reject whitespace-only names', () => {
    expect(isValidName('   ')).toBe(false);
  });

  it('should reject names exceeding the configured limit', () => {
    expect(isValidName('A'.repeat(300))).toBe(false);
  });
});

/* =============================================================================
 * NUMBER VALIDATION
 * =============================================================================
 */

describe('Number validation', () => {
  it('should accept positive numbers', () => {
    expect(isValidNumber(100)).toBe(true);
  });

  it('should accept zero', () => {
    expect(isValidNumber(0)).toBe(true);
  });

  it('should accept negative numbers when unrestricted', () => {
    expect(isValidNumber(-10)).toBe(true);
  });

  it('should reject NaN', () => {
    expect(isValidNumber(Number.NaN)).toBe(false);
  });

  it('should reject infinity', () => {
    expect(isValidNumber(Number.POSITIVE_INFINITY)).toBe(false);
  });

  it('should reject numeric strings unless explicitly supported', () => {
    expect(isValidNumber('100')).toBe(false);
  });

  it('should accept integers', () => {
    expect(isValidInteger(25)).toBe(true);
  });

  it('should reject decimal values as integers', () => {
    expect(isValidInteger(25.5)).toBe(false);
  });

  it('should reject non-numeric values as integers', () => {
    expect(isValidInteger('25')).toBe(false);
  });
});

/* =============================================================================
 * RANGE VALIDATION
 * =============================================================================
 */

describe('Range validation', () => {
  it('should accept values within range', () => {
    expect(isWithinRange(50, 0, 100)).toBe(true);
  });

  it('should accept minimum boundary', () => {
    expect(isWithinRange(0, 0, 100)).toBe(true);
  });

  it('should accept maximum boundary', () => {
    expect(isWithinRange(100, 0, 100)).toBe(true);
  });

  it('should reject values below minimum', () => {
    expect(isWithinRange(-1, 0, 100)).toBe(false);
  });

  it('should reject values above maximum', () => {
    expect(isWithinRange(101, 0, 100)).toBe(false);
  });

  it('should reject invalid range boundaries', () => {
    expect(isWithinRange(50, 100, 0)).toBe(false);
  });
});

/* =============================================================================
 * PERCENTAGE VALIDATION
 * =============================================================================
 */

describe('Percentage validation', () => {
  it('should accept zero percent', () => {
    expect(isValidPercentage(0)).toBe(true);
  });

  it('should accept 100 percent', () => {
    expect(isValidPercentage(100)).toBe(true);
  });

  it('should accept values between zero and 100', () => {
    expect(isValidPercentage(75.5)).toBe(true);
  });

  it('should reject negative percentages', () => {
    expect(isValidPercentage(-1)).toBe(false);
  });

  it('should reject percentages above 100', () => {
    expect(isValidPercentage(101)).toBe(false);
  });

  it('should reject NaN', () => {
    expect(isValidPercentage(Number.NaN)).toBe(false);
  });
});

/* =============================================================================
 * PASSWORD VALIDATION
 * =============================================================================
 */

describe('Password validation', () => {
  it('should accept a password meeting configured requirements', () => {
    expect(isValidPassword('SecurePass123!')).toBe(true);
  });

  it('should reject passwords shorter than the minimum length', () => {
    expect(isValidPassword('Ab1!')).toBe(false);
  });

  it('should reject empty passwords', () => {
    expect(isValidPassword('')).toBe(false);
  });

  it('should reject passwords containing only spaces', () => {
    expect(isValidPassword('        ')).toBe(false);
  });

  it('should reject passwords exceeding the maximum length', () => {
    expect(isValidPassword('A1!'.repeat(100))).toBe(false);
  });
});

/* =============================================================================
 * EMAIL VALIDATION
 * =============================================================================
 */

describe('Email validation', () => {
  it('should accept a valid email', () => {
    expect(isValidEmail('student@example.com')).toBe(true);
  });

  it('should accept an email with a subdomain', () => {
    expect(isValidEmail('student@mail.example.com')).toBe(true);
  });

  it('should reject an email without an at sign', () => {
    expect(isValidEmail('student.example.com')).toBe(false);
  });

  it('should reject an email without a domain', () => {
    expect(isValidEmail('student@')).toBe(false);
  });

  it('should reject an email without a local part', () => {
    expect(isValidEmail('@example.com')).toBe(false);
  });

  it('should reject whitespace in email addresses', () => {
    expect(isValidEmail('student @example.com')).toBe(false);
  });

  it('should reject empty email values', () => {
    expect(isValidEmail('')).toBe(false);
  });

  it('should normalize email case and surrounding spaces', () => {
    expect(normalizeEmail('  STUDENT@EXAMPLE.COM  '))
      .toBe('student@example.com');
  });

  it('should reject excessively long email addresses', () => {
    expect(isValidEmail(`${'a'.repeat(250)}@example.com`))
      .toBe(false);
  });
});

/* =============================================================================
 * PHONE VALIDATION
 * =============================================================================
 */

describe('Phone validation', () => {
  it('should accept a valid Indian mobile number', () => {
    expect(isValidIndianMobile('9876543210')).toBe(true);
  });

  it('should reject a number with insufficient digits', () => {
    expect(isValidIndianMobile('987654321')).toBe(false);
  });

  it('should reject a number with excessive digits', () => {
    expect(isValidIndianMobile('98765432101')).toBe(false);
  });

  it('should reject alphabetic phone numbers', () => {
    expect(isValidIndianMobile('abcdefghij')).toBe(false);
  });

  it('should normalize international phone numbers', () => {
    expect(normalizePhone('+91 98765 43210'))
      .toBe('+919876543210');
  });

  it('should reject empty phone values', () => {
    expect(isValidPhone('')).toBe(false);
  });

  it('should accept valid international phone formats', () => {
    expect(isValidPhone('+919876543210')).toBe(true);
  });
});

/* =============================================================================
 * DATE VALIDATION
 * =============================================================================
 */

describe('Date validation', () => {
  it('should accept a valid Date object', () => {
    expect(isValidDateValue(new Date('2026-12-19'))).toBe(true);
  });

  it('should accept a valid ISO date string', () => {
    expect(isValidDateValue('2026-12-19')).toBe(true);
  });

  it('should reject invalid dates', () => {
    expect(isValidDateValue('invalid-date')).toBe(false);
  });

  it('should reject impossible calendar dates', () => {
    expect(isValidDateValue('2026-02-30')).toBe(false);
  });

  it('should reject empty dates', () => {
    expect(isValidDateValue('')).toBe(false);
  });
});

/* =============================================================================
 * DOCUMENT FILE VALIDATION
 * =============================================================================
 */

describe('Document validation', () => {
  const PDF_FILE = new File(
    ['sample PDF content'],
    'marksheet.pdf',
    {
      type: 'application/pdf',
    },
  );

  const IMAGE_FILE = new File(
    ['sample image content'],
    'photo.jpg',
    {
      type: 'image/jpeg',
    },
  );

  it('should accept PDF files', () => {
    expect(
      isAllowedFileType(
        PDF_FILE,
        ['application/pdf'],
      ),
    ).toBe(true);
  });

  it('should accept allowed image files', () => {
    expect(
      isAllowedFileType(
        IMAGE_FILE,
        ['image/jpeg', 'image/png'],
      ),
    ).toBe(true);
  });

  it('should reject unsupported file types', () => {
    const file = new File(
      ['script'],
      'script.exe',
      {
        type: 'application/octet-stream',
      },
    );

    expect(
      isAllowedFileType(
        file,
        ['application/pdf', 'image/jpeg'],
      ),
    ).toBe(false);
  });

  it('should accept files below the size limit', () => {
    expect(
      isAllowedFileSize(
        PDF_FILE,
        10 * 1024 * 1024,
      ),
    ).toBe(true);
  });

  it('should reject files above the size limit', () => {
    expect(
      isAllowedFileSize(
        PDF_FILE,
        1,
      ),
    ).toBe(false);
  });

  it('should accept a valid document', () => {
    expect(
      isValidDocument(PDF_FILE, {
        allowedTypes: ['application/pdf'],
        maxSizeBytes: 10 * 1024 * 1024,
      }),
    ).toBe(true);
  });

  it('should reject a document with an unsupported MIME type', () => {
    expect(
      isValidDocument(PDF_FILE, {
        allowedTypes: ['image/png'],
        maxSizeBytes: 10 * 1024 * 1024,
      }),
    ).toBe(false);
  });

  it('should accept a valid filename', () => {
    expect(isValidFileName('student-marksheet.pdf')).toBe(true);
  });

  it('should reject an empty filename', () => {
    expect(isValidFileName('')).toBe(false);
  });

  it('should reject path traversal filenames', () => {
    expect(isValidFileName('../private/marksheet.pdf')).toBe(false);
  });
});

/* =============================================================================
 * URL VALIDATION
 * =============================================================================
 */

describe('URL validation', () => {
  it('should accept HTTPS URLs', () => {
    expect(isValidHttpUrl('https://medorbits.in')).toBe(true);
  });

  it('should accept HTTP URLs where allowed', () => {
    expect(isValidHttpUrl('http://example.com')).toBe(true);
  });

  it('should reject JavaScript URLs', () => {
    expect(isValidHttpUrl('javascript:alert(1)')).toBe(false);
  });

  it('should reject malformed URLs', () => {
    expect(isValidHttpUrl('not-a-url')).toBe(false);
  });
});

/* =============================================================================
 * END OF FILE
 * =============================================================================
 */
