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
import { businessApi, type TaxRegime } from '../../../services/api/client';
import { useAppDispatch, useAppSelector } from '../../../store/authHooks';
import { addBusiness } from '../../../store/authSlice';
import { COLORS, radius, spacing, typography } from '../../../theme';
import { persistAuthSnapshot } from '../services/sessionService';
import {
  AuthScreenShell,
  authButtonShadow,
  authCardShadow,
} from './AuthPrimitives';

const ACTIVITIES = ['Commerce / Boutique', 'Artisanat', 'Services', 'Restauration', 'Autre'];
const REGIMES: { value: TaxRegime | null; label: string }[] = [
  { value: 'LIBERATORY_TAX', label: 'Impôt libératoire' },
  { value: 'SIMPLIFIED', label: 'Régime simplifié' },
  { value: 'REAL', label: 'Régime réel' },
  { value: null, label: 'À définir plus tard' },
];

export const MobileRegisterScreen: React.FC = () => {
  const router = useRouter();
  const dispatch = useAppDispatch();
  const businesses = useAppSelector((state) => state.auth.businesses);
  const [name, setName] = useState('');
  const [activityType, setActivityType] = useState('Commerce / Boutique');
  const [customActivity, setCustomActivity] = useState('');
  const [taxpayerNumber, setTaxpayerNumber] = useState('');
  const [regime, setRegime] = useState<TaxRegime | null>('LIBERATORY_TAX');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleBack = () => {
    if (router.canGoBack()) router.back();
    else if (businesses.length > 0) router.replace('/(tabs)');
    else router.replace('/(auth)/login');
  };

  const handleSubmit = async () => {
    setError(null);
    const resolvedActivity = activityType === 'Autre' ? customActivity.trim() : activityType;
    if (!name.trim()) {
      setError('Saisissez le nom de votre entreprise.');
      return;
    }
    if (!resolvedActivity) {
      setError('Saisissez votre activité principale.');
      return;
    }

    setLoading(true);
    try {
      const result = await businessApi.createBusiness({
        name: name.trim(),
        activityType: resolvedActivity,
        taxpayerNumber: taxpayerNumber.trim() || null,
        regime,
      });
      dispatch(addBusiness(result));
      await persistAuthSnapshot();
      router.replace('/(tabs)');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Création de l’entreprise impossible.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthScreenShell contentStyle={styles.container}>
      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <View style={styles.header}>
          <TouchableOpacity style={styles.backBtn} onPress={handleBack} accessibilityLabel="Retour" activeOpacity={0.75}>
            <MaterialIcons name="arrow-back" size={20} color={COLORS.lightOnSurface} />
          </TouchableOpacity>
          <View style={styles.headerText}>
            <Text style={styles.eyebrow}>Dernière étape</Text>
            <Text style={styles.title}>{businesses.length > 0 ? 'Nouvelle entreprise' : 'Votre entreprise'}</Text>
          </View>
        </View>

        <ScrollView style={styles.flex} contentContainerStyle={styles.main} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
          <Text style={styles.subtitle}>
            Ces informations permettent de créer automatiquement votre premier exercice fiscal.
          </Text>

          {error ? (
            <View style={styles.errorBanner} accessibilityRole="alert">
              <MaterialIcons name="error-outline" size={20} color={COLORS.statusDanger} />
              <Text style={styles.errorText}>{error}</Text>
            </View>
          ) : null}

          <View style={styles.card}>
            <Text style={styles.label}>Nom de l’entreprise *</Text>
            <TextInput
              value={name}
              onChangeText={(text) => {
                setError(null);
                setName(text);
              }}
              placeholder="Ex. Épicerie Mokolo"
              placeholderTextColor={COLORS.lightOutline}
              style={styles.input}
            />
          </View>

          <View style={styles.group}>
            <Text style={styles.groupLabel}>Activité principale *</Text>
            <View style={styles.chips}>
              {ACTIVITIES.map((activity) => (
                <TouchableOpacity
                  key={activity}
                  style={[styles.chip, activityType === activity && styles.chipActive]}
                  onPress={() => setActivityType(activity)}
                  activeOpacity={0.75}
                >
                  <Text style={[styles.chipText, activityType === activity && styles.chipTextActive]}>{activity}</Text>
                </TouchableOpacity>
              ))}
            </View>
            {activityType === 'Autre' ? (
              <View style={styles.card}>
                <TextInput
                  value={customActivity}
                  onChangeText={setCustomActivity}
                  placeholder="Précisez votre activité"
                  placeholderTextColor={COLORS.lightOutline}
                  style={styles.input}
                />
              </View>
            ) : null}
          </View>

          <View style={styles.card}>
            <Text style={styles.label}>Numéro de contribuable (NIU)</Text>
            <TextInput
              value={taxpayerNumber}
              onChangeText={(text) => {
                setError(null);
                setTaxpayerNumber(text.toUpperCase());
              }}
              placeholder="Facultatif à cette étape"
              placeholderTextColor={COLORS.lightOutline}
              autoCapitalize="characters"
              autoCorrect={false}
              style={styles.input}
            />
            <Text style={styles.helper}>Vous pourrez l’ajouter avant de générer la DSF.</Text>
          </View>

          <View style={styles.group}>
            <Text style={styles.groupLabel}>Régime fiscal</Text>
            <View style={styles.regimes}>
              {REGIMES.map((item) => (
                <TouchableOpacity
                  key={item.value ?? 'NONE'}
                  style={[styles.regimeRow, regime === item.value && styles.regimeRowActive]}
                  onPress={() => setRegime(item.value)}
                  activeOpacity={0.75}
                >
                  <MaterialIcons
                    name={regime === item.value ? 'radio-button-checked' : 'radio-button-unchecked'}
                    size={20}
                    color={regime === item.value ? COLORS.lightPrimary : COLORS.lightOutline}
                  />
                  <Text style={[styles.regimeText, regime === item.value && styles.regimeTextActive]}>{item.label}</Text>
                </TouchableOpacity>
              ))}
            </View>
          </View>

          <View style={styles.infoBox}>
            <MaterialIcons name="event" size={20} color={COLORS.lightPrimary} />
            <Text style={styles.infoText}>
              Le premier exercice commence par défaut le 1er janvier de l’année en cours. Il sera ouvert automatiquement par le serveur.
            </Text>
          </View>

          <TouchableOpacity style={[styles.primaryBtn, loading && styles.buttonDisabled]} onPress={handleSubmit} disabled={loading} activeOpacity={0.85}>
            {loading ? (
              <ActivityIndicator color={COLORS.lightOnPrimary} />
            ) : (
              <>
                <Text style={styles.primaryBtnText}>Créer l’entreprise et l’exercice</Text>
                <MaterialIcons name="check" size={20} color={COLORS.lightOnPrimary} />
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
  container: { paddingHorizontal: spacing.lg, paddingVertical: spacing['2xl'] },
  header: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, marginBottom: spacing.lg },
  backBtn: { width: 44, height: 44, borderRadius: radius.full, backgroundColor: COLORS.lightSurfaceBright, alignItems: 'center', justifyContent: 'center', ...authCardShadow },
  headerText: { flex: 1, gap: spacing.xs },
  eyebrow: { ...typography.labelSm, color: COLORS.lightPrimary },
  title: { ...typography.headlineSm, color: COLORS.lightOnSurface },
  main: { gap: spacing.lg, paddingBottom: spacing['2xl'] },
  subtitle: { ...typography.bodyMd, color: COLORS.lightOnSurfaceVariant },
  card: { backgroundColor: 'rgba(255,255,255,0.9)', borderWidth: 1, borderColor: 'rgba(232,204,208,0.6)', borderRadius: radius['2xl'], padding: spacing.lg, gap: spacing.xs, ...authCardShadow },
  label: { ...typography.labelMd, color: COLORS.lightOnSurfaceVariant },
  groupLabel: { ...typography.labelMd, color: COLORS.lightOnSurfaceVariant },
  input: { ...typography.titleMd, color: COLORS.lightOnSurface, padding: 0 },
  helper: { ...typography.bodySm, color: COLORS.lightOnSurfaceVariant },
  group: { gap: spacing.sm },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  chip: { paddingHorizontal: spacing.md, paddingVertical: spacing.sm, borderRadius: radius.full, borderWidth: 1, borderColor: COLORS.lightOutlineVariant, backgroundColor: COLORS.lightSurfaceBright },
  chipActive: { backgroundColor: COLORS.lightPrimaryContainer, borderColor: COLORS.lightPrimary },
  chipText: { ...typography.labelSm, color: COLORS.lightOnSurfaceVariant },
  chipTextActive: { color: COLORS.lightPrimary },
  regimes: { gap: spacing.sm },
  regimeRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, padding: spacing.md, borderRadius: radius.lg, borderWidth: 1, borderColor: COLORS.lightOutlineVariant, backgroundColor: COLORS.lightSurfaceBright },
  regimeRowActive: { borderColor: COLORS.lightPrimary, backgroundColor: COLORS.lightPrimaryContainer },
  regimeText: { ...typography.bodyMd, color: COLORS.lightOnSurfaceVariant },
  regimeTextActive: { color: COLORS.lightPrimary },
  infoBox: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm, padding: spacing.md, borderRadius: radius.lg, backgroundColor: COLORS.lightPrimaryContainer },
  infoText: { ...typography.bodySm, color: COLORS.lightOnPrimaryContainer, flex: 1 },
  errorBanner: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, padding: spacing.md, borderRadius: radius.lg, backgroundColor: COLORS.statusDangerBg },
  errorText: { ...typography.bodySm, color: COLORS.statusDanger, flex: 1 },
  primaryBtn: { width: '100%', minHeight: 52, paddingHorizontal: spacing.xl, borderRadius: radius.full, backgroundColor: COLORS.lightPrimary, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.sm, ...authButtonShadow },
  buttonDisabled: { opacity: 0.65 },
  primaryBtnText: { ...typography.labelLg, color: COLORS.lightOnPrimary, textAlign: 'center' },
});

export default MobileRegisterScreen;
