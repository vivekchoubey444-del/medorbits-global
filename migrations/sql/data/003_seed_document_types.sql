-- =============================================================================
-- MedOrbits Global
-- File: /migrations/sql/data/003_seed_document_types.sql
-- Version: 1.0.0
-- Database: PostgreSQL
--
-- PURPOSE
--   Seed standardized document types for admission and student services.
--
-- DEPENDENCIES
--   006_create_documents.sql
--
-- REQUIRED TABLE
--   public.document_types
--
-- POLICY
--   - Document codes are canonical identifiers.
--   - Existing records are not overwritten.
--   - Document verification is handled by authorized backend workflows.
--   - No actual applicant documents or personal data are inserted.
-- =============================================================================

BEGIN;

-- ---------------------------------------------------------------------------
-- 1. Validate prerequisite table
-- ---------------------------------------------------------------------------

DO $$
BEGIN
    IF to_regclass('public.document_types') IS NULL THEN
        RAISE EXCEPTION
            'Required table public.document_types does not exist. Run migration 006 first.';
    END IF;
END;
$$;

-- ---------------------------------------------------------------------------
-- 2. Seed document types
-- ---------------------------------------------------------------------------

INSERT INTO public.document_types (
    name,
    code,
    description,
    is_required,
    is_active,
    created_at,
    updated_at
)
SELECT
    seed.name,
    seed.code,
    seed.description,
    seed.is_required,
    TRUE,
    CURRENT_TIMESTAMP,
    CURRENT_TIMESTAMP
