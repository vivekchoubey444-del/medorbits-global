package in.medorbits.app;

import android.os.Bundle;
import android.util.Log;

import com.getcapacitor.BridgeActivity;

/**
 * =============================================================================
 * MEDORBITS GLOBAL -- MAIN ANDROID ACTIVITY
 *
 * File: mobile/android/app/src/main/java/in/medorbits/app/MainActivity.java
 * Version: 3.2.2
 *
 * Framework: Capacitor 7
 * Platform: Android
 *
 * Responsibilities:
 * - Initialize the Capacitor bridge.
 * - Launch the MedOrbits web application.
 * - Handle Android activity lifecycle.
 * - Provide a native integration entry point.
 * =============================================================================
 */
public class MainActivity extends BridgeActivity {

    private static final String TAG = "MedOrbitsMainActivity";

    /**
     * Initialize the main application activity.
     *
     * Capacitor initializes its bridge through super.onCreate().
     */
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        Log.i(TAG, "MedOrbits Global activity initialized.");
    }

    /**
     * Activity resumed.
     */
    @Override
    protected void onResume() {
        super.onResume();

        Log.d(TAG, "Application activity resumed.");
    }

    /**
     * Activity paused.
     */
    @Override
    protected void onPause() {
        super.onPause();

        Log.d(TAG, "Application activity paused.");
    }

    /**
     * Activity destroyed.
     */
    @Override
    protected void onDestroy() {
        Log.d(TAG, "Application activity destroyed.");

        super.onDestroy();
    }
}
