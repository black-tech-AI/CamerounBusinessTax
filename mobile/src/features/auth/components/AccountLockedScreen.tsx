
import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
  Image,
} from 'react-native';
import { useRouter } from 'expo-router';
import { MaterialCommunityIcons } from '@expo/vector-icons';

const COLORS = {
  brandRose: '#E8325F',
  lightPrimary: '#B90041',
  lightOnPrimary: '#FFFFFF',
  lightSurfaceBright: '#FFFFFF',
  lightOutline: '#8F6F72',
  lightOnSurface: '#271719',
  lightOnSurfaceVariant: '#5B4042',
  lightBackground: '#FFF5F7',
  lightOnBackground: '#271719',
  statusDanger: '#BA1A1A',
  lightOnError: '#FFFFFF',
};

interface AccountLockedScreenProps {
  onResetPassword?: () => void;
}

const AccountLockedScreen: React.FC<AccountLockedScreenProps> = ({
  onResetPassword,
}) => {
  const router = useRouter();

  const [seconds, setSeconds] = useState(900);

  useEffect(() => {
    if (seconds <= 0) {
      return;
    }

    const timer = setTimeout(() => {
      setSeconds((previous) => previous - 1);
    }, 1000);

    return () => clearTimeout(timer);
  }, [seconds]);

  const minutes = Math.floor(seconds / 60);
  const secs = seconds % 60;

  const goToReset = () => {
    if (onResetPassword) {
      onResetPassword();
    } else {
      router.push('/(auth)/forgot-password');
    }
  };

  return (
    <ScrollView
      contentContainerStyle={styles.container}
      showsHorizontalScrollIndicator={false}
      showsVerticalScrollIndicator={false}
    >
      {/* Logo et nom de l'application */}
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

      {/* Icône de verrouillage */}
      <View style={styles.header}>
        <MaterialCommunityIcons
          name="lock-open"
          size={40}
          color={COLORS.brandRose}
        />
      </View>

      {/* Compte à rebours */}
      <View style={styles.timerContainer}>
        <View style={styles.timerCircle}>
          <Text style={styles.timerValue}>
            {minutes}:{secs.toString().padStart(2, '0')}
          </Text>
        </View>

        <Text style={styles.timerLabel}>
          minutes restantes
        </Text>
      </View>

      {/* Message d'information */}
      <View style={styles.content}>
        <Text style={styles.title}>
          Compte temporairement verrouillé
        </Text>

        <Text style={styles.subtitle}>
          Pour protéger votre compte et vos données comptables,
          veuillez attendre la fin du délai ou réinitialiser
          votre mot de passe par SMS.
        </Text>
      </View>

      {/* Réinitialisation du mot de passe */}
      {seconds > 0 && (
        <TouchableOpacity
          style={styles.resendBtn}
          onPress={goToReset}
          activeOpacity={0.8}
        >
          <MaterialCommunityIcons
            name="message-text-outline"
            size={20}
            color={COLORS.brandRose}
          />

          <Text style={styles.resendText}>
            Réinitialiser par SMS
          </Text>
        </TouchableOpacity>
      )}

      {/* Message lorsque le délai est écoulé */}
      {seconds === 0 && (
        <View style={styles.lockedBtn}>
          <MaterialCommunityIcons
            name="lock"
            size={20}
            color={COLORS.statusDanger}
          />

          <Text style={styles.lockedText}>
            Délai écoulé : vérifiez votre connexion
          </Text>
        </View>
      )}

      {/* Assistance */}
      <View style={styles.footer}>
        <Text style={styles.supportText}>
          Support Cameroun Business Tax · +237 677 00 00 00
        </Text>
      </View>
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  container: {
    flexGrow: 1,
    backgroundColor: COLORS.lightBackground,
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
    width: 70,
    height: 70,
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
    alignItems: 'center',
    marginBottom: 30,
  },

  timerContainer: {
    width: 150,
    height: 150,
    backgroundColor: 'rgba(232, 50, 95, 0.1)',
    borderRadius: 75,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 30,
  },

  timerCircle: {
    width: 110,
    height: 110,
    backgroundColor: COLORS.lightSurfaceBright,
    borderRadius: 55,
    justifyContent: 'center',
    alignItems: 'center',
  },

  timerValue: {
    fontFamily: 'Inter_700Bold',
    fontSize: 32,
    color: COLORS.brandRose,
  },

  timerLabel: {
    fontFamily: 'Inter_400Regular',
    fontSize: 12,
    color: COLORS.lightOnSurfaceVariant,
    marginTop: 4,
  },

  content: {
    maxWidth: 300,
    alignItems: 'center',
  },

  title: {
    fontFamily: 'Inter_600SemiBold',
    fontSize: 20,
    color: COLORS.lightOnSurface,
    textAlign: 'center',
    marginBottom: 8,
  },

  subtitle: {
    fontFamily: 'Inter_400Regular',
    fontSize: 14,
    color: COLORS.lightOnSurfaceVariant,
    textAlign: 'center',
    marginBottom: 24,
    lineHeight: 20,
  },

  resendBtn: {
    width: '100%',
    backgroundColor: 'rgba(255,255,255,0.8)',
    borderRadius: 12,
    padding: 14,
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
    gap: 10,
    marginBottom: 20,
  },

  resendText: {
    fontFamily: 'Inter_500Medium',
    fontSize: 14,
    color: COLORS.brandRose,
  },

  lockedBtn: {
    width: '100%',
    backgroundColor: '#E0E0E0',
    borderRadius: 12,
    padding: 14,
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
    gap: 10,
    marginBottom: 20,
  },

  lockedText: {
    fontFamily: 'Inter_500Medium',
    fontSize: 14,
    color: '#666666',
  },

  footer: {
    width: '100%',
    marginTop: 40,
    padding: 12,
    backgroundColor: COLORS.lightSurfaceBright,
    borderTopWidth: 1,
    borderColor: '#E0E0E0',
  },

  supportText: {
    fontFamily: 'Inter_400Regular',
    fontSize: 12,
    color: COLORS.lightOnSurfaceVariant,
    textAlign: 'center',
  },
});

export default AccountLockedScreen;