FROM (
    VALUES

    -- IDENTITY DOCUMENTS
    (
        'Aadhaar Card',
        'AADHAAR',
        'Government-issued Aadhaar identity document.',
        FALSE
    ),
    (
        'Passport',
        'PASSPORT',
        'Valid passport for identity and international admission verification.',
        FALSE
    ),
    (
        'Voter ID',
        'VOTER_ID',
        'Government-issued voter identity document.',
        FALSE
    ),
    (
        'PAN Card',
        'PAN_CARD',
        'Permanent Account Number identity document.',
        FALSE
    ),

    -- ACADEMIC DOCUMENTS
    (
        'Class 10 Marksheet',
        'CLASS_10_MARKSHEET',
        'Class 10 academic marksheet.',
        TRUE
    ),
    (
        'Class 10 Certificate',
        'CLASS_10_CERTIFICATE',
        'Class 10 passing certificate or equivalent.',
        FALSE
    ),
    (
        'Class 12 Marksheet',
        'CLASS_12_MARKSHEET',
        'Class 12 academic marksheet.',
        TRUE
    ),
    (
        'Class 12 Certificate',
        'CLASS_12_CERTIFICATE',
        'Class 12 passing certificate.',
        FALSE
    ),
    (
        'Transfer Certificate',
        'TRANSFER_CERTIFICATE',
        'Transfer certificate issued by the previous institution.',
        FALSE
    ),
    (
        'Migration Certificate',
        'MIGRATION_CERTIFICATE',
        'Migration certificate issued by the previous education board or institution.',
        FALSE
    ),
    (
        'Character Certificate',
        'CHARACTER_CERTIFICATE',
        'Character certificate issued by the previous institution.',
        FALSE
    ),
    (
        'School Leaving Certificate',
        'SCHOOL_LEAVING_CERTIFICATE',
        'School leaving certificate.',
        FALSE
    ),
    (
        'Graduation Marksheet',
        'GRADUATION_MARKSHEET',
        'Undergraduate or graduate academic marksheet.',
        FALSE
    ),
    (
        'Graduation Degree Certificate',
        'GRADUATION_CERTIFICATE',
        'Degree certificate issued by a recognized university.',
        FALSE
    ),

    -- ENTRANCE EXAMINATION DOCUMENTS
    (
        'NEET Scorecard',
        'NEET_SCORECARD',
        'NEET examination scorecard.',
        FALSE
    ),
    (
        'NEET Admit Card',
        'NEET_ADMIT_CARD',
        'NEET examination admit card.',
        FALSE
    ),
    (
        'Entrance Examination Scorecard',
        'ENTRANCE_SCORECARD',
        'Scorecard for an applicable entrance examination.',
        FALSE
    ),
    (
        'Entrance Examination Admit Card',
        'ENTRANCE_ADMIT_CARD',
        'Admit card for an applicable entrance examination.',
        FALSE
    ),

    -- CATEGORY AND RESERVATION DOCUMENTS
    (
        'Caste Certificate',
        'CASTE_CERTIFICATE',
        'Valid caste certificate issued by the competent authority.',
        FALSE
    ),
    (
        'OBC Certificate',
        'OBC_CERTIFICATE',
        'Applicable OBC category certificate.',
        FALSE
    ),
    (
        'EWS Certificate',
        'EWS_CERTIFICATE',
        'Economically Weaker Section certificate.',
        FALSE
    ),
    (
        'SC Certificate',
        'SC_CERTIFICATE',
        'Scheduled Caste certificate.',
        FALSE
    ),
    (
        'ST Certificate',
        'ST_CERTIFICATE',
        'Scheduled Tribe certificate.',
        FALSE
    ),
    (
        'PwD Certificate',
        'PWD_CERTIFICATE',
        'Disability certificate issued by the competent authority.',
        FALSE
    ),

    -- RESIDENCE AND INCOME
    (
        'Domicile Certificate',
        'DOMICILE_CERTIFICATE',
        'State domicile or residence certificate.',
        FALSE
    ),
    (
        'Residence Certificate',
        'RESIDENCE_CERTIFICATE',
        'Proof of residential status issued by the competent authority.',
        FALSE
    ),
    (
        'Income Certificate',
        'INCOME_CERTIFICATE',
        'Income certificate issued by the competent authority.',
        FALSE
    ),

    -- PERSONAL PHOTOGRAPHS AND SIGNATURES
    (
        'Passport Size Photograph',
        'PASSPORT_PHOTO',
        'Recent passport-size applicant photograph.',
        TRUE
    ),
    (
        'Applicant Signature',
        'APPLICANT_SIGNATURE',
        'Scanned signature of the applicant.',
        TRUE
    ),

    -- FINANCIAL DOCUMENTS
    (
        'Bank Statement',
        'BANK_STATEMENT',
        'Bank statement for applicable financial verification.',
        FALSE
    ),
    (
        'Fee Payment Receipt',
        'FEE_PAYMENT_RECEIPT',
        'Official receipt for admission or counselling fee payment.',
        FALSE
    ),
    (
        'Scholarship Certificate',
        'SCHOLARSHIP_CERTIFICATE',
        'Scholarship eligibility or award certificate.',
        FALSE
    ),

    -- MEDICAL DOCUMENTS
    (
        'Medical Fitness Certificate',
        'MEDICAL_FITNESS_CERTIFICATE',
        'Medical fitness certificate issued by an authorized medical practitioner.',
        FALSE
    ),
    (
        'Medical Examination Report',
        'MEDICAL_EXAMINATION_REPORT',
        'Medical examination report where required by the institution.',
        FALSE
    ),
    (
        'Vaccination Certificate',
        'VACCINATION_CERTIFICATE',
        'Vaccination record where applicable.',
        FALSE
    ),

    -- INTERNATIONAL EDUCATION
    (
        'Visa Document',
        'VISA_DOCUMENT',
        'Valid visa document for international education.',
        FALSE
    ),
    (
        'English Language Proficiency Certificate',
        'ENGLISH_PROFICIENCY_CERTIFICATE',
        'Applicable English language proficiency examination certificate.',
        FALSE
    ),
    (
        'Foreign Credential Evaluation',
        'FOREIGN_CREDENTIAL_EVALUATION',
        'Academic credential evaluation issued by an authorized organization.',
        FALSE
    ),

    -- EMPLOYMENT AND RECRUITMENT
    (
        'Resume or CV',
        'RESUME',
        'Applicant resume or curriculum vitae.',
        FALSE
    ),
    (
        'Experience Certificate',
        'EXPERIENCE_CERTIFICATE',
        'Employment experience certificate.',
        FALSE
    ),
    (
        'Relieving Letter',
        'RELIEVING_LETTER',
        'Relieving letter issued by a previous employer.',
        FALSE
    ),
    (
        'Offer Letter',
        'OFFER_LETTER',
        'Employment offer letter.',
        FALSE
    ),

    -- GENERAL
    (
        'Affidavit',
        'AFFIDAVIT',
        'Affidavit issued or notarized as required.',
        FALSE
    ),
    (
        'Undertaking',
        'UNDERTAKING',
        'Applicant undertaking or declaration.',
        FALSE
    ),
    (
        'Other Supporting Document',
        'OTHER',
        'Additional supporting document not covered by another category.',
        FALSE
    )

) AS seed(name, code, description, is_required)
WHERE NOT EXISTS (
    SELECT 1
    FROM public.document_types existing
    WHERE existing.code = seed.code
);

