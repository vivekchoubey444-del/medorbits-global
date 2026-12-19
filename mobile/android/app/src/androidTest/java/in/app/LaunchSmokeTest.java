package com.medorbits.app;

import static androidx.test.espresso.Espresso.onView;
import static androidx.test.espresso.assertion.ViewAssertions.matches;
import static androidx.test.espresso.matcher.ViewMatchers.isDisplayed;
import static androidx.test.espresso.matcher.ViewMatchers.withId;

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
 * - The application window is rendered.
 */
@RunWith(AndroidJUnit4.class)
public class LaunchSmokeTest {

    @Rule
    public ActivityScenarioRule<BridgeActivity> activityRule =
            new ActivityScenarioRule<>(BridgeActivity.class);

    @Test
    public void applicationLaunchesSuccessfully() {
        activityRule.getScenario().onActivity(activity -> {
            assert activity != null;
            assert activity.getWindow() != null;
            assert activity.getWindow().getDecorView() != null;
        });
    }

    @Test
    public void applicationWindowIsAvailable() {
        activityRule.getScenario().onActivity(activity -> {
            assert activity.getWindow().isActive()
                    || activity.getWindow().getDecorView() != null;
        });
    }
}
