-- =============================================================================
-- MedOrbits Global
-- File: /migrations/sql/data/006_seed_counselling_categories.sql
-- Version: 1.0.0
-- Database: PostgreSQL
--
-- PURPOSE
--   Seed standardized counselling categories.
--
-- DEPENDENCIES
--   015_create_counselling_sessions.sql
--   017_create_counselling_feedback.sql
--
-- TARGET TABLE
--   public.counselling_feedback_categories
--
-- POLICY
--   - Category codes are canonical identifiers.
--   - Existing category records are not overwritten.
--   - Categories are shared across counselling feedback workflows.
--   - This script does not create sessions, feedback, or complaints.
--
-- SCHEMA COMPATIBILITY
--   Assumes the target table contains:
--     id, category_code, name, description, is_active,
--     created_at, updated_at.
--
--   Verify actual column names against migration 017 before execution.
-- =============================================================================

BEGIN;

-- ---------------------------------------------------------------------------
-- 1. Validate prerequisite table and columns
-- ---------------------------------------------------------------------------

DO $$
DECLARE
    required_column TEXT;
BEGIN
    IF to_regclass('public.counselling_feedback_categories') IS NULL THEN
        RAISE EXCEPTION
            'Required table public.counselling_feedback_categories does not exist. Run migration 017 first.';
    END IF;

    FOREACH required_column IN ARRAY ARRAY[
        'id',
        'category_code',
        'name',
        'description',
        'is_active',
        'created_at',
        'updated_at'
    ]
    LOOP
        IF NOT EXISTS (
            SELECT 1
            FROM information_schema.columns
            WHERE table_schema = 'public'
              AND table_name = 'counselling_feedback_categories'
              AND column_name = required_column
        ) THEN
            RAISE EXCEPTION
                'Missing required column counselling_feedback_categories.% . Review migration 017.',
                required_column;
        END IF;
    END LOOP;
END;
$$;

-- ---------------------------------------------------------------------------
-- 2. Seed counselling categories
-- ---------------------------------------------------------------------------

INSERT INTO public.counselling_feedback_categories (
    category_code,
    name,
    description,
    is_active,
    created_at,
    updated_at
)
SELECT
    seed.category_code,
    seed.name,
    seed.description,
    TRUE,
    CURRENT_TIMESTAMP,
    CURRENT_TIMESTAMP
FROM (
    VALUES

    -- ADMISSION GUIDANCE
    (
        'admission_guidance',
        'Admission Guidance',
        'Guidance on admission procedures, eligibility, applications, and admission requirements.'
    ),
    (
        'college_selection',
        'College Selection',
        'Guidance on selecting suitable colleges, universities, and educational institutions.'
    ),
    (
        'course_selection',
        'Course Selection',
        'Guidance on selecting suitable academic programmes and courses.'
    ),
    (
        'entrance_examinations',
        'Entrance Examinations',
        'Guidance on entrance examination preparation, eligibility, and examination processes.'
    ),
    (
        'counselling_process',
        'Counselling Process',
        'Guidance on centralized counselling, choice filling, seat allotment, and reporting.'
    ),

    -- ACADEMIC GUIDANCE
    (
        'academic_planning',
        'Academic Planning',
        'Academic planning, educational progression, and study pathway guidance.'
    ),
    (
        'academic_performance',
        'Academic Performance',
        'Guidance on academic performance, improvement strategies, and study planning.'
    ),
    (
        'subject_selection',
        'Subject Selection',
        'Guidance on selecting appropriate subjects and academic combinations.'
    ),
    (
        'study_skills',
        'Study Skills',
        'Guidance on study techniques, time management, and learning strategies.'
    ),

    -- CAREER GUIDANCE
    (
        'career_guidance',
        'Career Guidance',
        'General career planning, career exploration, and professional development guidance.'
    ),
    (
        'career_options',
        'Career Options',
        'Guidance on career pathways, employment opportunities, and professional choices.'
    ),
    (
        'higher_education',
        'Higher Education',
        'Guidance on postgraduate studies, advanced qualifications, and further education.'
    ),
    (
        'skill_development',
        'Skill Development',
        'Guidance on technical, professional, and transferable skill development.'
    ),
    (
        'employment_guidance',
        'Employment Guidance',
        'Guidance on job applications, employability, and employment preparation.'
    ),
    (
        'resume_interview',
        'Resume and Interview Preparation',
        'Guidance on resume preparation, interview techniques, and professional presentation.'
    ),

    -- FINANCIAL GUIDANCE
    (
        'scholarships',
        'Scholarships and Financial Aid',
        'Guidance on scholarships, financial assistance, and funding opportunities.'
    ),
    (
        'education_loans',
        'Education Loans',
        'General guidance on education loan options, eligibility, and application processes.'
    ),
    (
        'fee_guidance',
        'Fee and Financial Planning',
        'Guidance on tuition fees, admission expenses, and education budgeting.'
    ),

    -- INTERNATIONAL EDUCATION
    (
        'international_education',
        'International Education',
        'Guidance on overseas education opportunities and international academic pathways.'
    ),
    (
        'country_selection',
        'Country Selection',
        'Guidance on selecting appropriate international study destinations.'
    ),
    (
        'university_selection',
        'International University Selection',
        'Guidance on selecting suitable international universities and institutions.'
    ),
    (
        'visa_guidance',
        'Student Visa Guidance',
        'General guidance on student visa documentation and application procedures.'
    ),
    (
        'language_proficiency',
        'Language Proficiency',
        'Guidance on English language examinations and other language proficiency requirements.'
    ),

    -- DOCUMENTATION
    (
        'document_guidance',
        'Document Guidance',
        'Guidance on preparing, organizing, and submitting admission documents.'
    ),
    (
        'document_verification',
        'Document Verification',
        'Guidance on document verification requirements and correction procedures.'
    ),
    (
        'eligibility_assessment',
        'Eligibility Assessment',
        'Guidance on academic eligibility, category requirements, and admission criteria.'
    ),

    -- STUDENT SUPPORT
    (
        'student_support',
        'Student Support',
        'General student assistance, educational support, and issue resolution.'
    ),
    (
        'hostel_accommodation',
        'Hostel and Accommodation',
        'Guidance on hostel facilities, accommodation options, and student housing.'
    ),
    (
        'student_wellbeing',
        'Student Wellbeing',
        'General non-clinical student wellbeing and educational adjustment support.'
    ),
    (
        'grievance_resolution',
        'Grievance Resolution',
        'Guidance on student grievances, complaints, and institutional escalation processes.'
    ),

    -- GENERAL
    (
        'follow_up',
        'Counselling Follow-up',
        'Follow-up discussions concerning previously provided counselling guidance.'
    ),
    (
        'other',
        'Other Counselling',
        'Counselling matters not covered by the standard categories.'
    )

) AS seed(category_code, name, description)
WHERE NOT EXISTS (
    SELECT 1
    FROM public.counselling_feedback_categories existing
    WHERE existing.category_code = seed.category_code
);

