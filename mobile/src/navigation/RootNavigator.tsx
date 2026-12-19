import * as React from 'react';
import { NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { View, Text, ActivityIndicator, StatusBar } from 'react-native';
import { useDispatch, useSelector } from 'react-redux';
import { logout } from '../redux/authSlice';

// Screens
import LoadingScreen from '../components/Auth/LoadingScreen';
import OnboardingScreen from '../components/Auth/OnboardingScreen';
import RegisterScreen from '../components/Auth/RegisterScreen';
import ForgotPasswordScreen from '../components/Auth/ForgotPasswordScreen';
import LoginScreen from '../components/Auth/LoginScreen';
import SmsVerificationScreen from '../components/Auth/SmsVerificationScreen';
import LoginErrorScreen from '../components/Auth/LoginErrorScreen';
import AccountLockedScreen from '../components/Auth/AccountLockedScreen';
import MobileConnectionScreen from '../components/Auth/MobileConnectionScreen';
import MobileRegisterScreen from '../components/Auth/MobileRegisterScreen';
import ForgotPasswordScreen as ForgotPwdScreen from '../components/Auth/ForgotPasswordScreen';

// Redux
import store from '../redux/store';
import { useEffect } from 'react';

// Home/Tabs screens (placeholder)
import DashboardScreen from '../screens/DashboardScreen';
import BusinessesScreen from '../screens/BusinessesScreen';

const Stack = createNativeStackNavigator();
const Tab = createBottomTabNavigator();

export default function RootNavigator: React.FC {
  const dispatch = useDispatch();
  const isAuthenticated = store.getState().auth.isAuthenticated;

  // Check on mount
  useEffect(() => {
    const unsubscribe = store.subscribe(() => {
      // Re-render when auth state changes
    });
    return () => unsubscribe();
  }, [dispatch]);

  if (!isAuthenticated) {
    return (
      <NavigationContainer>
        <AuthStack />
      </NavigationContainer>
    );
  }

  // Authenticated flow - bottom tabs
  return (
    <NavigationContainer>
      <StatusBar barStyle="dark-content" />
      <Tab.Navigator
        screenOptions={{
          tabBarStyle: { backgroundColor: '#E8325F' },
          tabBarActiveTintColor: '#FFFFFF',
          tabBarInactiveTintColor: 'rgba(255,255,255,0.7)',
        }}>
        <Tab.Screen name="Dashboard" component={DashboardScreen} />
        <Tab.Screen name="Businesses" component={BusinessesScreen} />
      </Stack.Navigator>
    </NavigationContainer>
  );
}

function AuthStack: React.FC {
  return (
    <Stack.Navigator
      screenOptions={{
        headerStyle: { backgroundColor: '#E8325F' },
        headerTintColor: '#FFFFFF',
        headerTitleStyle: { fontFamily: 'Inter_600SemiBold' },
        headerBackTitleStyle: { fontFamily: 'Inter_400Regular' },
      }}>
      <Stack.Screen name="Loading" component={LoadingScreen} />
      <Stack.Screen name="Onboarding" component={OnboardingScreen} />
      <Stack.Screen name="Register" component={RegisterScreen} />
      <Stack.Screen name="Login" component={LoginScreen} />
      <Stack.Screen name="SmsVerification" component={SmsVerificationScreen} />
      <Stack.Screen name="LoginError" component={LoginErrorScreen} />
      <Stack.Screen name="AccountLocked" component={AccountLockedScreen} />
      <Stack.Screen name="ForgotPassword" component={ForgotPasswordScreen} />
      <Stack.Screen name="MobileConnection" component={MobileConnectionScreen} />
      <Stack.Screen name="MobileRegister" component={MobileRegisterScreen} />
    </Stack.Navigator>
  );
}

function TabNavigator: React.FC {
  return (
    <Tab.Navigator
      screenOptions={{
        tabBarActiveTintColor: '#FFFFFF',
        tabBarInactiveTintColor: 'rgba(255,255,255,0.7)',
      }}>
      <Tab.Screen name="Dashboard" component={DashboardScreen} />
      <Tab.Screen name="Businesses" component={BusinessesScreen} />
    </Tab.Navigator>
  );
}