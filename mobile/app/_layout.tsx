import React from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import {
  Stack,
  usePathname,
  useRouter,
} from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import {
  SafeAreaProvider,
} from 'react-native-safe-area-context';

const COLORS = {
  forest: '#162D25',
  forestLight: '#203B30',
  gold: '#D6B779',
  cream: '#F5EBD8',
  sand: '#E8DDC9',
};

const SCREEN_OPTIONS = {
  headerShown: false,
  animation: Platform.OS === 'ios' ? 'default' as const : 'fade_from_bottom' as const,
  contentStyle: {
    backgroundColor: COLORS.cream,
  },
  gestureEnabled: true,
};

function NavigationShell() {
  const pathname = usePathname();
  const router = useRouter();

  /*
   * Global navigation shell.
   *
   * Authentication and authorization must be enforced by a
   * dedicated session provider and protected route groups.
   * Hiding a screen or redirecting based only on a pathname
   * is not an authentication security boundary.
   */

  return (
    <View style={styles.container}>
      <StatusBar
        style="light"
        backgroundColor={COLORS.forest}
        translucent={false}
      />

      <Stack
        screenOptions={SCREEN_OPTIONS}
      >
        {/* Initial route */}

        <Stack.Screen
          name="index"
          options={{
            title: 'MedOrbits',
          }}
        />

        {/* Authentication */}

        <Stack.Screen
          name="(auth)"
          options={{
            headerShown: false,
            gestureEnabled: false,
          }}
        />

        {/* Main application */}

        <Stack.Screen
          name="(tabs)"
          options={{
            headerShown: false,
            gestureEnabled: false,
          }}
        />

        {/* Application management */}

        <Stack.Screen
          name="applications/index"
          options={{
            title: 'My Applications',
          }}
        />

        <Stack.Screen
          name="applications/[id]"
          options={{
            title: 'Application Details',
          }}
        />

        <Stack.Screen
          name="applications/[id]/documents"
          options={{
            title: 'Application Documents',
          }}
        />

        {/* Settings */}

        <Stack.Screen
          name="settings/index"
          options={{
            title: 'Settings',
          }}
        />

        <Stack.Screen
          name="settings/security"
          options={{
            title: 'Security',
          }}
        />

        {/* Profile and support */}

        <Stack.Screen
          name="profile"
          options={{
            title: 'My Profile',
          }}
        />

        <Stack.Screen
          name="support"
          options={{
            title: 'Support',
          }}
        />

        <Stack.Screen
          name="help"
          options={{
            title: 'Help Centre',
          }}
        />

        {/* Legal */}

        <Stack.Screen
          name="legal/privacy"
          options={{
            title: 'Privacy Policy',
          }}
        />

        <Stack.Screen
          name="legal/terms"
          options={{
            title: 'Terms of Service',
          }}
        />

        {/* Fallback */}

        <Stack.Screen
          name="+not-found"
          options={{
            title: 'Page Not Found',
          }}
        />
      </Stack>
    </View>
  );
}

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <NavigationShell />
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.cream,
  },
});
