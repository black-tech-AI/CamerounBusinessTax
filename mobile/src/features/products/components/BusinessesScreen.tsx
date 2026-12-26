import { useRouter } from 'expo-router';
import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { MaterialIcons } from '@expo/vector-icons';
import { businessApi } from '../../../services/api/client';
import { useAppDispatch, useAppSelector } from '../../../store/authHooks';
import { setActiveBusiness, setFiscalYears, setProfile } from '../../../store/authSlice';
import { COLORS, radius, spacing, typography } from '../../../theme';
import { persistAuthSnapshot } from '../../auth/services/sessionService';

const REGIME_LABELS = {
  LIBERATORY_TAX: 'Impôt libératoire',
  SIMPLIFIED: 'Régime simplifié',
  REAL: 'Régime réel',
} as const;

export const BusinessesScreen: React.FC = () => {
  const router = useRouter();
  const dispatch = useAppDispatch();
  const { businesses, activeBusinessId } = useAppSelector((state) => state.auth);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [selectingId, setSelectingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadBusinesses = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    else setLoading(true);
    setError(null);
    try {
      const profile = await businessApi.getMe();
      dispatch(setProfile(profile));
      await persistAuthSnapshot();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Chargement des entreprises impossible.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [dispatch]);

  useEffect(() => {
    void loadBusinesses();
  }, [loadBusinesses]);

  const selectBusiness = async (businessId: string) => {
    setSelectingId(businessId);
    setError(null);
    try {
      const { activeBusinessId: selectedId } = await businessApi.selectBusiness(businessId);
      dispatch(setActiveBusiness(selectedId));
      const { fiscalYears } = await businessApi.getFiscalYears(businessId);
      dispatch(setFiscalYears(fiscalYears));
      await persistAuthSnapshot();
      router.push('/(tabs)');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Sélection de l’entreprise impossible.');
    } finally {
      setSelectingId(null);
    }
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      <ScrollView
        contentContainerStyle={styles.container}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void loadBusinesses(true)} colors={[COLORS.lightPrimary]} />}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.header}>
          <Text style={styles.eyebrow}>CAMEROUN BUSINESS TAX</Text>
          <Text style={styles.title}>Mes entreprises</Text>
          <Text style={styles.subtitle}>Sélectionnez l’entreprise dont vous voulez consulter l’activité.</Text>
        </View>

        {error ? (
          <View style={styles.errorBanner} accessibilityRole="alert">
            <MaterialIcons name="error-outline" size={20} color={COLORS.statusDanger} />
            <Text style={styles.errorText}>{error}</Text>
          </View>
        ) : null}

        {loading && businesses.length === 0 ? (
          <View style={styles.loader}>
            <ActivityIndicator size="large" color={COLORS.lightPrimary} />
          </View>
        ) : (
          <View style={styles.list}>
            {businesses.map((business) => {
              const active = business.id === activeBusinessId;
              return (
                <TouchableOpacity
                  key={business.id}
                  style={[styles.businessCard, active && styles.businessCardActive]}
                  onPress={() => void selectBusiness(business.id)}
                  disabled={selectingId !== null}
                  activeOpacity={0.8}
                >
                  <View style={[styles.businessIcon, active && styles.businessIconActive]}>
                    <MaterialIcons name="store" size={26} color={active ? COLORS.lightOnPrimary : COLORS.lightPrimary} />
                  </View>
                  <View style={styles.businessContent}>
                    <View style={styles.businessTitleRow}>
                      <Text style={styles.businessName}>{business.name}</Text>
                      {active ? <Text style={styles.activeBadge}>ACTIVE</Text> : null}
                    </View>
                    <Text style={styles.businessActivity}>{business.activityType}</Text>
                    <Text style={styles.businessMeta}>
                      {business.regime ? REGIME_LABELS[business.regime] : 'Régime à définir'}
                      {business.taxpayerNumber ? ` · NIU ${business.taxpayerNumber}` : ''}
                    </Text>
                  </View>
                  {selectingId === business.id ? (
                    <ActivityIndicator size="small" color={COLORS.lightPrimary} />
                  ) : (
                    <MaterialIcons name="chevron-right" size={24} color={COLORS.lightOutline} />
                  )}
                </TouchableOpacity>
              );
            })}

            {businesses.length === 0 ? (
              <View style={styles.emptyCard}>
                <MaterialIcons name="store" size={48} color={COLORS.lightPrimary} />
                <Text style={styles.emptyTitle}>Aucune entreprise</Text>
                <Text style={styles.emptyText}>Créez votre première entreprise pour ouvrir un exercice fiscal.</Text>
              </View>
            ) : null}
          </View>
        )}

        <TouchableOpacity style={styles.addBtn} onPress={() => router.push('/(auth)/mobile-register')} activeOpacity={0.85}>
          <MaterialIcons name="add" size={22} color={COLORS.lightOnPrimary} />
          <Text style={styles.addText}>Ajouter une entreprise</Text>
        </TouchableOpacity>
      </ScrollView>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: COLORS.lightBackground },
  container: { padding: spacing.lg, gap: spacing.lg, paddingBottom: spacing['3xl'] },
  header: { gap: spacing.xs },
  eyebrow: { ...typography.labelSm, color: COLORS.lightPrimary, letterSpacing: 1 },
  title: { ...typography.headlineLg, color: COLORS.lightOnSurface },
  subtitle: { ...typography.bodyMd, color: COLORS.lightOnSurfaceVariant },
  loader: { paddingVertical: spacing['3xl'], alignItems: 'center' },
  list: { gap: spacing.md },
  businessCard: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, padding: spacing.lg, borderRadius: radius.xl, backgroundColor: COLORS.lightSurfaceBright, borderWidth: 1, borderColor: COLORS.lightOutlineVariant },
  businessCardActive: { borderColor: COLORS.lightPrimary, backgroundColor: COLORS.lightPrimaryContainer },
  businessIcon: { width: 48, height: 48, borderRadius: radius.lg, backgroundColor: COLORS.lightPrimaryContainer, alignItems: 'center', justifyContent: 'center' },
  businessIconActive: { backgroundColor: COLORS.lightPrimary },
  businessContent: { flex: 1, gap: spacing.xs },
  businessTitleRow: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: spacing.xs },
  businessName: { ...typography.titleMd, color: COLORS.lightOnSurface },
  activeBadge: { ...typography.labelSm, color: COLORS.lightPrimary, fontSize: 9 },
  businessActivity: { ...typography.bodySm, color: COLORS.lightOnSurfaceVariant },
  businessMeta: { ...typography.bodySm, color: COLORS.lightOnSurfaceVariant },
  emptyCard: { alignItems: 'center', gap: spacing.md, padding: spacing['2xl'], borderRadius: radius.xl, backgroundColor: COLORS.lightSurfaceBright, borderWidth: 1, borderColor: COLORS.lightOutlineVariant },
  emptyTitle: { ...typography.headlineSm, color: COLORS.lightOnSurface },
  emptyText: { ...typography.bodyMd, color: COLORS.lightOnSurfaceVariant, textAlign: 'center' },
  addBtn: { minHeight: 52, borderRadius: radius.full, backgroundColor: COLORS.lightPrimary, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.sm },
  addText: { ...typography.labelLg, color: COLORS.lightOnPrimary },
  errorBanner: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, padding: spacing.md, borderRadius: radius.lg, backgroundColor: COLORS.statusDangerBg },
  errorText: { ...typography.bodySm, color: COLORS.statusDanger, flex: 1 },
});

export default BusinessesScreen;
