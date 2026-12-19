package in.medorbits.app;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertNotNull;
import static org.junit.Assert.assertTrue;

import org.junit.Test;

import com.medorbits.global.BuildConfig;

/**
 * MedOrbits Global -- Android Package Identity Test
 *
 * File:
 * mobile/android/app/src/test/java/in/medorbits/app/PackageIdentityTest.java
 *
 * Version: 3.2.2
 *
 * Purpose:
 * - Validate the Android application ID.
 * - Validate the generated BuildConfig identity.
 * - Verify the application version.
 * - Prevent accidental package identity changes.
 *
 * These are local JVM tests and do not require an emulator.
 */
public class PackageIdentityTest {

    private static final String EXPECTED_APPLICATION_ID =
            "com.medorbits.global";

    private static final String EXPECTED_VERSION_NAME =
            "3.2.2";

    private static final int EXPECTED_VERSION_CODE = 1;

    /**
     * Verify the Android application ID.
     */
    @Test
    public void applicationIdMustBeCorrect() {
        assertEquals(
                "Unexpected Android application ID",
                EXPECTED_APPLICATION_ID,
                BuildConfig.APPLICATION_ID
        );
    }

    /**
     * Verify that the application ID is not empty.
     */
    @Test
    public void applicationIdMustNotBeEmpty() {
        assertNotNull(BuildConfig.APPLICATION_ID);

        assertTrue(
                "Application ID must not be empty",
                !BuildConfig.APPLICATION_ID.trim().isEmpty()
        );
    }

    /**
     * Verify the application version name.
     */
    @Test
    public void versionNameMustBeCorrect() {
        assertEquals(
                "Unexpected application version",
                EXPECTED_VERSION_NAME,
                BuildConfig.VERSION_NAME
        );
    }

    /**
     * Verify the application version code.
     */
    @Test
    public void versionCodeMustBeCorrect() {
        assertEquals(
                "Unexpected application version code",
                EXPECTED_VERSION_CODE,
                BuildConfig.VERSION_CODE
        );
    }

    /**
     * Verify the application ID uses the expected namespace.
     */
    @Test
    public void applicationIdMustUseMedorbitsNamespace() {
        assertTrue(
                "Application ID must use the MedOrbits namespace",
                BuildConfig.APPLICATION_ID.startsWith(
                        "com.medorbits."
                )
        );
    }
}
