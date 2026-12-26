import { useLocalSearchParams, useRouter } from 'expo-router';
import React, { useEffect, useRef, useState } from 'react';
import {
  Alert,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { COLORS, radius, spacing, typography } from '../../../theme';
import {
  AuthGradientHeader,
  AuthScreenShell,
  authButtonShadow,
} from './AuthPrimitives';

export const SmsVerificationScreen: React.FC = () => {
  const router = useRouter();
  const params = useLocalSearchParams<{ phone?: string }>();
  const displayPhone = params.phone || '+237 677 42 18 90';

  const [code, setCode] = useState(['4', '8', '2', '9', '', '']);
  const [secondsLeft, setSecondsLeft] = useState(120);
  const inputRefs = useRef<(React.ComponentRef<typeof TextInput> | null)[]>([]);

  useEffect(() => {
    if (secondsLeft <= 0) return;
    const interval = setInterval(() => {
      setSecondsLeft((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(interval);
  }, [secondsLeft]);

  const minutes = String(Math.floor(secondsLeft / 60)).padStart(2, '0');
  const seconds = String(secondsLeft % 60).padStart(2, '0');
  const canResend = secondsLeft === 0;

  const handleBack = () => {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/(auth)/register');
    }
  };

  const handleDigitChange = (text: string, index: number) => {
    const digit = text.replace(/\D/g, '').slice(-1);
    const nextCode = [...code];
    nextCode[index] = digit;
    setCode(nextCode);

    if (digit && index < 5) {
      inputRefs.current[index + 1]?.focus();
    }
  };

  const handleKeyPress = (key: string, index: number) => {
    if (key === 'Backspace' && !code[index] && index > 0) {
      inputRefs.current[index - 1]?.focus();
    }
  };

  const handleResend = () => {
    if (!canResend) return;
    setSecondsLeft(120);
    Alert.alert('Code renvoyé', `Un nouveau code SMS a été envoyé au ${displayPhone}.`);
  };

  const handleVerify = () => {
    const fullCode = code.join('');
    if (fullCode.length !== 6) {
      Alert.alert('Code incomplet', 'Veuillez saisir les 6 chiffres reçus par SMS.');
      return;
    }
    router.replace('/(tabs)');
  };

  return (
    <AuthScreenShell edges={['bottom']}>
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <AuthGradientHeader style={styles.header}>
          <View style={styles.headerRow}>
            <TouchableOpacity
              style={styles.backBtn}
              onPress={handleBack}
              accessibilityLabel="Retour"
              activeOpacity={0.75}
            >
              <MaterialIcons
                name="arrow-back"
                size={20}
                color={COLORS.lightOnPrimary}
              />
            </TouchableOpacity>
            <View style={styles.headerText}>
              <Text style={styles.headerEyebrow}>Sécurité du compte</Text>
              <Text style={styles.headerTitle}>Vérification par SMS</Text>
            </View>
          </View>
        </AuthGradientHeader>

        <ScrollView
          style={styles.flex}
          contentContainerStyle={styles.main}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <View style={styles.content}>
            <View style={styles.infoBlock}>
              <Text style={styles.description}>
                Saisissez le code à 6 chiffres envoyé par SMS au :
              </Text>
              <View style={styles.phoneRow}>
                <Text style={styles.phoneText}>{displayPhone}</Text>
                <TouchableOpacity
                  style={styles.modifyBtn}
                  onPress={handleBack}
                  activeOpacity={0.7}
                >
                  <Text style={styles.modifyText}>Modifier le numéro</Text>
                </TouchableOpacity>
              </View>
            </View>

            <View
              style={styles.codeGrid}
              accessibilityLabel="Code SMS à 6 chiffres"
            >
              {code.map((digit, index) => (
                <TextInput
                  key={index}
                  ref={(el) => {
                    inputRefs.current[index] = el;
                  }}
                  value={digit}
                  onChangeText={(text) => handleDigitChange(text, index)}
                  onKeyPress={({ nativeEvent }) =>
                    handleKeyPress(nativeEvent.key, index)
                  }
                  keyboardType="number-pad"
                  maxLength={1}
                  selectTextOnFocus
                  accessibilityLabel={`Chiffre ${index + 1}`}
                  style={[
                    styles.codeBox,
                    digit ? styles.codeBoxFilled : styles.codeBoxEmpty,
                  ]}
                />
              ))}
            </View>

            <View style={styles.timerCard}>
              <View style={styles.timerLeft}>
                <MaterialIcons
                  name="timer"
                  size={20}
                  color={COLORS.lightPrimary}
                />
                <Text style={styles.timerText}>
                  {minutes}:{seconds}
                </Text>
              </View>
              <TouchableOpacity
                style={[
                  styles.resendBtn,
                  !canResend && styles.resendBtnDisabled,
                ]}
                onPress={handleResend}
                disabled={!canResend}
                activeOpacity={0.75}
              >
                <Text
                  style={[
                    styles.resendText,
                    !canResend && styles.resendTextDisabled,
                  ]}
                >
                  Renvoyer
                </Text>
              </TouchableOpacity>
            </View>
          </View>

          <TouchableOpacity
            style={styles.primaryBtn}
            onPress={handleVerify}
            activeOpacity={0.85}
          >
            <Text style={styles.primaryBtnText}>Vérifier le code</Text>
            <MaterialIcons
              name="check"
              size={20}
              color={COLORS.lightOnPrimary}
            />
          </TouchableOpacity>
        </ScrollView>
      </KeyboardAvoidingView>
    </AuthScreenShell>
  );
};

const styles = StyleSheet.create({
  flex: { flex: 1 },
  header: {
    paddingHorizontal: spacing.lg,
    paddingTop: Platform.OS === 'ios' ? 56 : 36,
    paddingBottom: spacing.xl,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  backBtn: {
    width: 48,
    height: 48,
    borderRadius: radius.full,
    backgroundColor: 'rgba(255, 255, 255, 0.2)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.3)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerText: {
    flex: 1,
  },
  headerEyebrow: {
    ...typography.labelMd,
    color: COLORS.lightOnPrimary,
  },
  headerTitle: {
    ...typography.headlineMd,
    color: COLORS.lightOnPrimary,
  },
  main: {
    flexGrow: 1,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.xl,
    paddingBottom: spacing['2xl'],
    justifyContent: 'space-between',
    gap: spacing.xl,
  },
  content: {
    gap: spacing.xl,
  },
  infoBlock: {
    gap: spacing.xs,
  },
  description: {
    ...typography.bodyMd,
    color: COLORS.lightOnSurfaceVariant,
  },
  phoneRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  phoneText: {
    ...typography.titleMd,
    color: COLORS.lightOnSurface,
    fontVariant: ['tabular-nums'],
  },
  modifyBtn: {
    minHeight: 48,
    justifyContent: 'center',
  },
  modifyText: {
    ...typography.labelMd,
    color: COLORS.lightPrimary,
  },
  codeGrid: {
    flexDirection: 'row',
    gap: spacing.sm,
    justifyContent: 'space-between',
  },
  codeBox: {
    flex: 1,
    height: 56,
    borderRadius: radius.lg,
    backgroundColor: COLORS.lightSurfaceBright,
    textAlign: 'center',
    ...typography.headlineMd,
    color: COLORS.lightOnSurface,
    fontVariant: ['tabular-nums'],
  },
  codeBoxFilled: {
    borderWidth: 2,
    borderColor: COLORS.brandRose,
  },
  codeBoxEmpty: {
    borderWidth: 1,
    borderColor: COLORS.lightOutlineVariant,
  },
  timerCard: {
    backgroundColor: 'rgba(255, 255, 255, 0.85)',
    borderWidth: 1,
    borderColor: 'rgba(232, 204, 208, 0.6)',
    borderRadius: radius['2xl'],
    padding: spacing.lg,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
  },
  timerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  timerText: {
    ...typography.labelLg,
    color: COLORS.lightOnSurface,
    fontVariant: ['tabular-nums'],
  },
  resendBtn: {
    minHeight: 48,
    paddingHorizontal: spacing.lg,
    borderRadius: radius.full,
    backgroundColor: COLORS.lightPrimaryContainer,
    justifyContent: 'center',
    alignItems: 'center',
  },
  resendBtnDisabled: {
    backgroundColor: COLORS.lightSurfaceContainerHighest,
    opacity: 0.6,
  },
  resendText: {
    ...typography.labelMd,
    color: COLORS.lightPrimary,
  },
  resendTextDisabled: {
    color: COLORS.lightOnSurfaceVariant,
  },
  primaryBtn: {
    width: '100%',
    minHeight: 52,
    paddingHorizontal: spacing.xl,
    borderRadius: radius.full,
    backgroundColor: COLORS.lightPrimary,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    ...authButtonShadow,
  },
  primaryBtnText: {
    ...typography.labelLg,
    color: COLORS.lightOnPrimary,
  },
});

export default SmsVerificationScreen;
