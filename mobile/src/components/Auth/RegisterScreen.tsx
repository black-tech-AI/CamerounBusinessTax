import React, { useState, useRef } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
  KeyboardAvoidingView,
  MaterialCommunityIcons,
} from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { useDispatch } from 'react-redux';
import { Alert } from 'react-native';

const COLORS = {
  brandRose: '#E8325F',
  lightPrimary: '#B90041',
  lightOnPrimary: '#FFFFFF',
  lightSurfaceBright: '#FFFFFF',
  lightOutline: '#8F6F72',
  lightOnSurfaceVariant: '#5B4042',
  lightBackground: '#FFF5F7',
  lightOnBackground: '#271719',
  lightSurface: '#FFF8F7',
  lightSurfaceDim: '#F0D3D5',
};

export const RegisterScreen: React.FC = () => {
  const navigation = useNavigation();
  const [step, setStep] = useState(1);
  const [ownerName, setOwnerName] = useState('Aminatou Njoya');
  const [ownerPhone, setOwnerPhone] = useState('677 42 18 90');
  const [shopName, setShopName] = useState('Épicerie Mokolo');
  const [shopCity, setShopCity] = useState('Yaoundé · Marché Mokolo');
  const [regime, setRegime] = useState('impot libératoire');
  const [offlineEnabled, setOfflineEnabled] = useState(true);
  const dispatch = useDispatch();

  const nextStep = () => {
    if (step < 3) setStep((s) => s + 1);
  };

  const prevStep = () => {
    if (step > 1) setStep((s) => s - 1);
  };

  const handleRegister = async () => {
    // Call backend register API
    try {
      const response = await fetch('http://10.0.2.2:3000/v1/auth/register', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          phone: ownerPhone,
          password: 'TemporaryPass123!', // Will be changed on first login
          ownerName,
          shopName,
          shopCity,
          regime,
        }),
      });

      const data = await response.json();

      if (response.ok) {
        // Automatically login after registration
        navigation.replace('Login');
        Alert.alert('Succès', 'Compte créé avec succès ! Vous pouvez maintenant vous connecter.');
      } else {
        Alert.alert('Erreur', data.error?.message || 'Erreur lors de l\'inscription');
      }
    } catch (error) {
      console.error('Register error:', error);
      Alert.alert('Erreur', 'Impossible de joindre le serveur');
    }
  };

  return (
    <KeyboardAvoidingView
      style={{ flex: 1, backgroundColor: COLORS.lightBackground }}
      keyboardVerticalOffset={100}
      behavior="padding">
      <ScrollView
        contentContainerStyle={{ padding: 20 }}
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

        <View style={styles.stepIndicator}>
          {['Identité et téléphone', 'Votre activité', 'Régime fiscal'].map((label, i) => (
            <View
              key={i}
              style={[
                styles.stepDot,
                step > i ? styles.stepDotFilled : styles.stepDotEmpty,
              ]}
            />
          ))}
        </View>

        <View style={styles.stepContent}>
          {/* Step 1: Identity & Phone */}
          {step === 1 && (
            <View>
              <Text style={styles.stepTitle}>Nom complet</Text>
              <Text style={styles.stepSubtitle}>Créez votre espace en moins de 2 minutes</Text>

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
          )}

          {/* Step 2: Your Activity */}
          {step === 2 && (
            <View>
              <Text style={styles.stepTitle}>Votre activité</Text>
              <Text style={styles.stepSubtitle}>Ces informations figureront sur votre document préparatoire DSF.</Text>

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
          )}

          {/* Step 3: Fiscal regime & offline */}
          {step === 3 && (
            <View>
              <Text style={styles.stepTitle}>Régime fiscal et hors-ligne</Text>
              <Text style={styles.stepSubtitle}>Modifiable à tout moment depuis votre profil.</Text>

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

              <TouchableOpacity style={styles.nextButton} onPress={nextStep}>
                <Text style={styles.nextButtonText}>{step === 3 ? 'Créer ma boutique' : 'Continuer'}</Text>
              </TouchableOpacity>
            </View>
          )}
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
};

const styles = StyleSheet.create({
  headerContainer: {
    paddingTop: 40,
    alignItems: 'center',
    marginBottom: 30,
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
    flexDirection: 'row',
    justifyContent: 'center',
    marginBottom: 24,
    marginTop: 8,
  },
  stepDot: {
    width: 12,
    height: 12,
    borderRadius: 6,
    backgroundColor: 'rgba(255,255,255,0.3)',
    marginHorizontal: 4,
  },
  stepDotFilled: {
    width: 12,
    height: 12,
    borderRadius: 6,
    backgroundColor: COLORS.brandRose,
  },
  stepDotEmpty: {
    width: 12,
    height: 12,
    borderRadius: 6,
    backgroundColor: 'transparent',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.3)',
  },
  stepContent: {
    marginBottom: 30,
  },
  stepTitle: {
    fontFamily: 'Inter_600SemiBold',
    fontSize: 18,
    color: COLORS.lightOnSurface,
    marginBottom: 4,
    textAlign: 'center',
  },
  stepSubtitle: {
    fontFamily: 'Inter_400Regular',
    fontSize: 12,
    color: COLORS.lightOnSurfaceVariant,
    textAlign: 'center',
    marginBottom: 20,
  },
  inputCard: {
    backgroundColor: 'rgba(255,255,255,0.9)',
    borderRadius: 12,
    padding: 16,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: '#E8D0D0',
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
    fontSize: 14,
    color: COLORS.lightOnSurfaceVariant,
  },
  switchContainer: {
    width: 40,
    height: 20,
    borderRadius: 10,
    backgroundColor: 'rgba(0,0,0,0.1)',
    overflow: 'hidden',
  },
  switch: {
    width: 16,
    height: 16,
    borderRadius: 8,
    backgroundColor: '#E8325F',
    position: 'absolute',
    left: offlineEnabled ? 4 : 24,
    transition: 'left 0.2s',
  },
  nextButton: {
    width: '100%',
    backgroundColor: COLORS.brandRose,
    borderRadius: 28,
    padding: 16,
    alignItems: 'center',
    marginTop: 24,
  },
  nextButtonText: {
    fontFamily: 'Inter_600SemiBold',
    fontSize: 16,
    color: COLORS.lightOnPrimary,
  },
});