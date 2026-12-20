import React from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  Image,
  StyleSheet,
  ScrollView } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useNavigation } from '@react-navigation/native';

const COLORS = {
  brandRose: '#E8325F',
  lightPrimary: '#B90041',
  lightOnPrimary: '#FFFFFF',
  lightSurfaceBright: '#FFFFFF',
  lightOutline: '#8F6F72',
  lightOnSurfaceVariant: '#5B4042',
  lightBackground: '#FFF5F7',
  lightOnBackground: '#271719' };

export const OnboardingScreen: React.FC = () => {
  const navigation = useNavigation();

  const slides = [
    {
      id: 1,
      icon: 'point_of_sale',
      title: 'Saisissez vos ventes et dépenses en 10 secondes',
      description:
        'Notez chaque opération en FCFA avec le mode de paiement (MTN MoMo, Orange Money ou Espèces) et la photo du reçu.' },
    {
      id: 2,
      icon: 'wifi_off',
      title: 'Travaillez partout, même sans réseau',
      description:
        'Toutes vos saisies restent enregistrées sur votre téléphone et se synchronisent automatiquement dès que la connexion revient.' },
    {
      id: 3,
      icon: 'description',
      title: 'Préparez votre DSF en toute sérénité',
      description:
        'Vérifiez les alertes de cohérence et générez votre document préparatoire DSF (non transmis à l'administration).' },
  ];

  const handleStart = () => {
    navigation.replace('Register');
  };

  return (
    <ScrollView
      contentContainerStyle={styles.container}
      showsHorizontalScrollIndicator={false}
      showsVerticalScrollIndicator={false}>
      <View style={styles.headerContainer}>
        <View style={styles.logoWrapper}>
          <Image
            source={require('../../../assets/logo.png')}
            style={styles.logo}
          />
          <Text style={styles.appName}>Cameroun Business Tax</Text>
        </View>
        <Text style={styles.subtitle}>Mode hors réseau prêt</Text>
      </View>
      {slides.map((slide) => (
        <View key={slide.id} style={styles.slide}>
          <View style={styles.iconContainer}>
            <MaterialCommunityIcons
              name={slide.icon}
              size={60}
              color={COLORS.brandRose}
            />
          </View>

          <View style={styles.contentArea}>
            <Text style={styles.title}>{slide.title}</Text>
            <Text style={styles.description}>{slide.description}</Text>
          </View>
        </View>
      ))}

      <View style={styles.actionBar}>
        <TouchableOpacity onPress={handleStart} style={styles.btn}>
          <Text style={styles.btnText}>Commencer</Text>
        </TouchableOpacity>
      </View>
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    padding: 20,
    backgroundColor: '#FFFFFF' },
  headerContainer: {
    paddingTop: 40,
    alignItems: 'center',
    marginBottom: 30 },
  logoWrapper: {
    alignItems: 'center',
    marginBottom: 8 },
  logo: {
    width: 60,
    height: 60,
    marginBottom: 8 },
  appName: {
    fontFamily: 'Inter_700Bold',
    fontSize: 24,
    color: COLORS.brandRose,
    textAlign: 'center' },
  subtitle: {
    fontFamily: 'Inter_400Regular',
    fontSize: 12,
    color: COLORS.lightOnSurfaceVariant,
    marginTop: 4,
    textAlign: 'center' },
  slide: {
    marginBottom: 30,
    padding: 40 20 },
  iconContainer: {
    width: 80,
    height: 80,
    backgroundColor: 'rgba(228, 50, 95, 0.1)',
    borderRadius: 20,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 30 },
  contentArea: {
    marginBottom: 40 },
  title: {
    fontFamily: 'Inter_600SemiBold',
    fontSize: 20,
    color: COLORS.lightOnSurface,
    textAlign: 'center',
    marginBottom: 12 },
  description: {
    fontFamily: 'Inter_400Regular',
    fontSize: 14,
    color: COLORS.lightOnSurfaceVariant,
    textAlign: 'center',
    lineHeight: 20 },
  actionBar: {
    padding: 20,
    backgroundColor: COLORS.lightBackground },
  btn: {
    backgroundColor: COLORS.brandRose,
    borderRadius: 28,
    padding: 16,
    alignItems: 'center',
    justifyContent: 'center' },
  btnText: {
    fontFamily: 'Inter_600SemiBold',
    fontSize: 16,
    color: COLORS.lightOnPrimary } });