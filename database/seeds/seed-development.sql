-- =============================================================================
-- MedOrbits Global -- Development Seed Orchestrator
-- File: database/seeds/seed-development.sql
-- Database: MySQL 8.0.16+
-- Engine: InnoDB
-- Version: 1.0.0
--
-- Purpose:
--   Coordinate baseline development seed scripts.
--
-- Executes:
--   1. seed-roles.sql
--   2. seed-courses.sql
--   3. seed-colleges.sql
--
-- Does not execute:
--   seed-demo-data.sql
--   Demo applicant provisioning must happen separately.
--
-- SAFETY:
--   Development/test databases only.
--   Requires explicit session-level opt-in.
--   Run using the MySQL command-line client.
-- =============================================================================

DELIMITER $$

DROP PROCEDURE IF EXISTS seed_medorbits_development$$

CREATE PROCEDURE seed_medorbits_development()
SQL SECURITY INVOKER
MODIFIES SQL DATA
BEGIN
    DECLARE v_database VARCHAR(64);
    DECLARE v_allow_seed INT DEFAULT 0;
    DECLARE v_count INT DEFAULT 0;

    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        RESIGNAL;
    END;

    -- Validate selected database.
    SET v_database = DATABASE();

    IF v_database IS NULL
       OR v_database NOT REGEXP
          '(^|_)(dev|development|test|testing)$' THEN
        SIGNAL SQLSTATE '45000'
            SET MESSAGE_TEXT =
                'Development seed blocked: development/test database required.';
    END IF;

    -- Validate explicit opt-in.
    SET v_allow_seed = COALESCE(
        @medorbits_allow_development_seed,
        0
    );

    IF v_allow_seed <> 1 THEN
        SIGNAL SQLSTATE '45000'
            SET MESSAGE_TEXT =
                'Development seed blocked: session opt-in required.';
    END IF;

    -- Validate seed files are available to the MySQL client.
    -- Actual SOURCE execution is performed outside this procedure.

    SELECT COUNT(*)
    INTO v_count
    FROM information_schema.tables
    WHERE table_schema = v_database
      AND table_name IN (
          'roles',
          'permissions',
          'role_permissions',
          'user_roles',
          'courses',
          'universities',
          'colleges'
      )
      AND engine = 'InnoDB'
      AND table_type = 'BASE TABLE';

    IF v_count <> 7 THEN
        SIGNAL SQLSTATE '45000'
            SET MESSAGE_TEXT =
                'Development seed blocked: required InnoDB tables are missing.';
    END IF;

END$$

DELIMITER ;

-- =============================================================================
-- INITIAL VALIDATION
-- =============================================================================

CALL seed_medorbits_development();

DROP PROCEDURE IF EXISTS seed_medorbits_development;

-- =============================================================================
-- EXECUTE BASELINE SEEDS
-- =============================================================================
-- SOURCE is a MySQL client directive, not SQL.
-- These scripts execute in the same client session and retain the opt-in.
-- =============================================================================

SOURCE database/seeds/seed-roles.sql;
SOURCE database/seeds/seed-courses.sql;
SOURCE database/seeds/seed-colleges.sql;

-- =============================================================================
-- END
-- =============================================================================
