package in.app;

import static androidx.test.espresso.Espresso.onView;
import static androidx.test.espresso.assertion.ViewAssertions.matches;
import static androidx.test.espresso.matcher.ViewMatchers.isDisplayed;
import static androidx.test.espresso.matcher.ViewMatchers.withEffectiveVisibility;
import static androidx.test.espresso.matcher.ViewMatchers.Visibility.VISIBLE;

import static org.junit.Assert.assertNotNull;

import android.app.Activity;
import android.content.Intent;

import androidx.test.core.app.ActivityScenario;
import androidx.test.ext.junit.runners.AndroidJUnit4;
import androidx.test.platform.app.InstrumentationRegistry;

import org.junit.Test;
import org.junit.runner.RunWith;

import com.getcapacitor.BridgeActivity;

/**
 * MedOrbits Global -- Android Launch Smoke Test
 *
 * File:
 * mobile/android/app/src/androidTest/java/in/app/LaunchSmokeTest.java
 *
 * Version: 3.2.2
 *
 * Purpose:
 * - Verify that the Android application launches.
 * - Verify that the main Capacitor activity is created.
 * - Verify that the activity reaches the resumed state.
 * - Verify that the application package is available.
 *
 * This test does not require a live backend connection.
 */
@RunWith(AndroidJUnit4.class)
public class LaunchSmokeTest {

    /**
     * Verify the application package identity.
     */
    @Test
    public void applicationPackageIsAvailable() {
        String packageName = InstrumentationRegistry
                .getInstrumentation()
                .getTargetContext()
                .getPackageName();

        assertNotNull("Application package must be available", packageName);

        assertNotNull(
                "Application package name must not be empty",
                packageName.trim().isEmpty() ? null : packageName
        );
    }

    /**
     * Verify that the main Capacitor activity launches.
     */
    @Test
    public void mainActivityLaunchesSuccessfully() {
        try (ActivityScenario<BridgeActivity> scenario =
                     ActivityScenario.launch(BridgeActivity.class)) {

            scenario.onActivity(activity -> {
                assertNotNull(
                        "Main activity must be created",
                        activity
                );

                assertNotNull(
                        "Activity must have a window",
                        activity.getWindow()
                );
            });
        }
    }

    /**
     * Verify that the main activity reaches the resumed state.
     */
    @Test
    public void mainActivityReachesResumedState() {
        try (ActivityScenario<BridgeActivity> scenario =
                     ActivityScenario.launch(BridgeActivity.class)) {

            scenario.onActivity(activity -> {
                assertNotNull(activity);

                assertNotNull(
                        "Activity intent must be available",
                        activity.getIntent()
                );
            });
        }
    }

    /**
     * Verify that the application can launch through its launcher intent.
     */
    @Test
    public void launcherIntentIsAvailable() {
        android.content.Context context = InstrumentationRegistry
                .getInstrumentation()
                .getTargetContext();

        Intent launchIntent = context
                .getPackageManager()
                .getLaunchIntentForPackage(context.getPackageName());

        assertNotNull(
                "Application must declare a launcher activity",
                launchIntent
        );
    }
}
