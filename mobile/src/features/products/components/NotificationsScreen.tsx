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
import { operationsApi, type Alert as ApiAlert } from '../../../services/api/client';
import { useAppSelector } from '../../../store/authHooks';
import { COLORS, radius, spacing, typography } from '../../../theme';

export const NotificationsScreen: React.FC = () => {
  const { activeBusinessId, fiscalYears } = useAppSelector((state) => state.auth);
  const currentYear = fiscalYears.find((year) => year.businessId === activeBusinessId);
  const [alerts, setAlerts] = useState<ApiAlert[]>([]);
  const [summary, setSummary] = useState({ blocking: 0, warnings: 0 });
  const [loading, setLoading] = useState(false);
  const [checking, setChecking] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadAlerts = useCallback(async () => {
    if (!activeBusinessId || !currentYear) {
      setAlerts([]);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const result = await operationsApi.getAlerts(activeBusinessId, currentYear.id, true);
      setAlerts(result.alerts);
      setSummary(result.summary);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Chargement des alertes impossible.');
    } finally {
      setLoading(false);
    }
  }, [activeBusinessId, currentYear]);

  useEffect(() => {
    void loadAlerts();
  }, [loadAlerts]);

  const runChecks = async () => {
    if (!activeBusinessId || !currentYear) return;
    setChecking(true);
    setError(null);
    try {
      const result = await operationsApi.runChecks(activeBusinessId, currentYear.id);
      setAlerts(result.alerts);
      setSummary(result.summary);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Contrôles impossibles.');
    } finally {
      setChecking(false);
    }
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      <ScrollView
        contentContainerStyle={styles.container}
        refreshControl={<RefreshControl refreshing={loading} onRefresh={() => void loadAlerts()} colors={[COLORS.lightPrimary]} />}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.header}>
          <Text style={styles.title}>Alertes</Text>
          <Text style={styles.subtitle}>Cohérence de l’exercice {currentYear?.startDate.slice(0, 4) ?? ''}</Text>
        </View>

        {activeBusinessId && currentYear ? (
          <View style={styles.summaryCard}>
            <Summary icon="error" label="Bloquantes" value={summary.blocking} color={COLORS.statusDanger} />
            <Summary icon="warning" label="Avertissements" value={summary.warnings} color={COLORS.statusWarning} />
          </View>
        ) : null}

        {error ? (
          <View style={styles.errorBanner} accessibilityRole="alert">
            <MaterialIcons name="error-outline" size={20} color={COLORS.statusDanger} />
            <Text style={styles.errorText}>{error}</Text>
          </View>
        ) : null}

        {loading && alerts.length === 0 ? (
          <ActivityIndicator size="large" color={COLORS.lightPrimary} style={styles.loader} />
        ) : alerts.length > 0 ? (
          <View style={styles.list}>
            {alerts.map((alert) => (
              <View key={alert.id} style={[styles.alertCard, alert.resolved && styles.resolvedCard]}>
                <MaterialIcons
                  name={alert.resolved ? 'check-circle' : alert.severity === 'BLOCKING' ? 'error' : 'warning'}
                  size={24}
                  color={alert.resolved ? COLORS.statusSuccess : alert.severity === 'BLOCKING' ? COLORS.statusDanger : COLORS.statusWarning}
                />
                <View style={styles.alertContent}>
                  <Text style={styles.alertTitle}>
                    {alert.resolved ? 'Résolue' : alert.severity === 'BLOCKING' ? 'Alerte bloquante' : 'Avertissement'}
                  </Text>
                  <Text style={styles.alertMessage}>{alert.message}</Text>
                </View>
              </View>
            ))}
          </View>
        ) : (
          <View style={styles.emptyCard}>
            <MaterialIcons name="notifications-none" size={48} color={COLORS.lightPrimary} />
            <Text style={styles.emptyTitle}>Aucune alerte</Text>
            <Text style={styles.emptyText}>
              {activeBusinessId && currentYear
                ? 'Lancez les contrôles pour vérifier les catégories, justificatifs et informations fiscales.'
                : 'Sélectionnez une entreprise et un exercice pour consulter les alertes.'}
            </Text>
          </View>
        )}

        {activeBusinessId && currentYear ? (
          <TouchableOpacity style={[styles.primaryBtn, checking && styles.buttonDisabled]} onPress={() => void runChecks()} disabled={checking} activeOpacity={0.85}>
            {checking ? <ActivityIndicator color={COLORS.lightOnPrimary} /> : <MaterialIcons name="fact-check" size={22} color={COLORS.lightOnPrimary} />}
            <Text style={styles.primaryBtnText}>Lancer les contrôles</Text>
          </TouchableOpacity>
        ) : null}
      </ScrollView>
    </SafeAreaView>
  );
};

const Summary = ({ icon, label, value, color }: { icon: React.ComponentProps<typeof MaterialIcons>['name']; label: string; value: number; color: string }) => (
  <View style={styles.summaryItem}>
    <MaterialIcons name={icon} size={24} color={color} />
    <Text style={[styles.summaryValue, { color }]}>{value}</Text>
    <Text style={styles.summaryLabel}>{label}</Text>
  </View>
);

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: COLORS.lightBackground },
  container: { padding: spacing.lg, gap: spacing.lg, paddingBottom: spacing['3xl'] },
  header: { gap: spacing.xs },
  title: { ...typography.headlineLg, color: COLORS.lightOnSurface },
  subtitle: { ...typography.bodyMd, color: COLORS.lightOnSurfaceVariant },
  summaryCard: { flexDirection: 'row', padding: spacing.lg, borderRadius: radius.xl, backgroundColor: COLORS.lightSurfaceBright, borderWidth: 1, borderColor: COLORS.lightOutlineVariant },
  summaryItem: { flex: 1, alignItems: 'center', gap: spacing.xs },
  summaryValue: { ...typography.headlineMd },
  summaryLabel: { ...typography.bodySm, color: COLORS.lightOnSurfaceVariant },
  loader: { paddingVertical: spacing['3xl'] },
  list: { gap: spacing.md },
  alertCard: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.md, padding: spacing.lg, borderRadius: radius.xl, backgroundColor: COLORS.lightSurfaceBright, borderWidth: 1, borderColor: COLORS.lightOutlineVariant },
  resolvedCard: { opacity: 0.65 },
  alertContent: { flex: 1, gap: spacing.xs },
  alertTitle: { ...typography.labelLg, color: COLORS.lightOnSurface },
  alertMessage: { ...typography.bodyMd, color: COLORS.lightOnSurfaceVariant },
  emptyCard: { alignItems: 'center', gap: spacing.md, padding: spacing['2xl'], borderRadius: radius.xl, backgroundColor: COLORS.lightSurfaceBright, borderWidth: 1, borderColor: COLORS.lightOutlineVariant },
  emptyTitle: { ...typography.headlineSm, color: COLORS.lightOnSurface },
  emptyText: { ...typography.bodyMd, color: COLORS.lightOnSurfaceVariant, textAlign: 'center' },
  primaryBtn: { minHeight: 52, borderRadius: radius.full, backgroundColor: COLORS.lightPrimary, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.sm },
  primaryBtnText: { ...typography.labelLg, color: COLORS.lightOnPrimary },
  buttonDisabled: { opacity: 0.65 },
  errorBanner: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, padding: spacing.md, borderRadius: radius.lg, backgroundColor: COLORS.statusDangerBg },
  errorText: { ...typography.bodySm, color: COLORS.statusDanger, flex: 1 },
});

export default NotificationsScreen;
