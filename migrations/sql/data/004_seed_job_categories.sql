-- =============================================================================
-- MedOrbits Global
-- File: /migrations/sql/data/004_seed_job_categories.sql
-- Version: 1.0.0
-- Database: PostgreSQL
--
-- PURPOSE
--   Seed standardized job and recruitment categories.
--
-- DEPENDENCIES
--   007_create_jobs_employers.sql
--
-- REQUIRED TABLE
--   public.job_categories
--
-- POLICY
--   - Category codes are canonical identifiers.
--   - Existing categories are not overwritten.
--   - Parent categories are resolved by category code.
--   - This script does not create or publish job listings.
-- =============================================================================

BEGIN;

-- ---------------------------------------------------------------------------
-- 1. Validate prerequisite table
-- ---------------------------------------------------------------------------

DO $$
BEGIN
    IF to_regclass('public.job_categories') IS NULL THEN
        RAISE EXCEPTION
            'Required table public.job_categories does not exist. Run migration 007 first.';
    END IF;
END;
$$;

-- ---------------------------------------------------------------------------
-- 2. Seed top-level categories
-- ---------------------------------------------------------------------------

INSERT INTO public.job_categories (
    name,
    slug,
    description,
    parent_id,
    is_active,
    created_at,
    updated_at
)
SELECT
    seed.name,
    seed.slug,
    seed.description,
    NULL,
    TRUE,
    CURRENT_TIMESTAMP,
    CURRENT_TIMESTAMP
FROM (
    VALUES
        (
            'Healthcare',
            'healthcare',
            'Clinical, hospital, healthcare delivery, and medical service careers.'
        ),
        (
            'Medical Education',
            'medical-education',
            'Medical teaching, academic administration, and medical training careers.'
        ),
        (
            'Nursing',
            'nursing',
            'Nursing, patient care, and nursing education opportunities.'
        ),
        (
            'Pharmacy',
            'pharmacy',
            'Pharmaceutical, pharmacy practice, and drug research careers.'
        ),
        (
            'Allied Health',
            'allied-health',
            'Allied healthcare, diagnostic, rehabilitation, and technical healthcare careers.'
        ),
        (
            'Information Technology',
            'information-technology',
            'Software development, infrastructure, data, and technology careers.'
        ),
        (
            'Education',
            'education',
            'Teaching, academic support, training, and educational administration careers.'
        ),
        (
            'Counselling',
            'counselling',
            'Student counselling, career guidance, and professional counselling careers.'
        ),
        (
            'Administration',
            'administration',
            'Office administration, operations, human resources, and management careers.'
        ),
        (
            'Marketing',
            'marketing',
            'Marketing, branding, communications, and business development careers.'
        ),
        (
            'Research',
            'research',
            'Scientific research, clinical research, and academic research careers.'
        ),
        (
            'Finance',
            'finance',
            'Accounting, financial operations, auditing, and financial management careers.'
        )
) AS seed(name, slug, description)
WHERE NOT EXISTS (
    SELECT 1
    FROM public.job_categories existing
    WHERE existing.slug = seed.slug
);

-- ---------------------------------------------------------------------------
-- 3. Seed child categories
-- ---------------------------------------------------------------------------

INSERT INTO public.job_categories (
    name,
    slug,
    description,
    parent_id,
    is_active,
    created_at,
    updated_at
)
SELECT
    seed.name,
    seed.slug,
    seed.description,
    parent.id,
    TRUE,
    CURRENT_TIMESTAMP,
    CURRENT_TIMESTAMP
