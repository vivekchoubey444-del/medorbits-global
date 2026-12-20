package com.medorbits.app;

import static org.junit.Assert.assertNotNull;
import static org.junit.Assert.assertTrue;

import android.view.View;
import android.view.Window;

import androidx.test.ext.junit.runners.AndroidJUnit4;
import androidx.test.rule.ActivityScenarioRule;

import com.getcapacitor.BridgeActivity;

import org.junit.Rule;
import org.junit.Test;
import org.junit.runner.RunWith;

/**
 * MedOrbits Global
 *
 * Android application launch smoke tests.
 *
 * Verifies that:
 * - The application launches successfully.
 * - The Capacitor host activity is available.
 * - The application window is initialized.
 * - The activity content view is attached.
 * - The activity remains in a valid lifecycle state.
 */
@RunWith(AndroidJUnit4.class)
public class LaunchSmokeTest {

    @Rule
    public ActivityScenarioRule<BridgeActivity> activityRule =
            new ActivityScenarioRule<>(BridgeActivity.class);

    @Test
    public void applicationLaunchesSuccessfully() {
        activityRule.getScenario().onActivity(activity -> {
            assertNotNull("Activity must be available", activity);
            assertNotNull("Activity window must be available", activity.getWindow());
            assertNotNull("Activity decor view must be available",
                    activity.getWindow().getDecorView());
        });
    }

    @Test
    public void applicationWindowIsAvailable() {
        activityRule.getScenario().onActivity(activity -> {
            Window window = activity.getWindow();

            assertNotNull("Application window must exist", window);

            View decorView = window.getDecorView();

            assertNotNull("Application decor view must exist", decorView);
            assertTrue(
                    "Application decor view must be attached",
                    decorView.isAttachedToWindow()
            );
        });
    }

    @Test
    public void applicationActivityIsResumed() {
        activityRule.getScenario().onActivity(activity -> {
            assertTrue(
                    "Application activity must be resumed",
                    activity.getLifecycle().getCurrentState()
                            .isAtLeast(
                                    androidx.lifecycle.Lifecycle.State.RESUMED
                            )
            );
        });
    }
}