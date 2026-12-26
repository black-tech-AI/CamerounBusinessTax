import { useRouter } from 'expo-router';
import React, { useCallback, useEffect, useRef, useState } from 'react';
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
import {
  businessApi,
  operationsApi,
  type Dashboard,
} from '../../../services/api/client';
import { useAppDispatch, useAppSelector } from '../../../store/authHooks';
import { setFiscalYears } from '../../../store/authSlice';
import { COLORS, radius, spacing, typography } from '../../../theme';
import { formatPrice } from '../../../utils/formatPrice';
import { persistAuthSnapshot } from '../../auth/services/sessionService';

export const DashboardScreen: React.FC = () => {
  const router = useRouter();
  const dispatch = useAppDispatch();
  const { businesses, activeBusinessId, fiscalYears, user } = useAppSelector((state) => state.auth);
  const activeBusiness = businesses.find((business) => business.id === activeBusinessId);
  const currentFiscalYear = fiscalYears.find((year) => year.businessId === activeBusinessId);
  const fiscalYearsRef = useRef(fiscalYears);
  fiscalYearsRef.current = fiscalYears;
  const [dashboard, setDashboard] = useState<Dashboard | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadDashboard = useCallback(async (isRefresh = false) => {
    if (!activeBusinessId) {
      setLoading(false);
      setRefreshing(false);
      return;
    }
    if (isRefresh) setRefreshing(true);
    else setLoading(true);
    setError(null);

    try {
      let years = fiscalYearsRef.current.filter((year) => year.businessId === activeBusinessId);
      if (years.length === 0) {
        const response = await businessApi.getFiscalYears(activeBusinessId);
        years = response.fiscalYears;
        dispatch(setFiscalYears(response.fiscalYears));
        await persistAuthSnapshot();
      }
      if (years.length === 0) {
        setDashboard(null);
        return;
      }
      const result = await operationsApi.getDashboard(activeBusinessId, years[0].id);
      setDashboard(result);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Chargement du tableau de bord impossible.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [activeBusinessId, dispatch, fiscalYears]);

  useEffect(() => {
    void loadDashboard();
  }, [loadDashboard]);

  const openFiscalYear = async () => {
    if (!activeBusinessId) return;
    setLoading(true);
    setError(null);
    try {
      const year = await businessApi.createFiscalYear(activeBusinessId);
      dispatch(setFiscalYears([year, ...fiscalYears]));
      await persistAuthSnapshot();
      await loadDashboard(true);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Ouverture de l’exercice impossible.');
      setLoading(false);
    }
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      <ScrollView
        contentContainerStyle={styles.container}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void loadDashboard(true)} colors={[COLORS.lightPrimary]} />}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.header}>
          <View style={styles.brandRow}>
            <View style={styles.logo}>
              <MaterialIcons name="storefront" size={24} color={COLORS.lightOnPrimary} />
            </View>
            <View style={styles.headerText}>
              <Text style={styles.eyebrow}>Cameroun Business Tax</Text>
              <Text style={styles.businessName}>{activeBusiness?.name ?? 'Ma boutique'}</Text>
            </View>
            <TouchableOpacity style={styles.headerButton} onPress={() => router.push('/(tabs)/businesses')} accessibilityLabel="Changer d’entreprise">
              <MaterialIcons name="business" size={22} color={COLORS.lightPrimary} />
            </TouchableOpacity>
          </View>
          <Text style={styles.welcome}>{user?.phone ?? 'Bienvenue'}</Text>
          {currentFiscalYear ? (
            <View style={styles.yearBadge}>
              <MaterialIcons name="event" size={15} color={COLORS.lightPrimary} />
              <Text style={styles.yearText}>Exercice {currentFiscalYear.startDate.slice(0, 4)} · {currentFiscalYear.status}</Text>
            </View>
          ) : null}
        </View>

        {error ? (
          <View style={styles.errorBanner} accessibilityRole="alert">
            <MaterialIcons name="error-outline" size={20} color={COLORS.statusDanger} />
            <Text style={styles.errorText}>{error}</Text>
            <TouchableOpacity onPress={() => void loadDashboard(true)}>
              <Text style={styles.retryText}>Réessayer</Text>
            </TouchableOpacity>
          </View>
        ) : null}

        {loading && !dashboard ? (
          <View style={styles.loader}>
            <ActivityIndicator size="large" color={COLORS.lightPrimary} />
            <Text style={styles.loaderText}>Chargement de vos données...</Text>
          </View>
        ) : !activeBusinessId ? (
          <EmptyDashboard
            title="Créez votre première entreprise"
            description="Votre tableau de bord apparaîtra après la création de l’entreprise."
            action="Créer une entreprise"
            onPress={() => router.push('/(auth)/mobile-register')}
          />
        ) : !currentFiscalYear && !dashboard ? (
          <EmptyDashboard
            title="Aucun exercice fiscal"
            description="Ouvrez un exercice pour consulter vos ventes, achats et dépenses."
            action="Ouvrir un exercice"
            onPress={() => void openFiscalYear()}
          />
        ) : dashboard ? (
          <>
            <View style={styles.heroCard}>
              <Text style={styles.heroLabel}>RÉSULTAT ESTIMÉ</Text>
              <Text style={[styles.heroAmount, { color: dashboard.totals.estimatedResult >= 0 ? COLORS.lightOnPrimary : '#FFDAD6' }]}>
                {formatPrice(dashboard.totals.estimatedResult)}
              </Text>
              <Text style={styles.heroPeriod}>Du {dashboard.startDate} au {dashboard.endDate}</Text>
            </View>

            <View style={styles.statsGrid}>
              <StatCard icon="trending-up" label="Ventes" value={dashboard.totals.revenue} color={COLORS.statusSuccess} />
              <StatCard icon="shopping-cart" label="Achats" value={dashboard.totals.purchases} color={COLORS.statusWarning} />
              <StatCard icon="payments" label="Dépenses" value={dashboard.totals.expenses} color={COLORS.statusDanger} />
              <StatCard icon="account-balance-wallet" label="Trésorerie nette" value={dashboard.treasury.net} color={COLORS.lightPrimary} />
            </View>

            <View style={styles.sectionCard}>
              <Text style={styles.sectionTitle}>Activité de l’exercice</Text>
              <View style={styles.countsRow}>
                <Count label="Ventes" value={dashboard.counts.sales} />
                <Count label="Achats" value={dashboard.counts.purchases} />
                <Count label="Dépenses" value={dashboard.counts.expenses} />
                <Count label="Annulées" value={dashboard.counts.cancelled} />
              </View>
            </View>

            <View style={styles.sectionCard}>
              <Text style={styles.sectionTitle}>Entrées et sorties</Text>
              <MoneyRow label="Encaissé" value={dashboard.treasury.inflow} positive />
              <MoneyRow label="Décaissé" value={dashboard.treasury.outflow} />
              <View style={styles.divider} />
              <MoneyRow label="Solde" value={dashboard.treasury.net} positive={dashboard.treasury.net >= 0} bold />
            </View>

            {dashboard.monthly.length > 0 ? (
              <View style={styles.sectionCard}>
                <Text style={styles.sectionTitle}>Derniers mois</Text>
                {dashboard.monthly.slice(-3).reverse().map((month) => (
                  <View style={styles.monthRow} key={month.month}>
                    <Text style={styles.monthLabel}>{month.month}</Text>
                    <Text style={[styles.monthValue, { color: month.result >= 0 ? COLORS.statusSuccess : COLORS.statusDanger }]}>
                      {formatPrice(month.result)}
                    </Text>
                  </View>
                ))}
              </View>
            ) : null}
          </>
        ) : null}
      </ScrollView>
    </SafeAreaView>
  );
};

