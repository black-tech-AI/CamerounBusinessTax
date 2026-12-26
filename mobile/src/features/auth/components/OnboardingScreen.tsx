import { useRouter } from 'expo-router';
import React, { useState } from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { COLORS, radius, spacing, typography } from '../../../theme';
import {
  AUTH_GRADIENTS,
  AuthScreenShell,
  authButtonShadow,
  authCardShadow,
} from './AuthPrimitives';

type IconName = React.ComponentProps<typeof MaterialIcons>['name'];

const SLIDES: { id: number; icon: IconName; title: string; description: string }[] = [
  {
    id: 1,
    icon: 'point-of-sale',
    title: 'Saisissez vos ventes et dépenses en 10 secondes',
    description:
      'Notez chaque opération en FCFA avec le mode de paiement (MTN MoMo, Orange Money ou Espèces) et la photo du reçu.',
  },
  {
    id: 2,
    icon: 'cloud-done',
    title: 'Retrouvez vos données sur votre compte',
    description:
      'Votre session est sécurisée et vos entreprises, exercices et totaux sont synchronisés avec le serveur.',
  },
  {
    id: 3,
    icon: 'description',
    title: 'Préparez votre DSF en toute sérénité',
    description:
      'Vérifiez les alertes de cohérence et générez votre document préparatoire DSF (non transmis à l’administration).',
  },
];

export const OnboardingScreen: React.FC = () => {
  const router = useRouter();
  const [index, setIndex] = useState(0);
  const current = SLIDES[index];

  const handleSkip = () => {
    router.replace('/(auth)/login');
  };

  const handleNext = () => {
    if (index < SLIDES.length - 1) {
      setIndex((prev) => prev + 1);
    } else {
      router.replace('/(auth)/login');
    }
  };

  return (
    <AuthScreenShell contentStyle={styles.container}>
      <View style={styles.header}>
        <Text style={styles.brandText}>Cameroun Business Tax</Text>
        <TouchableOpacity
          style={styles.skipBtn}
          onPress={handleSkip}
          activeOpacity={0.7}
        >
          <Text style={styles.skipText}>Passer</Text>
        </TouchableOpacity>
      </View>

      <View style={styles.main}>
        <View style={styles.card}>
          <View style={styles.iconBox}>
            <MaterialIcons
              name={current.icon}
              size={40}
              color={COLORS.lightOnPrimary}
            />
          </View>
          <View style={styles.textBlock}>
            <Text style={styles.title}>{current.title}</Text>
            <Text style={styles.description}>{current.description}</Text>
          </View>
        </View>
      </View>

      <View style={styles.footer}>
        <View style={styles.dots} accessibilityLabel="Pagination">
          {SLIDES.map((slide, i) => (
            <TouchableOpacity
              key={slide.id}
              onPress={() => setIndex(i)}
              accessibilityRole="button"
              accessibilityLabel={`Diapositive ${i + 1}`}
              style={[
                styles.dot,
                i === index ? styles.dotActive : styles.dotInactive,
              ]}
            />
          ))}
        </View>

        <TouchableOpacity
          style={styles.nextBtn}
          onPress={handleNext}
          activeOpacity={0.85}
        >
          <Text style={styles.nextBtnText}>
            {index === SLIDES.length - 1 ? 'Commencer' : 'Suivant'}
          </Text>
          <MaterialIcons
            name="arrow-forward"
            size={20}
            color={COLORS.lightOnPrimary}
          />
        </TouchableOpacity>
      </View>
    </AuthScreenShell>
  );
};

const styles = StyleSheet.create({
  container: {
    justifyContent: 'space-between',
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.lg,
    paddingBottom: spacing['2xl'],
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
  },
  brandText: {
    ...typography.labelMd,
    color: COLORS.lightPrimary,
  },
  skipBtn: {
    minHeight: 48,
    paddingHorizontal: spacing.md,
    borderRadius: radius.full,
    justifyContent: 'center',
    alignItems: 'center',
  },
  skipText: {
    ...typography.labelLg,
    color: COLORS.lightOnSurfaceVariant,
  },
  main: {
    flex: 1,
    justifyContent: 'center',
    paddingVertical: spacing.xl,
  },
  card: {
    backgroundColor: 'rgba(255, 255, 255, 0.85)',
    borderWidth: 1,
    borderColor: 'rgba(232, 204, 208, 0.6)',
    borderRadius: radius['2xl'],
    padding: spacing['2xl'],
    alignItems: 'center',
    gap: spacing.xl,
    ...authCardShadow,
  },
  iconBox: {
    width: 96,
    height: 96,
    borderRadius: radius['2xl'],
    backgroundColor: COLORS.lightPrimary,
    backgroundImage: AUTH_GRADIENTS.primaryHeader,
    alignItems: 'center',
    justifyContent: 'center',
    ...authButtonShadow,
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
  footer: {
    gap: spacing.xl,
  },
  dots: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
  },
  dot: {
    height: 8,
    borderRadius: radius.full,
  },
  dotActive: {
    width: 24,
    backgroundColor: COLORS.brandRose,
  },
  dotInactive: {
    width: 8,
    backgroundColor: COLORS.lightSurfaceContainerHighest,
  },
  nextBtn: {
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
  nextBtnText: {
    ...typography.labelLg,
    color: COLORS.lightOnPrimary,
  },
});

export default OnboardingScreen;