-- ---------------------------------------------------------------------------
-- 3. Verify seeded document types
-- ---------------------------------------------------------------------------

DO $$
DECLARE
    expected_count INTEGER;
    actual_count INTEGER;
BEGIN
    SELECT COUNT(*)
    INTO expected_count
    FROM (
        VALUES
            ('AADHAAR'),
            ('PASSPORT'),
            ('VOTER_ID'),
            ('PAN_CARD'),
            ('CLASS_10_MARKSHEET'),
            ('CLASS_10_CERTIFICATE'),
            ('CLASS_12_MARKSHEET'),
            ('CLASS_12_CERTIFICATE'),
            ('TRANSFER_CERTIFICATE'),
            ('MIGRATION_CERTIFICATE'),
            ('CHARACTER_CERTIFICATE'),
            ('SCHOOL_LEAVING_CERTIFICATE'),
            ('GRADUATION_MARKSHEET'),
            ('GRADUATION_CERTIFICATE'),
            ('NEET_SCORECARD'),
            ('NEET_ADMIT_CARD'),
            ('ENTRANCE_SCORECARD'),
            ('ENTRANCE_ADMIT_CARD'),
            ('CASTE_CERTIFICATE'),
            ('OBC_CERTIFICATE'),
            ('EWS_CERTIFICATE'),
            ('SC_CERTIFICATE'),
            ('ST_CERTIFICATE'),
            ('PWD_CERTIFICATE'),
            ('DOMICILE_CERTIFICATE'),
            ('RESIDENCE_CERTIFICATE'),
            ('INCOME_CERTIFICATE'),
            ('PASSPORT_PHOTO'),
            ('APPLICANT_SIGNATURE'),
            ('BANK_STATEMENT'),
            ('FEE_PAYMENT_RECEIPT'),
            ('SCHOLARSHIP_CERTIFICATE'),
            ('MEDICAL_FITNESS_CERTIFICATE'),
            ('MEDICAL_EXAMINATION_REPORT'),
            ('VACCINATION_CERTIFICATE'),
            ('VISA_DOCUMENT'),
            ('ENGLISH_PROFICIENCY_CERTIFICATE'),
            ('FOREIGN_CREDENTIAL_EVALUATION'),
            ('RESUME'),
            ('EXPERIENCE_CERTIFICATE'),
            ('RELIEVING_LETTER'),
            ('OFFER_LETTER'),
            ('AFFIDAVIT'),
            ('UNDERTAKING'),
            ('OTHER')
    ) AS expected(code);

    SELECT COUNT(*)
    INTO actual_count
    FROM public.document_types
    WHERE code IN (
        'AADHAAR',
        'PASSPORT',
        'VOTER_ID',
        'PAN_CARD',
        'CLASS_10_MARKSHEET',
        'CLASS_10_CERTIFICATE',
        'CLASS_12_MARKSHEET',
        'CLASS_12_CERTIFICATE',
        'TRANSFER_CERTIFICATE',
        'MIGRATION_CERTIFICATE',
        'CHARACTER_CERTIFICATE',
        'SCHOOL_LEAVING_CERTIFICATE',
        'GRADUATION_MARKSHEET',
        'GRADUATION_CERTIFICATE',
        'NEET_SCORECARD',
        'NEET_ADMIT_CARD',
        'ENTRANCE_SCORECARD',
        'ENTRANCE_ADMIT_CARD',
        'CASTE_CERTIFICATE',
        'OBC_CERTIFICATE',
        'EWS_CERTIFICATE',
        'SC_CERTIFICATE',
        'ST_CERTIFICATE',
        'PWD_CERTIFICATE',
        'DOMICILE_CERTIFICATE',
        'RESIDENCE_CERTIFICATE',
        'INCOME_CERTIFICATE',
        'PASSPORT_PHOTO',
        'APPLICANT_SIGNATURE',
        'BANK_STATEMENT',
        'FEE_PAYMENT_RECEIPT',
        'SCHOLARSHIP_CERTIFICATE',
        'MEDICAL_FITNESS_CERTIFICATE',
        'MEDICAL_EXAMINATION_REPORT',
        'VACCINATION_CERTIFICATE',
        'VISA_DOCUMENT',
        'ENGLISH_PROFICIENCY_CERTIFICATE',
        'FOREIGN_CREDENTIAL_EVALUATION',
        'RESUME',
        'EXPERIENCE_CERTIFICATE',
        'RELIEVING_LETTER',
        'OFFER_LETTER',
        'AFFIDAVIT',
        'UNDERTAKING',
        'OTHER'
    );

    IF actual_count <> expected_count THEN
        RAISE EXCEPTION
            'Document type seed verification failed. Expected %, found %.',
            expected_count,
            actual_count;
    END IF;