FROM (
    VALUES

    -- HEALTHCARE
    ('General Medicine', 'general-medicine',
     'General medical practice and physician opportunities.', 'healthcare'),
    ('Cardiology', 'cardiology',
     'Cardiovascular medicine and cardiac care opportunities.', 'healthcare'),
    ('Surgery', 'surgery',
     'General and specialized surgical opportunities.', 'healthcare'),
    ('Emergency Medicine', 'emergency-medicine',
     'Emergency department and urgent care opportunities.', 'healthcare'),
    ('Paediatrics', 'paediatrics',
     'Child health and paediatric medical opportunities.', 'healthcare'),
    ('Radiology', 'radiology',
     'Diagnostic imaging and radiology opportunities.', 'healthcare'),
    ('Pathology', 'pathology',
     'Laboratory medicine and pathology opportunities.', 'healthcare'),
    ('Anaesthesiology', 'anaesthesiology',
     'Anaesthesia and perioperative care opportunities.', 'healthcare'),

    -- MEDICAL EDUCATION
    ('Medical Faculty', 'medical-faculty',
     'Faculty and teaching opportunities in medical institutions.', 'medical-education'),
    ('Medical Research Faculty', 'medical-research-faculty',
     'Academic research and medical research faculty opportunities.', 'medical-education'),
    ('Academic Coordination', 'academic-coordination',
     'Academic coordination and institutional academic administration.', 'medical-education'),
    ('Medical Training', 'medical-training',
     'Clinical training, skills development, and medical education support.', 'medical-education'),

    -- NURSING
    ('Staff Nursing', 'staff-nursing',
     'Staff nurse and general nursing opportunities.', 'nursing'),
    ('Critical Care Nursing', 'critical-care-nursing',
     'Intensive care and critical care nursing opportunities.', 'nursing'),
    ('Nursing Education', 'nursing-education',
     'Nursing faculty and nursing training opportunities.', 'nursing'),
    ('Nursing Administration', 'nursing-administration',
     'Nursing management and administrative opportunities.', 'nursing'),

    -- PHARMACY
    ('Clinical Pharmacy', 'clinical-pharmacy',
     'Clinical pharmacist and patient medication management opportunities.', 'pharmacy'),
    ('Hospital Pharmacy', 'hospital-pharmacy',
     'Hospital pharmacy and dispensing opportunities.', 'pharmacy'),
    ('Pharmaceutical Research', 'pharmaceutical-research',
     'Pharmaceutical research and drug development opportunities.', 'pharmacy'),
    ('Pharmaceutical Quality', 'pharmaceutical-quality',
     'Pharmaceutical quality assurance and quality control opportunities.', 'pharmacy'),

    -- ALLIED HEALTH
    ('Medical Laboratory Technology', 'medical-laboratory-technology',
     'Medical laboratory and diagnostic testing opportunities.', 'allied-health'),
    ('Radiology Technology', 'radiology-technology',
     'Medical imaging and radiology technology opportunities.', 'allied-health'),
    ('Physiotherapy', 'physiotherapy',
     'Physical rehabilitation and physiotherapy opportunities.', 'allied-health'),
    ('Occupational Therapy', 'occupational-therapy',
     'Occupational therapy and rehabilitation opportunities.', 'allied-health'),
    ('Optometry', 'optometry',
     'Eye care and optometry opportunities.', 'allied-health'),
    ('Operation Theatre Technology', 'operation-theatre-technology',
     'Operation theatre and surgical technology opportunities.', 'allied-health'),

    -- INFORMATION TECHNOLOGY
    ('Software Development', 'software-development',
     'Software engineering and application development opportunities.', 'information-technology'),
    ('Web Development', 'web-development',
     'Frontend, backend, and full-stack web development opportunities.', 'information-technology'),
    ('Mobile Development', 'mobile-development',
     'Android, iOS, and cross-platform mobile development opportunities.', 'information-technology'),
    ('Data Science and Analytics', 'data-science-analytics',
     'Data science, analytics, machine learning, and business intelligence opportunities.', 'information-technology'),
    ('Cybersecurity', 'cybersecurity',
     'Information security, security engineering, and cybersecurity opportunities.', 'information-technology'),
    ('Cloud and DevOps', 'cloud-devops',
     'Cloud infrastructure, deployment, and DevOps opportunities.', 'information-technology'),
    ('IT Support', 'it-support',
     'Technical support, systems administration, and IT operations opportunities.', 'information-technology'),

    -- EDUCATION
    ('School Teaching', 'school-teaching',
     'School teaching and academic instruction opportunities.', 'education'),
    ('College Teaching', 'college-teaching',
     'College and university teaching opportunities.', 'education'),
    ('Online Education', 'online-education',
     'Online teaching, digital learning, and remote education opportunities.', 'education'),
    ('Educational Content Development', 'educational-content-development',
     'Curriculum, academic content, and learning material development.', 'education'),

    -- COUNSELLING
    ('Academic Counselling', 'academic-counselling',
     'Academic planning and student education counselling opportunities.', 'counselling'),
    ('Career Counselling', 'career-counselling',
     'Career planning, employability, and professional guidance opportunities.', 'counselling'),
    ('Admission Counselling', 'admission-counselling',
     'Admission guidance and educational counselling opportunities.', 'counselling'),
    ('Student Support', 'student-support',
     'Student welfare, student assistance, and support services opportunities.', 'counselling'),

    -- ADMINISTRATION
    ('Human Resources', 'human-resources',
     'Recruitment, HR operations, and employee management opportunities.', 'administration'),
    ('Office Administration', 'office-administration',
     'Office management and administrative support opportunities.', 'administration'),
    ('Operations Management', 'operations-management',
     'Business operations and process management opportunities.', 'administration'),
    ('Compliance and Legal', 'compliance-legal',
     'Regulatory compliance and legal support opportunities.', 'administration'),

    -- MARKETING
    ('Digital Marketing', 'digital-marketing',
     'Digital advertising, search marketing, and online growth opportunities.', 'marketing'),
    ('Social Media Management', 'social-media-management',
     'Social media strategy, content publishing, and community management.', 'marketing'),
    ('Content Writing', 'content-writing',
     'Content writing, editing, and communications opportunities.', 'marketing'),
    ('Business Development', 'business-development',
     'Partnerships, sales growth, and business development opportunities.', 'marketing'),

    -- RESEARCH
    ('Clinical Research', 'clinical-research',
     'Clinical trials, clinical research coordination, and research operations.', 'research'),
    ('Biomedical Research', 'biomedical-research',
     'Biomedical science and laboratory research opportunities.', 'research'),
    ('Public Health Research', 'public-health-research',
     'Public health research, epidemiology, and health policy opportunities.', 'research'),

    -- FINANCE
    ('Accounting', 'accounting',
     'Accounting, bookkeeping, and financial reporting opportunities.', 'finance'),
    ('Financial Analysis', 'financial-analysis',
     'Financial planning, analysis, and reporting opportunities.', 'finance'),
    ('Auditing', 'auditing',
     'Internal audit, external audit, and compliance review opportunities.', 'finance'),
    ('Payroll', 'payroll',
     'Payroll processing and employee compensation administration opportunities.', 'finance')

) AS seed(name, slug, description, parent_slug)
JOIN public.job_categories parent
    ON parent.slug = seed.parent_slug
