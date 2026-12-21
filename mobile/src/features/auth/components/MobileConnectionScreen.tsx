
import { useRouter } from 'expo-router';
import React, { useRef, useState } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
  Image,
  Alert,
} from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';

const COLORS = {
  brandRose: '#E8325F',
  lightPrimary: '#B90041',
  lightOnPrimary: '#FFFFFF',
  lightSurfaceBright: '#FFFFFF',
  lightOnSurface: '#271719',
  lightOnSurfaceVariant: '#5B4042',
  lightBackground: '#FFF5F7',
};

type OtpStep = 'phone' | 'otp';

export const MobileConnectionScreen: React.FC = () => {
  const router = useRouter();

  const [phone, setPhone] = useState('');
  const [otpStep, setOtpStep] = useState<OtpStep>('phone');
  const [code, setCode] = useState(['', '', '', '', '', '']);

  const codeInputs = useRef<
    Array<React.ComponentRef<typeof TextInput> | null>
  >([]);

  // Vérification du numéro de téléphone
  const sendOtp = () => {
    const digits = phone.replace(/\D/g, '');
    const localNumber = digits.startsWith('237')
      ? digits.slice(3)
      : digits;

    if (!/^[26]\d{8}$/.test(localNumber)) {
      Alert.alert(
        'Numéro invalide',
        'Veuillez saisir un numéro de téléphone camerounais valide.'
      );
      return;
    }

    // TODO : connecter au service réel d'envoi SMS.
    setOtpStep('otp');
  };

  // Vérification du code OTP
  const verifyOtp = () => {
    const fullCode = code.join('');

    if (!/^\d{6}$/.test(fullCode)) {
      Alert.alert(
        'Erreur',
        'Veuillez entrer un code à 6 chiffres.'
      );
      return;
    }

    // TODO : envoyer le code au backend pour vérification réelle.
    Alert.alert(
      'Vérification nécessaire',
      'La vérification réelle du code SMS doit être connectée au serveur.'
    );
  };

  // Renvoyer le code SMS
  const resendOtp = () => {
    // TODO : connecter au service de renvoi SMS.
    Alert.alert(
      'Code SMS',
      'Le renvoi du code doit être connecté au service SMS.'
    );
  };

  return (
    <ScrollView
      contentContainerStyle={styles.container}
      showsHorizontalScrollIndicator={false}
      showsVerticalScrollIndicator={false}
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
          Connexion par SMS
        </Text>
      </View>

      {/* Étape 1 : numéro de téléphone */}
      {otpStep === 'phone' && (
        <View style={styles.stepPhone}>
          <Text style={styles.stepTitle}>
            Numéro de téléphone
          </Text>

          <Text style={styles.stepSubtitle}>
            Saisissez votre téléphone pour vous connecter.
          </Text>

          <View style={styles.inputCard}>
            <TextInput
              placeholder="+237 6XX XX XX XX"
              value={phone}
              onChangeText={setPhone}
              keyboardType="phone-pad"
              autoCapitalize="none"
              style={styles.input}
              placeholderTextColor={COLORS.lightOnSurfaceVariant}
            />
          </View>

          <TouchableOpacity
            style={styles.sendBtn}
            onPress={sendOtp}
          >
            <MaterialCommunityIcons
              name="message-text"
              size={20}
              color={COLORS.lightOnPrimary}
            />

            <Text style={styles.sendBtnText}>
              Recevoir le code par SMS
            </Text>
          </TouchableOpacity>

          <View style={styles.alreadyConnected}>
            <MaterialCommunityIcons
              name="wifi-off"
              size={20}
              color={COLORS.lightPrimary}
            />

            <Text style={styles.alreadyConnectedText}>
              Déjà connecté sur cet appareil ? Vos saisies
              hors ligne restent accessibles sans connexion.
            </Text>
          </View>
        </View>
      )}

      {/* Étape 2 : code OTP */}
      {otpStep === 'otp' && (
        <View style={styles.stepOtp}>
          <Text style={styles.stepTitle}>
            Code SMS à 6 chiffres
          </Text>

          <Text style={styles.stepSubtitle}>
            Envoyé au {phone}
          </Text>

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
                  const newCode = [...code];
                  const numericValue = value
                    .replace(/\D/g, '')
                    .slice(-1);

                  newCode[i] = numericValue;
                  setCode(newCode);

                  if (numericValue && i < 5) {
                    codeInputs.current[i + 1]?.focus();
                  } else if (!numericValue && i > 0) {
                    codeInputs.current[i - 1]?.focus();
                  }
                }}
                style={styles.codeInput}
                textAlign="center"
              />
            ))}
          </View>

          <TouchableOpacity
            style={styles.verifyBtn}
            onPress={verifyOtp}
          >
            <MaterialCommunityIcons
              name="check"
              size={20}
              color={COLORS.lightOnPrimary}
            />

            <Text style={styles.verifyBtnText}>
              Valider et ouvrir ma boutique
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.resendBtn}
            onPress={resendOtp}
          >
            <Text style={styles.resendText}>
              Renvoyer un code SMS
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.resendBtn}
            onPress={() => {
              setOtpStep('phone');
              setCode(['', '', '', '', '', '']);
            }}
          >
            <Text style={styles.resendText}>
              Modifier le numéro de téléphone
            </Text>
          </TouchableOpacity>
        </View>
      )}
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  container: {
    flexGrow: 1,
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

  stepPhone: {
    paddingVertical: 20,
    paddingHorizontal: 20,
  },

  stepOtp: {
    paddingVertical: 20,
    paddingHorizontal: 20,
  },

  stepTitle: {
    fontFamily: 'Inter_600SemiBold',
    fontSize: 18,
    color: COLORS.lightOnSurface,
    marginBottom: 4,
  },

  stepSubtitle: {
    fontFamily: 'Inter_400Regular',
    fontSize: 14,
    color: COLORS.lightOnSurfaceVariant,
    marginBottom: 24,
  },

  inputCard: {
    backgroundColor: 'rgba(255,255,255,0.9)',
    borderRadius: 12,
    padding: 16,
    marginBottom: 16,
  },

  input: {
    fontFamily: 'Red Hat Mono',
    fontSize: 16,
    height: 50,
    color: COLORS.lightOnSurface,
  },

  codeGrid: {
    flexDirection: 'row',
    justifyContent: 'center',
    paddingHorizontal: 0,
    marginBottom: 24,
  },

  codeInput: {
    width: 42,
    height: 50,
    borderRadius: 12,
    backgroundColor: COLORS.lightSurfaceBright,
    borderWidth: 2,
    borderColor: COLORS.brandRose,
    fontFamily: 'Red Hat Mono',
    fontSize: 24,
    marginHorizontal: 4,
    color: COLORS.lightOnSurface,
  },

  sendBtn: {
    width: '100%',
    backgroundColor: COLORS.brandRose,
    borderRadius: 28,
    padding: 16,
    alignItems: 'center',
    marginTop: 24,
    marginBottom: 16,
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 8,
  },

  sendBtnText: {
    fontFamily: 'Inter_600SemiBold',
    fontSize: 16,
    color: COLORS.lightOnPrimary,
  },

  alreadyConnected: {
    padding: 12,
    backgroundColor: 'rgba(185, 0, 65, 0.1)',
    borderRadius: 12,
    marginTop: 24,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },

  alreadyConnectedText: {
    flex: 1,
    fontFamily: 'Inter_400Regular',
    fontSize: 12,
    color: COLORS.lightPrimary,
  },

  verifyBtn: {
    width: '100%',
    backgroundColor: COLORS.brandRose,
    borderRadius: 28,
    padding: 16,
    alignItems: 'center',
    marginTop: 24,
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 8,
  },

  verifyBtnText: {
    fontFamily: 'Inter_600SemiBold',
    fontSize: 16,
    color: COLORS.lightOnPrimary,
  },

  resendBtn: {
    marginTop: 16,
    alignItems: 'center',
  },

  resendText: {
    fontFamily: 'Inter_500Medium',
    fontSize: 12,
    color: COLORS.lightPrimary,
    textDecorationLine: 'underline',
  },
});

export default MobileConnectionScreen;
