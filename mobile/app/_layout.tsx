import { Stack } from "expo-router";
import {
  Platform,
  StatusBar,
  StyleSheet,
  View,
} from "react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";

const COLORS = {
  background: "#F7F1EF",
  surface: "#FFF9F6",
  primary: "#762E42",
  border: "#EADBD9",
};

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <View style={styles.root}>
        <StatusBar
          barStyle="dark-content"
          backgroundColor={COLORS.background}
          translucent={false}
        />

        <Stack
          initialRouteName="(tabs)"
          screenOptions={{
            headerShown: false,
            contentStyle: {
              backgroundColor: COLORS.background,
            },
            animation: Platform.OS === "ios" ? "default" : "fade",
            gestureEnabled: true,
            freezeOnBlur: true,
          }}
        >
          {/* Main application */}
          <Stack.Screen
            name="(tabs)"
            options={{
              headerShown: false,
              animation: "fade",
            }}
          />

          {/* Authentication */}
          <Stack.Screen
            name="(auth)/login"
            options={{
              headerShown: false,
              presentation: "card",
              animation: "slide_from_right",
            }}
          />

          <Stack.Screen
            name="(auth)/register"
            options={{
              headerShown: false,
              presentation: "card",
              animation: "slide_from_right",
            }}
          />

          <Stack.Screen
            name="(auth)/forgot-password"
            options={{
              headerShown: false,
              presentation: "card",
              animation: "slide_from_right",
            }}
          />

          {/* Application details */}
          <Stack.Screen
            name="applications/[id]"
            options={{
              headerShown: false,
              presentation: "card",
              animation: "slide_from_right",
            }}
          />

          {/* Settings */}
          <Stack.Screen
            name="settings/index"
            options={{
              headerShown: false,
              presentation: "card",
              animation: "slide_from_right",
            }}
          />

          {/* Not found */}
          <Stack.Screen
            name="+not-found"
            options={{
              headerShown: false,
              presentation: "card",
            }}
          />
        </Stack>
      </View>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: COLORS.background,
  },
});
