
import { useRouter } from 'expo-router';
import React, { useEffect, useRef, useState } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
  KeyboardAvoidingView,
  Platform,
  Alert,
  Image,
} from 'react-native';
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
  statusSuccess: '#0E7A4B',
  statusSuccessBg: '#E6F7EF',
  statusWarning: '#9A4D00',
  statusWarningBg: '#FFF1E0',
  statusDanger: '#BA1A1A',
};

export const SmsVerificationScreen: React.FC = () => {
  const router = useRouter();

  const [phone, setPhone] = useState('');
  const [code, setCode] = useState(['', '', '', '', '', '']);
  const [resendSeconds, setResendSeconds] = useState(120);
  const [showError, setShowError] = useState(false);
  const [isVerifying, setIsVerifying] = useState(false);
  const [isResending, setIsResending] = useState(false);

  const codeInputs = useRef<
    Array<React.ComponentRef<typeof TextInput> | null>
  >([]);

  // Compte à rebours du renvoi SMS
  useEffect(() => {
    if (resendSeconds <= 0) {
      return;
    }

    const interval = setInterval(() => {
      setResendSeconds((previous) => Math.max(0, previous - 1));
    }, 1000);

    return () => clearInterval(interval);
  }, [resendSeconds]);

  // Formatage du temps
  const formatTime = (seconds: number) => {
    const minutes = Math.floor(seconds / 60);
    const remainingSeconds = seconds % 60;

    return `${String(minutes).padStart(2, '0')}:${String(
      remainingSeconds
    ).padStart(2, '0')}`;
  };

  // Renvoi du code SMS
  const resendCode = async () => {
    if (resendSeconds > 0 || isResending) {
      return;
    }

    try {
      setIsResending(true);

      // TODO : appeler ici le service backend de renvoi SMS.
      Alert.alert(
        'Renvoi du code',
        'Le service de renvoi SMS doit être connecté au backend.'
      );

      setCode(['', '', '', '', '', '']);
      setShowError(false);

      // À activer après confirmation de l'envoi réel par le serveur.
      // setResendSeconds(120);
    } catch (error) {
      console.error('Resend SMS error:', error);
      Alert.alert('Erreur', 'Impossible de renvoyer le code SMS.');
    } finally {
      setIsResending(false);
    }
  };

  // Vérification du code SMS
  const verifyCode = async () => {
    const fullCode = code.join('');

    if (!/^\d{6}$/.test(fullCode)) {
      setShowError(true);
      Alert.alert(
        'Code incomplet',
        'Veuillez saisir les 6 chiffres du code reçu par SMS.'
      );
      return;
    }

    try {
      setIsVerifying(true);
      setShowError(false);

      /*
       * IMPORTANT :
       * Cette URL et le format de la requête doivent correspondre
       * aux routes réellement exposées par ton backend.
       *
       * Ne pas envoyer un code OTP dans le champ password,
       * sauf si ton backend prévoit explicitement ce fonctionnement.
       */

      const response = await fetch(
        'http://10.0.2.2:3000/v1/auth/verify-sms',
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            phone,
            code: fullCode,
          }),
        }
      );

      const data = await response.json();

      if (!response.ok) {
        setShowError(true);

        Alert.alert(
          'Erreur',
          data?.error?.message ||
            data?.message ||
            'Code SMS invalide ou expiré.'
        );

        return;
      }

      // TODO : enregistrer le token retourné par le backend
      // dans le système de stockage sécurisé de l'application.

      if (data?.token) {
        router.replace('/(tabs)');
      } else {
        Alert.alert(
          'Réponse du serveur',
          'Le code a été traité, mais aucun token de connexion n’a été retourné.'
        );
      }
    } catch (error) {
      console.error('Verification error:', error);

      Alert.alert(
        'Erreur de connexion',
        'Impossible de joindre le serveur. Vérifiez votre connexion.'
      );
    } finally {
      setIsVerifying(false);
    }
  };

  return (
    <KeyboardAvoidingView
      style={styles.keyboardContainer}
      keyboardVerticalOffset={Platform.OS === 'ios' ? 60 : 0}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ScrollView
        contentContainerStyle={styles.container}
        showsHorizontalScrollIndicator={false}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        {/* En-tête */}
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

          <Text style={styles.subtitle}>
            Vérification par SMS
          </Text>
        </View>

        {/* Informations du numéro */}
        <View style={styles.section}>
          <Text style={styles.sectionText}>
            Saisissez le code à 6 chiffres envoyé par SMS au :
          </Text>

          <View style={styles.phoneDisplay}>
            <Text style={styles.phoneCountry}>
              +237
            </Text>

            <Text style={styles.phoneNumber}>
              {phone || 'Numéro non renseigné'}
            </Text>
          </View>
        </View>

        {/* Six champs de saisie du code */}
        <View style={styles.codeGrid}>
          {code.map((digit, i) => (
            <TextInput
              key={i}
              ref={(ref) => {
                codeInputs.current[i] = ref;
              }}
              keyboardType="number-pad"
              maxLength={1}
              value={digit}
              onChangeText={(value) => {
                const numericValue = value
                  .replace(/\D/g, '')
                  .slice(-1);

                const newCode = [...code];
                newCode[i] = numericValue;

                setCode(newCode);
                setShowError(false);

                if (numericValue && i < 5) {
                  codeInputs.current[i + 1]?.focus();
                } else if (!numericValue && i > 0) {
                  codeInputs.current[i - 1]?.focus();
                }
              }}
              style={[
                styles.codeInput,
                showError && styles.codeInputError,
              ]}
              textAlign="center"
              selectTextOnFocus
            />
          ))}
        </View>

        {/* Compte à rebours */}
        <View style={styles.timerContainer}>
          <MaterialCommunityIcons
            name={resendSeconds > 0 ? 'timer-outline' : 'timer'}
            size={20}
            color={
              resendSeconds > 0
                ? COLORS.lightOnSurfaceVariant
                : COLORS.lightPrimary
            }
          />

          <Text style={styles.timerText}>
            {resendSeconds > 0
              ? `Renvoyer dans ${formatTime(resendSeconds)}`
              : 'Vous pouvez renvoyer le code'}
          </Text>
        </View>

        {/* Bouton de renvoi */}
        {resendSeconds === 0 && (
          <TouchableOpacity
            style={styles.resendBtn}
            onPress={resendCode}
            disabled={isResending}
          >
            <Text style={styles.resendText}>
              {isResending ? 'Envoi en cours...' : 'Renvoyer le code SMS'}
            </Text>
          </TouchableOpacity>
        )}

        {/* Message d'erreur */}
        {showError && (
          <View style={styles.errorBanner}>
            <MaterialCommunityIcons
              name="alert-circle"
              size={20}
              color={COLORS.statusDanger}
            />

            <Text style={styles.errorText}>
              Code invalide. Veuillez vérifier les chiffres saisis.
            </Text>
          </View>
        )}

        {/* Validation */}
        <TouchableOpacity
          style={[
            styles.continueBtn,
            (code.some((c) => c === '') || isVerifying) &&
              styles.continueBtnDisabled,
          ]}
          onPress={verifyCode}
          disabled={code.some((c) => c === '') || isVerifying}
          activeOpacity={0.8}
        >
          <MaterialCommunityIcons
            name="check"
            size={20}
            color={COLORS.lightOnPrimary}
          />

          <Text style={styles.continueText}>
            {isVerifying
              ? 'Vérification en cours...'
              : 'Valider et ouvrir ma boutique'}
          </Text>
        </TouchableOpacity>
      </ScrollView>
    </KeyboardAvoidingView>
  );
};

