import { useLocalSearchParams, useRouter } from 'expo-router';
import React, { useEffect, useState } from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { COLORS, radius, spacing, typography } from '../../../theme';
import {
  AuthScreenShell,
  authButtonShadow,
  authCardShadow,
} from './AuthPrimitives';

const RING_SIZE = 160;
const RING_STROKE = 10;

interface CountdownRingProps {
  progress: number;
  timeText: string;
}

const CountdownRing: React.FC<CountdownRingProps> = ({ progress, timeText }) => {
  const clamped = Math.max(0, Math.min(1, progress));
  const deg = clamped * 360;
  const rightDeg = Math.min(deg, 180) - 180;
  const leftDeg = Math.max(deg - 180, 0) - 180;

  return (
    <View
      style={ringStyles.container}
      accessibilityLabel={`Compte à rebours de ${timeText}`}
    >
      <View style={ringStyles.track} />

      <View style={ringStyles.halfClipRight}>
        <View
          style={[
            ringStyles.halfCircleRight,
            { transform: [{ rotate: `${rightDeg}deg` }] },
          ]}
        />
      </View>

      {deg > 180 && (
        <View style={ringStyles.halfClipLeft}>
          <View
            style={[
              ringStyles.halfCircleLeft,
              { transform: [{ rotate: `${leftDeg}deg` }] },
            ]}
          />
        </View>
      )}

      <View style={ringStyles.innerMask}>
        <Text style={ringStyles.timeText}>{timeText}</Text>
        <Text style={ringStyles.labelText}>restantes</Text>
      </View>
    </View>
  );
};

const ringStyles = StyleSheet.create({
  container: {
    width: RING_SIZE,
    height: RING_SIZE,
    alignItems: 'center',
    justifyContent: 'center',
  },
  track: {
    position: 'absolute',
    width: RING_SIZE,
    height: RING_SIZE,
    borderRadius: RING_SIZE / 2,
    borderWidth: RING_STROKE,
    borderColor: COLORS.lightSurfaceContainerHigh,
  },
  halfClipRight: {
    position: 'absolute',
    right: 0,
    width: RING_SIZE / 2,
    height: RING_SIZE,
    overflow: 'hidden',
  },
  halfCircleRight: {
    position: 'absolute',
    right: 0,
    width: RING_SIZE,
    height: RING_SIZE,
    borderRadius: RING_SIZE / 2,
    borderWidth: RING_STROKE,
    borderColor: COLORS.brandRose,
    borderLeftColor: 'transparent',
    borderBottomColor: 'transparent',
    transformOrigin: 'center',
  },
  halfClipLeft: {
    position: 'absolute',
    left: 0,
    width: RING_SIZE / 2,
    height: RING_SIZE,
    overflow: 'hidden',
  },
  halfCircleLeft: {
    position: 'absolute',
    left: 0,
    width: RING_SIZE,
    height: RING_SIZE,
    borderRadius: RING_SIZE / 2,
    borderWidth: RING_STROKE,
    borderColor: COLORS.brandRose,
    borderRightColor: 'transparent',
    borderTopColor: 'transparent',
    transformOrigin: 'center',
  },
  innerMask: {
    width: RING_SIZE - RING_STROKE * 2,
    height: RING_SIZE - RING_STROKE * 2,
    borderRadius: (RING_SIZE - RING_STROKE * 2) / 2,
    backgroundColor: 'rgba(255, 255, 255, 0.96)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  timeText: {
    ...typography.displayMdMobile,
    color: COLORS.lightPrimary,
    fontVariant: ['tabular-nums'],
  },
  labelText: {
    ...typography.labelSm,
    color: COLORS.lightOnSurfaceVariant,
  },
});

export interface AccountLockedScreenProps {
  initialSeconds?: number;
  onResetPassword?: () => void;
}

