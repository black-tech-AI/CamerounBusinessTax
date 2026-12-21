
import { useRouter } from 'expo-router';
import React, { useRef, useState } from 'react';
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
  lightOnSurfaceVariant: '#5B4042',
  lightBackground: '#FFF5F7',
  lightOnBackground: '#271719',
  statusSuccess: '#0E7A4B',
  statusSuccessBg: '#E6F7EF',
  statusNeutral: '#4E4345',
  statusError: '#D32F2F',
};

type Step1PhoneProps = {
  phone: string;
  setPhone: (value: string) => void;
  handleNext: () => void;
};

type Step2CodeProps = {
  phone: string;
  code: string[];
  setCode: React.Dispatch<React.SetStateAction<string[]>>;
  codeInputs: React.MutableRefObject<
    (React.ComponentRef<typeof TextInput> | null)[]
  >;
  handleNext: () => void;
  prev: () => void;
};

type Step3NewPasswordProps = {
  newPassword: string;
  confirmPassword: string;
  setNewPassword: (value: string) => void;
  setConfirmPassword: (value: string) => void;
  handleNext: () => void;
  prev: () => void;
};

export const ForgotPasswordScreen: React.FC = () => {
  const router = useRouter();

  const [step, setStep] = useState(1);
  const [phone, setPhone] = useState('');
  const [code, setCode] = useState(['', '', '', '', '', '']);
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');

  const codeInputs = useRef<
    (React.ComponentRef<typeof TextInput> | null)[]
  >([]);

  const steps = [
    {
      label: 'Numéro',
      description: 'Entrez votre numéro pour recevoir un code',
    },
    {
      label: 'Code',
      description: 'Vérifiez votre code de confirmation',
    },
    {
      label: 'Nouveau mot de passe',
      description: 'Choisissez un mot de passe sécurisé',
    },
  ];

  const nextStep = () => {
    if (step < 3) {
      setStep((current) => current + 1);
    }
  };

  const prevStep = () => {
    if (step > 1) {
      setStep((current) => current - 1);
    }
  };

  const handleStep1 = () => {
    if (!phone.trim()) {
      Alert.alert('Erreur', 'Veuillez entrer votre numéro de téléphone.');
      return;
    }

    setStep(2);
  };

  const handleStep2 = () => {
    const fullCode = code.join('');

    if (!/^\d{6}$/.test(fullCode)) {
      Alert.alert('Erreur', 'Veuillez entrer un code à 6 chiffres.');
      return;
    }

    setStep(3);
  };

  const handleStep3 = () => {
    if (newPassword.length < 8) {
      Alert.alert(
        'Mot de passe invalide',
        'Votre mot de passe doit contenir au moins 8 caractères.'
      );
      return;
    }

    if (!/\d/.test(newPassword)) {
      Alert.alert(
        'Mot de passe invalide',
        'Votre mot de passe doit contenir au moins un chiffre.'
      );
      return;
    }

    if (!/[^A-Za-z0-9]/.test(newPassword)) {
      Alert.alert(
        'Mot de passe invalide',
        'Votre mot de passe doit contenir au moins un caractère spécial.'
      );
      return;
    }

    if (newPassword !== confirmPassword) {
      Alert.alert(
        'Erreur',
        'Les deux mots de passe ne correspondent pas.'
      );
      return;
    }

    Alert.alert(
      'Succès',
      'Les informations ont été validées. La connexion au service de réinitialisation reste à effectuer.',
      [
        {
          text: 'Continuer',
          onPress: () => router.push('/(auth)/login'),
        },
      ]
    );
  };

  return (
    <KeyboardAvoidingView
      style={styles.keyboardContainer}
      keyboardVerticalOffset={Platform.OS === 'ios' ? 20 : 0}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ScrollView
        contentContainerStyle={styles.container}
        showsHorizontalScrollIndicator={false}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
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
            Réinitialiser le mot de passe
          </Text>
        </View>

        {/* Indicateur des étapes */}
        <View style={styles.stepIndicator}>
          {steps.map((item, index) => (
            <View
              key={item.label}
              style={[
                styles.stepDot,
                step >= index + 1
                  ? styles.stepDotActive
                  : styles.stepDotInactive,
              ]}
            />
          ))}
        </View>

        <View style={styles.header}>
          <Text style={styles.counter}>
            Étape {step} sur 3
          </Text>
        </View>

        {/* Étape 1 : numéro de téléphone */}
        {step === 1 && (
          <Step1Phone
            phone={phone}
            setPhone={setPhone}
            handleNext={handleStep1}
          />
        )}

        {/* Étape 2 : code de vérification */}
        {step === 2 && (
          <Step2Code
            phone={phone}
            code={code}
            setCode={setCode}
            codeInputs={codeInputs}
            handleNext={handleStep2}
            prev={prevStep}
          />
        )}

        {/* Étape 3 : nouveau mot de passe */}
        {step === 3 && (
          <Step3NewPassword
            newPassword={newPassword}
            confirmPassword={confirmPassword}
            setNewPassword={setNewPassword}
            setConfirmPassword={setConfirmPassword}
            handleNext={handleStep3}
            prev={prevStep}
          />
        )}

        {/* Barre de progression */}
        <View style={styles.progressBar}>
          {steps.map((item, index) => (
            <View
              key={item.label}
              style={[
                styles.progressSegment,
                step >= index + 1 && styles.progressSegmentActive,
              ]}
            />
          ))}
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
};

// --------------------------------------------------
// ÉTAPE 1 : SAISIE DU NUMÉRO DE TÉLÉPHONE
// --------------------------------------------------

const Step1Phone: React.FC<Step1PhoneProps> = ({
  phone,
  setPhone,
  handleNext,
}) => {
  return (
    <View style={styles.stepContent}>
      <Text style={styles.stepTitle}>
        Mot de passe oublié ?
      </Text>

      <Text style={styles.stepSubtitle}>
        Entrez votre numéro de téléphone pour recevoir un code de vérification.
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
        style={styles.nextBtn}
        onPress={handleNext}
        activeOpacity={0.8}
      >
        <Text style={styles.nextBtnText}>
          Envoyer le code SMS
        </Text>
      </TouchableOpacity>
    </View>
  );
};

// --------------------------------------------------
// ÉTAPE 2 : CODE DE VÉRIFICATION
// --------------------------------------------------

const Step2Code: React.FC<Step2CodeProps> = ({
  phone,
  code,
  setCode,
  codeInputs,
  handleNext,
  prev,
}) => {
  const handleCodeChange = (value: string, index: number) => {
    const digit = value.replace(/\D/g, '').slice(-1);

    const updatedCode = [...code];
    updatedCode[index] = digit;
    setCode(updatedCode);

    if (digit && index < 5) {
      codeInputs.current[index + 1]?.focus();
    } else if (!digit && index > 0) {
      codeInputs.current[index - 1]?.focus();
    }
  };

  return (
    <View style={styles.stepContent}>
      <Text style={styles.stepTitle}>
        Code de vérification
      </Text>

      <Text style={styles.stepSubtitle}>
        Entrez le code à 6 chiffres associé au numéro {phone}.
      </Text>

      <View style={styles.codeGrid}>
        {code.map((digit, index) => (
          <TextInput
            key={index}
            ref={(ref) => {
              codeInputs.current[index] = ref;
            }}
            keyboardType="number-pad"
            maxLength={1}
            value={digit}
            onChangeText={(value) => handleCodeChange(value, index)}
            style={styles.codeInput}
            textAlign="center"
            selectTextOnFocus
          />
        ))}
      </View>

      <TouchableOpacity
        style={styles.nextBtn}
        onPress={handleNext}
        activeOpacity={0.8}
      >
        <Text style={styles.nextBtnText}>
          Valider le code
        </Text>
      </TouchableOpacity>

      <TouchableOpacity
        style={styles.prevBtn}
        onPress={prev}
        activeOpacity={0.8}
      >
        <Text style={styles.prevText}>
          Retour
        </Text>
      </TouchableOpacity>
    </View>
  );
};

// --------------------------------------------------
// ÉTAPE 3 : NOUVEAU MOT DE PASSE
// --------------------------------------------------

const Step3NewPassword: React.FC<Step3NewPasswordProps> = ({
  newPassword,
  confirmPassword,
  setNewPassword,
  setConfirmPassword,
  handleNext,
  prev,
}) => {
  const hasMinLength = newPassword.length >= 8;
  const hasNumber = /\d/.test(newPassword);
  const hasSpecialCharacter = /[^A-Za-z0-9]/.test(newPassword);

  const renderCriterion = (valid: boolean, label: string) => (
    <View style={styles.criteriaItem}>
      <MaterialCommunityIcons
        name={valid ? 'check-circle' : 'circle-outline'}
        size={17}
        color={valid ? COLORS.statusSuccess : COLORS.lightOutline}
      />

      <Text
        style={[
          styles.criteriaText,
          valid && styles.criteriaTextValid,
        ]}
      >
        {label}
      </Text>
    </View>
  );

  return (
    <View style={styles.stepContent}>
      <Text style={styles.stepTitle}>
        Nouveau mot de passe
      </Text>

      <Text style={styles.stepSubtitle}>
        Choisissez un mot de passe sécurisé.
      </Text>

      <View style={styles.inputCard}>
        <TextInput
          placeholder="Nouveau mot de passe"
          value={newPassword}
          onChangeText={setNewPassword}
          secureTextEntry
          autoCapitalize="none"
          style={styles.input}
          placeholderTextColor={COLORS.lightOnSurfaceVariant}
        />
      </View>

      <View style={styles.criteriaList}>
        {renderCriterion(hasMinLength, 'Au moins 8 caractères')}
        {renderCriterion(hasNumber, 'Au moins 1 chiffre')}
        {renderCriterion(
          hasSpecialCharacter,
          'Au moins 1 caractère spécial'
        )}
      </View>

      <View style={styles.inputCard}>
        <TextInput
          placeholder="Confirmer le mot de passe"
          value={confirmPassword}
          onChangeText={setConfirmPassword}
          secureTextEntry
          autoCapitalize="none"
          style={styles.input}
          placeholderTextColor={COLORS.lightOnSurfaceVariant}
        />
      </View>

      <View style={styles.prevNextButtons}>
        <TouchableOpacity
          style={styles.prevBtn}
          onPress={prev}
          activeOpacity={0.8}
        >
          <Text style={styles.prevText}>
            Retour
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.nextBtn}
          onPress={handleNext}
          activeOpacity={0.8}
        >
          <Text style={styles.nextBtnText}>
            Enregistrer
          </Text>
        </TouchableOpacity>
      </View>
    </View>
  );
};

