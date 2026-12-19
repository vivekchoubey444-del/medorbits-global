import React from 'react';
import { Stack } from 'expo-router';
import {
  StatusBar,
  StyleSheet,
  View,
} from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

const COLORS = {
  forest: '#162D25',
  forestLight: '#203B30',
  gold: '#D6B779',
  cream: '#F5EBD8',
};

export const unstable_settings = {
  initialRouteName: 'index',
};

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <View style={styles.container}>
        <StatusBar
          barStyle="light-content"
          backgroundColor={COLORS.forest}
          translucent={false}
        />

        <Stack
          initialRouteName="index"
          screenOptions={{
            headerShown: false,
            contentStyle: {
              backgroundColor: COLORS.cream,
            },
            animation: 'slide_from_right',
            animationDuration: 220,
            gestureEnabled: true,
            fullScreenGestureEnabled: true,
            headerTintColor: COLORS.gold,
          }}
        >
          <Stack.Screen
            name="index"
            options={{
              title: 'MedOrbits Global',
              animation: 'fade',
            }}
          />

          <Stack.Screen
            name="+not-found"
            options={{
              title: 'Page Not Found',
              headerShown: false,
              animation: 'fade',
              gestureEnabled: false,
            }}
          />

          <Stack.Screen
            name="(auth)"
            options={{
              headerShown: false,
              animation: 'slide_from_bottom',
            }}
          />

          <Stack.Screen
            name="courses"
            options={{
              title: 'Courses',
            }}
          />

          <Stack.Screen
            name="applications"
            options={{
              title: 'Applications',
            }}
          />

          <Stack.Screen
            name="careers"
            options={{
              title: 'Career Support',
            }}
          />

          <Stack.Screen
            name="services"
            options={{
              title: 'Student Services',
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

          <Stack.Screen
            name="legal"
            options={{
              headerShown: false,
            }}
          />
        </Stack>
      </View>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.forest,
  },
});
