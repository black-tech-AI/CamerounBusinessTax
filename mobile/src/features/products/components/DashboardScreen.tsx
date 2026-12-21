
import React from 'react';
import {
  View,
  Text,
  ScrollView,
  StyleSheet,
  Image,
  StatusBar,
} from 'react-native';

const COLORS = {
  brandRose: '#E8325F',
  lightOnSurface: '#271719',
  lightOnSurfaceVariant: '#5B4042',
  background: '#FFF5F7',
};

export const DashboardScreen: React.FC = () => {
  return (
    <ScrollView
      contentContainerStyle={styles.container}
      showsHorizontalScrollIndicator={false}
      showsVerticalScrollIndicator={false}
    >
      <StatusBar barStyle="dark-content" />

      <View style={styles.headerContainer}>
        <View style={styles.logoWrapper}>
          <Image
            source={require('../../../../assets/images/logo.png')}
            style={styles.logo}
            resizeMode="contain"
          />

          <Text style={styles.appName}>
            Cameroun Business Tax
          </Text>
        </View>

        <Text style={styles.subtitle}>
          Mode hors réseau prêt
        </Text>
      </View>

      <View style={styles.content}>
        <Text style={styles.welcome}>
          Bienvenue dans votre boutique
        </Text>

        <Text style={styles.description}>
          Vous êtes connecté avec succès. Commencez à saisir vos ventes et dépenses.
        </Text>

        <View style={styles.emptyStateContainer}>
          <Text style={styles.emptyState}>
            Aucune donnée pour le moment.
          </Text>

          <Text style={styles.emptySub}>
            Commencez par ajouter votre première opération.
          </Text>
        </View>
      </View>
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  container: {
    flexGrow: 1,
    backgroundColor: COLORS.background,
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

  description: {
    fontFamily: 'Inter_400Regular',
    fontSize: 14,
    color: COLORS.lightOnSurfaceVariant,
    lineHeight: 22,
    marginBottom: 24,
  },

  emptyStateContainer: {
    paddingVertical: 40,
    paddingHorizontal: 20,
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
  },

  emptyState: {
    fontFamily: 'Inter_500Medium',
    fontSize: 14,
    color: COLORS.lightOnSurface,
    textAlign: 'center',
    marginBottom: 6,
  },

  emptySub: {
    fontFamily: 'Inter_400Regular',
    fontSize: 12,
    color: COLORS.lightOnSurfaceVariant,
    textAlign: 'center',
  },
});

export default DashboardScreen;
