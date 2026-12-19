import React, { useState, useRef, useEffect } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
  KeyboardAvoidingView,
  MaterialCommunityIcons,
  Alert,
  Image,
} from 'react-native';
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
  statusSuccess: '#0E7A4B',
  statusSuccessBg: '#E6F7EF',
  statusWarning: '#9A4D00',
  statusWarningBg: '#FFF1E0',
  statusDanger: '#BA1A1A',
};

export const SmsVerificationScreen: React.FC = () => {
  const navigation = useNavigation();
  const [phone, setPhone] = useState('677 42 18 90');
  const [code, setCode] = useState(['', '', '', '', '', '']);
  const codeInputs = useRef<TextInput[]>([]);
  const [resendTimer, setResendTimer] = useState({ seconds: 120, disabled: true });
  const [showError, setShowError] = useState(false);
  const dispatch = useRef();

  // Timer logic
  useEffect(() => {
    if (resendTimer.disabled) return;
    const interval = setInterval(() => {
      setResendTimer((prev) => {
        if (prev.seconds <= 1) {
          clearInterval(interval);
          return { seconds: 120, disabled: true };
        }
        return { seconds: prev.seconds - 1, disabled: true };
      });
    }, 1000);
    return () => clearInterval(interval);
  }, []);

  const resendCode = async () => {
    // In real app: call resend SMS endpoint
    // Here: just reset timer
    setResendTimer({ seconds: 120, disabled: false });
    Alert.alert('Code renvoyé', 'Un nouveau code vous a été envoyé par SMS');
  };

  const verifyCode = async () => {
    const fullCode = code.join('');
    if (fullCode.length !== 6) {
      setShowError(true);
      return;
    }

    try {
      const response = await fetch(
        `http://10.0.2.2:3000/v1/auth/login`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ phone, password: fullCode }), // Using password field for code
        }
      );
      const data = await response.json();

      if (response.ok) {
        // Store token in Redux
        dispatch.current?.({
          type: 'auth/login', // Will be handled by reducer
          payload: data,
        });
        navigation.replace('AppTabs');
      } else {
        setShowError(true);
        Alert.alert('Erreur', data.error?.message || 'Code invalide');
      }
    } catch (error) {
      console.error('Verification error:', error);
      Alert.alert('Erreur', 'Impossible de joindre le serveur');
    }
  };

  return (
    <KeyboardAvoidingView
      style={{ flex: 1, backgroundColor: COLORS.lightBackground }}
      keyboardVerticalOffset={100}
      behavior="padding">
      <ScrollView
        contentContainerStyle={styles.container}
        showsHorizontalScrollIndicator={false}
        showsVerticalScrollIndicator={false}>

        <View style={styles.headerContainer}>
          <View style={styles.logoWrapper}>
            <Image
              source={require('../../../assets/logo.png')}
              style={styles.logo}
            />
            <Text style={styles.appName}>Cameroun Business Tax</Text>
          </View>
          <Text style={styles.subtitle}>Vérification par SMS</Text>
        </View>

        <View style={styles.section}>
          <Text style={styles.sectionText}>
            Saisissez le code à 6 chiffres envoyé par SMS au :
          </Text>

          <View style={styles.phoneDisplay}>
            <span style={styles.phoneCountry}>+237</span>
            <span style={styles.phoneNumber}>{phone}</span>
          </View>
        </View>

        {/* 6 code inputs */}
        <View style={styles.codeGrid}>
          {code.map((_, i) => (
            <TextInput
              key={i}
              ref={codeInputs.current[i]}
              inputMode="numeric"
              maxLength={1}
              value={code[i]}
              onChangeText={(text) => {
                const newCode = [...code];
                newCode[i] = text;
                setCode(newCode);

                // Move to next input if filled
                if (text && i < 5) {
                  codeInputs.current[i + 1]?.focus();
                } else if (!text && i > 0) {
                  codeInputs.current[i - 1]?.focus();
                }
              }}
              style={styles.codeInput}
              keyboardType="phone"
            />
          ))}
        </View>

        {/* Timer display */}
        <View style={styles.timerContainer}>
          <MaterialCommunityIcons
            name={resendTimer.disabled ? 'timer' : 'timer-outline'}
            size={20}
            color={resendTimer.disabled ? COLORS.lightOnSurfaceVariant : COLORS.lightPrimary}
          />
          <Text style={styles.timerText}>
            {resendTimer.seconds > 9 ? resendTimer.seconds : '0' + resendTimer.seconds}s
          </Text>
          {resendTimer.disabled ? null : (
            <TouchableOpacity style={styles.resendBtn} onPress={resendCode}>
              <Text style={styles.resendText}>Renvoyer</Text>
            </TouchableOpacity>
          )}
        </View>

        {/* Error state */}
        {showError && (
          <View style={styles.errorBanner}>
            <MaterialCommunityIcons
              name="error"
              size={20}
              color={COLORS.statusDanger}
            />
            <Text style={styles.errorText}>
              Code invalide. Il reste {resendTimer.seconds} essais.
            </Text>
          </View>
        )}

        {/* Continue button */}
        <TouchableOpacity
          style={styles.continueBtn}
          onPress={verifyCode}
          disabled={code.some((c) => c === '')}>
          <MaterialCommunityIcons name="check" size={20} color={COLORS.lightOnPrimary} />
          <Text style={styles.continueText}>Valider et ouvrir ma boutique</Text>
        </TouchableOpacity>
      </ScrollView>
    </KeyboardAvoidingView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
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
  header: {
    padding: 20,
    borderBottomWidth: 1,
    borderColor: '#E0E0E0',
    backgroundColor: '#FFFFFF',
  },
  backButton: {
    padding: 8,
  },
  headerText: {
    fontFamily: 'Inter_600SemiBold',
    fontSize: 20,
    color: COLORS.lightOnSurface,
    marginLeft: 12,
  },
  section: {
    padding: 20,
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
    padding: 0 20,
    marginBottom: 24,
  },
  codeInput: {
    width: 50,
    height: 50,
    borderRadius: 12,
    backgroundColor: 'rgba(255,255,255,0.9)',
    border: 2,
    borderColor: COLORS.brandRose,
    fontFamily: 'Red Hat Mono',
    fontSize: 24,
    textAlign: 'center',
    marginHorizontal: 4,
    color: COLORS.lightOnSurface,
  },
  timerContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 24,
  },
  timerText: {
    fontFamily: 'Red Hat Mono',
    fontSize: 14,
    color: COLORS.lightOnSurfaceVariant,
    marginLeft: 6,
  },
  resendBtn: {
    color: COLORS.brandRose,
    fontFamily: 'Inter_500Medium',
    fontSize: 12,
  },
  resendText: {
    color: COLORS.brandRose,
    fontFamily: 'Inter_500Medium',
    fontSize: 12,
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
  continueBtn: {
    width: '100%',
    backgroundColor: COLORS.brandRose,
    borderRadius: 28,
    padding: 16,
    alignItems: 'center',
    marginHorizontal: 20,
    marginBottom: 24,
  },
  continueText: {
    fontFamily: 'Inter_600SemiBold',
    fontSize: 16,
    color: COLORS.lightOnPrimary,
  },
});