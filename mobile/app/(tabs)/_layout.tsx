import { Tabs } from "expo-router";
import { Platform, StyleSheet, Text, View } from "react-native";

type TabIconProps = {
  symbol: string;
  color: string;
  focused: boolean;
};

function TabIcon({ symbol, color, focused }: TabIconProps) {
  return (
    <View style={[styles.iconContainer, focused && styles.iconFocused]}>
      <Text style={[styles.iconText, { color }]}>{symbol}</Text>
    </View>
  );
}

export default function TabsLayout() {
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: "#762E42",
        tabBarInactiveTintColor: "#9B8D8F",
        tabBarHideOnKeyboard: true,
        tabBarLabelStyle: styles.tabLabel,
        tabBarStyle: styles.tabBar,
        tabBarItemStyle: styles.tabItem,
        tabBarBackground: () => <View style={styles.tabBackground} />,
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: "Home",
          tabBarLabel: "Home",
          tabBarIcon: ({ color, focused }) => (
            <TabIcon symbol="⌂" color={color} focused={focused} />
          ),
          tabBarAccessibilityLabel: "Home tab",
        }}
      />

      <Tabs.Screen
        name="colleges"
        options={{
          title: "Colleges",
          tabBarLabel: "Colleges",
          tabBarIcon: ({ color, focused }) => (
            <TabIcon symbol="▤" color={color} focused={focused} />
          ),
          tabBarAccessibilityLabel: "Colleges tab",
        }}
      />

      <Tabs.Screen
        name="admissions"
        options={{
          title: "Admissions",
          tabBarLabel: "Admissions",
          tabBarIcon: ({ color, focused }) => (
            <TabIcon symbol="▣" color={color} focused={focused} />
          ),
          tabBarAccessibilityLabel: "Admissions tab",
        }}
      />

      <Tabs.Screen
        name="careers"
        options={{
          title: "Careers",
          tabBarLabel: "Careers",
          tabBarIcon: ({ color, focused }) => (
            <TabIcon symbol="▥" color={color} focused={focused} />
          ),
          tabBarAccessibilityLabel: "Careers tab",
        }}
      />

      <Tabs.Screen
        name="profile"
        options={{
          title: "Profile",
          tabBarLabel: "Profile",
          tabBarIcon: ({ color, focused }) => (
            <TabIcon symbol="◉" color={color} focused={focused} />
          ),
          tabBarAccessibilityLabel: "Profile tab",
        }}
      />
    </Tabs>
  );
}

const styles = StyleSheet.create({
  tabBar: {
    position: "absolute",
    height: Platform.OS === "ios" ? 86 : 70,
    paddingTop: 9,
    paddingBottom: Platform.OS === "ios" ? 23 : 9,
    paddingHorizontal: 5,
    backgroundColor: "transparent",
    borderTopWidth: 1,
    borderTopColor: "#EADBD9",
    elevation: 0,
    shadowColor: "#35252A",
    shadowOffset: {
      width: 0,
      height: -4,
    },
    shadowOpacity: 0.06,
    shadowRadius: 12,
  },
  tabBackground: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: "#FFF9F6",
  },
  tabItem: {
    paddingVertical: 2,
  },
  tabLabel: {
    fontSize: 10,
    fontWeight: "700",
    marginTop: 2,
  },
  iconContainer: {
    width: 34,
    height: 29,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
  },
  iconFocused: {
    backgroundColor: "#F0E1E3",
  },
  iconText: {
    fontSize: 21,
    fontWeight: "700",
    lineHeight: 25,
  },
});
