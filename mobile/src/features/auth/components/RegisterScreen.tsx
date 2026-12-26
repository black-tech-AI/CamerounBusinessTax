import { useRouter } from 'expo-router';
import React, { useMemo, useState } from 'react';
import {
  ActivityIndicator,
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
import { authApi } from '../../../services/api/client';
import { COLORS, radius, spacing, typography } from '../../../theme';
import {
  startSession,
  synchronizeProfile,
  toApiPhone,
} from '../services/sessionService';
import {
  AUTH_GRADIENTS,
  AuthGradientHeader,
  AuthScreenShell,
  authButtonShadow,
  authCardShadow,
  formatCameroonPhone,
} from './AuthPrimitives';

function getPasswordStrength(value: string) {
  let score = 0;
  if (value.length >= 8) score += 1;
  if (/[A-Za-z]/.test(value) && /\d/.test(value)) score += 1;
  if (/[^A-Za-z0-9]/.test(value)) score += 1;
  if (/[A-Z]/.test(value) && /[a-z]/.test(value)) score += 1;
  if (!value) return { score: 0, label: '8 caractères minimum, avec une lettre et un chiffre', color: COLORS.lightOnSurfaceVariant };
  if (score <= 1) return { score: 1, label: 'Robustesse : faible', color: COLORS.statusDanger };
  if (score === 2) return { score: 2, label: 'Robustesse : moyenne', color: COLORS.statusWarning };
  return { score, label: 'Robustesse : bonne', color: COLORS.statusSuccess };
}

export const RegisterScreen: React.FC = () => {
  const router = useRouter();
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [continuing, setContinuing] = useState(false);
  const [recoveryCode, setRecoveryCode] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const strength = useMemo(() => getPasswordStrength(password), [password]);
  const passwordsMatch = password.length > 0 && password === confirmPassword;

  const handleBack = () => {
    if (router.canGoBack()) router.back();
    else router.replace('/(auth)/login');
  };

  const handleSubmit = async () => {
    setError(null);
    let normalizedPhone: string;
    try {
      normalizedPhone = toApiPhone(phone);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Numéro invalide.');
      return;
    }
    if (password.length < 8 || !/[A-Za-z]/.test(password) || !/\d/.test(password)) {
      setError('Le mot de passe doit contenir au moins 8 caractères, une lettre et un chiffre.');
      return;
    }
    if (!passwordsMatch) {
      setError('Les mots de passe ne correspondent pas.');
      return;
    }

    setLoading(true);
    try {
      const result = await authApi.register(normalizedPhone, password);
      // Persist the account before displaying the one-time recovery code.
      await startSession(result.session, result.user, result.recoveryCode);
      setRecoveryCode(result.recoveryCode);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Création du compte impossible.');
    } finally {
      setLoading(false);
    }
  };

  const handleContinue = async () => {
    setContinuing(true);
    setError(null);
    try {
      const profile = await synchronizeProfile();
      router.replace(profile.businesses.length === 0 ? '/(auth)/mobile-register' : '/(tabs)');
    } catch (cause) {
      Alert.alert(
        'Compte créé',
        cause instanceof Error
          ? `${cause.message}\n\nVotre compte est enregistré : vous pouvez réessayer.`
          : 'Votre compte est enregistré. Réessayez.'
      );
    } finally {
      setContinuing(false);
    }
  };

  if (recoveryCode) {
    return (
      <AuthScreenShell contentStyle={styles.recoveryContainer}>
        <ScrollView contentContainerStyle={styles.recoveryScroll} showsVerticalScrollIndicator={false}>
          <View style={styles.recoveryIcon}>
            <MaterialIcons name="key" size={42} color={COLORS.lightOnPrimary} />
          </View>
          <Text style={styles.recoveryTitle}>Votre compte est créé</Text>
          <Text style={styles.recoverySubtitle}>
            Notez ce code de récupération maintenant. Il sera affiché une seule fois et le serveur ne pourra pas le redonner.
          </Text>
          <View style={styles.recoveryCard}>
            <Text style={styles.recoveryLabel}>CODE DE RÉCUPÉRATION</Text>
            <Text selectable style={styles.recoveryCode}>{recoveryCode}</Text>
          </View>
          <View style={styles.warningBox}>
            <MaterialIcons name="warning" size={22} color={COLORS.statusWarning} />
            <Text style={styles.warningText}>
              Sans mot de passe ni code de récupération, votre compte sera définitivement perdu.
            </Text>
          </View>
          {error ? <Text style={styles.inlineError}>{error}</Text> : null}
          <TouchableOpacity
            style={[styles.primaryBtn, continuing && styles.buttonDisabled]}
            onPress={handleContinue}
            disabled={continuing}
            activeOpacity={0.85}
          >
            {continuing ? (
              <ActivityIndicator color={COLORS.lightOnPrimary} />
            ) : (
              <>
                <Text style={styles.primaryBtnText}>J’ai noté mon code, continuer</Text>
                <MaterialIcons name="arrow-forward" size={20} color={COLORS.lightOnPrimary} />
              </>
            )}
          </TouchableOpacity>
        </ScrollView>
      </AuthScreenShell>
    );
  }

  return (
    <AuthScreenShell edges={['bottom']}>
      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <AuthGradientHeader style={styles.header}>
          <View style={styles.headerRow}>
            <TouchableOpacity style={styles.backBtn} onPress={handleBack} accessibilityLabel="Retour" activeOpacity={0.75}>
              <MaterialIcons name="arrow-back" size={20} color={COLORS.lightOnPrimary} />
            </TouchableOpacity>
            <View style={styles.headerText}>
              <Text style={styles.headerEyebrow}>Nouvel entrepreneur</Text>
              <Text style={styles.headerTitle}>Créer un compte</Text>
            </View>
          </View>
        </AuthGradientHeader>

        <ScrollView style={styles.flex} contentContainerStyle={styles.main} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
          <View style={styles.fields}>
            {error ? (
              <View style={styles.errorBanner} accessibilityRole="alert">
                <MaterialIcons name="error-outline" size={20} color={COLORS.statusDanger} />
                <Text style={styles.errorText}>{error}</Text>
              </View>
            ) : null}

            <View style={styles.card}>
              <Text style={styles.label}>Téléphone</Text>
              <View style={styles.phoneRow}>
                <Text style={styles.countryCode}>+237</Text>
                <TextInput
                  value={phone}
                  onChangeText={(text) => {
                    setError(null);
                    setPhone(formatCameroonPhone(text));
                  }}
                  placeholder="6XX XX XX XX"
                  placeholderTextColor={COLORS.lightOutline}
                  keyboardType="phone-pad"
                  autoComplete="tel"
                  style={styles.input}
                />
              </View>
            </View>

            <View style={styles.fieldGroup}>
              <View style={[styles.card, styles.cardRow]}>
                <View style={styles.inputCol}>
                  <Text style={styles.label}>Mot de passe</Text>
                  <TextInput
                    value={password}
                    onChangeText={(text) => {
                      setError(null);
                      setPassword(text);
                    }}
                    secureTextEntry={!showPassword}
                    placeholder="••••••••"
                    placeholderTextColor={COLORS.lightOutline}
                    autoCapitalize="none"
                    autoComplete="new-password"
                    style={styles.input}
                  />
                </View>
                <TouchableOpacity style={styles.iconBtn} onPress={() => setShowPassword((prev) => !prev)} accessibilityLabel="Afficher le mot de passe" activeOpacity={0.7}>
                  <MaterialIcons name={showPassword ? 'visibility-off' : 'visibility'} size={20} color={COLORS.lightOnSurfaceVariant} />
                </TouchableOpacity>
              </View>
              <View style={styles.strengthBlock}>
                <View style={styles.strengthBars} accessibilityLabel="Robustesse du mot de passe">
                  {[1, 2, 3, 4].map((bar) => (
                    <View key={bar} style={[styles.strengthBar, { backgroundColor: bar <= strength.score ? strength.color : COLORS.lightSurfaceContainerHigh }]} />
                  ))}
                </View>
                <Text style={[styles.strengthText, { color: strength.color }]}>{strength.label}</Text>
              </View>
            </View>

            <View style={styles.card}>
              <Text style={styles.label}>Confirmer le mot de passe</Text>
              <TextInput
                value={confirmPassword}
                onChangeText={(text) => {
                  setError(null);
                  setConfirmPassword(text);
                }}
                secureTextEntry={!showPassword}
                placeholder="••••••••"
                placeholderTextColor={COLORS.lightOutline}
                autoCapitalize="none"
                style={styles.input}
              />
              {confirmPassword.length > 0 ? (
                <View style={styles.matchRow}>
                  <MaterialIcons name={passwordsMatch ? 'check-circle' : 'cancel'} size={16} color={passwordsMatch ? COLORS.statusSuccess : COLORS.statusDanger} />
                  <Text style={[styles.matchText, { color: passwordsMatch ? COLORS.statusSuccess : COLORS.statusDanger }]}>
                    {passwordsMatch ? 'Les mots de passe correspondent' : 'Les mots de passe sont différents'}
                  </Text>
                </View>
              ) : null}
            </View>

            <Text style={styles.legalText}>
              Le numéro n’est pas vérifié par SMS. Votre mot de passe et votre code de récupération protègent le compte.
            </Text>
          </View>

          <TouchableOpacity style={[styles.primaryBtn, loading && styles.buttonDisabled]} onPress={handleSubmit} disabled={loading} activeOpacity={0.85}>
            {loading ? <ActivityIndicator color={COLORS.lightOnPrimary} /> : <Text style={styles.primaryBtnText}>Créer mon compte</Text>}
          </TouchableOpacity>
        </ScrollView>
      </KeyboardAvoidingView>
    </AuthScreenShell>
  );
};

const styles = StyleSheet.create({
  flex: { flex: 1 },
  header: { paddingTop: Platform.OS === 'ios' ? 56 : 40 },
  headerRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  backBtn: { width: 44, height: 44, borderRadius: radius.full, backgroundColor: 'rgba(255,255,255,0.16)', alignItems: 'center', justifyContent: 'center' },
  headerText: { gap: spacing.xs },
  headerEyebrow: { ...typography.labelMd, color: COLORS.lightOnPrimary },
  headerTitle: { ...typography.headlineMd, color: COLORS.lightOnPrimary },
  main: { flexGrow: 1, paddingHorizontal: spacing.lg, paddingTop: spacing.xl, paddingBottom: spacing['2xl'], justifyContent: 'space-between', gap: spacing.xl },
  fields: { gap: spacing.lg },
  fieldGroup: { gap: spacing.xs },
  card: { backgroundColor: 'rgba(255,255,255,0.9)', borderWidth: 1, borderColor: 'rgba(232,204,208,0.6)', borderRadius: radius['2xl'], padding: spacing.lg, gap: spacing.xs, ...authCardShadow },
  cardRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.md },
  inputCol: { flex: 1, gap: spacing.xs },
  label: { ...typography.labelMd, color: COLORS.lightOnSurfaceVariant },
  phoneRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  countryCode: { ...typography.titleMd, color: COLORS.lightPrimary, fontVariant: ['tabular-nums'] },
  input: { ...typography.titleMd, color: COLORS.lightOnSurface, padding: 0, flex: 1 },
  iconBtn: { width: 48, height: 48, borderRadius: radius.full, backgroundColor: COLORS.lightSurfaceContainerLow, alignItems: 'center', justifyContent: 'center' },
  strengthBlock: { gap: spacing.xs, paddingHorizontal: spacing.xs },
  strengthBars: { flexDirection: 'row', gap: spacing.xs },
  strengthBar: { flex: 1, height: 4, borderRadius: radius.full },
  strengthText: { ...typography.bodySm },
  matchRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs, marginTop: spacing.xs },
  matchText: { ...typography.bodySm },
  legalText: { ...typography.bodySm, color: COLORS.lightOnSurfaceVariant, textAlign: 'center' },
  primaryBtn: { width: '100%', minHeight: 52, paddingHorizontal: spacing.xl, borderRadius: radius.full, backgroundColor: COLORS.lightPrimary, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.sm, ...authButtonShadow },
  buttonDisabled: { opacity: 0.65 },
  primaryBtnText: { ...typography.labelLg, color: COLORS.lightOnPrimary },
  errorBanner: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, padding: spacing.md, borderRadius: radius.lg, backgroundColor: COLORS.statusDangerBg },
  errorText: { ...typography.bodySm, color: COLORS.statusDanger, flex: 1 },
  recoveryContainer: { paddingHorizontal: spacing.lg, paddingVertical: spacing['2xl'] },
  recoveryScroll: { flexGrow: 1, justifyContent: 'center', alignItems: 'center', gap: spacing.lg },
  recoveryIcon: { width: 88, height: 88, borderRadius: radius.full, backgroundColor: COLORS.lightPrimary, backgroundImage: AUTH_GRADIENTS.primaryHeader, alignItems: 'center', justifyContent: 'center' },
  recoveryTitle: { ...typography.headlineMd, color: COLORS.lightOnSurface, textAlign: 'center' },
  recoverySubtitle: { ...typography.bodyMd, color: COLORS.lightOnSurfaceVariant, textAlign: 'center' },
  recoveryCard: { width: '100%', padding: spacing.xl, borderRadius: radius['2xl'], backgroundColor: COLORS.lightSurfaceBright, alignItems: 'center', gap: spacing.sm, borderWidth: 1, borderColor: COLORS.lightOutlineVariant, ...authCardShadow },
  recoveryLabel: { ...typography.labelSm, color: COLORS.lightOnSurfaceVariant, letterSpacing: 1 },
  recoveryCode: { ...typography.displayMdMobile, color: COLORS.lightPrimary, fontVariant: ['tabular-nums'], textAlign: 'center' },
  warningBox: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm, padding: spacing.md, borderRadius: radius.lg, backgroundColor: COLORS.statusWarningBg },
  warningText: { ...typography.bodySm, color: COLORS.statusWarning, flex: 1 },
  inlineError: { ...typography.bodySm, color: COLORS.statusDanger, textAlign: 'center' },
});

export default RegisterScreen;
