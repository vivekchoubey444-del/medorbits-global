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
 * - Application metadata conventions.
 */
public class PackageIdentityTest {

    private static final String EXPECTED_APPLICATION_ID =
            "com.medorbits.app";

    private static final String EXPECTED_NAMESPACE =
            "com.medorbits.app";

    private static final String EXPECTED_VERSION_NAME =
            "3.2.2";

    private static final int EXPECTED_VERSION_CODE = 1;

    @Test
    public void applicationIdUsesMedOrbitsPackage() {
        assertEquals(
                EXPECTED_APPLICATION_ID,
                BuildConfig.APPLICATION_ID
        );
    }

    @Test
    public void namespaceUsesMedOrbitsPackage() {
        assertEquals(
                EXPECTED_NAMESPACE,
                BuildConfig.class.getPackage().getName()
        );
    }

    @Test
    public void versionNameIsConfigured() {
        assertEquals(
                EXPECTED_VERSION_NAME,
                BuildConfig.VERSION_NAME
        );
    }

    @Test
    public void versionCodeIsPositive() {
        assertTrue(
                BuildConfig.VERSION_CODE > 0
        );
    }

    @Test
    public void versionCodeMatchesExpectedInitialRelease() {
        assertEquals(
                EXPECTED_VERSION_CODE,
                BuildConfig.VERSION_CODE
        );
    }

    @Test
    public void buildConfigContainsApplicationIdentity() {
        assertNotNull(BuildConfig.APPLICATION_ID);
        assertNotNull(BuildConfig.VERSION_NAME);
        assertTrue(BuildConfig.VERSION_CODE > 0);
    }

    @Test
    public void applicationEnvironmentIsDefined() {
        assertNotNull(BuildConfig.APP_ENVIRONMENT);
        assertTrue(
                BuildConfig.APP_ENVIRONMENT.equals("development")
                || BuildConfig.APP_ENVIRONMENT.equals("production")
        );
    }
}
