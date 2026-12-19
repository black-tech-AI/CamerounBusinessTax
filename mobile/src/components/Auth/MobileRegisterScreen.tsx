import React, { useState } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
  MaterialCommunityIcons,
  ViewProps,
  Image,
} from 'react-native';
import { useNavigation } from '@react-navigation/native';

const COLORS = {
  brandRose: '#E8325F',
  lightPrimary: '#B90041',
  lightOnPrimary: '#FFFFFF',
  lightSurfaceBright: '#FFFFFF',
  lightOutline: '#8F6F72',
  lightOnSurfaceVariant: '#5B4042',
  lightBackground: '#FFF5F7',
  lightOnBackground: '#271719',
};

export const MobileRegisterScreen: React.FC = () => {
  const navigation = useNavigation();
  const [step, setStep] = useState(1);
  const [ownerName, setOwnerName] = useState('Aminatou Njoya');
  const [ownerPhone, setOwnerPhone] = useState('677 42 18 90');
  const [shopName, setShopName] = useState('Épicerie Mokolo');
  const [shopCity, setShopCity] = useState('Yaoundé · Marché Mokolo');
  const [regime, setRegime] = useState('impot libératoire');
  const [offlineEnabled, setOfflineEnabled] = useState(true);

  const nextStep = () => {
    if (step < 3) setStep((s) => s + 1);
  };

  const steps = [
    { title: 'Identité et téléphone', subtitle: 'Créez votre espace en moins de 2 minutes' },
    { title: 'Votre activité', subtitle: 'Ces informations figureront sur votre document préparatoire DSF' },
    { title: 'Régime fiscal et hors-ligne', subtitle: 'Modifiable à tout moment depuis votre profil' },
  ];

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
        <Text style={styles.subtitle}>Créer un compte</Text>
      </View>
      {/* Step indicator */}
      <View style={styles.stepIndicator}>
        {steps.map((_, i) => (
          <View
            key={i}
            style={[
              styles.stepDot,
              step > i + 1 ? styles.stepDotFilled : styles.stepDotEmpty,
            ]}
          />
        ))}
      </View>

      {/* Step content */}
      {step === 1 && <Step1Identity />}
      {step === 2 && <Step2Activity />}
      {step === 3 && <Step3Fiscal />}

      {/* Progress text at bottom */}
      <View style={styles.progressText}>
        {step} sur 3
      </View>

      {/* Next button */}
      <TouchableOpacity style={styles.nextBtn} onPress={nextStep}>
        <Text style={styles.nextBtnText}>
          {step === 3 ? 'Créer ma boutique' : 'Continuer'}
        </Text>
      </TouchableOpacity>
    </ScrollView>
  );
};

