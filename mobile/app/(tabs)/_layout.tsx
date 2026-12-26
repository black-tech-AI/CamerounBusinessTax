import { Redirect, Tabs } from 'expo-router';
import React from 'react';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import LoadingScreen from '../../src/features/auth/components/LoadingScreen';
import { useAppSelector } from '../../src/store/authHooks';
import { COLORS } from '../../src/theme';

export default function TabsLayout() {
  const { hydrated, isAuthenticated } = useAppSelector((state) => state.auth);

  if (!hydrated) return <LoadingScreen autoRedirect={false} />;
  if (!isAuthenticated) return <Redirect href="/(auth)/login" />;

  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: COLORS.lightPrimary,
        tabBarInactiveTintColor: COLORS.lightOnSurfaceVariant,
        tabBarStyle: { backgroundColor: COLORS.lightSurfaceBright },
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: 'Accueil',
          tabBarIcon: ({ color, size }) => (
            <MaterialCommunityIcons name="home-outline" color={typeof color === 'string' ? color : undefined} size={size} />
          ),
        }}
      />
      <Tabs.Screen
        name="businesses"
        options={{
          title: 'Entreprises',
          tabBarIcon: ({ color, size }) => (
            <MaterialCommunityIcons name="storefront-outline" color={typeof color === 'string' ? color : undefined} size={size} />
          ),
        }}
      />
      <Tabs.Screen
        name="notifications"
        options={{
          title: 'Alertes',
          tabBarIcon: ({ color, size }) => (
            <MaterialCommunityIcons name="bell-outline" color={typeof color === 'string' ? color : undefined} size={size} />
          ),
        }}
      />
      <Tabs.Screen
        name="profile"
        options={{
          title: 'Profil',
          tabBarIcon: ({ color, size }) => (
            <MaterialCommunityIcons name="account-outline" color={typeof color === 'string' ? color : undefined} size={size} />
          ),
        }}
      />
      <Tabs.Screen
        name="settings"
        options={{
          title: 'Réglages',
          tabBarIcon: ({ color, size }) => (
            <MaterialCommunityIcons name="cog-outline" color={typeof color === 'string' ? color : undefined} size={size} />
          ),
        }}
      />
    </Tabs>
  );
}
