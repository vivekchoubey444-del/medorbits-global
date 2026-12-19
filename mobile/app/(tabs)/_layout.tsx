import React from 'react';
import {
  Platform,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Tabs } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';

const COLORS = {
  forest: '#162D25',
  forestLight: '#203B30',
  gold: '#D6B779',
  cream: '#F5EBD8',
  sand: '#E8DDC9',
  muted: '#857E70',
};

type TabIconProps = {
  symbol: string;
  focused: boolean;
};

function TabIcon({ symbol, focused }: TabIconProps) {
  return (
    <View
      style={[
        styles.iconContainer,
        focused && styles.iconContainerActive,
      ]}
    >
      <Text
        style={[
          styles.iconText,
          focused && styles.iconTextActive,
        ]}
      >
        {symbol}
      </Text>
    </View>
  );
}

function TabLabel({
  title,
  focused,
}: {
  title: string;
  focused: boolean;
}) {
  return (
    <Text
      style={[
        styles.tabLabel,
        focused && styles.tabLabelActive,
      ]}
    >
      {title}
    </Text>
  );
}

export default function TabsLayout() {
  return (
    <SafeAreaView
      style={styles.safeArea}
      edges={['bottom']}
    >
      <Tabs
        initialRouteName="index"
        screenOptions={{
          headerShown: false,
          tabBarActiveTintColor: COLORS.gold,
          tabBarInactiveTintColor: COLORS.muted,
          tabBarHideOnKeyboard: true,
          tabBarShowLabel: true,
          tabBarLabelPosition: 'below-icon',
          tabBarStyle: styles.tabBar,
          tabBarItemStyle: styles.tabBarItem,
          tabBarLabelStyle: styles.tabBarLabel,
          sceneStyle: styles.scene,
          animation: 'shift',
        }}
      >
        <Tabs.Screen
          name="index"
          options={{
            title: 'Home',
            tabBarLabel: ({ focused }) => (
              <TabLabel title="Home" focused={focused} />
            ),
            tabBarIcon: ({ focused }) => (
              <TabIcon symbol="⌂" focused={focused} />
            ),
          }}
        />

        <Tabs.Screen
          name="courses"
          options={{
            title: 'Courses',
            tabBarLabel: ({ focused }) => (
              <TabLabel title="Courses" focused={focused} />
            ),
            tabBarIcon: ({ focused }) => (
              <TabIcon symbol="▤" focused={focused} />
            ),
          }}
        />

        <Tabs.Screen
          name="admissions"
          options={{
            title: 'Admissions',
            tabBarLabel: ({ focused }) => (
              <TabLabel title="Admissions" focused={focused} />
            ),
            tabBarIcon: ({ focused }) => (
              <TabIcon symbol="✚" focused={focused} />
            ),
          }}
        />

        <Tabs.Screen
          name="applications"
          options={{
            title: 'Applications',
            tabBarLabel: ({ focused }) => (
              <TabLabel title="Applications" focused={focused} />
            ),
            tabBarIcon: ({ focused }) => (
              <TabIcon symbol="▣" focused={focused} />
            ),
          }}
        />

        <Tabs.Screen
          name="careers"
          options={{
            title: 'Careers',
            tabBarLabel: ({ focused }) => (
              <TabLabel title="Careers" focused={focused} />
            ),
            tabBarIcon: ({ focused }) => (
              <TabIcon symbol="◇" focused={focused} />
            ),
          }}
        />

        <Tabs.Screen
          name="profile"
          options={{
            title: 'Profile',
            tabBarLabel: ({ focused }) => (
              <TabLabel title="Profile" focused={focused} />
            ),
            tabBarIcon: ({ focused }) => (
              <TabIcon symbol="◎" focused={focused} />
            ),
          }}
        />
      </Tabs>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: COLORS.forest,
  },

  scene: {
    backgroundColor: COLORS.cream,
  },

  tabBar: {
    backgroundColor: COLORS.forest,
    borderTopColor: `${COLORS.gold}45`,
    borderTopWidth: StyleSheet.hairlineWidth,
    height: Platform.OS === 'ios' ? 82 : 66,
    paddingTop: 7,
    paddingBottom: Platform.OS === 'ios' ? 19 : 7,
    elevation: 12,
    shadowColor: '#000000',
    shadowOffset: {
      width: 0,
      height: -3,
    },
    shadowOpacity: 0.12,
    shadowRadius: 8,
  },

  tabBarItem: {
    paddingVertical: 1,
  },

  tabBarLabel: {
    fontSize: 9,
    fontWeight: '700',
    marginTop: 2,
  },

  iconContainer: {
    width: 34,
    height: 29,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },

  iconContainerActive: {
    backgroundColor: COLORS.forestLight,
    borderWidth: 1,
    borderColor: `${COLORS.gold}65`,
  },

  iconText: {
    color: COLORS.muted,
    fontSize: 19,
    fontWeight: '800',
  },

  iconTextActive: {
    color: COLORS.gold,
  },

  tabLabel: {
    color: COLORS.muted,
    fontSize: 9,
    fontWeight: '700',
  },

  tabLabelActive: {
    color: COLORS.gold,
    fontWeight: '900',
  },
});
