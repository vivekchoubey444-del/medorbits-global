package com.medorbits.app;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertNotNull;
import static org.junit.Assert.assertTrue;

import org.junit.Test;

/**
 * MedOrbits Global
 *
 * Package identity and application metadata unit tests.
 *
 * Validates:
 * - Android application namespace.
 * - Application ID.
 * - Application version.
 * - Application version code.
 * - Application environment.
 * - BuildConfig metadata integrity.
 */
public class PackageIdentityTest {

    private static final String EXPECTED_APPLICATION_ID =
            "com.medorbits.app";

    private static final String EXPECTED_NAMESPACE =
            "com.medorbits.app";

    private static final String EXPECTED_VERSION_NAME =
            "3.2.2";

    private static final int EXPECTED_VERSION_CODE = 1;

    private static final String ENVIRONMENT_DEVELOPMENT =
            "development";

    private static final String ENVIRONMENT_PRODUCTION =
            "production";

    @Test
    public void applicationIdUsesMedOrbitsPackage() {
        assertEquals(
                "Application ID must match the MedOrbits package.",
                EXPECTED_APPLICATION_ID,
                BuildConfig.APPLICATION_ID
        );
    }

    @Test
    public void namespaceUsesMedOrbitsPackage() {
        assertNotNull(
                "BuildConfig package must be available.",
                BuildConfig.class.getPackage()
        );

        assertEquals(
                "Android namespace must match the expected package.",
                EXPECTED_NAMESPACE,
                BuildConfig.class.getPackage().getName()
        );
    }

    @Test
    public void versionNameIsConfigured() {
        assertEquals(
                "Application version must match the expected release.",
                EXPECTED_VERSION_NAME,
                BuildConfig.VERSION_NAME
        );
    }

    @Test
    public void versionCodeIsPositive() {
        assertTrue(
                "Application version code must be positive.",
                BuildConfig.VERSION_CODE > 0
        );
    }

    @Test
    public void versionCodeMatchesExpectedInitialRelease() {
        assertEquals(
                "Application version code must match the configured release.",
                EXPECTED_VERSION_CODE,
                BuildConfig.VERSION_CODE
        );
    }

    @Test
    public void buildConfigContainsApplicationIdentity() {
        assertNotNull(
                "Application ID must not be null.",
                BuildConfig.APPLICATION_ID
        );

        assertTrue(
                "Application ID must not be empty.",
                !BuildConfig.APPLICATION_ID.trim().isEmpty()
        );

        assertNotNull(
                "Version name must not be null.",
                BuildConfig.VERSION_NAME
        );

        assertTrue(
                "Version name must not be empty.",
                !BuildConfig.VERSION_NAME.trim().isEmpty()
        );

        assertTrue(
                "Version code must be positive.",
                BuildConfig.VERSION_CODE > 0
        );
    }

    @Test
    public void applicationEnvironmentIsDefined() {
        assertNotNull(
                "Application environment must be configured.",
                BuildConfig.APP_ENVIRONMENT
        );

        assertTrue(
                "Application environment must be development or production.",
                ENVIRONMENT_DEVELOPMENT.equals(
                        BuildConfig.APP_ENVIRONMENT
                ) || ENVIRONMENT_PRODUCTION.equals(
                        BuildConfig.APP_ENVIRONMENT
                )
        );
    }
}