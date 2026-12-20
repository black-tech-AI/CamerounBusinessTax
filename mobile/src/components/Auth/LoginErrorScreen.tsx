import React from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  Image } from 'react-native';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import { useNavigation } from '@react-navigation/native';

const COLORS = {
  brandRose: '#E8325F',
  lightPrimary: '#B90041',
  lightOnPrimary: '#FFFFFF',
  lightSurfaceBright: '#FFFFFF',
  lightOutline: '#8F6F72',
  lightOnSurfaceVariant: '#5B4042',
  lightBackground: '#FFF5F7',
  lightOnBackground: '#271719',
  statusDanger: '#BA1A1A',
  lightOnError: '#FFFFFF' };

export const LoginErrorScreen: React.FC = ({
  attemptsRemaining = 3,
  onRetry }: {
  attemptsRemaining?: number;
  onRetry?: () => void;
}) => {
  const navigation = useNavigation();

  return (
    <View style={styles.container}>
      <View style={styles.headerContainer}>
        <View style={styles.logoWrapper}>
          <Image
            source={require('../../../assets/logo.png')}
            style={styles.logo}
          />
          <Text style={styles.appName}>Cameroun Business Tax</Text>
        </View>
      </View>

      <View style={styles.header}>
        <MaterialCommunityIcons
          name="alert-circle"
          size={40}
          color={COLORS.statusDanger}
        />
      </View>

      <View style={styles.content}>
        <Text style={styles.title}>Connexion</Text>
        <Text style={styles.subtitle}>Ã‰chec de la connexion</Text>
      </View>

      <View style={styles.errorBox}>
        <MaterialCommunityIcons
          name="error"
          size={36}
          color={COLORS.statusDanger}
        />
        <Text style={styles.errorText}>
          Mot de passe incorrect
        </Text>
      </View>

      <View style={styles.attempts}>
        <Text style={styles.attemptsText}>
          Tentative {5 - attemptsRemaining + 1}/5
        </Text>
        <Text style={styles.attemptsRemaining}>
          {attemptsRemaining} essai{'s'.slice(0, attemptsRemaining === 1 ? 0 : 2)}
          avant verrouillage
        </Text>
      </View>

      {attemptsRemaining > 1 && (
        <View style={styles.timerInfo}>
          <MaterialCommunityIcons
            name="timer"
            size={20}
            color={COLORS.lightOnSurfaceVariant}
          />
          <Text style={styles.timerText}>
            RÃ©essayez dans quelques minutes. Compte verrouillÃ© aprÃ¨s 5 Ã©checs.
          </Text>
        </View>
      )}

      {attemptsRemaining > 1 && (
        <TouchableOpacity style={styles.retryBtn} onPress={onRetry}>
          <Text style={styles.retryText}>RÃ©essayer</Text>
        </TouchableOpacity>
      )}

      {attemptsRemaining === 1 && (
        <View style={styles.lockedInfo}>
          <MaterialCommunityIcons
            name="lock"
            size={20}
            color={COLORS.statusDanger}
          />
          <Text style={styles.lockedText}>
            Compte verrouillÃ©. RÃ©essayez dans 15 minutes ou utilisez SMS.
          </Text>
        </View>
      )}

      <TouchableOpacity
        style={styles.signupLink}
        onPress={() => navigation.navigate('ForgotPassword')}>
        <Text style={styles.signupText}>
          Mot de passe oubliÃ© ?{
            '\n'
          }RÃ©initialisez votre mot de passe par SMS
        </Text>
      </TouchableOpacity>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#FFFFFF',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20 },
  headerContainer: {
    alignItems: 'center',
    marginBottom: 30 },
  logoWrapper: {
    alignItems: 'center',
    marginBottom: 8 },
  logo: {
    width: 40,
    height: 40,
    marginBottom: 8 },
  appName: {
    fontFamily: 'Inter_700Bold',
    fontSize: 24,
    color: COLORS.brandRose,
    textAlign: 'center' },
  header: {
    width: '100%',
    padding: 20 },
  content: {
    marginBottom: 24,
    alignItems: 'center' },
  title: {
    fontFamily: 'Inter_600SemiBold',
    fontSize: 22,
    color: COLORS.lightOnSurface,
    marginBottom: 4 },
  subtitle: {
    fontFamily: 'Inter_400Regular',
    fontSize: 14,
    color: COLORS.lightOnSurfaceVariant },
  errorBox: {
    marginBottom: 20 },
  errorText: {
    fontFamily: 'Inter_600SemiBold',
    fontSize: 18,
    color: COLORS.statusDanger,
    marginTop: 8 },
  attempts: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 8,
    marginBottom: 24 },
  attemptsText: {
    fontFamily: 'Inter_500Medium',
    fontSize: 14,
    color: COLORS.lightOnSurfaceVariant },
  attemptsRemaining: {
    fontFamily: 'Red Hat Mono',
    fontSize: 14,
    color: COLORS.lightPrimary },
  timerInfo: {
    marginBottom: 24,
    padding: 12,
    backgroundColor: 'rgba(228, 50, 95, 0.1)',
    borderRadius: 12,
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 20 },
  timerText: {
    fontFamily: 'Inter_400Regular',
    fontSize: 12,
    color: COLORS.lightOnSurfaceVariant,
    marginLeft: 6 },
  retryBtn: {
    width: '100%',
    backgroundColor: COLORS.brandRose,
    borderRadius: 28,
    padding: 14,
    alignItems: 'center',
    marginBottom: 16 },
  retryText: {
    fontFamily: 'Inter_600SemiBold',
    fontSize: 16,
    color: COLORS.lightOnPrimary },
  lockedInfo: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 24,
    color: COLORS.statusDanger },
  lockedText: {
    fontFamily: 'Inter_400Regular',
    fontSize: 14 },
  signupLink: {
    width: '100%',
    marginTop: 24,
    alignItems: 'center' },
  signupText: {
    fontFamily: 'Inter_500Medium',
    fontSize: 14,
    color: COLORS.lightPrimary,
    textAlign: 'center' } });
