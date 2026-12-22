import React from 'react';
import { View, Text, ScrollView, StyleSheet, TouchableOpacity, Image, StatusBar } from 'react-native';

export const BusinessesScreen: React.FC = () => {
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
        <Text style={styles.title}>Mes entreprises</Text>
        <Text style={styles.subtitle}>
          Gérer vos entreprises et exercices fiscaux
        </Text>

        <TouchableOpacity style={styles.addBtn} onPress={() => alert('Créer entreprise')}>
          <Text style={styles.addText}>+ Ajouter une entreprise</Text>
        </TouchableOpacity>

        {/* List of businesses would go here */}
        <View style={styles.emptyState}>
          <Text style={styles.emptyText}>Aucune entreprise pour le moment</Text>
          <Text style={styles.emptySub}>Créez votre première entreprise ci-dessus</Text>
        </View>
      </View>
    </ScrollView>
  );
};

const COLORS = {
  brandRose: '#E8325F',
  lightOnSurface: '#271719',
  lightOnSurfaceVariant: '#5B4042',
  lightPrimary: '#B90041',
  lightBackground: '#FFF5F7',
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
  title: {
    fontFamily: 'Inter_600SemiBold',
    fontSize: 20,
    color: COLORS.brandRose,
    marginBottom: 12,
  },
  addBtn: {
    width: '100%',
    backgroundColor: COLORS.brandRose,
    borderRadius: 28,
    padding: 14,
    alignItems: 'center',
    marginBottom: 20,
  },
  addText: {
    fontFamily: 'Inter_500Medium',
    fontSize: 14,
    color: COLORS.lightOnPrimary,
    textAlign: 'center',
  },
  emptyState: {
    paddingVertical: 40, paddingHorizontal: 20,
    alignItems: 'center',
  },
  emptyText: {
    fontFamily: 'Inter_500Medium',
    fontSize: 14,
    color: COLORS.lightOnSurfaceVariant,
    marginBottom: 4,
  },
  emptySub: {
    fontFamily: 'Inter_400Regular',
    fontSize: 12,
    color: COLORS.lightOnSurfaceVariant,
  },
});

export default BusinessesScreen;