const Step1Identity = () => {
  return (
    <View style={styles.stepContent}>
      <Text style={styles.sectionTitle}>Votre compte entrepreneur</Text>
      <Text style={styles.sectionSubtitle}>
        Créer votre espace en moins de 2 minutes pour suivre votre boutique.
      </Text>

      <View style={styles.inputCard}>
        <TextInput
          placeholder="Nom complet"
          value={ownerName}
          onChangeText={setOwnerName}
          style={styles.input}
          placeholderTextColor={COLORS.lightOnSurfaceVariant}
        />
      </View>

      <View style={styles.inputCard}>
        <TextInput
          placeholder="Téléphone mobile"
          value={ownerPhone}
          onChangeText={setOwnerPhone}
          keyboardType="phone"
          autoCapitalize="none"
          style={styles.input}
          placeholderTextColor={COLORS.lightOnSurfaceVariant}
        />
      </View>
    </View>
  );

  const Step2Activity = () => {
    return (
      <View style={styles.stepContent}>
        <Text style={styles.sectionTitle}>Votre activité</Text>
        <Text style={styles.sectionSubtitle}>
          Ces informations figureront sur votre document préparatoire DSF.
        </Text>

        <View style={styles.inputCard}>
          <TextInput
            placeholder="Nom de la boutique"
            value={shopName}
            onChangeText={setShopName}
            style={styles.input}
            placeholderTextColor={COLORS.lightOnSurfaceVariant}
          />
        </View>

        <View style={styles.inputCard}>
          <TextInput
            placeholder="Ville et quartier"
            value={shopCity}
            onChangeText={setShopCity}
            style={styles.input}
            placeholderTextColor={COLORS.lightOnSurfaceVariant}
          />
        </View>
      </View>
    );
  };

  const Step3Fiscal = () => {
    return (
      <View style={styles.stepContent}>
        <Text style={styles.sectionTitle}>Régime fiscal et hors-ligne</Text>
        <Text style={styles.sectionSubtitle}>
          Modifiable à tout moment depuis votre profil.
        </Text>

        <View style={styles.inputCard}>
          <TextInput
            placeholder="NIU (facultatif)"
            style={styles.input}
            placeholderTextColor={COLORS.lightOnSurfaceVariant}
          />
        </View>

        <View style={styles.regimeOptions}>
          <View style={styles.regimeOption}>
            <TouchableOpacity
              onPress={() => setRegime('impot libératoire')}
              style={[
                styles.regimeButton,
                regime === 'impot libératoire' && styles.regimeButtonActive,
              ]}>
              <Text style={styles.regimeText}>Impôt libératoire</Text>
            </TouchableOpacity>
          </View>
          <View style={styles.regimeOption}>
            <TouchableOpacity
              onPress={() => setRegime('regime simplifié')}
              style={[
                styles.regimeButton,
                regime === 'regime simplifié' && styles.regimeButtonActive,
              ]}>
              <Text style={styles.regimeText}>Régime simplifié</Text>
            </TouchableOpacity>
          </View>
        </View>

        <View style={styles.offlineToggle}>
          <Text style={styles.offlineLabel}>Saisie sans réseau activée</Text>
          <View style={styles.switchContainer}>
            <View style={[
              styles.switch,
              offlineEnabled && styles.switchOn,
              !offlineEnabled && styles.switchOff,
            ]} />
          </View>
        </View>
      </View>
    );
  };

  const styles = StyleSheet.create({
    container: {
      flex: 1,
      backgroundColor: COLORS.lightBackground,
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
    stepIndicator: {
      height: 20,
      flexDirection: 'row',
      justifyContent: 'center',
      alignItems: 'center',
      marginBottom: 20,
      marginTop: 10,
    },
    stepDot: {
      width: 12,
      height: 1.5,
      borderRadius: 0.75,
      backgroundColor: 'rgba(255,255,255,0.3)',
      marginHorizontal: 4,
      transition: 'background-color 0.3s',
    },
    stepDotFilled: {
      width: 12,
      height: 1.5,
      borderRadius: 0.75,
      backgroundColor: COLORS.brandRose,
    },
    stepDotEmpty: {
      width: 12,
      height: 1.5,
      borderRadius: 0.75,
      backgroundColor: 'transparent',
      borderWidth: 1,
      borderColor: 'rgba(255,255,255,0.3)',
    },
    stepContent: {
      padding: 0 20,
    },
    sectionTitle: {
      fontFamily: 'Inter_600SemiBold',
      fontSize: 16,
      color: COLORS.lightOnSurface,
      marginBottom: 4,
    },
    sectionSubtitle: {
      fontFamily: 'Inter_400Regular',
      fontSize: 12,
      color: COLORS.lightOnSurfaceVariant,
      marginBottom: 20,
    },
    inputCard: {
      backgroundColor: 'rgba(255,255,255,0.9)',
      borderRadius: 12,
      padding: 16,
      marginBottom: 16,
    },
    input: {
      fontFamily: 'Red Hat Mono',
      fontSize: 16,
      height: 50,
    },
    regimeOptions: {
      flexDirection: 'row',
      gap: 8,
      marginTop: 12,
    },
    regimeOption: {
      flex: 1,
    },
    regimeButton: {
      backgroundColor: 'rgba(255,255,255,0.5)',
      borderRadius: 12,
      padding: 12,
      alignItems: 'center',
      minHeight: 44,
    },
    regimeButtonActive: {
      backgroundColor: COLORS.brandRose,
    },
    regimeText: {
      fontFamily: 'Inter_500Medium',
      color: '#FFFFFF',
    },
    offlineToggle: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      marginTop: 16,
    },
    offlineLabel: {
      fontFamily: 'Inter_400Regular',
      fontSize: 12,
      color: COLORS.lightOnSurfaceVariant,
    },
    switchContainer: {
      width: 30,
      height: 16,
      borderRadius: 8,
      backgroundColor: 'rgba(0,0,0,0.1)',
    },
    switch: {
      width: 12,
      height: 12,
      borderRadius: 6,
      backgroundColor: COLORS.brandRose,
      position: 'absolute',
      left: offlineEnabled ? 6 : 18,
      transition: 'left 0.2s',
    },
    nextBtn: {
      width: '100%',
      backgroundColor: COLORS.brandRose,
      borderRadius: 28,
      padding: 16,
      alignItems: 'center',
      marginTop: 30,
    },
    nextBtnText: {
      fontFamily: 'Inter_600SemiBold',
      fontSize: 16,
      color: COLORS.lightOnPrimary,
    },
    progressText: {
      marginBottom: 16,
      textAlign: 'center',
      fontFamily: 'Inter_500Medium',
      fontSize: 14,
      color: COLORS.lightPrimary,
    },
  });
};