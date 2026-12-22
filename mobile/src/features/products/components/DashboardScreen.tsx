import React from 'react';
import { View, Text, ScrollView, StyleSheet, Image, StatusBar } from 'react-native';
import { useSelector } from 'react-redux';
import type { RootState } from '../../../store/store';

export const DashboardScreen: React.FC = () => {
  const isAuthenticated = useSelector((state: RootState) => state.auth.isAuthenticated);

  return (
    <ScrollView
      contentContainerStyle={styles.container}
      showsHorizontalScrollIndicator={false}
      showsVerticalScrollIndicator={false}>
      <StatusBar barStyle="dark-content" />
      <View style={styles.headerContainer}>
        <View style={styles.logoWrapper}>
          <Image
            source={require('../../../../assets/images/logo.png')}
            style={styles.logo}
          />
          <Text style={styles.appName}>Cameroun Business Tax</Text>
        </View>
        <Text style={styles.subtitle}>Mode hors réseau prêt</Text>
      </View>
      <View style={styles.content}>
        <Text style={styles.welcome}>Bienvenue dans votre boutique</Text>
        <Text style={styles.subtitle}>
          Vous êtesconnecté avec succès. Commencez à saisir vos ventes et dépenses.
        </Text>

        {/* Quick stats or actions could go here */}
        <Text style={styles.emptyState}>
          Aucune donnée pour le moment. Commencez par ajouter votre première opération.
        </Text>
      </View>
    </ScrollView>
  );
};

const COLORS = {
  brandRose: '#E8325F',
  lightOnSurface: '#271719',
  lightOnSurfaceVariant: '#5B4042',
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#FFF5F7',
  },
  headerContainer: {
    paddingTop: 40,
    alignItems: 'center',
    marginBottom: 30,
  },
  logoWrapper: {
    alignItems: 'center',
    marginBottom: 8,
  },
  logo: {
    width: 40,
    height: 40,
    marginBottom: 8,
  },
  appName: {
    fontFamily: 'Inter_700Bold',
    fontSize: 24,
    color: COLORS.brandRose,
    textAlign: 'center',
  },
  subtitle: {
    fontFamily: 'Inter_400Regular',
    fontSize: 12,
    color: COLORS.lightOnSurfaceVariant,
    marginTop: 4,
    textAlign: 'center',
  },
  content: {
    padding: 20,
  },
  welcome: {
    fontFamily: 'Inter_700Bold',
    fontSize: 24,
    color: COLORS.brandRose,
    marginBottom: 12,
  },
  emptyState: {
    fontFamily: 'Inter_400Regular',
    fontSize: 14,
    color: COLORS.lightOnSurfaceVariant,
    textAlign: 'center',
  },
});

export default DashboardScreen;
