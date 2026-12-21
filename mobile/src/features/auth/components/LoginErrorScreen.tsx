
import { useRouter } from 'expo-router';
import React from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  Image,
} from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';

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
  lightOnError: '#FFFFFF',
};

type LoginErrorScreenProps = {
  attemptsRemaining?: number;
  onRetry?: () => void;
};

export const LoginErrorScreen: React.FC<LoginErrorScreenProps> = ({
  attemptsRemaining = 3,
  onRetry,
}) => {
  const router = useRouter();

  const remaining = Math.max(0, Math.min(5, attemptsRemaining));
  const attemptsUsed = 5 - remaining;

  return (
    <View style={styles.container}>
      <View style={styles.headerContainer}>
        <View style={styles.logoWrapper}>
          <Image
            source={require('../../../../assets/images/logo.png')}
            style={styles.logo}
            resizeMode="contain"
          />
          <Text style={styles.appName}>
            Cameroun Business Tax
          </Text>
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
        <Text style={styles.subtitle}>
          Échec de la connexion
        </Text>
      </View>

      <View style={styles.errorBox}>
    <MaterialCommunityIcons
  name="alert-circle"
  size={48}
  color={COLORS.statusDanger}
/>
        <Text style={styles.errorText}>
          Mot de passe incorrect
        </Text>
      </View>

      <View style={styles.attempts}>
        <Text style={styles.attemptsText}>
          Tentative {attemptsUsed}/5
        </Text>

        <Text style={styles.attemptsRemaining}>
          {remaining} essai{remaining > 1 ? 's' : ''}
          {' '}avant verrouillage
        </Text>
      </View>

      {remaining > 1 && (
        <View style={styles.timerInfo}>
          <MaterialCommunityIcons
            name="timer"
            size={20}
            color={COLORS.lightOnSurfaceVariant}
          />

          <Text style={styles.timerText}>
            Réessayez dans quelques minutes.
            Compte verrouillé après 5 échecs.
          </Text>
        </View>
      )}

      {remaining > 1 && (
        <TouchableOpacity
          style={styles.retryBtn}
          onPress={onRetry}
          activeOpacity={0.8}
        >
          <Text style={styles.retryText}>
            Réessayer
          </Text>
        </TouchableOpacity>
      )}

      {remaining <= 1 && (
        <View style={styles.lockedInfo}>
          <MaterialCommunityIcons
            name="lock"
            size={20}
            color={COLORS.statusDanger}
          />

          <Text style={styles.lockedText}>
            Compte verrouillé. Réessayez dans 15 minutes
            ou utilisez SMS.
          </Text>
        </View>
      )}

      <TouchableOpacity
        style={styles.signupLink}
        onPress={() => router.push('/(auth)/forgot-password')}
        activeOpacity={0.8}
      >
        <Text style={styles.signupText}>
          Mot de passe oublié ?
          {'\n'}
          Réinitialisez votre mot de passe par SMS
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
    padding: 20,
  },

  headerContainer: {
    alignItems: 'center',
    marginBottom: 30,
  },

  logoWrapper: {
    alignItems: 'center',
    marginBottom: 8,
  },

  logo: {
    width: 40,
    height: 40,
    marginBottom: 8,
  },

  appName: {
    fontFamily: 'Inter_700Bold',
    fontSize: 24,
    color: COLORS.brandRose,
    textAlign: 'center',
  },

  header: {
    width: '100%',
    padding: 20,
    alignItems: 'center',
  },

  content: {
    marginBottom: 24,
    alignItems: 'center',
  },

  title: {
    fontFamily: 'Inter_600SemiBold',
    fontSize: 22,
    color: COLORS.lightOnBackground,
    marginBottom: 4,
  },

  subtitle: {
    fontFamily: 'Inter_400Regular',
    fontSize: 14,
    color: COLORS.lightOnSurfaceVariant,
  },

  errorBox: {
    marginBottom: 20,
    alignItems: 'center',
  },

  errorText: {
    fontFamily: 'Inter_600SemiBold',
    fontSize: 18,
    color: COLORS.statusDanger,
    marginTop: 8,
  },

  attempts: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 8,
    marginBottom: 24,
    flexWrap: 'wrap',
  },

  attemptsText: {
    fontFamily: 'Inter_500Medium',
    fontSize: 14,
    color: COLORS.lightOnSurfaceVariant,
  },

  attemptsRemaining: {
    fontFamily: 'Red Hat Mono',
    fontSize: 14,
    color: COLORS.lightPrimary,
  },

  timerInfo: {
    marginBottom: 20,
    padding: 12,
    backgroundColor: 'rgba(228, 50, 95, 0.1)',
    borderRadius: 12,
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },

  timerText: {
    flex: 1,
    fontFamily: 'Inter_400Regular',
    fontSize: 12,
    color: COLORS.lightOnSurfaceVariant,
    marginLeft: 6,
  },

  retryBtn: {
    width: '100%',
    backgroundColor: COLORS.brandRose,
    borderRadius: 28,
    padding: 14,
    alignItems: 'center',
    marginBottom: 16,
  },

  retryText: {
    fontFamily: 'Inter_600SemiBold',
    fontSize: 16,
    color: COLORS.lightOnPrimary,
  },

  lockedInfo: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 24,
    width: '100%',
  },

  lockedText: {
    flex: 1,
    fontFamily: 'Inter_400Regular',
    fontSize: 14,
    color: COLORS.statusDanger,
  },

  signupLink: {
    width: '100%',
    marginTop: 24,
    alignItems: 'center',
  },

  signupText: {
    fontFamily: 'Inter_500Medium',
    fontSize: 14,
    color: COLORS.lightPrimary,
    textAlign: 'center',
  },
});

export default LoginErrorScreen;
