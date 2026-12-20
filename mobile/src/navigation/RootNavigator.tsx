import * as React from 'react';
import { NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { StatusBar } from 'react-native';
import { useSelector } from 'react-redux';

// Screens
import { LoadingScreen } from '../components/Auth/LoadingScreen';
import { OnboardingScreen } from '../components/Auth/OnboardingScreen';
import { RegisterScreen } from '../components/Auth/RegisterScreen';
import { ForgotPasswordScreen } from '../components/Auth/ForgotPasswordScreen';
import { LoginScreen } from '../components/Auth/LoginScreen';
import { SmsVerificationScreen } from '../components/Auth/SmsVerificationScreen';
import { LoginErrorScreen } from '../components/Auth/LoginErrorScreen';
import { AccountLockedScreen } from '../components/Auth/AccountLockedScreen';
import { MobileConnectionScreen } from '../components/Auth/MobileConnectionScreen';
import { MobileRegisterScreen } from '../components/Auth/MobileRegisterScreen';
import { DashboardScreen } from '../screens/DashboardScreen';
import { BusinessesScreen } from '../screens/BusinessesScreen';
import type { RootState } from '../redux/store';

const Stack = createNativeStackNavigator();
const Tab = createBottomTabNavigator();

function AuthStack() {
  return (
    <Stack.Navigator
      initialRouteName="Login"
      screenOptions={{
        headerStyle: { backgroundColor: '#E8325F' },
        headerTintColor: '#FFFFFF',
        headerTitleStyle: { fontFamily: 'Inter_600SemiBold' },
      }}>
      <Stack.Screen name="Loading" component={LoadingScreen} options={{ headerShown: false }} />
      <Stack.Screen name="Onboarding" component={OnboardingScreen} options={{ headerShown: false }} />
      <Stack.Screen name="Register" component={RegisterScreen} options={{ title: 'Créer un compte' }} />
      <Stack.Screen name="Login" component={LoginScreen} options={{ title: 'Connexion' }} />
      <Stack.Screen name="SmsVerification" component={SmsVerificationScreen} options={{ title: 'Vérification SMS' }} />
      <Stack.Screen name="LoginError" component={LoginErrorScreen} options={{ title: 'Erreur' }} />
      <Stack.Screen name="AccountLocked" component={AccountLockedScreen} options={{ title: 'Compte verrouillé' }} />
      <Stack.Screen name="ForgotPassword" component={ForgotPasswordScreen} options={{ title: 'Mot de passe oublié' }} />
      <Stack.Screen name="MobileConnection" component={MobileConnectionScreen} options={{ title: 'Connexion mobile' }} />
      <Stack.Screen name="MobileRegister" component={MobileRegisterScreen} options={{ title: 'Inscription mobile' }} />
    </Stack.Navigator>
  );
}

function AppTabs() {
  return (
    <Tab.Navigator
      screenOptions={{
        tabBarStyle: { backgroundColor: '#E8325F' },
        tabBarActiveTintColor: '#FFFFFF',
        tabBarInactiveTintColor: 'rgba(255,255,255,0.7)',
        headerStyle: { backgroundColor: '#E8325F' },
        headerTintColor: '#FFFFFF',
      }}>
      <Tab.Screen name="Dashboard" component={DashboardScreen} options={{ title: 'Tableau de bord' }} />
      <Tab.Screen name="Businesses" component={BusinessesScreen} options={{ title: 'Entreprises' }} />
    </Tab.Navigator>
  );
}

export default function RootNavigator() {
  const isAuthenticated = useSelector((state: RootState) => state.auth.isAuthenticated);

  return (
    <NavigationContainer>
      <StatusBar barStyle="light-content" />
      {isAuthenticated ? <AppTabs /> : <AuthStack />}
    </NavigationContainer>
  );
}