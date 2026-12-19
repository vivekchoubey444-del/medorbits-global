-- =============================================================================
-- MedOrbits Global -- Seed Demo Application
-- File: database/seeds/seed-demo-data.sql
-- Database: MySQL 8.0.16+
-- Engine: InnoDB
--
-- Purpose:
--   Create one synthetic draft application for an existing demo applicant.
--
-- Requires:
--   users
--   courses
--   colleges
--   applications
--
-- Expected demo user:
--   demo-applicant@example.invalid
--
-- SAFETY:
--   Development/test databases only.
--   Requires explicit session opt-in.
--   Does not create users or activate institutions.
--   Does not trigger external workflows.
-- =============================================================================

DELIMITER $$

DROP PROCEDURE IF EXISTS seed_medorbits_demo_data$$

CREATE PROCEDURE seed_medorbits_demo_data()
SQL SECURITY INVOKER
MODIFIES SQL DATA
BEGIN
    DECLARE v_database VARCHAR(64);
    DECLARE v_user_id BIGINT DEFAULT NULL;
    DECLARE v_course_id BIGINT DEFAULT NULL;
    DECLARE v_college_id BIGINT DEFAULT NULL;
    DECLARE v_count INT DEFAULT 0;

    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        ROLLBACK;
        RESIGNAL;
    END;

    -- Environment protection
    SET v_database = DATABASE();

    IF v_database IS NULL
       OR v_database NOT REGEXP
          '(^|_)(dev|development|test|testing)$' THEN
        SIGNAL SQLSTATE '45000'
            SET MESSAGE_TEXT =
                'Demo seed blocked: development/test database required.';
    END IF;

    IF COALESCE(@medorbits_allow_development_seed, 0) <> 1 THEN
        SIGNAL SQLSTATE '45000'
            SET MESSAGE_TEXT =
                'Demo seed blocked: development seed opt-in required.';
    END IF;

    -- Dependency validation
    SELECT COUNT(*)
    INTO v_count
    FROM information_schema.tables
    WHERE table_schema = v_database
      AND table_name IN (
          'users',
          'courses',
          'colleges',
          'applications'
      )
      AND engine = 'InnoDB'
      AND table_type = 'BASE TABLE';

    IF v_count <> 4 THEN
        SIGNAL SQLSTATE '45000'
            SET MESSAGE_TEXT =
                'Demo seed requires four InnoDB dependency tables.';
    END IF;

    START TRANSACTION;

    -- Find existing synthetic applicant.
    SELECT id
    INTO v_user_id
    FROM users
    WHERE email = 'demo-applicant@example.invalid'
    LIMIT 1
    FOR UPDATE;

    IF v_user_id IS NULL THEN
        SIGNAL SQLSTATE '45000'
            SET MESSAGE_TEXT =
                'Demo applicant does not exist. Provision the synthetic user first.';
    END IF;

    -- Find illustrative course.
    SELECT id
    INTO v_course_id
    FROM courses
    WHERE public_id = 'COURSE-MBBS-001'
      AND is_active = 0
    LIMIT 1;

    IF v_course_id IS NULL THEN
        SIGNAL SQLSTATE '45000'
            SET MESSAGE_TEXT =
                'Expected inactive demo MBBS course does not exist.';
    END IF;

    -- Find illustrative college.
    SELECT id
    INTO v_college_id
    FROM colleges
    WHERE public_id = 'COL-FIX-0001'
      AND is_active = 0
    LIMIT 1;

    IF v_college_id IS NULL THEN
        SIGNAL SQLSTATE '45000'
            SET MESSAGE_TEXT =
                'Expected inactive demo college does not exist.';
    END IF;

    -- Verify application prerequisites before inserting.
    SELECT COUNT(*)
    INTO v_count
    FROM information_schema.columns
    WHERE table_schema = v_database
      AND table_name = 'applications'
      AND column_name IN (
          'user_id',
          'course_id',
          'college_id',
          'application_number',
          'status',
          'created_at',
          'updated_at'
      );

    IF v_count <> 7 THEN
        SIGNAL SQLSTATE '45000'
            SET MESSAGE_TEXT =
                'Applications schema does not match expected seed columns.';
    END IF;

    -- Do not overwrite an existing demonstration application.
    SELECT COUNT(*)
    INTO v_count
    FROM applications
    WHERE application_number = 'DEMO-APPLICATION-0001';

    IF v_count > 0 THEN
        SIGNAL SQLSTATE '45000'
            SET MESSAGE_TEXT =
                'Demo application already exists. No changes made.';
    END IF;

    -- Insert one synthetic draft application.
    INSERT INTO applications (
        user_id,
        course_id,
        college_id,
        application_number,
        status,
        created_at,
        updated_at
    )
    VALUES (
        v_user_id,
        v_course_id,
        v_college_id,
        'DEMO-APPLICATION-0001',
        'draft',
        CURRENT_TIMESTAMP,
        CURRENT_TIMESTAMP
    );

    COMMIT;
END$$

DELIMITER ;

-- Execute
CALL seed_medorbits_demo_data();

-- Cleanup
DROP PROCEDURE IF EXISTS seed_medorbits_demo_data;

-- Verification
SELECT
    a.id,
    a.application_number,
    a.status,
    u.email AS applicant_email,
    c.name AS course_name,
    cl.name AS college_name
FROM applications AS a
JOIN users AS u
    ON u.id = a.user_id
JOIN courses AS c
    ON c.id = a.course_id
JOIN colleges AS cl
    ON cl.id = a.college_id
WHERE a.application_number = 'DEMO-APPLICATION-0001';

-- =============================================================================
-- END
-- =============================================================================
