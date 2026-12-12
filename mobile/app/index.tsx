import { Redirect } from "expo-router";

/**
 * MedOrbits application entry point.
 *
 * The main dashboard is maintained inside app/(tabs)/index.tsx.
 * This route forwards the root URL to the tab navigator.
 */
export default function AppIndex() {
  return <Redirect href="/(tabs)" />;
}