const EmptyDashboard = ({ title, description, action, onPress }: { title: string; description: string; action: string; onPress: () => void }) => (
  <View style={styles.emptyCard}>
    <MaterialIcons name="store" size={48} color={COLORS.lightPrimary} />
    <Text style={styles.emptyTitle}>{title}</Text>
    <Text style={styles.emptyText}>{description}</Text>
    <TouchableOpacity style={styles.primaryBtn} onPress={onPress} activeOpacity={0.85}>
      <Text style={styles.primaryBtnText}>{action}</Text>
    </TouchableOpacity>
  </View>
);

const StatCard = ({ icon, label, value, color }: { icon: React.ComponentProps<typeof MaterialIcons>['name']; label: string; value: number; color: string }) => (
  <View style={styles.statCard}>
    <MaterialIcons name={icon} size={22} color={color} />
    <Text style={styles.statLabel}>{label}</Text>
    <Text style={styles.statValue}>{formatPrice(value)}</Text>
  </View>
);

const Count = ({ label, value }: { label: string; value: number }) => (
  <View style={styles.countItem}>
    <Text style={styles.countValue}>{value}</Text>
    <Text style={styles.countLabel}>{label}</Text>
  </View>
);

const MoneyRow = ({ label, value, positive = false, bold = false }: { label: string; value: number; positive?: boolean; bold?: boolean }) => (
  <View style={styles.moneyRow}>
    <Text style={[styles.moneyLabel, bold && styles.bold]}>{label}</Text>
    <Text style={[styles.moneyValue, positive && { color: COLORS.statusSuccess }, bold && styles.bold]}>{formatPrice(value)}</Text>
  </View>
);

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: COLORS.lightBackground },
  container: { padding: spacing.lg, gap: spacing.lg, paddingBottom: spacing['3xl'] },
  header: { gap: spacing.sm },
  brandRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  logo: { width: 46, height: 46, borderRadius: radius.lg, backgroundColor: COLORS.lightPrimary, alignItems: 'center', justifyContent: 'center' },
  headerText: { flex: 1 },
  eyebrow: { ...typography.labelSm, color: COLORS.lightOnSurfaceVariant },
  businessName: { ...typography.headlineSm, color: COLORS.lightOnSurface },
  headerButton: { width: 44, height: 44, borderRadius: radius.full, backgroundColor: COLORS.lightSurfaceBright, alignItems: 'center', justifyContent: 'center' },
  welcome: { ...typography.bodySm, color: COLORS.lightOnSurfaceVariant },
  yearBadge: { alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: spacing.xs, paddingHorizontal: spacing.md, paddingVertical: spacing.xs, borderRadius: radius.full, backgroundColor: COLORS.lightPrimaryContainer },
  yearText: { ...typography.labelSm, color: COLORS.lightPrimary },
  errorBanner: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, padding: spacing.md, borderRadius: radius.lg, backgroundColor: COLORS.statusDangerBg },
  errorText: { ...typography.bodySm, color: COLORS.statusDanger, flex: 1 },
  retryText: { ...typography.labelSm, color: COLORS.statusDanger },
  loader: { alignItems: 'center', justifyContent: 'center', gap: spacing.md, paddingVertical: spacing['3xl'] },
  loaderText: { ...typography.bodyMd, color: COLORS.lightOnSurfaceVariant },
  heroCard: { borderRadius: radius['2xl'], padding: spacing.xl, backgroundColor: COLORS.lightPrimary, gap: spacing.xs },
  heroLabel: { ...typography.labelSm, color: COLORS.lightOnPrimary, letterSpacing: 1 },
  heroAmount: { ...typography.displayMdMobile },
  heroPeriod: { ...typography.bodySm, color: COLORS.lightOnPrimary },
  statsGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.md },
  statCard: { width: '47%', flexGrow: 1, backgroundColor: COLORS.lightSurfaceBright, borderRadius: radius.xl, padding: spacing.lg, gap: spacing.xs, borderWidth: 1, borderColor: COLORS.lightOutlineVariant },
  statLabel: { ...typography.labelSm, color: COLORS.lightOnSurfaceVariant },
  statValue: { ...typography.titleMd, color: COLORS.lightOnSurface },
  sectionCard: { backgroundColor: COLORS.lightSurfaceBright, borderRadius: radius.xl, padding: spacing.lg, gap: spacing.md, borderWidth: 1, borderColor: COLORS.lightOutlineVariant },
  sectionTitle: { ...typography.titleMd, color: COLORS.lightOnSurface },
  countsRow: { flexDirection: 'row', justifyContent: 'space-between', gap: spacing.sm },
  countItem: { alignItems: 'center', flex: 1, gap: spacing.xs },
  countValue: { ...typography.headlineSm, color: COLORS.lightPrimary },
  countLabel: { ...typography.bodySm, color: COLORS.lightOnSurfaceVariant, textAlign: 'center' },
  moneyRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: spacing.md },
  moneyLabel: { ...typography.bodyMd, color: COLORS.lightOnSurfaceVariant },
  moneyValue: { ...typography.bodyMd, color: COLORS.lightOnSurface },
  bold: { fontWeight: '700' },
  divider: { height: 1, backgroundColor: COLORS.lightOutlineVariant },
  monthRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  monthLabel: { ...typography.bodyMd, color: COLORS.lightOnSurfaceVariant },
  monthValue: { ...typography.labelMd },
  emptyCard: { alignItems: 'center', gap: spacing.md, padding: spacing['2xl'], backgroundColor: COLORS.lightSurfaceBright, borderRadius: radius['2xl'], borderWidth: 1, borderColor: COLORS.lightOutlineVariant },
  emptyTitle: { ...typography.headlineSm, color: COLORS.lightOnSurface, textAlign: 'center' },
  emptyText: { ...typography.bodyMd, color: COLORS.lightOnSurfaceVariant, textAlign: 'center' },
  primaryBtn: { minHeight: 48, paddingHorizontal: spacing.xl, borderRadius: radius.full, backgroundColor: COLORS.lightPrimary, alignItems: 'center', justifyContent: 'center' },
  primaryBtnText: { ...typography.labelLg, color: COLORS.lightOnPrimary },
});

export default DashboardScreen;
