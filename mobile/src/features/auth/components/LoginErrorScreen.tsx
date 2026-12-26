import { useLocalSearchParams, useRouter } from 'expo-router';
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
import { ApiError } from '../../../services/api/client';
import { useAppDispatch } from '../../../store/authHooks';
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

export interface LoginErrorScreenProps {
  attemptsUsed?: number;
  maxAttempts?: number;
  onRetry?: () => void;
}

export const LoginErrorScreen: React.FC<LoginErrorScreenProps> = ({
  attemptsUsed: propAttemptsUsed,
  maxAttempts = 5,
  onRetry,
}) => {
  const router = useRouter();
  const dispatch = useAppDispatch();
  const params = useLocalSearchParams<{ phone?: string; attempts?: string }>();
  const attemptsUsed =
    propAttemptsUsed ?? (params.attempts ? Number(params.attempts) || 1 : 1);
  const attemptsRemaining = Math.max(0, maxAttempts - attemptsUsed);

  const [phone, setPhone] = useState(params.phone || '');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const { signIn, loading, error, clearError } = useSignIn();

  const handleRetry = async () => {
    if (onRetry) {
      onRetry();
      return;
    }
    if (!phone.trim() || !password) return;

    try {
      const profile = await signIn(phone, password);
      router.replace(profile.businesses.length === 0 ? '/(auth)/mobile-register' : '/(tabs)');
    } catch (cause) {
      if (cause instanceof ApiError && cause.code === 'ACCOUNT_LOCKED') {
        router.replace({
          pathname: '/(auth)/account-locked',
          params: { seconds: String(cause.retryAfterSeconds ?? 900) },
        });
      } else if (cause instanceof ApiError && cause.code === 'INVALID_CREDENTIALS') {
        dispatch(incrementFailedLoginAttempts());
        router.setParams({ attempts: String(attemptsUsed + 1), phone });
        setPassword('');
      }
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
              <MaterialIcons
                name="storefront"
                size={26}
                color={COLORS.lightPrimary}
              />
            </View>
            <View style={styles.attemptBadge}>
              <Text style={styles.attemptBadgeText}>
                Tentative {attemptsUsed}/{maxAttempts}
              </Text>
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
            <View style={styles.alertBanner} accessibilityRole="alert">
              <MaterialIcons
                name="error"
                size={20}
                color={COLORS.statusDanger}
              />
              <Text style={styles.alertText}>
                {error ?? `Mot de passe incorrect (${attemptsUsed}/${maxAttempts})`}
              </Text>
            </View>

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
                  style={styles.input}
                />
              </View>
            </View>

            <View style={styles.errorFieldGroup}>
              <View style={styles.errorRing}>
                <View style={[styles.cardError, styles.cardRow]}>
                  <View style={styles.inputCol}>
                    <Text style={styles.labelError}>Mot de passe</Text>
                    <TextInput
                      value={password}
                      onChangeText={(text) => {
                        clearError();
                        setPassword(text);
                      }}
                      secureTextEntry={!showPassword}
                      style={styles.inputError}
                    />
                  </View>
                  <TouchableOpacity
                    style={styles.iconBtnError}
                    onPress={() => setShowPassword((prev) => !prev)}
                    accessibilityLabel="Afficher le mot de passe"
                    activeOpacity={0.7}
                  >
                    <MaterialIcons
                      name={showPassword ? 'visibility-off' : 'visibility'}
                      size={20}
                      color={COLORS.statusDanger}
                    />
                  </TouchableOpacity>
                </View>
              </View>

              <View style={styles.helperRow}>
                <Text style={styles.helperError}>
                  Il reste {attemptsRemaining} essai{attemptsRemaining > 1 ? 's' : ''} avant verrouillage.
                </Text>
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

          <TouchableOpacity
            style={styles.primaryBtn}
            onPress={handleRetry}
            disabled={loading}
            activeOpacity={0.85}
          >
            {loading ? (
              <ActivityIndicator color={COLORS.lightOnPrimary} />
            ) : (
              <>
                <Text style={styles.primaryBtnText}>Réessayer</Text>
                <MaterialIcons name="login" size={20} color={COLORS.lightOnPrimary} />
              </>
            )}
          </TouchableOpacity>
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
  attemptBadge: {
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
    borderRadius: radius.full,
    backgroundColor: COLORS.statusDangerBg,
  },
  attemptBadgeText: {
    ...typography.labelSm,
    color: COLORS.statusDanger,
    fontVariant: ['tabular-nums'],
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
  main: {
    flexGrow: 1,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.xl,
    paddingBottom: spacing['2xl'],
    justifyContent: 'space-between',
    gap: spacing.xl,
  },
  fields: {
    gap: spacing.lg,
  },
  alertBanner: {
    backgroundColor: COLORS.statusDangerBg,
    borderRadius: radius['2xl'],
    padding: spacing.lg,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    ...authCardShadow,
  },
  alertText: {
    ...typography.labelMd,
    color: COLORS.statusDanger,
    flex: 1,
  },
  card: {
    backgroundColor: 'rgba(255, 255, 255, 0.9)',
    borderWidth: 1,
    borderColor: 'rgba(232, 204, 208, 0.6)',
    borderRadius: radius['2xl'],
    padding: spacing.lg,
    gap: spacing.xs,
    ...authCardShadow,
  },
  errorFieldGroup: {
    gap: spacing.xs,
  },
  errorRing: {
    borderRadius: radius['2xl'] + 4,
    padding: 4,
    backgroundColor: 'rgba(186, 26, 26, 0.15)',
  },
  cardError: {
    backgroundColor: COLORS.lightSurfaceBright,
    borderWidth: 2,
    borderColor: COLORS.statusDanger,
    borderRadius: radius['2xl'],
    padding: spacing.lg,
    ...authCardShadow,
  },
  cardRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
  },
  inputCol: {
    flex: 1,
    gap: spacing.xs,
  },
  label: {
    ...typography.labelMd,
    color: COLORS.lightOnSurfaceVariant,
  },
  labelError: {
    ...typography.labelMd,
    color: COLORS.statusDanger,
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
  input: {
    ...typography.titleMd,
    color: COLORS.lightOnSurface,
    padding: 0,
    flex: 1,
  },
  inputError: {
    ...typography.titleMd,
    color: COLORS.statusDanger,
    padding: 0,
  },
  iconBtnError: {
    width: 48,
    height: 48,
    borderRadius: radius.full,
    backgroundColor: COLORS.statusDangerBg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  helperRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
    paddingHorizontal: spacing.xs,
  },
  helperError: {
    ...typography.bodySm,
    color: COLORS.statusDanger,
    flex: 1,
  },
  forgotBtn: {
    minHeight: 48,
    justifyContent: 'center',
  },
  forgotText: {
    ...typography.labelMd,
    color: COLORS.lightPrimary,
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

export default LoginErrorScreen;