// --------------------------------------------------
// STYLES
// --------------------------------------------------

const styles = StyleSheet.create({
  keyboardContainer: {
    flex: 1,
    backgroundColor: COLORS.lightBackground,
  },

  container: {
    flexGrow: 1,
    backgroundColor: COLORS.lightBackground,
    paddingBottom: 30,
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
    width: 32,
    height: 5,
    borderRadius: 5,
    marginHorizontal: 4,
  },

  stepDotActive: {
    backgroundColor: COLORS.brandRose,
  },

  stepDotInactive: {
    backgroundColor: '#E6D6DA',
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
    paddingVertical: 0,
    paddingHorizontal: 20,
  },

  stepTitle: {
    fontFamily: 'Inter_600SemiBold',
    fontSize: 18,
    color: COLORS.lightOnBackground,
    marginBottom: 4,
  },

  stepSubtitle: {
    fontFamily: 'Inter_400Regular',
    fontSize: 12,
    color: COLORS.lightOnSurfaceVariant,
    marginBottom: 24,
    lineHeight: 19,
  },

  inputCard: {
    backgroundColor: COLORS.lightSurfaceBright,
    borderRadius: 12,
    padding: 16,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: '#F0E1E5',
  },

  input: {
    fontFamily: 'Inter_400Regular',
    fontSize: 16,
    height: 50,
    color: COLORS.lightOnBackground,
  },

  codeGrid: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 24,
  },

  codeInput: {
    width: 43,
    height: 52,
    borderWidth: 1,
    borderColor: COLORS.lightOutline,
    borderRadius: 10,
    backgroundColor: COLORS.lightSurfaceBright,
    fontSize: 20,
    fontFamily: 'Inter_600SemiBold',
    color: COLORS.lightOnBackground,
  },

  criteriaList: {
    marginTop: 4,
    marginBottom: 16,
  },

  criteriaItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 10,
  },

  criteriaText: {
    fontFamily: 'Inter_400Regular',
    fontSize: 12,
    color: COLORS.lightOnSurfaceVariant,
  },

  criteriaTextValid: {
    color: COLORS.statusSuccess,
  },

  progressBar: {
    flexDirection: 'row',
    justifyContent: 'center',
    paddingHorizontal: 20,
    marginTop: 30,
  },

  progressSegment: {
    width: 32,
    height: 4,
    backgroundColor: '#E6D6DA',
    borderRadius: 4,
    marginHorizontal: 4,
  },

  progressSegmentActive: {
    backgroundColor: COLORS.brandRose,
  },

  nextBtn: {
    width: '100%',
    backgroundColor: COLORS.brandRose,
    borderRadius: 28,
    padding: 14,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 12,
  },

  nextBtnText: {
    fontFamily: 'Inter_600SemiBold',
    fontSize: 15,
    color: COLORS.lightOnPrimary,
  },

  prevBtn: {
    width: '100%',
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    padding: 12,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 12,
    borderWidth: 1,
    borderColor: '#F0E1E5',
  },

  prevText: {
    fontFamily: 'Inter_500Medium',
    fontSize: 13,
    color: COLORS.lightOnBackground,
  },

  prevNextButtons: {
    flexDirection: 'column',
    width: '100%',
    marginTop: 8,
  },
});

export default ForgotPasswordScreen;
