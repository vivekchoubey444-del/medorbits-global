-- ============================================================
-- MedOrbits Global -- Development College Seeds
-- File: database/seeds/seed-colleges.sql
-- Database: MySQL 8.0.16+
-- Storage: InnoDB
-- Version: 1.0.0
--
-- PURPOSE
--   Insert fictional universities and colleges for development
--   and automated-test catalogue workflows.
--
-- SAFETY
--   - Development/test databases only.
--   - Requires explicit session-level opt-in.
--   - Does not activate fictional institutions.
--   - Does not overwrite conflicting existing records.
--
-- IMPORTANT
--   Proposed schema contract. Verify the actual migrations.
-- ============================================================

DELIMITER $$

DROP PROCEDURE IF EXISTS medorbits_seed_colleges$$

CREATE PROCEDURE medorbits_seed_colleges()
SQL SECURITY INVOKER
MODIFIES SQL DATA
BEGIN
    DECLARE v_database_name VARCHAR(64);
    DECLARE v_allow_seed INT DEFAULT 0;
    DECLARE v_count INT DEFAULT 0;

    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        ROLLBACK;
        RESIGNAL;
    END;

    -- --------------------------------------------------------
    -- 1. ENVIRONMENT VALIDATION
    -- --------------------------------------------------------

    SET v_database_name = DATABASE();

    IF v_database_name IS NULL OR v_database_name = '' THEN
        SIGNAL SQLSTATE '45000'
            SET MESSAGE_TEXT =
                'College seed blocked: no database selected.';
    END IF;

    IF v_database_name NOT REGEXP
        '(^|_)(dev|development|test|testing)$' THEN
        SIGNAL SQLSTATE '45000'
            SET MESSAGE_TEXT =
                'College seed blocked: development/test database required.';
    END IF;

    SET v_allow_seed = COALESCE(
        @medorbits_allow_development_seed,
        0
    );

    IF v_allow_seed <> 1 THEN
        SIGNAL SQLSTATE '45000'
            SET MESSAGE_TEXT =
                'College seed blocked: set @medorbits_allow_development_seed = 1 in this session.';
    END IF;

    -- --------------------------------------------------------
    -- 2. DEPENDENCY VALIDATION
    -- --------------------------------------------------------

    SELECT COUNT(*)
    INTO v_count
    FROM information_schema.tables
    WHERE table_schema = v_database_name
      AND table_name = 'universities'
      AND table_type = 'BASE TABLE';

    IF v_count <> 1 THEN
        SIGNAL SQLSTATE '45000'
            SET MESSAGE_TEXT =
                'College seed requires the universities table.';
    END IF;

    SELECT COUNT(*)
    INTO v_count
    FROM information_schema.tables
    WHERE table_schema = v_database_name
      AND table_name = 'colleges'
      AND table_type = 'BASE TABLE';

    IF v_count <> 1 THEN
        SIGNAL SQLSTATE '45000'
            SET MESSAGE_TEXT =
                'College seed requires the colleges table.';
    END IF;

    -- --------------------------------------------------------
    -- 3. STORAGE ENGINE VALIDATION
    -- --------------------------------------------------------

    SELECT COUNT(*)
    INTO v_count
    FROM information_schema.tables
    WHERE table_schema = v_database_name
      AND table_name IN ('universities', 'colleges')
      AND engine = 'InnoDB';

    IF v_count <> 2 THEN
        SIGNAL SQLSTATE '45000'
            SET MESSAGE_TEXT =
                'College seed requires InnoDB for both tables.';
    END IF;

    -- --------------------------------------------------------
    -- 4. REQUIRED COLUMN VALIDATION
    -- --------------------------------------------------------

    -- Universities:
    -- id, public_id, name, slug, country, state, city,
    -- description, is_active, created_at, updated_at

    SELECT COUNT(*)
    INTO v_count
    FROM information_schema.columns
    WHERE table_schema = v_database_name
      AND table_name = 'universities'
      AND column_name IN (
          'id',
          'public_id',
          'name',
          'slug',
          'country',
          'state',
          'city',
          'description',
          'is_active',
          'created_at',
          'updated_at'
      );

    IF v_count <> 11 THEN
        SIGNAL SQLSTATE '45000'
            SET MESSAGE_TEXT =
                'College seed blocked: universities schema does not match the expected columns.';
    END IF;

    -- Colleges:
    -- id, public_id, university_id, name, slug, country,
    -- state, city, institution_type, description,
    -- is_active, created_at, updated_at

    SELECT COUNT(*)
    INTO v_count
    FROM information_schema.columns
    WHERE table_schema = v_database_name
      AND table_name = 'colleges'
      AND column_name IN (
          'id',
          'public_id',
          'university_id',
          'name',
          'slug',
          'country',
          'state',
          'city',
          'institution_type',
          'description',
          'is_active',
          'created_at',
          'updated_at'
      );

    IF v_count <> 13 THEN
        SIGNAL SQLSTATE '45000'
            SET MESSAGE_TEXT =
                'College seed blocked: colleges schema does not match the expected columns.';
    END IF;

    -- --------------------------------------------------------
    -- 5. TRANSACTION
    -- --------------------------------------------------------

    START TRANSACTION;

    -- --------------------------------------------------------
    -- 6. FICTIONAL UNIVERSITY RECORDS
    -- --------------------------------------------------------

    -- All names and identifiers below are fictional.
    -- These records are not recognized institutions.

    INSERT INTO universities (
        public_id,
        name,
        slug,
        country,
        state,
        city,
        description,
        is_active,
        created_at,
        updated_at
    )
    VALUES
    (
        'UNI-FIX-0001',
        'Demo University of Assam',
        'demo-university-assam',
        'India',
        'Assam',
        'Guwahati',
        'Fictional university for development and testing only.',
        0,
        CURRENT_TIMESTAMP,
        CURRENT_TIMESTAMP
    ),
    (
        'UNI-FIX-0002',
        'Demo University of West Bengal',
        'demo-university-west-bengal',
        'India',
        'West Bengal',
        'Kolkata',
        'Fictional university for development and testing only.',
        0,
        CURRENT_TIMESTAMP,
        CURRENT_TIMESTAMP
    ),
    (
        'UNI-FIX-0003',
        'Demo University of Uttar Pradesh',
        'demo-university-uttar-pradesh',
        'India',
        'Uttar Pradesh',
        'Noida',
        'Fictional university for development and testing only.',
        0,
        CURRENT_TIMESTAMP,
        CURRENT_TIMESTAMP
    ),
    (
        'UNI-FIX-0004',
        'Demo University of Maharashtra',
        'demo-university-maharashtra',
        'India',
        'Maharashtra',
        'Pune',
        'Fictional university for development and testing only.',
        0,
        CURRENT_TIMESTAMP,
        CURRENT_TIMESTAMP
    )
    ON DUPLICATE KEY UPDATE
        id = id;

    -- --------------------------------------------------------
    -- 7. VERIFY UNIVERSITY RECORDS
    -- --------------------------------------------------------

    SELECT COUNT(*)
    INTO v_count
    FROM universities
    WHERE public_id IN (
        'UNI-FIX-0001',
        'UNI-FIX-0002',
        'UNI-FIX-0003',
        'UNI-FIX-0004'
    );

    IF v_count <> 4 THEN
        SIGNAL SQLSTATE '45000'
            SET MESSAGE_TEXT =
                'College seed failed: expected university records were not found.';
    END IF;

    -- Validate stable identifiers against expected values.
    IF EXISTS (
        SELECT 1
        FROM universities
        WHERE public_id = 'UNI-FIX-0001'
          AND slug <> 'demo-university-assam'
    ) THEN
        SIGNAL SQLSTATE '45000'
            SET MESSAGE_TEXT =
                'University identifier conflict: UNI-FIX-0001.';
    END IF;

    IF EXISTS (
        SELECT 1
        FROM universities
        WHERE public_id = 'UNI-FIX-0002'
          AND slug <> 'demo-university-west-bengal'
    ) THEN
        SIGNAL SQLSTATE '45000'
            SET MESSAGE_TEXT =
                'University identifier conflict: UNI-FIX-0002.';
    END IF;

    IF EXISTS (
        SELECT 1
        FROM universities
        WHERE public_id = 'UNI-FIX-0003'
          AND slug <> 'demo-university-uttar-pradesh'
    ) THEN
        SIGNAL SQLSTATE '45000'
            SET MESSAGE_TEXT =
                'University identifier conflict: UNI-FIX-0003.';
    END IF;

    IF EXISTS (
        SELECT 1
        FROM universities
        WHERE public_id = 'UNI-FIX-0004'
          AND slug <> 'demo-university-maharashtra'
    ) THEN
        SIGNAL SQLSTATE '45000'
            SET MESSAGE_TEXT =
                'University identifier conflict: UNI-FIX-0004.';
    END IF;

    -- --------------------------------------------------------
    -- 8. FICTIONAL COLLEGE RECORDS
    -- --------------------------------------------------------

    INSERT INTO colleges (
        public_id,
        university_id,
        name,
        slug,
        country,
        state,
        city,
        institution_type,
        description,
        is_active,
        created_at,
        updated_at
    )
    SELECT
        seed.public_id,
        university.id,
        seed.name,
        seed.slug,
        seed.country,
        seed.state,
        seed.city,
        seed.institution_type,
        seed.description,
        0,
        CURRENT_TIMESTAMP,
        CURRENT_TIMESTAMP
    FROM (
        SELECT
            'COL-FIX-0001' AS public_id,
            'UNI-FIX-0001' AS university_public_id,
            'Demo Government Medical College Guwahati' AS name,
            'demo-medical-college-guwahati' AS slug,
            'India' AS country,
            'Assam' AS state,
            'Guwahati' AS city,
            'medical' AS institution_type,
            'Fictional medical institution for development testing only.' AS description

        UNION ALL

        SELECT
            'COL-FIX-0002',
            'UNI-FIX-0002',
            'Demo Private Medical College Kolkata',
            'demo-private-medical-college-kolkata',
            'India',
            'West Bengal',
            'Kolkata',
            'medical',
            'Fictional medical institution for development testing only.'

        UNION ALL

        SELECT
            'COL-FIX-0003',
            'UNI-FIX-0003',
            'Demo Dental College Noida',
            'demo-dental-college-noida',
            'India',
            'Uttar Pradesh',
            'Noida',
            'dental',
            'Fictional dental institution for development testing only.'

        UNION ALL

        SELECT
            'COL-FIX-0004',
            'UNI-FIX-0003',
            'Demo AYUSH College New Delhi',
            'demo-ayush-college-delhi',
            'India',
            'Delhi',
            'New Delhi',
            'ayush',
            'Fictional AYUSH institution for development testing only.'

        UNION ALL

        SELECT
            'COL-FIX-0005',
            'UNI-FIX-0004',
            'Demo Paramedical Institute Pune',
            'demo-paramedical-institute-pune',
            'India',
            'Maharashtra',
            'Pune',
            'paramedical',
            'Fictional paramedical institution for development testing only.'
    ) AS seed

    INNER JOIN universities AS university
        ON university.public_id = seed.university_public_id

    ON DUPLICATE KEY UPDATE
        id = id;

    -- --------------------------------------------------------
    -- 9. VERIFY COLLEGE RECORDS
    -- --------------------------------------------------------

    SELECT COUNT(*)
    INTO v_count
    FROM colleges
    WHERE public_id IN (
        'COL-FIX-0001',
        'COL-FIX-0002',
        'COL-FIX-0003',
        'COL-FIX-0004',
        'COL-FIX-0005'
    );

    IF v_count <> 5 THEN
        SIGNAL SQLSTATE '45000'
            SET MESSAGE_TEXT =
                'College seed failed: expected college records were not found.';
    END IF;

    -- Validate stable college identifiers and relationships.
    IF EXISTS (
        SELECT 1
        FROM colleges
        WHERE public_id = 'COL-FIX-0001'
          AND (
              slug <> 'demo-medical-college-guwahati'
              OR is_active <> 0
          )
    ) THEN
        SIGNAL SQLSTATE '45000'
            SET MESSAGE_TEXT =
                'College identifier or activation conflict: COL-FIX-0001.';
    END IF;

    IF EXISTS (
        SELECT 1
        FROM colleges
        WHERE public_id = 'COL-FIX-0002'
          AND (
              slug <> 'demo-private-medical-college-kolkata'
              OR is_active <> 0
          )
    ) THEN
        SIGNAL SQLSTATE '45000'
            SET MESSAGE_TEXT =
                'College identifier or activation conflict: COL-FIX-0002.';
    END IF;

    IF EXISTS (
        SELECT 1
        FROM colleges
        WHERE public_id = 'COL-FIX-0003'
          AND (
              slug <> 'demo-dental-college-noida'
              OR is_active <> 0
          )
    ) THEN
        SIGNAL SQLSTATE '45000'
            SET MESSAGE_TEXT =
                'College identifier or activation conflict: COL-FIX-0003.';
    END IF;

    IF EXISTS (
        SELECT 1
        FROM colleges
        WHERE public_id = 'COL-FIX-0004'
          AND (
              slug <> 'demo-ayush-college-delhi'
              OR is_active <> 0
          )
    ) THEN
        SIGNAL SQLSTATE '45000'
            SET MESSAGE_TEXT =
                'College identifier or activation conflict: COL-FIX-0004.';
    END IF;

    IF EXISTS (
        SELECT 1
        FROM colleges
        WHERE public_id = 'COL-FIX-0005'
          AND (
              slug <> 'demo-paramedical-institute-pune'
              OR is_active <> 0
          )
    ) THEN
        SIGNAL SQLSTATE '45000'
            SET MESSAGE_TEXT =
                'College identifier or activation conflict: COL-FIX-0005.';
    END IF;

    -- --------------------------------------------------------
    -- 10. COMMIT
    -- --------------------------------------------------------

    COMMIT;

END$$

DELIMITER ;

-- ============================================================
-- 11. EXECUTION
-- ============================================================

CALL medorbits_seed_colleges();

-- Remove the temporary procedure after successful execution.
DROP PROCEDURE IF EXISTS medorbits_seed_colleges;

-- ============================================================
-- END
-- ============================================================
