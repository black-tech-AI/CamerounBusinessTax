import { useRouter } from 'expo-router';
import React, { useState } from 'react';
import {
  ActivityIndicator,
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
import { ApiError, authApi } from '../../../services/api/client';
import { clearSession } from '../../../services/storage/secureStorage';
import { useAppDispatch } from '../../../store/authHooks';
import { logout } from '../../../store/authSlice';
import { COLORS, radius, spacing, typography } from '../../../theme';
import { toApiPhone } from '../services/sessionService';
import {
  AuthScreenShell,
  authButtonShadow,
  authCardShadow,
  formatCameroonPhone,
} from './AuthPrimitives';

export const ForgotPasswordScreen: React.FC = () => {
  const router = useRouter();
  const dispatch = useAppDispatch();
  const [phone, setPhone] = useState('');
  const [recoveryCode, setRecoveryCode] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [newRecoveryCode, setNewRecoveryCode] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleBack = () => {
    if (router.canGoBack()) router.back();
    else router.replace('/(auth)/login');
  };

  const handleReset = async () => {
    setError(null);
    let normalizedPhone: string;
    try {
      normalizedPhone = toApiPhone(phone);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Numéro invalide.');
      return;
    }
    if (!recoveryCode.trim()) {
      setError('Saisissez le code de récupération reçu à la création du compte.');
      return;
    }
    if (newPassword.length < 8 || !/[A-Za-z]/.test(newPassword) || !/\d/.test(newPassword)) {
      setError('Le nouveau mot de passe doit contenir 8 caractères minimum, une lettre et un chiffre.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setError('Les mots de passe ne correspondent pas.');
      return;
    }

    setLoading(true);
    try {
      const result = await authApi.resetPassword(
        normalizedPhone,
        recoveryCode.trim(),
        newPassword
      );
      // The API closes every session after a password reset.
      dispatch(logout());
      await clearSession();
      setNewRecoveryCode(result.recoveryCode);
    } catch (cause) {
      if (cause instanceof ApiError && cause.code === 'ACCOUNT_LOCKED') {
        router.push({
          pathname: '/(auth)/account-locked',
          params: { seconds: String(cause.retryAfterSeconds ?? 900) },
        });
        return;
      }
      setError(cause instanceof Error ? cause.message : 'Réinitialisation impossible.');
    } finally {
      setLoading(false);
    }
  };

  if (newRecoveryCode) {
    return (
      <AuthScreenShell contentStyle={styles.successContainer}>
        <View style={styles.successIcon}>
          <MaterialIcons name="check" size={44} color={COLORS.lightOnPrimary} />
        </View>
        <Text style={styles.successTitle}>Mot de passe modifié</Text>
        <Text style={styles.successText}>
          L’ancien code ne fonctionne plus. Notez immédiatement ce nouveau code : il ne sera plus affiché.
        </Text>
        <View style={styles.codeCard}>
          <Text style={styles.codeLabel}>NOUVEAU CODE DE RÉCUPÉRATION</Text>
          <Text selectable style={styles.codeValue}>{newRecoveryCode}</Text>
        </View>
        <TouchableOpacity
          style={styles.primaryBtn}
          onPress={() => router.replace('/(auth)/login')}
          activeOpacity={0.85}
        >
          <Text style={styles.primaryBtnText}>J’ai noté mon code, me connecter</Text>
          <MaterialIcons name="login" size={20} color={COLORS.lightOnPrimary} />
        </TouchableOpacity>
      </AuthScreenShell>
    );
  }

  return (
    <AuthScreenShell contentStyle={styles.container}>
      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <View style={styles.header}>
          <TouchableOpacity style={styles.backBtn} onPress={handleBack} accessibilityLabel="Retour" activeOpacity={0.75}>
            <MaterialIcons name="arrow-back" size={20} color={COLORS.lightOnSurface} />
          </TouchableOpacity>
          <View style={styles.headerText}>
            <Text style={styles.title}>Mot de passe oublié</Text>
            <Text style={styles.subtitle}>Utilisez votre code de récupération, sans SMS.</Text>
          </View>
        </View>

        <ScrollView style={styles.flex} contentContainerStyle={styles.main} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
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
                style={styles.input}
              />
            </View>
          </View>

          <View style={styles.card}>
            <Text style={styles.label}>Code de récupération</Text>
            <TextInput
              value={recoveryCode}
              onChangeText={(text) => {
                setError(null);
                setRecoveryCode(text.toUpperCase());
              }}
              placeholder="ABCD-EFGH-JKMN"
              placeholderTextColor={COLORS.lightOutline}
              autoCapitalize="characters"
              autoCorrect={false}
              style={styles.input}
            />
            <Text style={styles.helper}>Le code affiché une seule fois lors de votre inscription.</Text>
          </View>

          <View style={[styles.card, styles.passwordRow]}>
            <View style={styles.inputCol}>
              <Text style={styles.label}>Nouveau mot de passe</Text>
              <TextInput
                value={newPassword}
                onChangeText={(text) => {
                  setError(null);
                  setNewPassword(text);
                }}
                secureTextEntry={!showPassword}
                placeholder="8 caractères, lettre et chiffre"
                placeholderTextColor={COLORS.lightOutline}
                autoCapitalize="none"
                style={styles.input}
              />
            </View>
            <TouchableOpacity style={styles.iconBtn} onPress={() => setShowPassword((prev) => !prev)} accessibilityLabel="Afficher le mot de passe">
              <MaterialIcons name={showPassword ? 'visibility-off' : 'visibility'} size={20} color={COLORS.lightOnSurfaceVariant} />
            </TouchableOpacity>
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
          </View>

          <View style={styles.infoBox}>
            <MaterialIcons name="info" size={20} color={COLORS.lightPrimary} />
            <Text style={styles.infoText}>
              Toutes les sessions seront fermées. Sans mot de passe ni code de récupération, le compte ne peut pas être récupéré.
            </Text>
          </View>

          <TouchableOpacity style={[styles.primaryBtn, loading && styles.buttonDisabled]} onPress={handleReset} disabled={loading} activeOpacity={0.85}>
            {loading ? <ActivityIndicator color={COLORS.lightOnPrimary} /> : <Text style={styles.primaryBtnText}>Réinitialiser le mot de passe</Text>}
          </TouchableOpacity>
        </ScrollView>
      </KeyboardAvoidingView>
    </AuthScreenShell>
  );
};

const styles = StyleSheet.create({
  flex: { flex: 1 },
  container: { paddingHorizontal: spacing.lg, paddingVertical: spacing['2xl'] },
  header: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, marginBottom: spacing.lg },
  backBtn: { width: 44, height: 44, borderRadius: radius.full, backgroundColor: COLORS.lightSurfaceBright, alignItems: 'center', justifyContent: 'center', ...authCardShadow },
  headerText: { flex: 1, gap: spacing.xs },
  title: { ...typography.headlineSm, color: COLORS.lightOnSurface },
  subtitle: { ...typography.bodySm, color: COLORS.lightOnSurfaceVariant },
  main: { gap: spacing.lg, paddingBottom: spacing['2xl'] },
  card: { backgroundColor: 'rgba(255,255,255,0.9)', borderWidth: 1, borderColor: 'rgba(232,204,208,0.6)', borderRadius: radius['2xl'], padding: spacing.lg, gap: spacing.xs, ...authCardShadow },
  label: { ...typography.labelMd, color: COLORS.lightOnSurfaceVariant },
  phoneRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  countryCode: { ...typography.titleMd, color: COLORS.lightPrimary },
  input: { ...typography.titleMd, color: COLORS.lightOnSurface, padding: 0, flex: 1 },
  helper: { ...typography.bodySm, color: COLORS.lightOnSurfaceVariant },
  passwordRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  inputCol: { flex: 1, gap: spacing.xs },
  iconBtn: { width: 48, height: 48, borderRadius: radius.full, backgroundColor: COLORS.lightSurfaceContainerLow, alignItems: 'center', justifyContent: 'center' },
  infoBox: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm, padding: spacing.md, borderRadius: radius.lg, backgroundColor: COLORS.lightPrimaryContainer },
  infoText: { ...typography.bodySm, color: COLORS.lightOnPrimaryContainer, flex: 1 },
  errorBanner: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, padding: spacing.md, borderRadius: radius.lg, backgroundColor: COLORS.statusDangerBg },
  errorText: { ...typography.bodySm, color: COLORS.statusDanger, flex: 1 },
  primaryBtn: { width: '100%', minHeight: 52, paddingHorizontal: spacing.xl, borderRadius: radius.full, backgroundColor: COLORS.lightPrimary, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.sm, ...authButtonShadow },
  buttonDisabled: { opacity: 0.65 },
  primaryBtnText: { ...typography.labelLg, color: COLORS.lightOnPrimary, textAlign: 'center' },
  successContainer: { flex: 1, justifyContent: 'center', alignItems: 'center', gap: spacing.lg, paddingHorizontal: spacing.lg, paddingVertical: spacing['2xl'] },
  successIcon: { width: 88, height: 88, borderRadius: radius.full, backgroundColor: COLORS.statusSuccess, alignItems: 'center', justifyContent: 'center' },
  successTitle: { ...typography.headlineMd, color: COLORS.lightOnSurface, textAlign: 'center' },
  successText: { ...typography.bodyMd, color: COLORS.lightOnSurfaceVariant, textAlign: 'center' },
  codeCard: { width: '100%', padding: spacing.xl, borderRadius: radius['2xl'], backgroundColor: COLORS.lightSurfaceBright, alignItems: 'center', gap: spacing.sm, borderWidth: 1, borderColor: COLORS.lightOutlineVariant, ...authCardShadow },
  codeLabel: { ...typography.labelSm, color: COLORS.lightOnSurfaceVariant, letterSpacing: 1, textAlign: 'center' },
  codeValue: { ...typography.displayMdMobile, color: COLORS.lightPrimary, textAlign: 'center', fontVariant: ['tabular-nums'] },
});

export default ForgotPasswordScreen;
