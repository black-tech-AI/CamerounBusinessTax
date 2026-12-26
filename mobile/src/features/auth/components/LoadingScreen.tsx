import { useRouter } from 'expo-router';
import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { ApiError, businessApi } from '../../../services/api/client';
import { saveSession } from '../../../services/storage/secureStorage';
import { setProfile } from '../../../store/authSlice';
import { useAppDispatch, useAppSelector } from '../../../store/authHooks';
import { COLORS, radius, spacing, typography } from '../../../theme';
import { AUTH_GRADIENTS, AuthScreenShell } from './AuthPrimitives';

export interface LoadingScreenProps {
  autoRedirect?: boolean;
  delayMs?: number;
}

export const LoadingScreen: React.FC<LoadingScreenProps> = ({
  autoRedirect = true,
  delayMs = 400,
}) => {
  const router = useRouter();
  const dispatch = useAppDispatch();
  const auth = useAppSelector((state) => state.auth);
  const [status, setStatus] = useState('Chargement de votre boutique...');
  const started = useRef(false);

  useEffect(() => {
    if (!autoRedirect || !auth.hydrated || started.current) return;
    started.current = true;

    let cancelled = false;
    const timer = setTimeout(async () => {
      if (!auth.isAuthenticated || !auth.accessToken || !auth.refreshToken) {
        if (!cancelled) router.replace('/(auth)/onboarding');
        return;
      }

      setStatus('Synchronisation de votre compte...');
      try {
        const profile = await businessApi.getMe();
        if (cancelled) return;
        dispatch(setProfile(profile));
        await saveSession({
          accessToken: auth.accessToken!,
          refreshToken: auth.refreshToken!,
          expiresIn: auth.expiresIn ?? 3600,
          ...profile,
          lastRecoveryCode: auth.lastRecoveryCode,
        });
        if (profile.businesses.length === 0) {
          router.replace('/(auth)/mobile-register');
        } else {
          router.replace('/(tabs)');
        }
      } catch (error) {
        if (cancelled) return;
        const expired =
          error instanceof ApiError &&
          (error.code === 'AUTH_REQUIRED' || error.code === 'SESSION_EXPIRED' || error.status === 401);
        // Offline opening: keep the stored session and let the app open locally.
        router.replace(expired ? '/(auth)/login' : '/(tabs)');
      }
    }, delayMs);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [
    autoRedirect,
    delayMs,
    router,
    dispatch,
    auth.hydrated,
    auth.isAuthenticated,
    auth.accessToken,
    auth.refreshToken,
    auth.expiresIn,
    auth.lastRecoveryCode,
  ]);

  return (
    <AuthScreenShell contentStyle={styles.container}>
      <View style={styles.topRow}>
        <View style={styles.badge}>
          <Text style={styles.badgeText}>Mode hors réseau prêt</Text>
        </View>
      </View>

      <View style={styles.center}>
        <View style={styles.logoCard}>
          <MaterialIcons
            name="storefront"
            size={40}
            color={COLORS.lightOnPrimary}
          />
        </View>

        <View style={styles.titleBlock}>
          <Text style={styles.title}>Cameroun Business Tax</Text>
          <Text style={styles.subtitle}>
            Comptabilité simplifiée et DSF préparatoire pour entrepreneurs
          </Text>
        </View>

        <View
          style={styles.loaderBlock}
          accessibilityLabel="Chargement de l’application"
        >
          <ActivityIndicator size="large" color={COLORS.lightPrimary} />
          <Text style={styles.loaderText}>{status}</Text>
        </View>
      </View>

      <View style={styles.footer}>
        <Text style={styles.footerLocations}>
          Yaoundé · Douala · Tout le Cameroun
        </Text>
        <Text style={styles.footerVersion}>v2.4.0</Text>
      </View>
    </AuthScreenShell>
  );
};

const styles = StyleSheet.create({
  container: {
    justifyContent: 'space-between',
    paddingHorizontal: spacing.xl,
    paddingVertical: spacing['3xl'],
  },
  topRow: {
    alignItems: 'center',
  },
  badge: {
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
    borderRadius: radius.full,
    backgroundColor: 'rgba(255, 255, 255, 0.85)',
    borderWidth: 1,
    borderColor: 'rgba(232, 204, 208, 0.6)',
    shadowColor: COLORS.lightShadow,
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 3,
    elevation: 1,
  },
  badgeText: {
    ...typography.labelSm,
    color: COLORS.lightOnSurfaceVariant,
  },
  center: {
    alignItems: 'center',
    gap: spacing.xl,
  },
  logoCard: {
    width: 96,
    height: 96,
    borderRadius: radius['2xl'],
    backgroundColor: COLORS.brandRose,
    backgroundImage: AUTH_GRADIENTS.brandLogo,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: COLORS.lightShadow,
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.18,
    shadowRadius: 18,
    elevation: 8,
  },
  titleBlock: {
    alignItems: 'center',
    gap: spacing.xs,
  },
  title: {
    ...typography.headlineLg,
    color: COLORS.lightOnSurface,
    textAlign: 'center',
  },
  subtitle: {
    ...typography.bodyMd,
    color: COLORS.lightOnSurfaceVariant,
    textAlign: 'center',
    paddingHorizontal: spacing.sm,
  },
  loaderBlock: {
    alignItems: 'center',
    gap: spacing.md,
    paddingTop: spacing.md,
  },
  loaderText: {
    ...typography.labelMd,
    color: COLORS.lightOnSurfaceVariant,
  },
  footer: {
    alignItems: 'center',
    gap: spacing.xs,
  },
  footerLocations: {
    ...typography.labelSm,
    color: COLORS.lightOnSurfaceVariant,
  },
  footerVersion: {
    ...typography.monoSm,
    color: COLORS.lightOnSurfaceVariant,
  },
});

export default LoadingScreen;