END;
$$;

COMMIT;

-- ---------------------------------------------------------------------------
-- 4. Display seeded document types
-- ---------------------------------------------------------------------------

SELECT
    id,
    name,
    code,
    description,
    is_required,
    is_active,
    created_at,
    updated_at
FROM public.document_types
WHERE code IN (
    'AADHAAR',
    'PASSPORT',
    'VOTER_ID',
    'PAN_CARD',
    'CLASS_10_MARKSHEET',
    'CLASS_10_CERTIFICATE',
    'CLASS_12_MARKSHEET',
    'CLASS_12_CERTIFICATE',
    'TRANSFER_CERTIFICATE',
    'MIGRATION_CERTIFICATE',
    'CHARACTER_CERTIFICATE',
    'SCHOOL_LEAVING_CERTIFICATE',
    'GRADUATION_MARKSHEET',
    'GRADUATION_CERTIFICATE',
    'NEET_SCORECARD',
    'NEET_ADMIT_CARD',
    'ENTRANCE_SCORECARD',
    'ENTRANCE_ADMIT_CARD',
    'CASTE_CERTIFICATE',
    'OBC_CERTIFICATE',
    'EWS_CERTIFICATE',
    'SC_CERTIFICATE',
    'ST_CERTIFICATE',
    'PWD_CERTIFICATE',
    'DOMICILE_CERTIFICATE',
    'RESIDENCE_CERTIFICATE',
    'INCOME_CERTIFICATE',
    'PASSPORT_PHOTO',
    'APPLICANT_SIGNATURE',
    'BANK_STATEMENT',
    'FEE_PAYMENT_RECEIPT',
    'SCHOLARSHIP_CERTIFICATE',
    'MEDICAL_FITNESS_CERTIFICATE',
    'MEDICAL_EXAMINATION_REPORT',
    'VACCINATION_CERTIFICATE',
    'VISA_DOCUMENT',
    'ENGLISH_PROFICIENCY_CERTIFICATE',
    'FOREIGN_CREDENTIAL_EVALUATION',
    'RESUME',
    'EXPERIENCE_CERTIFICATE',
    'RELIEVING_LETTER',
    'OFFER_LETTER',
    'AFFIDAVIT',
    'UNDERTAKING',
    'OTHER'
)
ORDER BY code;
