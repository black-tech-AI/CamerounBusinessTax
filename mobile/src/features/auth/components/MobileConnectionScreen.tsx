import { useRouter } from 'expo-router';
import React, { useState } from 'react';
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
import { COLORS, monoFontFamily, radius, spacing, typography } from '../../../theme';
import {
  AuthGradientHeader,
  AuthScreenShell,
  authButtonShadow,
  authCardShadow,
  formatCameroonPhone,
} from './AuthPrimitives';

export const MobileConnectionScreen: React.FC = () => {
  const router = useRouter();
  const [step, setStep] = useState<'phone' | 'otp'>('phone');
  const [phone, setPhone] = useState('677 42 18 90');
  const [otp, setOtp] = useState('482 915');

  const handleSendSms = () => {
    const cleanPhone = phone.replace(/\s+/g, '');
    if (cleanPhone.length < 9) {
      Alert.alert('Erreur', 'Veuillez saisir un numéro de téléphone valide.');
      return;
    }
    setStep('otp');
  };

  const handleValidateOtp = () => {
    const cleanOtp = otp.replace(/\s+/g, '');
    if (cleanOtp.length !== 6) {
      Alert.alert('Erreur', 'Veuillez entrer un code à 6 chiffres.');
      return;
    }
    router.replace('/(tabs)');
  };

  const handleResend = () => {
    Alert.alert('Code renvoyé', `Un nouveau code SMS a été envoyé au +237 ${phone}.`);
  };

  return (
    <AuthScreenShell edges={['bottom']}>
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <AuthGradientHeader style={styles.header}>
          <View style={styles.logoCard}>
            <MaterialIcons
              name="storefront"
              size={26}
              color={COLORS.lightPrimary}
            />
          </View>
          <View style={styles.headerTitleBlock}>
            <Text style={styles.headerEyebrow}>Cameroun Business Tax</Text>
            <Text style={styles.headerTitle}>Connexion à votre boutique</Text>
            <Text style={styles.headerSubtitle}>
              Saisissez vos ventes et préparez votre DSF, même sans réseau.
            </Text>
          </View>
        </AuthGradientHeader>

        <ScrollView
          style={styles.flex}
          contentContainerStyle={styles.main}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          {step === 'phone' ? (
            <View style={styles.section}>
              <View style={styles.card}>
                <Text style={styles.label}>Numéro de téléphone</Text>
                <View style={styles.phoneRow}>
                  <Text style={styles.countryCode}>+237</Text>
                  <TextInput
                    value={phone}
                    onChangeText={(text) => setPhone(formatCameroonPhone(text))}
                    placeholder="6XX XX XX XX"
                    placeholderTextColor={COLORS.lightOutline}
                    keyboardType="phone-pad"
                    style={styles.phoneInput}
                  />
                </View>
              </View>

              <TouchableOpacity
                style={styles.primaryBtn}
                onPress={handleSendSms}
                activeOpacity={0.85}
              >
                <Text style={styles.primaryBtnText}>
                  Recevoir le code par SMS
                </Text>
                <MaterialIcons
                  name="sms"
                  size={20}
                  color={COLORS.lightOnPrimary}
                />
              </TouchableOpacity>

              <View style={styles.offlineCard}>
                <View style={styles.offlineIconCircle}>
                  <MaterialIcons
                    name="wifi-off"
                    size={20}
                    color={COLORS.lightOnPrimaryContainer}
                  />
                </View>
                <View style={styles.offlineTextCol}>
                  <Text style={styles.offlineTitle}>
                    Déjà connecté sur cet appareil ?
                  </Text>
                  <Text style={styles.offlineSubtitle}>
                    Vos saisies hors ligne restent accessibles sans connexion.
                  </Text>
                </View>
              </View>
            </View>
          ) : (
            <View style={styles.section}>
              <View style={styles.otpHeaderRow}>
                <TouchableOpacity
                  style={styles.backBtn}
                  onPress={() => setStep('phone')}
                  accessibilityLabel="Modifier le numéro"
                  activeOpacity={0.75}
                >
                  <MaterialIcons
                    name="arrow-back"
                    size={20}
                    color={COLORS.lightOnSurface}
                  />
                </TouchableOpacity>
                <Text style={styles.sentText}>
                  Code envoyé au +237 {phone}
                </Text>
              </View>

              <View style={styles.card}>
                <Text style={styles.label}>Code SMS à 6 chiffres</Text>
                <TextInput
                  value={otp}
                  onChangeText={(text) => {
                    const digits = text.replace(/\D/g, '').slice(0, 6);
                    setOtp(
                      digits.length > 3
                        ? `${digits.slice(0, 3)} ${digits.slice(3)}`
                        : digits
                    );
                  }}
                  keyboardType="number-pad"
                  placeholder="000 000"
                  placeholderTextColor={COLORS.lightOutline}
                  style={styles.otpInput}
                />
              </View>

              <TouchableOpacity
                style={styles.primaryBtn}
                onPress={handleValidateOtp}
                activeOpacity={0.85}
              >
                <Text style={styles.primaryBtnText}>
                  Valider et ouvrir ma boutique
                </Text>
                <MaterialIcons
                  name="arrow-forward"
                  size={20}
                  color={COLORS.lightOnPrimary}
                />
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.resendBtn}
                onPress={handleResend}
                activeOpacity={0.7}
              >
                <Text style={styles.resendText}>Renvoyer un code SMS</Text>
              </TouchableOpacity>
            </View>
          )}

          <View style={styles.footer}>
            <Text style={styles.footerText}>
              Vos données comptables restent privées et ne sont jamais transmises
              à l’administration fiscale.
            </Text>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </AuthScreenShell>
  );
};