const styles = StyleSheet.create({
  keyboardContainer: {
    flex: 1,
    backgroundColor: COLORS.lightBackground,
  },

  container: {
    flexGrow: 1,
    paddingBottom: 30,
    backgroundColor: COLORS.lightBackground,
  },

  headerContainer: {
    paddingTop: 40,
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

  subtitle: {
    fontFamily: 'Inter_400Regular',
    fontSize: 12,
    color: COLORS.lightOnSurfaceVariant,
    marginTop: 4,
    textAlign: 'center',
  },

  section: {
    paddingHorizontal: 20,
    paddingVertical: 20,
  },

  sectionText: {
    fontFamily: 'Inter_400Regular',
    fontSize: 14,
    color: COLORS.lightOnSurfaceVariant,
    marginBottom: 8,
  },

  phoneDisplay: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 24,
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderColor: '#E0E0E0',
  },

  phoneCountry: {
    fontFamily: 'Red Hat Mono',
    fontSize: 16,
    color: COLORS.lightPrimary,
    marginRight: 4,
  },

  phoneNumber: {
    fontFamily: 'Red Hat Mono',
    fontSize: 16,
    color: COLORS.lightOnSurfaceVariant,
  },

  codeGrid: {
    flexDirection: 'row',
    justifyContent: 'center',
    paddingHorizontal: 20,
    marginBottom: 24,
  },

  codeInput: {
    width: 42,
    height: 50,
    borderRadius: 12,
    backgroundColor: 'rgba(255,255,255,0.9)',
    borderWidth: 2,
    borderColor: COLORS.brandRose,
    fontFamily: 'Red Hat Mono',
    fontSize: 24,
    marginHorizontal: 4,
    color: COLORS.lightOnSurface,
  },

  codeInputError: {
    borderColor: COLORS.statusDanger,
  },

  timerContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 24,
    gap: 6,
  },

  timerText: {
    fontFamily: 'Red Hat Mono',
    fontSize: 14,
    color: COLORS.lightOnSurfaceVariant,
    marginLeft: 6,
  },

  resendBtn: {
    alignItems: 'center',
    marginBottom: 20,
  },

  resendText: {
    color: COLORS.brandRose,
    fontFamily: 'Inter_500Medium',
    fontSize: 12,
    textDecorationLine: 'underline',
  },

  errorBanner: {
    backgroundColor: '#FFEDED',
    borderRadius: 12,
    padding: 12,
    marginHorizontal: 20,
    marginBottom: 20,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },

  errorText: {
    flex: 1,
    fontFamily: 'Inter_400Regular',
    fontSize: 12,
    color: COLORS.statusDanger,
  },

  continueBtn: {
    width: '90%',
    alignSelf: 'center',
    backgroundColor: COLORS.brandRose,
    borderRadius: 28,
    padding: 16,
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
    gap: 8,
    marginBottom: 24,
  },

  continueBtnDisabled: {
    opacity: 0.5,
  },

  continueText: {
    fontFamily: 'Inter_600SemiBold',
    fontSize: 16,
    color: COLORS.lightOnPrimary,
  },
});

export default SmsVerificationScreen;
