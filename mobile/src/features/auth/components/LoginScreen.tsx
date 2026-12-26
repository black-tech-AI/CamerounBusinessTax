import { useLocalSearchParams, useRouter } from 'expo-router';
import React, { useState } from 'react';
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
import { ApiError } from '../../../services/api/client';
import { useAppDispatch, useAppSelector } from '../../../store/authHooks';
import { incrementFailedLoginAttempts } from '../../../store/authSlice';
import { COLORS, radius, spacing, typography } from '../../../theme';
import { useSignIn } from '../hooks/useSignIn';
import {
  AuthGradientHeader,
  AuthScreenShell,
  authButtonShadow,
  authCardShadow,
  formatCameroonPhone,
} from './AuthPrimitives';

export const LoginScreen: React.FC = () => {
  const router = useRouter();
  const dispatch = useAppDispatch();
  const attempts = useAppSelector((state) => state.auth.failedLoginAttempts);
  const params = useLocalSearchParams<{ phone?: string }>();
  const [phone, setPhone] = useState(params.phone ?? '');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const { signIn, loading, error, clearError } = useSignIn();

  const handleLogin = async () => {
    clearError();
    if (!phone.trim() || !password) {
      Alert.alert('Champs requis', 'Saisissez votre téléphone et votre mot de passe.');
      return;
    }

    try {
      const profile = await signIn(phone, password);
      router.replace(profile.businesses.length === 0 ? '/(auth)/mobile-register' : '/(tabs)');
    } catch (cause) {
      if (cause instanceof ApiError && cause.code === 'ACCOUNT_LOCKED') {
        router.push({
          pathname: '/(auth)/account-locked',
          params: { seconds: String(cause.retryAfterSeconds ?? 900) },
        });
        return;
      }
      if (cause instanceof ApiError && cause.code === 'INVALID_CREDENTIALS') {
        dispatch(incrementFailedLoginAttempts());
        router.push({
          pathname: '/(auth)/login-error',
          params: { phone, attempts: String(attempts + 1) },
        });
        return;
      }
      Alert.alert('Connexion impossible', cause instanceof Error ? cause.message : 'Réessayez.');
    }
  };

  return (
    <AuthScreenShell edges={['bottom']}>
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <AuthGradientHeader style={styles.header}>
          <View style={styles.headerTopRow}>
            <View style={styles.logoCard}>
              <MaterialIcons name="storefront" size={26} color={COLORS.lightPrimary} />
            </View>
            <View style={styles.securityBadge}>
              <MaterialIcons name="shield" size={13} color={COLORS.statusNeutral} />
              <Text style={styles.securityBadgeText}>Connexion sécurisée</Text>
            </View>
          </View>
          <View style={styles.headerTitleBlock}>
            <Text style={styles.headerEyebrow}>Cameroun Business Tax</Text>
            <Text style={styles.headerTitle}>Connexion</Text>
          </View>
        </AuthGradientHeader>

        <ScrollView
          style={styles.flex}
          contentContainerStyle={styles.main}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <View style={styles.fields}>
            {error && !error.toLowerCase().includes('mot de passe incorrect') ? (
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
                    clearError();
                    setPhone(formatCameroonPhone(text));
                  }}
                  placeholder="6XX XX XX XX"
                  placeholderTextColor={COLORS.lightOutline}
                  keyboardType="phone-pad"
                  autoCapitalize="none"
                  autoComplete="tel"
                  style={styles.input}
                />
              </View>
            </View>

            <View style={styles.passwordGroup}>
              <View style={[styles.card, styles.cardRow]}>
                <View style={styles.inputCol}>
                  <Text style={styles.label}>Mot de passe</Text>
                  <TextInput
                    value={password}
                    onChangeText={(text) => {
                      clearError();
                      setPassword(text);
                    }}
                    secureTextEntry={!showPassword}
                    placeholder="••••••••"
                    placeholderTextColor={COLORS.lightOutline}
                    autoCapitalize="none"
                    autoComplete="password"
                    style={styles.input}
                    onSubmitEditing={handleLogin}
                  />
                </View>
                <TouchableOpacity
                  style={styles.iconBtn}
                  onPress={() => setShowPassword((prev) => !prev)}
                  accessibilityLabel="Afficher le mot de passe"
                  activeOpacity={0.7}
                >
                  <MaterialIcons
                    name={showPassword ? 'visibility-off' : 'visibility'}
                    size={20}
                    color={COLORS.lightOnSurfaceVariant}
                  />
                </TouchableOpacity>
              </View>

              <View style={styles.forgotRow}>
                <TouchableOpacity
                  style={styles.forgotBtn}
                  onPress={() => router.push('/(auth)/forgot-password')}
                  activeOpacity={0.7}
                >
                  <Text style={styles.forgotText}>Mot de passe oublié ?</Text>
                </TouchableOpacity>
              </View>
            </View>
          </View>

          <View style={styles.actions}>
            <TouchableOpacity
              style={[styles.primaryBtn, loading && styles.buttonDisabled]}
              onPress={handleLogin}
              disabled={loading}
              activeOpacity={0.85}
            >
              {loading ? (
                <ActivityIndicator color={COLORS.lightOnPrimary} />
              ) : (
                <>
                  <Text style={styles.primaryBtnText}>Se connecter</Text>
                  <MaterialIcons name="login" size={20} color={COLORS.lightOnPrimary} />
                </>
              )}
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.secondaryBtn}
              onPress={() => router.push('/(auth)/register')}
              disabled={loading}
              activeOpacity={0.8}
            >
              <Text style={styles.secondaryBtnText}>Créer un compte</Text>
            </TouchableOpacity>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </AuthScreenShell>
  );
};