const styles = StyleSheet.create({
  flex: { flex: 1 },
  header: {
    paddingTop: Platform.OS === 'ios' ? 60 : 44,
    paddingBottom: spacing['2xl'],
    gap: spacing.md,
  },
  logoCard: {
    width: 48,
    height: 48,
    borderRadius: radius['2xl'],
    backgroundColor: COLORS.lightSurfaceBright,
    alignItems: 'center',
    justifyContent: 'center',
    ...authCardShadow,
  },
  headerTitleBlock: {
    gap: spacing.xs,
  },
  headerEyebrow: {
    ...typography.labelMd,
    color: COLORS.lightOnPrimary,
  },
  headerTitle: {
    ...typography.headlineLg,
    color: COLORS.lightOnPrimary,
  },
  headerSubtitle: {
    ...typography.bodyMd,
    color: COLORS.lightOnPrimary,
  },
  main: {
    flexGrow: 1,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing['2xl'],
    paddingBottom: spacing['2xl'],
    justifyContent: 'space-between',
    gap: spacing.xl,
  },
  section: {
    gap: spacing.lg,
  },
  card: {
    backgroundColor: 'rgba(255, 255, 255, 0.9)',
    borderWidth: 1,
    borderColor: 'rgba(232, 204, 208, 0.6)',
    borderRadius: radius['2xl'],
    padding: spacing.xl,
    gap: spacing.xs,
    ...authCardShadow,
  },
  label: {
    ...typography.labelMd,
    color: COLORS.lightOnSurfaceVariant,
  },
  phoneRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  countryCode: {
    ...typography.titleMd,
    color: COLORS.lightPrimary,
    fontVariant: ['tabular-nums'],
  },
  phoneInput: {
    ...typography.headlineSm,
    color: COLORS.lightOnSurface,
    padding: 0,
    flex: 1,
    fontVariant: ['tabular-nums'],
  },
  otpHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
  },
  backBtn: {
    width: 48,
    height: 48,
    borderRadius: radius.full,
    backgroundColor: 'rgba(255, 255, 255, 0.9)',
    borderWidth: 1,
    borderColor: 'rgba(232, 204, 208, 0.6)',
    alignItems: 'center',
    justifyContent: 'center',
    ...authCardShadow,
  },
  sentText: {
    ...typography.labelMd,
    color: COLORS.lightOnSurfaceVariant,
    fontVariant: ['tabular-nums'],
    flex: 1,
    textAlign: 'right',
  },
  otpInput: {
    fontFamily: monoFontFamily,
    fontSize: 28,
    lineHeight: 36,
    fontWeight: '700',
    letterSpacing: 3,
    color: COLORS.lightOnSurface,
    padding: 0,
    fontVariant: ['tabular-nums'],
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
  offlineCard: {
    backgroundColor: 'rgba(255, 255, 255, 0.75)',
    borderWidth: 1,
    borderColor: 'rgba(232, 204, 208, 0.6)',
    borderRadius: radius['2xl'],
    padding: spacing.lg,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  offlineIconCircle: {
    width: 40,
    height: 40,
    borderRadius: radius.full,
    backgroundColor: COLORS.lightPrimaryContainer,
    alignItems: 'center',
    justifyContent: 'center',
  },
  offlineTextCol: {
    flex: 1,
  },
  offlineTitle: {
    ...typography.titleMd,
    color: COLORS.lightOnSurface,
  },
  offlineSubtitle: {
    ...typography.bodySm,
    color: COLORS.lightOnSurfaceVariant,
  },
  resendBtn: {
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
  },
  resendText: {
    ...typography.labelMd,
    color: COLORS.lightPrimary,
  },
  footer: {
    alignItems: 'center',
  },
  footerText: {
    ...typography.bodySm,
    color: COLORS.lightOnSurfaceVariant,
    textAlign: 'center',
  },
});

export default MobileConnectionScreen;
