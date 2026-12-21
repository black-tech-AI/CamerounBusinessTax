
import { Tabs } from 'expo-router';
import { MaterialCommunityIcons } from '@expo/vector-icons';

const COLORS = {
  active: '#E8325F',
  inactive: '#888888',
};

export default function TabsLayout() {
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: COLORS.active,
        tabBarInactiveTintColor: COLORS.inactive,
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: 'Accueil',
          tabBarIcon: ({ focused, size }) => (
            <MaterialCommunityIcons
              name="home-outline"
              color={focused ? COLORS.active : COLORS.inactive}
              size={size}
            />
          ),
        }}
      />

      <Tabs.Screen
        name="profile"
        options={{
          title: 'Profil',
          tabBarIcon: ({ focused, size }) => (
            <MaterialCommunityIcons
              name="account-outline"
              color={focused ? COLORS.active : COLORS.inactive}
              size={size}
            />
          ),
        }}
      />

      <Tabs.Screen
        name="settings"
        options={{
          title: 'Paramètres',
          tabBarIcon: ({ focused, size }) => (
            <MaterialCommunityIcons
              name="cog-outline"
              color={focused ? COLORS.active : COLORS.inactive}
              size={size}
            />
          ),
        }}
      />

      <Tabs.Screen
        name="notifications"
        options={{
          title: 'Notifications',
          tabBarIcon: ({ focused, size }) => (
            <MaterialCommunityIcons
              name="bell-outline"
              color={focused ? COLORS.active : COLORS.inactive}
              size={size}
            />
          ),
        }}
      />
    </Tabs>
  );
}