WHERE NOT EXISTS (
    SELECT 1
    FROM public.job_categories existing
    WHERE existing.slug = seed.slug
);

-- ---------------------------------------------------------------------------
-- 4. Verify category records
-- ---------------------------------------------------------------------------

DO $$
DECLARE
    expected_count INTEGER;
    actual_count INTEGER;
    missing_categories TEXT;
BEGIN
    WITH expected(slug) AS (
        SELECT unnest(ARRAY[
            'healthcare',
            'medical-education',
            'nursing',
            'pharmacy',
            'allied-health',
            'information-technology',
            'education',
            'counselling',
            'administration',
            'marketing',
            'research',
            'finance',
            'general-medicine',
            'cardiology',
            'surgery',
            'emergency-medicine',
            'paediatrics',
            'radiology',
            'pathology',
            'anaesthesiology',
            'medical-faculty',
            'medical-research-faculty',
            'academic-coordination',
            'medical-training',
            'staff-nursing',
            'critical-care-nursing',
            'nursing-education',
            'nursing-administration',
            'clinical-pharmacy',
            'hospital-pharmacy',
            'pharmaceutical-research',
            'pharmaceutical-quality',
            'medical-laboratory-technology',
            'radiology-technology',
            'physiotherapy',
            'occupational-therapy',
            'optometry',
            'operation-theatre-technology',
            'software-development',
            'web-development',
            'mobile-development',
            'data-science-analytics',
            'cybersecurity',
            'cloud-devops',
            'it-support',
            'school-teaching',
            'college-teaching',
            'online-education',
            'educational-content-development',
            'academic-counselling',
            'career-counselling',
            'admission-counselling',
            'student-support',
            'human-resources',
            'office-administration',
            'operations-management',
            'compliance-legal',
            'digital-marketing',
            'social-media-management',
            'content-writing',
            'business-development',
            'clinical-research',
            'biomedical-research',
            'public-health-research',
            'accounting',
            'financial-analysis',
            'auditing',
            'payroll'
        ]::TEXT[])
    )
    SELECT
        COUNT(*),
        (
            SELECT string_agg(e.slug, ', ' ORDER BY e.slug)
            FROM expected e
            WHERE NOT EXISTS (
                SELECT 1
                FROM public.job_categories c
                WHERE c.slug = e.slug
            )
        )
    INTO expected_count, missing_categories
    FROM expected;

    SELECT COUNT(*)
    INTO actual_count
    FROM public.job_categories
    WHERE slug IN (
        SELECT unnest(ARRAY[
            'healthcare',
            'medical-education',
            'nursing',
            'pharmacy',
            'allied-health',
            'information-technology',
            'education',
            'counselling',
            'administration',
            'marketing',
            'research',
            'finance',
            'general-medicine',
            'cardiology',
            'surgery',
            'emergency-medicine',
            'paediatrics',
            'radiology',
            'pathology',
            'anaesthesiology',
            'medical-faculty',
            'medical-research-faculty',
            'academic-coordination',
            'medical-training',
            'staff-nursing',
            'critical-care-nursing',
            'nursing-education',
            'nursing-administration',
            'clinical-pharmacy',
            'hospital-pharmacy',
            'pharmaceutical-research',
            'pharmaceutical-quality',
            'medical-laboratory-technology',
            'radiology-technology',
            'physiotherapy',
            'occupational-therapy',
            'optometry',
            'operation-theatre-technology',
            'software-development',
            'web-development',
            'mobile-development',
            'data-science-analytics',
            'cybersecurity',
            'cloud-devops',
            'it-support',
            'school-teaching',
            'college-teaching',
            'online-education',
            'educational-content-development',
            'academic-counselling',
            'career-counselling',
            'admission-counselling',
            'student-support',
            'human-resources',
            'office-administration',
            'operations-management',
            'compliance-legal',
            'digital-marketing',
            'social-media-management',
            'content-writing',
            'business-development',
            'clinical-research',
            'biomedical-research',
            'public-health-research',
            'accounting',
            'financial-analysis',
            'auditing',
            'payroll'
        ]::TEXT[])
    );

    IF actual_count <> expected_count OR missing_categories IS NOT NULL THEN
        RAISE EXCEPTION
            'Job category seed verification failed. Expected %, found %. Missing: %',
            expected_count,
            actual_count,
            COALESCE(missing_categories, 'none');
    END IF;
