import React, { useState, useRef } from 'react';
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
  statusNeutral: '#4E4345',
};

export const ForgotPasswordScreen: React.FC = () => {
  const navigation = useNavigation();
  const [step, setStep] = useState(1);
  const [phone, setPhone] = useState('677 42 18 90');
  const [code, setCode] = useState(['', '', '', '', '', '']);
  const codeInputs = useRef<TextInput[]>([]);
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const dispatch = useRef();

  const steps = [
    { label: 'Numéro', description: 'Entrez votre numéro pour recevoir un code' },
    { label: 'Code', description: 'Envoyé au +237 677 42 18 90' },
    { label: 'Nouveau mot de passe', description: 'Choisissez un mot de passe sécurisé' },
  ];

  const nextStep = () => {
    if (step < 3) setStep((s) => s + 1);
  };

  const prevStep = () => {
    if (step > 1) setStep((s) => s - 1);
  };

  const handleStep1 = async () => {
    if (!phone.trim()) {
      Alert.alert('Erreur', 'Veuillez entrer votre téléphone');
      return;
    }
    // In real app: send SMS with code
    // Here: directly go to step 2 with hardcoded code for demo
    setStep(2);
  };

  const handleStep2 = async () => {
    const fullCode = code.join('');
    if (fullCode.length !== 6) {
      Alert.alert('Erreur', 'Veuillez entrer un code à 6 chiffres');
      return;
    }
    // In real app: verify code with backend
    // For demo: go to step 3
    setStep(3);
  };

  const handleStep3 = async () => {
    if (newPassword.length < 8) {
      Alert.alert('Erreur', 'Mot de passe trop court (8+ caractères)');
      return;
    }
    if (newPassword !== confirmPassword) {
      Alert.alert('Erreur', 'Les mots de passe ne correspondent pas');
      return;
    }
    // In real app: update password via backend
    Alert.alert('Succès', 'Mot de passe modifié avec succès !');
    navigation.navigate('Login');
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
          <Text style={styles.subtitle}>Réinitialiser le mot de passe</Text>
        </View>

        {/* Step indicator */}
        <View style={styles.stepIndicator}>
          {steps.map((_, i) => (
            <View
              key={i}
              style={[
                styles.stepDot,
                step > i + 1 ? styles.stepDotActive : styles.stepDotInactive,
              ]}
            />
          ))}
        </View>

        {/* Header counter */}
        <View style={styles.header}>
          <Text style={styles.counter}>{step} sur 3</Text>
        </View>

        {/* Step content */}
        {step === 1 && <Step1Phone handleNext={nextStep} />}
        {step === 2 && <Step2Code handleNext={nextStep} prev={prevStep} />}
        {step === 3 && (
          <Step3NewPassword
            handleNext={nextStep}
            prev={prevStep}
            setNewPassword={setNewPassword}
            setConfirmPassword={setConfirmPassword}
          />
        )}

        {/* Progress segments at bottom */}
        <View style={styles.progressBar}>
          <View style={styles.progressSegment} />
          <View style={styles.progressSegment} />
          <View style={styles.progressSegment} />
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
};

const Step1Phone = ({ handleNext }: { handleNext: () => void }) => {
  return (
    <View style={styles.stepContent}>
      <Text style={styles.stepTitle}>Mot de passe oublié</Text>
      <Text style={styles.stepSubtitle}>
        Entrez votre numéro pour recevoir un code par SMS.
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

      <TouchableOpacity style={styles.nextBtn} onPress={handleNext}>
        <Text style={styles.nextBtnText}>Envoyer le code SMS</Text>
      </TouchableOpacity>
    </View>
  );
};

const Step2Code = ({ handleNext, prev }: { handleNext: () => void; prev: () => void }) => {
  return (
    <View style={styles.stepContent}>
      <Text style={styles.stepTitle}>Code de vérification</Text>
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

      <TouchableOpacity style={styles.nextBtn} onPress={handleNext}>
        <Text style={styles.nextBtnText}>Valider le code</Text>
      </TouchableOpacity>

      <TouchableOpacity style={styles.prevBtn} onPress={prev}>
        <Text style={styles.prevText}>Retour</Text>
      </TouchableOpacity>
    </View>
  );
};

const Step3NewPassword = ({
  handleNext,
  prev,
  setNewPassword,
  setConfirmPassword,
}: {
  handleNext: () => void;
  prev: () => void;
  setNewPassword: React.Dispatch<React.SetStateAction<string>>;
  setConfirmPassword: React.Dispatch<React.SetStateAction<string>>;
}) => {
  return (
    <View style={styles.stepContent}>
      <Text style={styles.stepTitle}>Nouveau mot de passe</Text>
      <Text style={styles.stepSubtitle}>
        Choisissez un mot de passe sécurisé.
      </Text>

      <View style={styles.inputCard}>
        <TextInput
          placeholder="Nouveau mot de passe"
          value={newPassword}
          onChangeText={setNewPassword}
          secureTextEntry={true}
          style={styles.input}
          placeholderTextColor={COLORS.lightOnSurfaceVariant}
        />
      </View>

      <View style={styles.criteriaList}>
        <View style={styles.criteriaItem}>
          <MaterialCommunityIcons
            name="check_circle"
            size={16}
            color={COLORS.statusSuccess}
          />
          <Text style={styles.criteriaText}>Au moins 8 caractères</Text>
        </View>
        <View style={styles.criteriaItem}>
          <MaterialCommunityIcons
            name="check_circle"
            size={16}
            color={COLORS.statusSuccess}
          />
          <Text style={styles.criteriaText}>Au moins 1 chiffre</Text>
        </View>
        <View style={styles.criteriaItem}>
          <MaterialCommunityIcons
            name="check_circle"
            size={16}
            color={COLORS.statusSuccess}
          />
          <Text style={styles.criteriaText}>Au moins 1 caractère spécial</Text>
        </View>
      </View>

      <View style={styles.prevNextButtons}>
        <TouchableOpacity style={styles.prevBtn} onPress={prev}>
          <Text style={styles.prevText}>Retour</Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.nextBtn} onPress={handleNext}>
          <Text style={styles.nextBtnText}>Enregistrer le mot de passe</Text>
        </TouchableOpacity>
      </View>
    </View>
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
  stepIndicator: {
    height: 30,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 20,
  },
  stepDot: {
    width: 12,
    height: 1.5,
    borderRadius: 0.75,
    backgroundColor: 'rgba(255,255,255,0.3)',
    marginHorizontal: 4,
    transition: 'background-color 0.3s',
  },
  stepDotActive: {
    backgroundColor: COLORS.brandRose,
  },
  stepDotInactive: {
    backgroundColor: 'transparent',
  },
  header: {
    marginBottom: 16,
    alignItems: 'center',
  },
  counter: {
    fontFamily: 'Inter_600SemiBold',
    fontSize: 14,
    color: COLORS.lightPrimary,
  },
  stepContent: {
    padding: 0 20,
  },
  stepTitle: {
    fontFamily: 'Inter_600SemiBold',
    fontSize: 18,
    color: COLORS.lightOnSurface,
    marginBottom: 4,
  },
  stepSubtitle: {
    fontFamily: 'Inter_400Regular',
    fontSize: 12,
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
  criteriaList: {
    marginTop: 20,
  },
  criteriaItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 8,
    fontFamily: 'Inter_400Regular',
    fontSize: 12,
    color: COLORS.lightOnSurfaceVariant,
  },
  progressBar: {
    padding: 0 20,
    marginTop: 30,
  },
  progressSegment: {
    width: 12,
    height: 1.5,
    backgroundColor: 'rgba(0,0,0,0.1)',
    borderRadius: 0.75,
    marginHorizontal: 4,
  },
  nextBtn: {
    width: '100%',
    backgroundColor: COLORS.brandRose,
    borderRadius: 28,
    padding: 14,
    alignItems: 'center',
    marginTop: 20,
  },
  nextBtnText: {
    fontFamily: 'Inter_600SemiBold',
    fontSize: 16,
    color: COLORS.lightOnPrimary,
  },
  prevBtn: {
    width: '45%',
    backgroundColor: 'rgba(255,255,255,0.5)',
    borderRadius: 12,
    padding: 12,
    alignItems: 'center',
    position: 'absolute',
    left: 0,
  },
  prevText: {
    fontFamily: 'Inter_500Medium',
    fontSize: 12,
    color: COLORS.lightOnSurface,
  },
  nextBtnFull: {
    width: '100%',
    backgroundColor: COLORS.brandRose,
    borderRadius: 28,
    padding: 14,
    alignItems: 'center',
    marginTop: 20,
  },
  nextBtnTextFull: {
    fontFamily: 'Inter_600SemiBold',
    fontSize: 16,
    color: COLORS.lightOnPrimary,
  },
  prevText: {
    fontFamily: 'Inter_500Medium',
    fontSize: 12,
    color: COLORS.lightOnSurface,
  },
});