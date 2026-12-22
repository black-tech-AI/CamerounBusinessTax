import { useRouter } from 'expo-router';
import React from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  Image,
  StyleSheet,
  ScrollView } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';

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
  const router = useRouter();

  const slides = [
    {
      id: 1,
      icon: 'point_of_sale',
      title: 'Saisissez vos ventes et dÃ©penses en 10 secondes',
      description:
        'Notez chaque opÃ©ration en FCFA avec le mode de paiement (MTN MoMo, Orange Money ou EspÃ¨ces) et la photo du reÃ§u.' },
    {
      id: 2,
      icon: 'wifi_off',
      title: 'Travaillez partout, mÃªme sans rÃ©seau',
      description:
        'Toutes vos saisies restent enregistrÃ©es sur votre tÃ©lÃ©phone et se synchronisent automatiquement dÃ¨s que la connexion revient.' },
    {
      id: 3,
      icon: 'description',
      title: 'PrÃ©parez votre DSF en toute sÃ©rÃ©nitÃ©',
      description:
        'VÃ©rifiez les alertes de cohÃ©rence et gÃ©nÃ©rez votre document prÃ©paratoire DSF (non transmis Ã  l\'administration).' },
  ];

  const handleStart = () => {
    router.replace('/(auth)/register');
  };

  return (
    <ScrollView
      contentContainerStyle={styles.container}
      showsHorizontalScrollIndicator={false}
      showsVerticalScrollIndicator={false}>
      <View style={styles.headerContainer}>
        <View style={styles.logoWrapper}>
          <Image
            source={require('../../../../assets/images/logo.png')}
            style={styles.logo}
          />
          <Text style={styles.appName}>Cameroun Business Tax</Text>
        </View>
        <Text style={styles.subtitle}>Mode hors rÃ©seau prÃªt</Text>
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
    paddingVertical: 40, paddingHorizontal: 20 },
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


export default OnboardingScreen;
