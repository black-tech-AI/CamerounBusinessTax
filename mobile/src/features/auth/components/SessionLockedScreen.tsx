import { useRouter } from 'expo-router';
import React, { useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Platform,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { useAppSelector } from '../../../store/authHooks';
import { COLORS, radius, spacing, typography } from '../../../theme';
import { useSignIn } from '../hooks/useSignIn';
import { signOut } from '../services/sessionService';
import {
  AUTH_GRADIENTS,
  AuthScreenShell,
  authButtonShadow,
  authCardShadow,
} from './AuthPrimitives';

export interface SessionLockedScreenProps {
  initials?: string;
  fullName?: string;
  shopName?: string;
  onUnlock?: () => void;
}

export const SessionLockedScreen: React.FC<SessionLockedScreenProps> = ({
  initials,
  fullName,
  shopName,
  onUnlock,
}) => {
  const router = useRouter();
  const user = useAppSelector((state) => state.auth.user);
  const businesses = useAppSelector((state) => state.auth.businesses);
  const activeBusinessId = useAppSelector((state) => state.auth.activeBusinessId);
  const activeBusiness = businesses.find((business) => business.id === activeBusinessId);
  const displayInitials = initials ?? (activeBusiness?.name.slice(0, 2).toUpperCase() || 'CB');
  const displayName = fullName ?? user?.phone ?? 'Votre compte';
  const displayShop = shopName ?? activeBusiness?.name ?? 'Cameroun Business Tax';
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const { signIn, loading, error, clearError } = useSignIn();

  const handleUnlock = async () => {
    if (onUnlock) {
      onUnlock();
      return;
    }
    if (!password || !user?.phone) {
      Alert.alert('Mot de passe requis', 'Saisissez votre mot de passe pour déverrouiller.');
      return;
    }
    try {
      await signIn(user.phone, password);
      router.replace('/(tabs)');
    } catch {
      // The hook exposes the server error directly below the password field.
    }
  };

  const handleSwitchAccount = async () => {
    await signOut();
    router.replace('/(auth)/login');
  };

  return (
    <AuthScreenShell contentStyle={styles.container}>
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <View style={styles.inner}>
          <View style={styles.header}>
            <View style={styles.avatar}>
              <Text style={styles.avatarText}>{displayInitials}</Text>
            </View>
            <View style={styles.identityBlock}>
              <Text style={styles.name}>{displayName}</Text>
              <Text style={styles.subtitle}>
                {displayShop} · Session verrouillée
              </Text>
            </View>
          </View>

          <View style={styles.main}>
            <View style={styles.card}>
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
                  style={styles.input}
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

            {error ? <Text style={styles.errorText}>{error}</Text> : null}

            <TouchableOpacity
              style={[styles.primaryBtn, loading && styles.buttonDisabled]}
              onPress={handleUnlock}
              disabled={loading}
              activeOpacity={0.85}
            >
              {loading ? (
                <ActivityIndicator color={COLORS.lightOnPrimary} />
              ) : (
                <>
                  <MaterialIcons name="lock-open" size={20} color={COLORS.lightOnPrimary} />
                  <Text style={styles.primaryBtnText}>Déverrouiller</Text>
                </>
              )}
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.secondaryBtn}
              onPress={() => router.push('/(auth)/forgot-password')}
              disabled={loading}
              activeOpacity={0.8}
            >
              <MaterialIcons name="key" size={20} color={COLORS.lightPrimary} />
              <Text style={styles.secondaryBtnText}>Mot de passe oublié ?</Text>
            </TouchableOpacity>
          </View>

          <View style={styles.footer}>
            <TouchableOpacity
              style={styles.switchBtn}
              onPress={handleSwitchAccount}
              activeOpacity={0.7}
            >
              <Text style={styles.switchText}>Changer de compte</Text>
            </TouchableOpacity>
          </View>
        </View>
      </KeyboardAvoidingView>
    </AuthScreenShell>
  );
};

const styles = StyleSheet.create({
  flex: { flex: 1 },
  container: {
    paddingHorizontal: spacing.lg,
    paddingTop: spacing['3xl'],
    paddingBottom: spacing['2xl'],
  },
  inner: {
    flex: 1,
    justifyContent: 'space-between',
  },
  header: {
    alignItems: 'center',
    gap: spacing.md,
  },
  avatar: {
    width: 80,
    height: 80,
    borderRadius: radius.full,
    backgroundColor: COLORS.lightPrimary,
    backgroundImage: AUTH_GRADIENTS.primaryHeader,
    borderWidth: 4,
    borderColor: COLORS.lightSurfaceBright,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: COLORS.lightShadow,
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.16,
    shadowRadius: 14,
    elevation: 6,
  },
  avatarText: {
    ...typography.headlineMd,
    color: COLORS.lightOnPrimary,
  },
  identityBlock: {
    alignItems: 'center',
    gap: spacing.xs,
  },
  name: {
    ...typography.headlineMd,
    color: COLORS.lightOnSurface,
    textAlign: 'center',
  },
  subtitle: {
    ...typography.bodySm,
    color: COLORS.lightOnSurfaceVariant,
    textAlign: 'center',
  },
  main: {
    gap: spacing.lg,
  },
  card: {
    backgroundColor: 'rgba(255, 255, 255, 0.9)',
    borderWidth: 1,
    borderColor: 'rgba(232, 204, 208, 0.6)',
    borderRadius: radius['2xl'],
    padding: spacing.lg,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
    ...authCardShadow,
  },
  inputCol: {
    flex: 1,
    gap: spacing.xs,
  },
  label: {
    ...typography.labelMd,
    color: COLORS.lightOnSurfaceVariant,
  },
  input: {
    ...typography.titleMd,
    color: COLORS.lightOnSurface,
    padding: 0,
  },
  iconBtn: {
    width: 48,
    height: 48,
    borderRadius: radius.full,
    backgroundColor: COLORS.lightSurfaceContainerLow,
    alignItems: 'center',
    justifyContent: 'center',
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
  secondaryBtn: {
    width: '100%',
    minHeight: 52,
    paddingHorizontal: spacing.xl,
    borderRadius: radius.full,
    backgroundColor: 'rgba(255, 255, 255, 0.9)',
    borderWidth: 1,
    borderColor: COLORS.lightOutlineVariant,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
  },
  secondaryBtnText: {
    ...typography.labelLg,
    color: COLORS.lightPrimary,
  },
  errorText: {
    ...typography.bodySm,
    color: COLORS.statusDanger,
    textAlign: 'center',
  },
  buttonDisabled: { opacity: 0.65 },
  footer: {
    alignItems: 'center',
  },
  switchBtn: {
    minHeight: 48,
    justifyContent: 'center',
  },
  switchText: {
    ...typography.labelMd,
    color: COLORS.lightOnSurfaceVariant,
  },
});

export default SessionLockedScreen;
