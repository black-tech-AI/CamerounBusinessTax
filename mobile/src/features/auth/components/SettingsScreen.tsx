import { useRouter } from 'expo-router';
import React, { useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { MaterialIcons } from '@expo/vector-icons';
import { ApiError, apiBaseUrl, businessApi } from '../../../services/api/client';
import { clearSession } from '../../../services/storage/secureStorage';
import { useAppDispatch } from '../../../store/authHooks';
import { logout } from '../../../store/authSlice';
import { COLORS, radius, spacing, typography } from '../../../theme';

export const SettingsScreen: React.FC = () => {
  const router = useRouter();
  const dispatch = useAppDispatch();
  const [deleteVisible, setDeleteVisible] = useState(false);
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const deleteAccount = () => {
    if (!password) {
      setError('Saisissez votre mot de passe pour confirmer.');
      return;
    }
    Alert.alert(
      'Suppression définitive',
      'Le compte, les entreprises, les opérations et tous les fichiers seront supprimés. Cette action est irréversible.',
      [
        { text: 'Annuler', style: 'cancel' },
        {
          text: 'Supprimer définitivement',
          style: 'destructive',
          onPress: () => {
            setLoading(true);
            setError(null);
            void businessApi.deleteAccount(password)
              .then(async () => {
                dispatch(logout());
                await clearSession();
                router.replace('/(auth)/register');
              })
              .catch((cause) => {
                if (cause instanceof ApiError && cause.code === 'ACCOUNT_LOCKED') {
                  router.push({
                    pathname: '/(auth)/account-locked',
                    params: { seconds: String(cause.retryAfterSeconds ?? 900) },
                  });
                  return;
                }
                setError(cause instanceof Error ? cause.message : 'Suppression impossible.');
              })
              .finally(() => setLoading(false));
          },
        },
      ]
    );
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      <ScrollView contentContainerStyle={styles.container} showsVerticalScrollIndicator={false}>
        <Text style={styles.title}>Paramètres</Text>

        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Connexion au serveur</Text>
          <View style={styles.card}>
            <View style={styles.row}>
              <MaterialIcons name="cloud" size={22} color={COLORS.statusSuccess} />
              <View style={styles.rowContent}>
                <Text style={styles.rowTitle}>API REST /v1</Text>
                <Text selectable style={styles.rowValue}>{apiBaseUrl}</Text>
              </View>
            </View>
            <Text style={styles.helper}>
              L’URL est configurée avec EXPO_PUBLIC_API_URL. Les jetons sont renouvelés automatiquement.
            </Text>
          </View>
        </View>

        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Sécurité</Text>
          <TouchableOpacity style={styles.actionRow} onPress={() => router.push('/(auth)/forgot-password')} activeOpacity={0.8}>
            <MaterialIcons name="key" size={22} color={COLORS.lightPrimary} />
            <View style={styles.rowContent}>
              <Text style={styles.rowTitle}>Réinitialiser le mot de passe</Text>
              <Text style={styles.helper}>Avec votre code de récupération</Text>
            </View>
            <MaterialIcons name="chevron-right" size={24} color={COLORS.lightOutline} />
          </TouchableOpacity>
        </View>

        <View style={styles.dangerSection}>
          <Text style={styles.dangerTitle}>Zone dangereuse</Text>
          {!deleteVisible ? (
            <TouchableOpacity style={styles.dangerBtn} onPress={() => setDeleteVisible(true)} activeOpacity={0.85}>
              <MaterialIcons name="delete-forever" size={20} color={COLORS.statusDanger} />
              <Text style={styles.dangerBtnText}>Supprimer mon compte</Text>
            </TouchableOpacity>
          ) : (
            <View style={styles.deleteCard}>
              <Text style={styles.deleteWarning}>
                Cette action supprime définitivement le compte et toutes ses données. Saisissez votre mot de passe pour confirmer.
              </Text>
              <TextInput
                value={password}
                onChangeText={(text) => {
                  setError(null);
                  setPassword(text);
                }}
                secureTextEntry
                placeholder="Mot de passe"
                placeholderTextColor={COLORS.lightOutline}
                autoCapitalize="none"
                style={styles.input}
              />
              {error ? <Text style={styles.errorText}>{error}</Text> : null}
              <View style={styles.deleteActions}>
                <TouchableOpacity style={styles.cancelBtn} onPress={() => { setDeleteVisible(false); setPassword(''); setError(null); }}>
                  <Text style={styles.cancelText}>Annuler</Text>
                </TouchableOpacity>
                <TouchableOpacity style={styles.confirmDeleteBtn} onPress={deleteAccount} disabled={loading}>
                  {loading ? <ActivityIndicator size="small" color={COLORS.lightOnPrimary} /> : <Text style={styles.confirmDeleteText}>Confirmer</Text>}
                </TouchableOpacity>
              </View>
            </View>
          )}
        </View>

        <Text style={styles.version}>Cameroun Business Tax · v2.4.0</Text>
      </ScrollView>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: COLORS.lightBackground },
  container: { padding: spacing.lg, gap: spacing.xl, paddingBottom: spacing['3xl'] },
  title: { ...typography.headlineLg, color: COLORS.lightOnSurface },
  section: { gap: spacing.sm },
  sectionTitle: { ...typography.titleMd, color: COLORS.lightOnSurface },
  card: { padding: spacing.lg, gap: spacing.md, borderRadius: radius.xl, backgroundColor: COLORS.lightSurfaceBright, borderWidth: 1, borderColor: COLORS.lightOutlineVariant },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  rowContent: { flex: 1, gap: spacing.xs },
  rowTitle: { ...typography.labelLg, color: COLORS.lightOnSurface },
  rowValue: { ...typography.bodySm, color: COLORS.lightPrimary },
  helper: { ...typography.bodySm, color: COLORS.lightOnSurfaceVariant },
  actionRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, padding: spacing.lg, borderRadius: radius.xl, backgroundColor: COLORS.lightSurfaceBright, borderWidth: 1, borderColor: COLORS.lightOutlineVariant },
  dangerSection: { gap: spacing.sm },
  dangerTitle: { ...typography.titleMd, color: COLORS.statusDanger },
  dangerBtn: { minHeight: 50, borderRadius: radius.full, backgroundColor: COLORS.statusDangerBg, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.sm },
  dangerBtnText: { ...typography.labelLg, color: COLORS.statusDanger },
  deleteCard: { padding: spacing.lg, gap: spacing.md, borderRadius: radius.xl, backgroundColor: COLORS.statusDangerBg },
  deleteWarning: { ...typography.bodySm, color: COLORS.statusDanger },
  input: { ...typography.bodyLg, color: COLORS.lightOnSurface, backgroundColor: COLORS.lightSurfaceBright, borderRadius: radius.lg, paddingHorizontal: spacing.md, minHeight: 48 },
  errorText: { ...typography.bodySm, color: COLORS.statusDanger },
  deleteActions: { flexDirection: 'row', justifyContent: 'flex-end', gap: spacing.sm },
  cancelBtn: { minHeight: 44, paddingHorizontal: spacing.lg, alignItems: 'center', justifyContent: 'center' },
  cancelText: { ...typography.labelMd, color: COLORS.lightOnSurfaceVariant },
  confirmDeleteBtn: { minHeight: 44, paddingHorizontal: spacing.lg, borderRadius: radius.full, backgroundColor: COLORS.statusDanger, alignItems: 'center', justifyContent: 'center' },
  confirmDeleteText: { ...typography.labelMd, color: COLORS.lightOnPrimary },
  version: { ...typography.bodySm, color: COLORS.lightOnSurfaceVariant, textAlign: 'center' },
});

export default SettingsScreen;
