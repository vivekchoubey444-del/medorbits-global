/**
 * =============================================================================
 * MEDORBITS GLOBAL
 * File: /function/__tests__/eligibility.test.ts
 * Version: 1.0.0
 *
 * Purpose:
 *   Unit tests for the education eligibility engine.
 *
 * Test framework:
 *   Vitest
 *
 * Expected implementation:
 *   ../education/eligibility.ts
 *
 * IMPORTANT:
 *   These tests verify generic configurable eligibility rules.
 *   They do not establish official admission criteria.
 * =============================================================================
 */

import {
  describe,
  it,
  expect,
} from 'vitest';

import {
  evaluateEligibility,
} from '../education/eligibility';

import type {
  EligibilityInput,
  EligibilityResult,
} from '../education/eligibility';

/* -------------------------------------------------------------------------- */
/* TEST FIXTURES                                                              */
/* -------------------------------------------------------------------------- */

const VALID_INPUT: EligibilityInput = {
  age: 18,
  minimumAge: 17,
  maximumAge: 25,

  obtainedMarks: 450,
  maximumMarks: 500,
  minimumPercentage: 50,

  requiredSubjects: ['Physics', 'Chemistry', 'Biology'],

  subjects: [
    'Physics',
    'Chemistry',
    'Biology',
    'English',
  ],
};

const ELIGIBLE_RESULT: EligibilityResult = {
  eligible: true,
  reasons: [],
};

function createInput(
  overrides: Partial<EligibilityInput> = {},
): EligibilityInput {
  return {
    ...VALID_INPUT,
    ...overrides,
  };
}

/* -------------------------------------------------------------------------- */
/* BASIC ELIGIBILITY                                                          */
/* -------------------------------------------------------------------------- */

