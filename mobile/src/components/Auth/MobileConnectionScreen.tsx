import React, { useState, useRef } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
  MaterialCommunityIcons,
  Image,
  Alert,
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
};

export const MobileConnectionScreen: React.FC = () => {
  const navigation = useNavigation();
  const [phone, setPhone] = useState('677 42 18 90');
  const [otpStep, setOtpStep] = useState('phone'); // 'phone' or 'otp'
  const [code, setCode] = useState(['', '', '', '', '', '']);
  const codeInputs = useRef<TextInput[]>([]);

  const switchStep = (step: 'phone' | 'otp') => {
    setOtpStep(step);
  };

  const verifyOtp = async () => {
    const fullCode = code.join('');
    if (fullCode.length !== 6) {
      Alert.alert('Erreur', 'Veuillez entrer un code à 6 chiffres');
      return;
    }
    // In real app: verify code with Supabase/backend
    // For demo: login success
    navigation.replace('AppTabs');
  };

  return (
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
        <Text style={styles.subtitle}>Connexion par SMS</Text>
      </View>
      {/* Phone step */}
      {otpStep === 'phone' && (
        <View style={styles.stepPhone}>
          <Text style={styles.stepTitle}>Numéro de téléphone</Text>
          <Text style={styles.stepSubtitle}>
            Saisissez votre téléphone pour vous connecter.
          </Text>

          <View style={styles.inputCard}>
            <TextInput
              placeholder="+237 6XX XX XX XX"
              value={phone}
              onChangeText={setPhone}
              keyboardType="phone"
              autoCapitalize="none"
              style={styles.input}
              placeholderTextColor={COLORS.lightOnSurfaceVariant}
              ref={codeInputs[0]}
            />
          </View>

          <TouchableOpacity style={styles.sendBtn} onPress={verifyOtp}>
            <MaterialCommunityIcons name="sms" size={20} color={COLORS.brandRose} />
            <Text style={styles.sendBtnText}>Recevoir le code par SMS</Text>
          </TouchableOpacity>

          <View style={styles.alreadyConnected}>
            <MaterialCommunityIcons
              name="wifi_off"
              size={20}
              color={COLORS.lightPrimary}
            />
            <Text style={styles.alreadyConnectedText}>
              Déjà connecté sur cet appareil ? Vos saisies hors ligne restent
              accessibles sans connexion.
            </Text>
          </View>
        </View>
      )}

      {/* OTP step */}
      {otpStep === 'otp' && (
        <View style={styles.stepOtp}>
          <Text style={styles.stepTitle}>Code SMS à 6 chiffres</Text>
          <Text style={styles.stepSubtitle}>
            Envoyé au +237 677 42 18 90
          </Text>

          <View style={styles.codeGrid}>
            {['', '', '', '', '', ''].map((_, i) => (
              <TextInput
                key={i}
                inputMode="numeric"
                maxLength={1}
                value={code[i]}
                onChangeText={(text) => {
                  const newCode = [...code];
                  newCode[i] = text;
                  setCode(newCode);
                  if (text && i < 5) codeInputs.current[i + 1]?.focus();
                  else if (!text && i > 0) codeInputs.current[i - 1]?.focus();
                }}
                style={styles.codeInput}
                ref={codeInputs[i + 1]}
              />
            ))}
          </View>

          <TouchableOpacity style={styles.verifyBtn} onPress={verifyOtp}>
            <MaterialCommunityIcons name="check" size={20} color={COLORS.lightOnPrimary} />
            <Text style={styles.verifyBtnText}>Valider et ouvrir ma boutique</Text>
          </TouchableOpacity>

          <TouchableOpacity style={styles.resendBtn} onPress={() => {}}>
            <Text style={styles.resendText}>Renvoyer un code SMS</Text>
          </TouchableOpacity>
        </View>
      )}
    </ScrollView>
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
  stepPhone: {
    padding: 20,
  },
  stepOtp: {
    padding: 20,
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
  sendBtn: {
    width: '100%',
    backgroundColor: COLORS.brandRose,
    borderRadius: 28,
    padding: 16,
    alignItems: 'center',
    marginTop: 24,
    marginBottom: 16,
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