-- ---------------------------------------------------------------------------
-- 3. Verify category records
-- ---------------------------------------------------------------------------

DO $$
DECLARE
    expected_count INTEGER;
    actual_count INTEGER;
    missing_categories TEXT;
BEGIN
    WITH expected(category_code) AS (
        SELECT unnest(ARRAY[
            'admission_guidance',
            'college_selection',
            'course_selection',
            'entrance_examinations',
            'counselling_process',
            'academic_planning',
            'academic_performance',
            'subject_selection',
            'study_skills',
            'career_guidance',
            'career_options',
            'higher_education',
            'skill_development',
            'employment_guidance',
            'resume_interview',
            'scholarships',
            'education_loans',
            'fee_guidance',
            'international_education',
            'country_selection',
            'university_selection',
            'visa_guidance',
            'language_proficiency',
            'document_guidance',
            'document_verification',
            'eligibility_assessment',
            'student_support',
            'hostel_accommodation',
            'student_wellbeing',
            'grievance_resolution',
            'follow_up',
            'other'
        ]::TEXT[])
    )
    SELECT
        COUNT(*),
        (
            SELECT string_agg(e.category_code, ', ' ORDER BY e.category_code)
            FROM expected e
            WHERE NOT EXISTS (
                SELECT 1
                FROM public.counselling_feedback_categories c
                WHERE c.category_code = e.category_code
            )
        )
    INTO expected_count, missing_categories
    FROM expected;

    SELECT COUNT(*)
    INTO actual_count
    FROM public.counselling_feedback_categories
    WHERE category_code IN (
        'admission_guidance',
        'college_selection',
        'course_selection',
        'entrance_examinations',
        'counselling_process',
        'academic_planning',
        'academic_performance',
        'subject_selection',
        'study_skills',
        'career_guidance',
        'career_options',
        'higher_education',
        'skill_development',
        'employment_guidance',
        'resume_interview',
        'scholarships',
        'education_loans',
        'fee_guidance',
        'international_education',
        'country_selection',
        'university_selection',
        'visa_guidance',
        'language_proficiency',
        'document_guidance',
        'document_verification',
        'eligibility_assessment',
        'student_support',
        'hostel_accommodation',
        'student_wellbeing',
        'grievance_resolution',
        'follow_up',
        'other'
    );

    IF actual_count <> expected_count OR missing_categories IS NOT NULL THEN
        RAISE EXCEPTION
            'Counselling category verification failed. Expected %, found %. Missing: %',
            expected_count,
            actual_count,
            COALESCE(missing_categories, 'none');
    END IF;
END;
$$;

COMMIT;

-- ---------------------------------------------------------------------------
-- 4. Display seeded categories
-- ---------------------------------------------------------------------------

SELECT
    id,
    category_code,
    name,
    description,
    is_active,
    created_at,
    updated_at
FROM public.counselling_feedback_categories
WHERE category_code IN (
    'admission_guidance',
    'college_selection',
    'course_selection',
    'entrance_examinations',
    'counselling_process',
    'academic_planning',
    'academic_performance',
    'subject_selection',
    'study_skills',
    'career_guidance',
    'career_options',
    'higher_education',
    'skill_development',
    'employment_guidance',
    'resume_interview',
    'scholarships',
    'education_loans',
    'fee_guidance',
    'international_education',
    'country_selection',
    'university_selection',
    'visa_guidance',
    'language_proficiency',
    'document_guidance',
    'document_verification',
    'eligibility_assessment',
    'student_support',
    'hostel_accommodation',
    'student_wellbeing',
    'grievance_resolution',
    'follow_up',
    'other'
)
ORDER BY category_code;