describe('evaluateEligibility', () => {
  describe('General eligibility', () => {
    it('should approve a candidate meeting all requirements', () => {
      const result = evaluateEligibility(
        createInput(),
      );

      expect(result.eligible).toBe(true);
      expect(result.reasons).toEqual([]);
    });

    it('should return a consistent result structure', () => {
      const result = evaluateEligibility(
        createInput(),
      );

      expect(result).toHaveProperty('eligible');
      expect(result).toHaveProperty('reasons');

      expect(typeof result.eligible).toBe('boolean');
      expect(Array.isArray(result.reasons)).toBe(true);
    });

    it('should return an ineligible result when a requirement fails', () => {
      const result = evaluateEligibility(
        createInput({
          obtainedMarks: 200,
        }),
      );

      expect(result.eligible).toBe(false);
      expect(result.reasons.length).toBeGreaterThan(0);
    });
  });

  /* ------------------------------------------------------------------------ */
  /* AGE VALIDATION                                                           */
  /* ------------------------------------------------------------------------ */

  describe('Age eligibility', () => {
    it('should accept the minimum permitted age', () => {
      const result = evaluateEligibility(
        createInput({
          age: 17,
          minimumAge: 17,
        }),
      );

      expect(result.eligible).toBe(true);
    });

    it('should reject candidates below minimum age', () => {
      const result = evaluateEligibility(
        createInput({
          age: 16,
          minimumAge: 17,
        }),
      );

      expect(result.eligible).toBe(false);
    });

    it('should accept the maximum permitted age', () => {
      const result = evaluateEligibility(
        createInput({
          age: 25,
          maximumAge: 25,
        }),
      );

      expect(result.eligible).toBe(true);
    });

    it('should reject candidates above maximum age', () => {
      const result = evaluateEligibility(
        createInput({
          age: 26,
          maximumAge: 25,
        }),
      );

      expect(result.eligible).toBe(false);
    });

    it('should reject negative ages', () => {
      const result = evaluateEligibility(
        createInput({
          age: -1,
        }),
      );

      expect(result.eligible).toBe(false);
    });

    it('should reject non-integer ages', () => {
      const result = evaluateEligibility(
        createInput({
          age: 18.5,
        }),
      );

      expect(result.eligible).toBe(false);
    });
  });

  /* ------------------------------------------------------------------------ */
  /* ACADEMIC MARKS                                                           */
  /* ------------------------------------------------------------------------ */

  describe('Academic percentage', () => {
    it('should accept marks above the required percentage', () => {
      const result = evaluateEligibility(
        createInput({
          obtainedMarks: 450,
          maximumMarks: 500,
          minimumPercentage: 50,
        }),
      );

      expect(result.eligible).toBe(true);
    });

    it('should accept marks exactly at the required percentage', () => {
      const result = evaluateEligibility(
        createInput({
          obtainedMarks: 250,
          maximumMarks: 500,
          minimumPercentage: 50,
        }),
      );

      expect(result.eligible).toBe(true);
    });

    it('should reject marks below the required percentage', () => {
      const result = evaluateEligibility(
        createInput({
          obtainedMarks: 200,
          maximumMarks: 500,
          minimumPercentage: 50,
        }),
      );

      expect(result.eligible).toBe(false);
    });

    it('should reject negative obtained marks', () => {
      const result = evaluateEligibility(
        createInput({
          obtainedMarks: -10,
        }),
      );

      expect(result.eligible).toBe(false);
    });

    it('should reject marks exceeding maximum marks', () => {
      const result = evaluateEligibility(
        createInput({
          obtainedMarks: 550,
          maximumMarks: 500,
        }),
      );

      expect(result.eligible).toBe(false);
    });

    it('should reject zero maximum marks', () => {
      const result = evaluateEligibility(
        createInput({
          maximumMarks: 0,
        }),
      );

      expect(result.eligible).toBe(false);
    });

    it('should reject invalid percentage thresholds', () => {
      const result = evaluateEligibility(
        createInput({
          minimumPercentage: 105,
        }),
      );

      expect(result.eligible).toBe(false);
    });
  });

  /* ------------------------------------------------------------------------ */
  /* SUBJECT REQUIREMENTS                                                     */
  /* ------------------------------------------------------------------------ */

  describe('Required subjects', () => {
    it('should accept candidates with all required subjects', () => {
      const result = evaluateEligibility(
        createInput(),
      );

      expect(result.eligible).toBe(true);
    });

    it('should reject candidates missing a required subject', () => {
      const result = evaluateEligibility(
        createInput({
          subjects: [
            'Physics',
            'Chemistry',
            'English',
          ],
        }),
      );

      expect(result.eligible).toBe(false);
    });

    it('should reject candidates missing multiple required subjects', () => {
      const result = evaluateEligibility(
        createInput({
          subjects: ['English'],
        }),
      );

      expect(result.eligible).toBe(false);
    });

    it('should handle additional non-required subjects', () => {
      const result = evaluateEligibility(
        createInput({
          subjects: [
            'Physics',
            'Chemistry',
            'Biology',
            'English',
            'Mathematics',
            'Computer Science',
          ],
        }),
      );

      expect(result.eligible).toBe(true);
    });

    it('should reject an empty subject list when subjects are required', () => {
      const result = evaluateEligibility(
        createInput({
          subjects: [],
        }),
      );

      expect(result.eligible).toBe(false);
    });
  });

  /* ------------------------------------------------------------------------ */
  /* INVALID INPUT                                                            */
  /* ------------------------------------------------------------------------ */

  describe('Invalid input handling', () => {
    it('should reject missing required values', () => {
      const input = createInput({
        age: undefined as unknown as number,
      });

      const result = evaluateEligibility(input);

      expect(result.eligible).toBe(false);
    });

    it('should reject non-finite numeric values', () => {
      const result = evaluateEligibility(
        createInput({
          obtainedMarks: Number.NaN,
        }),
      );

      expect(result.eligible).toBe(false);
    });

    it('should reject infinite numeric values', () => {
      const result = evaluateEligibility(
        createInput({
          maximumMarks: Number.POSITIVE_INFINITY,
        }),
      );

      expect(result.eligible).toBe(false);
    });

    it('should reject a minimum age greater than maximum age', () => {
      const result = evaluateEligibility(
        createInput({
          minimumAge: 26,
          maximumAge: 17,
        }),
      );

      expect(result.eligible).toBe(false);
    });

    it('should reject negative percentage thresholds', () => {
      const result = evaluateEligibility(
        createInput({
          minimumPercentage: -5,
        }),
      );

      expect(result.eligible).toBe(false);
    });
  });

  /* ------------------------------------------------------------------------ */
  /* MULTIPLE FAILED CONDITIONS                                               */
  /* ------------------------------------------------------------------------ */

  describe('Multiple eligibility failures', () => {
    it('should report multiple failed requirements', () => {
      const result = evaluateEligibility(
        createInput({
          age: 16,
          obtainedMarks: 100,
          subjects: ['English'],
        }),
      );

      expect(result.eligible).toBe(false);
      expect(result.reasons.length).toBeGreaterThan(1);
    });

    it('should return no failure reasons for an eligible candidate', () => {
      const result = evaluateEligibility(
        createInput(),
      );

      expect(result).toEqual(ELIGIBLE_RESULT);
    });
  });
});

/* -------------------------------------------------------------------------- */
/* TEST CONTRACT CHECK                                                        */
/* -------------------------------------------------------------------------- */

describe('Eligibility result contract', () => {
  it('should expose a boolean eligibility value', () => {
    const result = evaluateEligibility(
      createInput(),
    );

    expect(typeof result.eligible).toBe('boolean');
  });

  it('should expose string-based failure reasons', () => {
    const result = evaluateEligibility(
      createInput({
        obtainedMarks: 100,
      }),
    );

    expect(
      result.reasons.every(
        (reason) => typeof reason === 'string',
      ),
    ).toBe(true);
  });
});

/* =============================================================================
 * END OF FILE
 * =============================================================================
 */
