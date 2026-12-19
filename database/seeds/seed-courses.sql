-- =============================================================================
-- MedOrbits Global -- Seed Education Courses
-- File: database/seeds/seed-courses.sql
-- Database: MySQL 8.0.16+
-- Storage Engine: InnoDB
-- Version: 2.0.0
--
-- PURPOSE:
--   Insert illustrative education-course catalogue records for
--   development and automated testing.
--
-- EXPECTED TABLE:
--   courses
--
-- EXPECTED COLUMNS:
--   id
--   public_id
--   name
--   slug
--   category
--   qualification_level
--   description
--   duration_years
--   entrance_exam
--   eligibility
--   is_active
--   created_at
--   updated_at
--
-- SAFETY:
--   - Development/test databases only.
--   - Requires explicit session-level opt-in.
--   - Does not overwrite existing course definitions.
--   - Aborts on conflicting existing definitions.
--   - Does not activate courses automatically.
--   - Requires the courses table to use InnoDB.
--
-- IDEMPOTENCY:
--   Requires UNIQUE(courses.public_id) and UNIQUE(courses.slug).
--
-- IMPORTANT:
--   All catalogue records are illustrative.
--   They do not establish official recognition, accreditation,
--   regulatory approval, eligibility, or admission availability.
-- =============================================================================

DELIMITER $$

DROP PROCEDURE IF EXISTS seed_medorbits_courses$$

