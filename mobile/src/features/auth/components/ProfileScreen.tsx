import { useRouter } from 'expo-router';
import React, { useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { MaterialIcons } from '@expo/vector-icons';
import { useAppSelector } from '../../../store/authHooks';
import { COLORS, radius, spacing, typography } from '../../../theme';
import { signOut } from '../services/sessionService';

export const ProfileScreen: React.FC = () => {
  const router = useRouter();
  const { user, businesses, activeBusinessId, fiscalYears } = useAppSelector((state) => state.auth);
  const activeBusiness = businesses.find((business) => business.id === activeBusinessId);
  const currentYear = fiscalYears.find((year) => year.businessId === activeBusinessId);
  const [loading, setLoading] = useState(false);

  const handleLogout = () => {
    Alert.alert('Se déconnecter', 'Votre session sera fermée sur tous les appareils.', [
      { text: 'Annuler', style: 'cancel' },
      {
        text: 'Se déconnecter',
        style: 'destructive',
        onPress: () => {
          setLoading(true);
          void signOut()
            .then(() => router.replace('/(auth)/login'))
            .finally(() => setLoading(false));
        },
      },
    ]);
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      <ScrollView contentContainerStyle={styles.container} showsVerticalScrollIndicator={false}>
        <Text style={styles.title}>Mon profil</Text>

        <View style={styles.identityCard}>
          <View style={styles.avatar}>
            <MaterialIcons name="person" size={38} color={COLORS.lightOnPrimary} />
          </View>
          <Text style={styles.phone}>{user?.phone ?? 'Compte local'}</Text>
          <Text style={styles.memberSince}>
            {user?.createdAt ? `Membre depuis le ${new Date(user.createdAt).toLocaleDateString('fr-FR')}` : 'Session synchronisée'}
          </Text>
        </View>

        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Entreprise active</Text>
          <TouchableOpacity style={styles.rowCard} onPress={() => router.push('/(tabs)/businesses')} activeOpacity={0.8}>
            <View style={styles.rowIcon}>
              <MaterialIcons name="store" size={24} color={COLORS.lightPrimary} />
            </View>
            <View style={styles.rowContent}>
              <Text style={styles.rowTitle}>{activeBusiness?.name ?? 'Aucune entreprise'}</Text>
              <Text style={styles.rowSubtitle}>
                {activeBusiness?.activityType ?? 'Créez votre entreprise pour commencer'}
              </Text>
            </View>
            <MaterialIcons name="chevron-right" size={24} color={COLORS.lightOutline} />
          </TouchableOpacity>
        </View>

        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Compte</Text>
          <View style={styles.infoCard}>
            <InfoRow icon="business" label="Entreprises" value={String(businesses.length)} />
            <InfoRow icon="event" label="Exercice actif" value={currentYear ? `${currentYear.startDate.slice(0, 4)} · ${currentYear.status}` : 'Aucun'} />
            <InfoRow icon="phone-android" label="Identifiant" value={user?.phone ?? '—'} />
          </View>
        </View>

        <TouchableOpacity style={styles.secondaryBtn} onPress={() => router.push('/(auth)/session-locked')} activeOpacity={0.8}>
          <MaterialIcons name="lock" size={20} color={COLORS.lightPrimary} />
          <Text style={styles.secondaryBtnText}>Verrouiller la session</Text>
        </TouchableOpacity>

        <TouchableOpacity style={styles.secondaryBtn} onPress={() => router.push('/(tabs)/settings')} activeOpacity={0.8}>
          <MaterialIcons name="settings" size={20} color={COLORS.lightPrimary} />
          <Text style={styles.secondaryBtnText}>Sécurité et paramètres</Text>
        </TouchableOpacity>

        <TouchableOpacity style={[styles.logoutBtn, loading && styles.buttonDisabled]} onPress={handleLogout} disabled={loading} activeOpacity={0.85}>
          {loading ? <ActivityIndicator color={COLORS.statusDanger} /> : <MaterialIcons name="logout" size={20} color={COLORS.statusDanger} />}
          <Text style={styles.logoutText}>Se déconnecter</Text>
        </TouchableOpacity>
      </ScrollView>
    </SafeAreaView>
  );
};

const InfoRow = ({ icon, label, value }: { icon: React.ComponentProps<typeof MaterialIcons>['name']; label: string; value: string }) => (
  <View style={styles.infoRow}>
    <MaterialIcons name={icon} size={20} color={COLORS.lightOnSurfaceVariant} />
    <Text style={styles.infoLabel}>{label}</Text>
    <Text style={styles.infoValue}>{value}</Text>
  </View>
);

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: COLORS.lightBackground },
  container: { padding: spacing.lg, gap: spacing.lg, paddingBottom: spacing['3xl'] },
  title: { ...typography.headlineLg, color: COLORS.lightOnSurface },
  identityCard: { alignItems: 'center', gap: spacing.sm, padding: spacing['2xl'], borderRadius: radius['2xl'], backgroundColor: COLORS.lightSurfaceBright, borderWidth: 1, borderColor: COLORS.lightOutlineVariant },
  avatar: { width: 76, height: 76, borderRadius: radius.full, backgroundColor: COLORS.lightPrimary, alignItems: 'center', justifyContent: 'center', marginBottom: spacing.xs },
  phone: { ...typography.headlineSm, color: COLORS.lightOnSurface },
  memberSince: { ...typography.bodySm, color: COLORS.lightOnSurfaceVariant },
  section: { gap: spacing.sm },
  sectionTitle: { ...typography.titleMd, color: COLORS.lightOnSurface },
  rowCard: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, padding: spacing.lg, borderRadius: radius.xl, backgroundColor: COLORS.lightSurfaceBright, borderWidth: 1, borderColor: COLORS.lightOutlineVariant },
  rowIcon: { width: 44, height: 44, borderRadius: radius.lg, backgroundColor: COLORS.lightPrimaryContainer, alignItems: 'center', justifyContent: 'center' },
  rowContent: { flex: 1, gap: spacing.xs },
  rowTitle: { ...typography.titleMd, color: COLORS.lightOnSurface },
  rowSubtitle: { ...typography.bodySm, color: COLORS.lightOnSurfaceVariant },
  infoCard: { padding: spacing.lg, gap: spacing.md, borderRadius: radius.xl, backgroundColor: COLORS.lightSurfaceBright, borderWidth: 1, borderColor: COLORS.lightOutlineVariant },
  infoRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  infoLabel: { ...typography.bodyMd, color: COLORS.lightOnSurfaceVariant, flex: 1 },
  infoValue: { ...typography.labelMd, color: COLORS.lightOnSurface, textAlign: 'right', flexShrink: 1 },
  secondaryBtn: { minHeight: 50, paddingHorizontal: spacing.lg, borderRadius: radius.full, backgroundColor: COLORS.lightSurfaceBright, borderWidth: 1, borderColor: COLORS.lightOutlineVariant, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.sm },
  secondaryBtnText: { ...typography.labelLg, color: COLORS.lightPrimary },
  logoutBtn: { minHeight: 50, paddingHorizontal: spacing.lg, borderRadius: radius.full, backgroundColor: COLORS.statusDangerBg, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.sm },
  logoutText: { ...typography.labelLg, color: COLORS.statusDanger },
  buttonDisabled: { opacity: 0.65 },
});

export default ProfileScreen;