END;
$$;

COMMIT;

-- ---------------------------------------------------------------------------
-- 5. Display category hierarchy
-- ---------------------------------------------------------------------------

SELECT
    child.id,
    child.name,
    child.slug,
    child.description,
    parent.name AS parent_category,
    child.is_active,
    child.created_at,
    child.updated_at
FROM public.job_categories child
LEFT JOIN public.job_categories parent
    ON parent.id = child.parent_id
WHERE child.slug IN (
    'healthcare',
    'medical-education',
    'nursing',
    'pharmacy',
    'allied-health',
    'information-technology',
    'education',
    'counselling',
    'administration',
    'marketing',
    'research',
    'finance',
    'general-medicine',
    'cardiology',
    'surgery',
    'emergency-medicine',
    'paediatrics',
    'radiology',
    'pathology',
    'anaesthesiology',
    'medical-faculty',
    'medical-research-faculty',
    'academic-coordination',
    'medical-training',
    'staff-nursing',
    'critical-care-nursing',
    'nursing-education',
    'nursing-administration',
    'clinical-pharmacy',
    'hospital-pharmacy',
    'pharmaceutical-research',
    'pharmaceutical-quality',
    'medical-laboratory-technology',
    'radiology-technology',
    'physiotherapy',
    'occupational-therapy',
    'optometry',
    'operation-theatre-technology',
    'software-development',
    'web-development',
    'mobile-development',
    'data-science-analytics',
    'cybersecurity',
    'cloud-devops',
    'it-support',
    'school-teaching',
    'college-teaching',
    'online-education',
    'educational-content-development',
    'academic-counselling',
    'career-counselling',
    'admission-counselling',
    'student-support',
    'human-resources',
    'office-administration',
    'operations-management',
    'compliance-legal',
    'digital-marketing',
    'social-media-management',
    'content-writing',
    'business-development',
    'clinical-research',
    'biomedical-research',
    'public-health-research',
    'accounting',
    'financial-analysis',
    'auditing',
    'payroll'
)
ORDER BY
    COALESCE(parent.name, child.name),
    CASE WHEN child.parent_id IS NULL THEN 0 ELSE 1 END,
    child.name;