const styles = StyleSheet.create({
  flex: { flex: 1 },
  header: {
    paddingTop: Platform.OS === 'ios' ? 56 : 40,
    gap: spacing.md,
  },
  headerTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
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
  securityBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
    borderRadius: radius.full,
    backgroundColor: COLORS.lightSurfaceBright,
  },
  securityBadgeText: { ...typography.labelSm, color: COLORS.statusNeutral },
  headerTitleBlock: { gap: spacing.xs },
  headerEyebrow: { ...typography.labelMd, color: COLORS.lightOnPrimary },
  headerTitle: { ...typography.headlineLg, color: COLORS.lightOnPrimary },
  main: {
    flexGrow: 1,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.xl,
    paddingBottom: spacing['2xl'],
    justifyContent: 'space-between',
    gap: spacing.xl,
  },
  fields: { gap: spacing.lg },
  passwordGroup: { gap: spacing.xs },
  errorBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    padding: spacing.md,
    borderRadius: radius.lg,
    backgroundColor: COLORS.statusDangerBg,
  },
  errorText: { ...typography.bodySm, color: COLORS.statusDanger, flex: 1 },
  card: {
    backgroundColor: 'rgba(255, 255, 255, 0.9)',
    borderWidth: 1,
    borderColor: 'rgba(232, 204, 208, 0.6)',
    borderRadius: radius['2xl'],
    padding: spacing.lg,
    gap: spacing.xs,
    ...authCardShadow,
  },
  cardRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
  },
  inputCol: { flex: 1, gap: spacing.xs },
  label: { ...typography.labelMd, color: COLORS.lightOnSurfaceVariant },
  phoneRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  countryCode: {
    ...typography.titleMd,
    color: COLORS.lightPrimary,
    fontVariant: ['tabular-nums'],
  },
  input: {
    ...typography.titleMd,
    color: COLORS.lightOnSurface,
    padding: 0,
    flex: 1,
  },
  iconBtn: {
    width: 48,
    height: 48,
    borderRadius: radius.full,
    backgroundColor: COLORS.lightSurfaceContainerLow,
    alignItems: 'center',
    justifyContent: 'center',
  },
  forgotRow: { alignItems: 'flex-end' },
  forgotBtn: { minHeight: 48, justifyContent: 'center' },
  forgotText: { ...typography.labelMd, color: COLORS.lightPrimary },
  actions: { gap: spacing.md },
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
  buttonDisabled: { opacity: 0.65 },
  primaryBtnText: { ...typography.labelLg, color: COLORS.lightOnPrimary },
  secondaryBtn: {
    width: '100%',
    minHeight: 52,
    paddingHorizontal: spacing.xl,
    borderRadius: radius.full,
    backgroundColor: 'rgba(255, 255, 255, 0.9)',
    borderWidth: 1,
    borderColor: COLORS.lightOutlineVariant,
    alignItems: 'center',
    justifyContent: 'center',
  },
  secondaryBtnText: { ...typography.labelLg, color: COLORS.lightOnSurface },
});

export default LoginScreen;
