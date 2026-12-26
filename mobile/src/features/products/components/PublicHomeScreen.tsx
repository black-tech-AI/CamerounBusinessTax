import React from 'react';
import { View, Text, StyleSheet, Image, ScrollView, StatusBar } from 'react-native';

const COLORS = {
  brandRose: '#E8325F',
  background: '#FFF5F7',
  onSurface: '#271719',
  onSurfaceVariant: '#5B4042',
  white: '#FFFFFF',
};

export default function PublicHomeScreen() {
  return (
    <ScrollView contentContainerStyle={styles.container}>
      <StatusBar barStyle="dark-content" />
      <View style={styles.header}>
        <Image source={require('../../../../assets/images/logo.png')} style={styles.logo} />
        <Text style={styles.appName}>Cameroun Business Tax</Text>
        <Text style={styles.tagline}>G?rez vos ventes et vos d?penses simplement.</Text>
      </View>

      <View style={styles.card}>
        <Text style={styles.cardTitle}>Bienvenue</Text>
        <Text style={styles.cardText}>
          Cette version de l'application permet de d?couvrir l'interface et les fonctionnalit?s
          principales sans connexion.
        </Text>
      </View>

      <View style={styles.card}>
        <Text style={styles.cardTitle}>Fonctionnalit?s</Text>
        <Text style={styles.cardText}>? Suivi des ventes et d?penses</Text>
        <Text style={styles.cardText}>? Gestion des entreprises</Text>
        <Text style={styles.cardText}>? Pr?paration des informations fiscales</Text>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flexGrow: 1,
    backgroundColor: COLORS.background,
    padding: 24,
  },
  header: {
    alignItems: 'center',
    marginTop: 48,
    marginBottom: 32,
  },
  logo: {
    width: 72,
    height: 72,
    marginBottom: 12,
  },
  appName: {
    fontSize: 26,
    fontWeight: '700',
    color: COLORS.brandRose,
    textAlign: 'center',
  },
  tagline: {
    marginTop: 8,
    fontSize: 14,
    color: COLORS.onSurfaceVariant,
    textAlign: 'center',
  },
  card: {
    backgroundColor: COLORS.white,
    borderRadius: 16,
    padding: 16,
    marginBottom: 16,
  },
  cardTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: COLORS.onSurface,
    marginBottom: 8,
  },
  cardText: {
    fontSize: 14,
    color: COLORS.onSurfaceVariant,
    lineHeight: 20,
  },
});