CREATE PROCEDURE seed_medorbits_courses()
SQL SECURITY INVOKER
MODIFIES SQL DATA
BEGIN

    DECLARE v_database_name VARCHAR(64);
    DECLARE v_allow_seed INT DEFAULT 0;

    DECLARE v_count INT DEFAULT 0;
    DECLARE v_conflicts INT DEFAULT 0;

    DECLARE v_expected_courses INT DEFAULT 12;

    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        ROLLBACK;
        RESIGNAL;
    END;

    -- =========================================================================
    -- 1. ENVIRONMENT VALIDATION
    -- =========================================================================

    SET v_database_name = DATABASE();

    IF v_database_name IS NULL OR v_database_name = '' THEN
        SIGNAL SQLSTATE '45000'
            SET MESSAGE_TEXT =
                'Course seed blocked: no database selected.';
    END IF;

    IF v_database_name NOT REGEXP
        '(^|_)(dev|development|test|testing)$' THEN

        SIGNAL SQLSTATE '45000'
            SET MESSAGE_TEXT =
                'Course seed blocked: development/test database required.';
    END IF;

    SET v_allow_seed = COALESCE(
        @medorbits_allow_development_seed,
        0
    );

    IF v_allow_seed <> 1 THEN
        SIGNAL SQLSTATE '45000'
            SET MESSAGE_TEXT =
                'Course seed blocked: explicitly enable development seeding in this session.';
    END IF;

    -- =========================================================================
    -- 2. TABLE VALIDATION
    -- =========================================================================

    SELECT COUNT(*)
      INTO v_count
      FROM information_schema.tables
     WHERE table_schema = v_database_name
       AND table_name = 'courses'
       AND table_type = 'BASE TABLE'
       AND engine = 'InnoDB';

    IF v_count <> 1 THEN
        SIGNAL SQLSTATE '45000'
            SET MESSAGE_TEXT =
                'Course seed blocked: courses table is missing or is not InnoDB.';
    END IF;

    -- =========================================================================
    -- 3. REQUIRED COLUMN VALIDATION
    -- =========================================================================

    SELECT COUNT(*)
      INTO v_count
      FROM information_schema.columns
     WHERE table_schema = v_database_name
       AND table_name = 'courses'
       AND column_name IN (
           'id',
           'public_id',
           'name',
           'slug',
           'category',
           'qualification_level',
           'description',
           'duration_years',
           'entrance_exam',
           'eligibility',
           'is_active',
           'created_at',
           'updated_at'
       );

    IF v_count <> 13 THEN
        SIGNAL SQLSTATE '45000'
            SET MESSAGE_TEXT =
                'Course seed blocked: courses table does not match expected columns.';
    END IF;

    -- =========================================================================
    -- 4. UNIQUE CONSTRAINT VALIDATION
    -- =========================================================================

    SELECT COUNT(*)
      INTO v_count
      FROM (
          SELECT index_name
          FROM information_schema.statistics
          WHERE table_schema = v_database_name
            AND table_name = 'courses'
            AND non_unique = 0
          GROUP BY index_name
          HAVING COUNT(*) = 1
             AND MAX(column_name = 'public_id') = 1
      ) AS public_id_indexes;

    IF v_count = 0 THEN
        SIGNAL SQLSTATE '45000'
            SET MESSAGE_TEXT =
                'Course seed blocked: UNIQUE(courses.public_id) is required.';
    END IF;

    SELECT COUNT(*)
      INTO v_count
      FROM (
          SELECT index_name
          FROM information_schema.statistics
          WHERE table_schema = v_database_name
            AND table_name = 'courses'
            AND non_unique = 0
          GROUP BY index_name
          HAVING COUNT(*) = 1
             AND MAX(column_name = 'slug') = 1
      ) AS slug_indexes;

    IF v_count = 0 THEN
        SIGNAL SQLSTATE '45000'
            SET MESSAGE_TEXT =
                'Course seed blocked: UNIQUE(courses.slug) is required.';
    END IF;

    -- =========================================================================
    -- 5. TRANSACTION
    -- =========================================================================

    START TRANSACTION;

    -- =========================================================================
    -- 6. INSERT ILLUSTRATIVE COURSE CATALOGUE
    -- =========================================================================

    INSERT INTO courses (
        public_id,
        name,
        slug,
        category,
        qualification_level,
        description,
        duration_years,
        entrance_exam,
        eligibility,
        is_active,
        created_at,
        updated_at
    )
    VALUES

    -- -------------------------------------------------------------------------
    -- MEDICAL EDUCATION
    -- -------------------------------------------------------------------------

    (
        'COURSE-MBBS-001',
        'Bachelor of Medicine and Bachelor of Surgery',
        'mbbs',
        'medical',
        'undergraduate',
        'Illustrative undergraduate medical education course record.',
        5.5,
        'NEET UG',
        'Illustrative eligibility metadata. Verify current NMC and counselling requirements.',
        0,
        CURRENT_TIMESTAMP,
        CURRENT_TIMESTAMP
    ),

    (
        'COURSE-BDS-001',
        'Bachelor of Dental Surgery',
        'bds',
        'medical',
        'undergraduate',
        'Illustrative undergraduate dental education course record.',
        5,
        'NEET UG',
        'Illustrative eligibility metadata. Verify current regulatory and counselling requirements.',
        0,
        CURRENT_TIMESTAMP,
        CURRENT_TIMESTAMP
    ),

    (
        'COURSE-BAMS-001',
        'Bachelor of Ayurvedic Medicine and Surgery',
        'bams',
        'ayush',
        'undergraduate',
        'Illustrative undergraduate Ayurveda education course record.',
        NULL,
        'NEET UG',
        'Illustrative eligibility metadata. Verify current NCISM and counselling requirements.',
        0,
        CURRENT_TIMESTAMP,
        CURRENT_TIMESTAMP
    ),

    (
        'COURSE-BUMS-001',
        'Bachelor of Unani Medicine and Surgery',
        'bums',
        'ayush',
        'undergraduate',
        'Illustrative undergraduate Unani education course record.',
        NULL,
        'NEET UG',
        'Illustrative eligibility metadata. Verify current NCISM and counselling requirements.',
        0,
        CURRENT_TIMESTAMP,
        CURRENT_TIMESTAMP
    ),

    (
        'COURSE-BHMS-001',
        'Bachelor of Homeopathic Medicine and Surgery',
        'bhms',
        'ayush',
        'undergraduate',
        'Illustrative undergraduate homeopathic education course record.',
        NULL,
        'NEET UG',
        'Illustrative eligibility metadata. Verify current NCH and counselling requirements.',
        0,
        CURRENT_TIMESTAMP,
        CURRENT_TIMESTAMP
    ),

    -- -------------------------------------------------------------------------
    -- ALLIED HEALTHCARE
    -- -------------------------------------------------------------------------

    (
        'COURSE-BSC-MLT-001',
        'Bachelor of Science in Medical Laboratory Technology',
        'bsc-medical-laboratory-technology',
        'paramedical',
        'undergraduate',
        'Illustrative medical laboratory technology course record.',
        NULL,
        NULL,
        'Illustrative eligibility metadata. Verify institution and applicable regulatory requirements.',
        0,
        CURRENT_TIMESTAMP,
        CURRENT_TIMESTAMP
    ),

    (
        'COURSE-BSC-RAD-001',
        'Bachelor of Science in Radiology and Imaging Technology',
        'bsc-radiology-imaging-technology',
        'paramedical',
        'undergraduate',
        'Illustrative radiology and imaging technology course record.',
        NULL,
        NULL,
        'Illustrative eligibility metadata. Verify institution and applicable regulatory requirements.',
        0,
        CURRENT_TIMESTAMP,
        CURRENT_TIMESTAMP
    ),

    (
        'COURSE-BSC-OTT-001',
        'Bachelor of Science in Operation Theatre Technology',
        'bsc-operation-theatre-technology',
        'paramedical',
        'undergraduate',
        'Illustrative operation theatre technology course record.',
        NULL,
        NULL,
        'Illustrative eligibility metadata. Verify institution and applicable regulatory requirements.',
        0,
        CURRENT_TIMESTAMP,
        CURRENT_TIMESTAMP
    ),

    (
        'COURSE-BSC-NURSING-001',
        'Bachelor of Science in Nursing',
        'bsc-nursing',
        'nursing',
        'undergraduate',
        'Illustrative undergraduate nursing course record.',
        4,
        NULL,
        'Illustrative eligibility metadata. Verify current Indian Nursing Council and admission requirements.',
        0,
        CURRENT_TIMESTAMP,
        CURRENT_TIMESTAMP
    ),

    -- -------------------------------------------------------------------------
    -- PHARMACY
    -- -------------------------------------------------------------------------

    (
        'COURSE-BPHARM-001',
        'Bachelor of Pharmacy',
        'bachelor-of-pharmacy',
        'pharmacy',
        'undergraduate',
        'Illustrative undergraduate pharmacy course record.',
        4,
        NULL,
        'Illustrative eligibility metadata. Verify current PCI and institution requirements.',
        0,
        CURRENT_TIMESTAMP,
        CURRENT_TIMESTAMP
    ),

    (
        'COURSE-DPHARM-001',
        'Diploma in Pharmacy',
        'diploma-in-pharmacy',
        'pharmacy',
        'diploma',
        'Illustrative pharmacy diploma course record.',
        2,
        NULL,
        'Illustrative eligibility metadata. Verify current PCI and institution requirements.',
        0,
        CURRENT_TIMESTAMP,
        CURRENT_TIMESTAMP
    ),

    -- -------------------------------------------------------------------------
    -- GENERAL AND PROFESSIONAL EDUCATION
    -- -------------------------------------------------------------------------

    (
        'COURSE-BBA-001',
        'Bachelor of Business Administration',
        'bachelor-of-business-administration',
        'management',
        'undergraduate',
        'Illustrative undergraduate management course record.',
        3,
        NULL,
        'Illustrative eligibility metadata. Verify the applicable university requirements.',
        0,
        CURRENT_TIMESTAMP,
        CURRENT_TIMESTAMP
    )

    ON DUPLICATE KEY UPDATE
        id = id;

    -- =========================================================================
    -- 7. RECORD COUNT VALIDATION
    -- =========================================================================

    SELECT COUNT(*)
      INTO v_count
      FROM courses
     WHERE public_id IN (
         'COURSE-MBBS-001',
         'COURSE-BDS-001',
         'COURSE-BAMS-001',
         'COURSE-BUMS-001',
         'COURSE-BHMS-001',
         'COURSE-BSC-MLT-001',
         'COURSE-BSC-RAD-001',
         'COURSE-BSC-OTT-001',
         'COURSE-BSC-NURSING-001',
         'COURSE-BPHARM-001',
         'COURSE-DPHARM-001',
         'COURSE-BBA-001'
     );

    IF v_count <> v_expected_courses THEN
        SIGNAL SQLSTATE '45000'
            SET MESSAGE_TEXT =
                'Course seed failed: expected 12 baseline course records.';
    END IF;

    -- =========================================================================
    -- 8. CANONICAL COURSE CONFLICT VALIDATION
    -- =========================================================================

    SELECT COUNT(*)
      INTO v_conflicts
      FROM courses AS c
      JOIN (
          SELECT
              'COURSE-MBBS-001' AS public_id,
              'mbbs' AS slug,
              'Bachelor of Medicine and Bachelor of Surgery' AS name

          UNION ALL SELECT
              'COURSE-BDS-001',
              'bds',
              'Bachelor of Dental Surgery'

          UNION ALL SELECT
              'COURSE-BAMS-001',
              'bams',
              'Bachelor of Ayurvedic Medicine and Surgery'

          UNION ALL SELECT
              'COURSE-BUMS-001',
              'bums',
              'Bachelor of Unani Medicine and Surgery'

          UNION ALL SELECT
              'COURSE-BHMS-001',
              'bhms',
              'Bachelor of Homeopathic Medicine and Surgery'

          UNION ALL SELECT
              'COURSE-BSC-MLT-001',
              'bsc-medical-laboratory-technology',
              'Bachelor of Science in Medical Laboratory Technology'

          UNION ALL SELECT
              'COURSE-BSC-RAD-001',
              'bsc-radiology-imaging-technology',
              'Bachelor of Science in Radiology and Imaging Technology'

          UNION ALL SELECT
              'COURSE-BSC-OTT-001',
              'bsc-operation-theatre-technology',
              'Bachelor of Science in Operation Theatre Technology'

          UNION ALL SELECT
              'COURSE-BSC-NURSING-001',
              'bsc-nursing',
              'Bachelor of Science in Nursing'

          UNION ALL SELECT
              'COURSE-BPHARM-001',
              'bachelor-of-pharmacy',
              'Bachelor of Pharmacy'

          UNION ALL SELECT
              'COURSE-DPHARM-001',
              'diploma-in-pharmacy',
              'Diploma in Pharmacy'

          UNION ALL SELECT
              'COURSE-BBA-001',
              'bachelor-of-business-administration',
              'Bachelor of Business Administration'
      ) AS expected
        ON expected.public_id = c.public_id
     WHERE c.slug <> expected.slug
        OR c.name <> expected.name;

    IF v_conflicts <> 0 THEN
        SIGNAL SQLSTATE '45000'
            SET MESSAGE_TEXT =
                'Course seed conflict: an existing course has an incorrect name or slug.';
    END IF;

    -- =========================================================================
    -- 9. INACTIVE STATUS VALIDATION
    -- =========================================================================

    SELECT COUNT(*)
      INTO v_conflicts
      FROM courses
     WHERE public_id IN (
         'COURSE-MBBS-001',
         'COURSE-BDS-001',
         'COURSE-BAMS-001',
         'COURSE-BUMS-001',
         'COURSE-BHMS-001',
         'COURSE-BSC-MLT-001',
         'COURSE-BSC-RAD-001',
         'COURSE-BSC-OTT-001',
         'COURSE-BSC-NURSING-001',
         'COURSE-BPHARM-001',
         'COURSE-DPHARM-001',
         'COURSE-BBA-001'
     )
       AND is_active <> 0;

    IF v_conflicts <> 0 THEN
        SIGNAL SQLSTATE '45000'
            SET MESSAGE_TEXT =
                'Course seed conflict: a baseline illustrative course is unexpectedly active.';
    END IF;

    -- =========================================================================
    -- 10. COMMIT
    -- =========================================================================

    COMMIT;

END$$

DELIMITER ;

-- =============================================================================
-- EXECUTION
-- =============================================================================

CALL seed_medorbits_courses();

-- =============================================================================
-- PROCEDURE CLEANUP
-- =============================================================================

DROP PROCEDURE IF EXISTS seed_medorbits_courses;

-- =============================================================================
-- VERIFICATION
-- =============================================================================

SELECT
    id,
    public_id,
    name,
    slug,
    category,
    qualification_level,
    duration_years,
    entrance_exam,
    is_active,
    created_at
FROM courses
WHERE public_id IN (
    'COURSE-MBBS-001',
    'COURSE-BDS-001',
    'COURSE-BAMS-001',
    'COURSE-BUMS-001',
    'COURSE-BHMS-001',
    'COURSE-BSC-MLT-001',
    'COURSE-BSC-RAD-001',
    'COURSE-BSC-OTT-001',
    'COURSE-BSC-NURSING-001',
    'COURSE-BPHARM-001',
    'COURSE-DPHARM-001',
    'COURSE-BBA-001'
)
ORDER BY category, name;

-- =============================================================================
-- END OF SEED
-- =============================================================================