export const AccountLockedScreen: React.FC<AccountLockedScreenProps> = ({
  initialSeconds,
  onResetPassword,
}) => {
  const router = useRouter();
  const params = useLocalSearchParams<{ seconds?: string }>();
  const startTotal =
    initialSeconds ?? (params.seconds ? Math.max(1, Number(params.seconds) || 900) : 900);
  const [secondsLeft, setSecondsLeft] = useState(startTotal);

  useEffect(() => {
    if (secondsLeft <= 0) return;
    const timer = setInterval(() => {
      setSecondsLeft((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [secondsLeft]);

  const minutes = String(Math.floor(secondsLeft / 60)).padStart(2, '0');
  const secs = String(secondsLeft % 60).padStart(2, '0');
  const formattedTime = `${minutes}:${secs}`;
  const isLocked = secondsLeft > 0;
  const progress = Math.max(0.12, secondsLeft / startTotal);

  const handleReset = () => {
    if (onResetPassword) {
      onResetPassword();
    } else {
      router.push('/(auth)/forgot-password');
    }
  };

  return (
    <AuthScreenShell contentStyle={styles.container}>
      <View style={styles.header}>
        <View style={styles.badge}>
          <MaterialIcons name="lock" size={14} color={COLORS.statusDanger} />
          <Text style={styles.badgeText}>Sécurité · 5/5 tentatives atteintes</Text>
        </View>
      </View>

      <View style={styles.card}>
        <CountdownRing progress={progress} timeText={formattedTime} />

        <View style={styles.textBlock}>
          <Text style={styles.title}>Compte temporairement verrouillé</Text>
          <Text style={styles.description}>
            Après 5 échecs, le compte est bloqué pendant 15 minutes. Attendez la
            fin du délai ou utilisez votre code de récupération.
          </Text>
        </View>

        <View style={styles.actions}>
          <TouchableOpacity
            style={styles.primaryBtn}
            onPress={handleReset}
            activeOpacity={0.85}
          >
            <Text style={styles.primaryBtnText}>Utiliser mon code de récupération</Text>
            <MaterialIcons
              name="key"
              size={20}
              color={COLORS.lightOnPrimary}
            />
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.disabledBtn, !isLocked && styles.unlockedBtn]}
            disabled={isLocked}
            onPress={() => router.replace('/(auth)/login')}
            activeOpacity={0.8}
          >
            <MaterialIcons
              name={isLocked ? 'lock' : 'lock-open'}
              size={20}
              color={isLocked ? COLORS.lightOnSurfaceVariant : COLORS.lightPrimary}
            />
            <Text
              style={[
                styles.disabledBtnText,
                !isLocked && styles.unlockedBtnText,
              ]}
            >
              {isLocked
                ? `Connexion bloquée (${formattedTime})`
                : 'Revenir à la connexion'}
            </Text>
          </TouchableOpacity>
        </View>
      </View>

      <View style={styles.footer}>
        <Text style={styles.footerText}>
          Support Cameroun Business Tax · +237 677 00 00 00
        </Text>
      </View>
    </AuthScreenShell>
  );
};

const styles = StyleSheet.create({
  container: {
    justifyContent: 'space-between',
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing['2xl'],
  },
  header: {
    alignItems: 'center',
  },
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
    borderRadius: radius.full,
    backgroundColor: COLORS.statusDangerBg,
  },
  badgeText: {
    ...typography.labelMd,
    color: COLORS.statusDanger,
  },
  card: {
    backgroundColor: 'rgba(255, 255, 255, 0.9)',
    borderWidth: 1,
    borderColor: 'rgba(232, 204, 208, 0.6)',
    borderRadius: radius['2xl'],
    padding: spacing['2xl'],
    alignItems: 'center',
    gap: spacing.xl,
    ...authCardShadow,
  },
  textBlock: {
    alignItems: 'center',
    gap: spacing.sm,
  },
  title: {
    ...typography.headlineMd,
    color: COLORS.lightOnSurface,
    textAlign: 'center',
  },
  description: {
    ...typography.bodyMd,
    color: COLORS.lightOnSurfaceVariant,
    textAlign: 'center',
  },
  actions: {
    width: '100%',
    gap: spacing.md,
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
  disabledBtn: {
    width: '100%',
    minHeight: 52,
    paddingHorizontal: spacing.xl,
    borderRadius: radius.full,
    backgroundColor: COLORS.lightSurfaceContainerHighest,
    opacity: 0.75,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
  },
  unlockedBtn: {
    backgroundColor: COLORS.lightPrimaryContainer,
    opacity: 1,
  },
  disabledBtnText: {
    ...typography.labelLg,
    color: COLORS.lightOnSurfaceVariant,
    fontVariant: ['tabular-nums'],
  },
  unlockedBtnText: {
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

export default AccountLockedScreen;
