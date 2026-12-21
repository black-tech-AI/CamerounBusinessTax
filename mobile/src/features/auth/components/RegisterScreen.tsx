
import React, { useState } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
  KeyboardAvoidingView,
  Platform,
  Image,
  Alert,
  ActivityIndicator,
} from 'react-native';
import { useRouter } from 'expo-router';

const COLORS = {
  brandRose: '#E8325F',
  lightPrimary: '#B90041',
  lightOnPrimary: '#FFFFFF',
  lightSurfaceBright: '#FFFFFF',
  lightOutline: '#8F6F72',
  lightOnSurface: '#271719',
  lightOnSurfaceVariant: '#5B4042',
  lightBackground: '#FFF5F7',
  lightSurface: '#FFF8F7',
};

export const RegisterScreen: React.FC = () => {
  const router = useRouter();

  const [step, setStep] = useState(1);
  const [ownerName, setOwnerName] = useState('');
  const [ownerPhone, setOwnerPhone] = useState('');
  const [password, setPassword] = useState('');
  const [shopName, setShopName] = useState('Épicerie Mokolo');
  const [shopCity, setShopCity] = useState('Yaoundé · Marché Mokolo');
  const [niu, setNiu] = useState('');
  const [regime, setRegime] = useState('impot libératoire');
  const [offlineEnabled, setOfflineEnabled] = useState(true);
  const [loading, setLoading] = useState(false);

  // Passer à l'étape suivante
  const nextStep = () => {
    if (step === 1) {
      if (!ownerName.trim()) {
        Alert.alert('Information manquante', 'Veuillez saisir votre nom complet.');
        return;
      }

      const phone = ownerPhone.replace(/\s/g, '');

      if (!/^(237)?[26]\d{8}$/.test(phone)) {
        Alert.alert(
          'Téléphone invalide',
          'Veuillez saisir un numéro camerounais valide.',
        );
        return;
      }

      if (password.length < 8) {
        Alert.alert(
          'Mot de passe invalide',
          'Votre mot de passe doit contenir au moins 8 caractères.',
        );
        return;
      }
    }

    if (step === 2) {
      if (!shopName.trim() || !shopCity.trim()) {
        Alert.alert(
          'Informations manquantes',
          'Veuillez renseigner le nom de votre boutique et sa localisation.',
        );
        return;
      }
    }

    if (step < 3) {
      setStep((previous) => previous + 1);
    }
  };

  // Revenir à l'étape précédente
  const prevStep = () => {
    if (step > 1) {
      setStep((previous) => previous - 1);
    }
  };

  // Inscription
  const handleRegister = async () => {
    if (loading) return;

    setLoading(true);

    try {
      const response = await fetch(
        'http://10.0.2.2:3000/v1/auth/register',
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            phone: ownerPhone.replace(/\s/g, ''),
            password,
            ownerName: ownerName.trim(),
            shopName: shopName.trim(),
            shopCity: shopCity.trim(),
            niu: niu.trim(),
            regime,
            offlineEnabled,
          }),
        },
      );

      const data: {
        error?: {
          message?: string;
        };
        message?: string;
      } = await response.json().catch(() => ({}));

      if (response.ok) {
        Alert.alert(
          'Inscription réussie',
          'Votre compte a été créé. Vous pouvez maintenant vous connecter.',
          [
            {
              text: 'Se connecter',
              onPress: () => router.replace('/(auth)/login'),
            },
          ],
        );
      } else {
        Alert.alert(
          'Erreur',
          data.error?.message ||
            data.message ||
            "Une erreur est survenue lors de l'inscription.",
        );
      }
    } catch (error) {
      console.error('Register error:', error);

      Alert.alert(
        'Erreur de connexion',
        'Impossible de joindre le serveur. Vérifiez votre connexion et réessayez.',
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <KeyboardAvoidingView
      style={styles.screen}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      keyboardVerticalOffset={Platform.OS === 'ios' ? 100 : 0}
    >
      <ScrollView
        contentContainerStyle={styles.container}
        showsHorizontalScrollIndicator={false}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        {/* En-tête */}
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
            Créer un compte
          </Text>
        </View>

        {/* Indicateur des étapes */}
        <View style={styles.stepIndicator}>
          {[1, 2, 3].map((item) => (
            <View
              key={item}
              style={[
                styles.stepDot,
                step >= item
                  ? styles.stepDotFilled
                  : styles.stepDotEmpty,
              ]}
            />
          ))}
        </View>

        <Text style={styles.stepNumber}>
          Étape {step} sur 3
        </Text>

        <View style={styles.stepContent}>
          {/* ÉTAPE 1 : IDENTITÉ ET TÉLÉPHONE */}
          {step === 1 && (
            <View>
              <Text style={styles.stepTitle}>
                Vos informations personnelles
              </Text>

              <Text style={styles.stepSubtitle}>
                Créez votre espace en moins de 2 minutes.
              </Text>

              <View style={styles.inputCard}>
                <TextInput
                  placeholder="Nom complet"
                  value={ownerName}
                  onChangeText={setOwnerName}
                  style={styles.input}
                  placeholderTextColor={COLORS.lightOnSurfaceVariant}
                  autoCapitalize="words"
                />
              </View>

              <View style={styles.inputCard}>
                <TextInput
                  placeholder="Téléphone mobile"
                  value={ownerPhone}
                  onChangeText={setOwnerPhone}
                  keyboardType="phone-pad"
                  style={styles.input}
                  placeholderTextColor={COLORS.lightOnSurfaceVariant}
                />
              </View>

              <View style={styles.inputCard}>
                <TextInput
                  placeholder="Mot de passe (8 caractères minimum)"
                  value={password}
                  onChangeText={setPassword}
                  secureTextEntry
                  autoCapitalize="none"
                  style={styles.input}
                  placeholderTextColor={COLORS.lightOnSurfaceVariant}
                />
              </View>
            </View>
          )}

          {/* ÉTAPE 2 : ACTIVITÉ */}
          {step === 2 && (
            <View>
              <Text style={styles.stepTitle}>
                Votre activité
              </Text>

              <Text style={styles.stepSubtitle}>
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
          )}

          {/* ÉTAPE 3 : RÉGIME FISCAL ET MODE HORS LIGNE */}
          {step === 3 && (
            <View>
              <Text style={styles.stepTitle}>
                Régime fiscal et hors-ligne
              </Text>

              <Text style={styles.stepSubtitle}>
                Ces informations pourront être modifiées depuis votre profil.
              </Text>

              <View style={styles.inputCard}>
                <TextInput
                  placeholder="NIU (facultatif)"
                  value={niu}
                  onChangeText={setNiu}
                  style={styles.input}
                  placeholderTextColor={COLORS.lightOnSurfaceVariant}
                  autoCapitalize="characters"
                />
              </View>

              <Text style={styles.sectionLabel}>
                Choisissez votre régime fiscal
              </Text>

              <View style={styles.regimeOptions}>
                <TouchableOpacity
                  onPress={() => setRegime('impot libératoire')}
                  style={[
                    styles.regimeButton,
                    regime === 'impot libératoire' &&
                      styles.regimeButtonActive,
                  ]}
                >
                  <Text
                    style={[
                      styles.regimeText,
                      regime === 'impot libératoire' &&
                        styles.regimeTextActive,
                    ]}
                  >
                    Impôt libératoire
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity
                  onPress={() => setRegime('regime simplifié')}
                  style={[
                    styles.regimeButton,
                    regime === 'regime simplifié' &&
                      styles.regimeButtonActive,
                  ]}
                >
                  <Text
                    style={[
                      styles.regimeText,
                      regime === 'regime simplifié' &&
                        styles.regimeTextActive,
                    ]}
                  >
                    Régime simplifié
                  </Text>
                </TouchableOpacity>
              </View>

              {/* Activation du mode hors ligne */}
              <TouchableOpacity
                style={styles.offlineToggle}
                onPress={() => setOfflineEnabled((previous) => !previous)}
                activeOpacity={0.8}
              >
                <View style={styles.offlineTextContainer}>
                  <Text style={styles.offlineLabel}>
                    Saisie sans réseau
                  </Text>

                  <Text style={styles.offlineDescription}>
                    {offlineEnabled ? 'Activée' : 'Désactivée'}
                  </Text>
                </View>

                <View
                  style={[
                    styles.switchContainer,
                    offlineEnabled
                      ? styles.switchOn
                      : styles.switchOff,
                  ]}
                >
                  <View
                    style={[
                      styles.switchThumb,
                      offlineEnabled
                        ? styles.switchThumbOn
                        : styles.switchThumbOff,
                    ]}
                  />
                </View>
              </TouchableOpacity>
            </View>
          )}
        </View>

        {/* Boutons de navigation */}
        <View style={styles.navigationButtons}>
          {step > 1 && (
            <TouchableOpacity
              style={styles.backButton}
              onPress={prevStep}
              disabled={loading}
            >
              <Text style={styles.backButtonText}>
                Retour
              </Text>
            </TouchableOpacity>
          )}

          <TouchableOpacity
            style={[
              styles.nextButton,
              step > 1 && styles.nextButtonWithBack,
              loading && styles.buttonDisabled,
            ]}
            onPress={step === 3 ? handleRegister : nextStep}
            disabled={loading}
            activeOpacity={0.8}
          >
            {loading ? (
              <ActivityIndicator color={COLORS.lightOnPrimary} />
            ) : (
              <Text style={styles.nextButtonText}>
                {step === 3 ? 'Créer ma boutique' : 'Continuer'}
              </Text>
            )}
          </TouchableOpacity>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
};

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: COLORS.lightBackground,
  },

  container: {
    flexGrow: 1,
    padding: 20,
    paddingBottom: 40,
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
    width: 60,
    height: 60,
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
    fontSize: 14,
    color: COLORS.lightOnSurfaceVariant,
    marginTop: 8,
    textAlign: 'center',
  },

  stepIndicator: {
    flexDirection: 'row',
    justifyContent: 'center',
    marginBottom: 12,
    marginTop: 8,
  },

  stepDot: {
    width: 12,
    height: 12,
    borderRadius: 6,
    marginHorizontal: 4,
  },

  stepDotFilled: {
    backgroundColor: COLORS.brandRose,
  },

  stepDotEmpty: {
    backgroundColor: 'transparent',
    borderWidth: 1,
    borderColor: COLORS.lightOutline,
  },

  stepNumber: {
    fontFamily: 'Inter_500Medium',
    fontSize: 12,
    color: COLORS.lightOnSurfaceVariant,
    textAlign: 'center',
    marginBottom: 24,
  },

  stepContent: {
    marginBottom: 20,
  },

  stepTitle: {
    fontFamily: 'Inter_600SemiBold',
    fontSize: 18,
    color: COLORS.lightOnSurface,
    marginBottom: 6,
    textAlign: 'center',
  },

  stepSubtitle: {
    fontFamily: 'Inter_400Regular',
    fontSize: 12,
    color: COLORS.lightOnSurfaceVariant,
    textAlign: 'center',
    marginBottom: 20,
    lineHeight: 19,
  },

  inputCard: {
    backgroundColor: 'rgba(255,255,255,0.9)',
    borderRadius: 12,
    paddingHorizontal: 16,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: '#E8D0D0',
  },

  input: {
    fontFamily: 'Inter_400Regular',
    fontSize: 15,
    height: 54,
    color: COLORS.lightOnSurface,
  },

  sectionLabel: {
    fontFamily: 'Inter_600SemiBold',
    fontSize: 14,
    color: COLORS.lightOnSurface,
    marginTop: 8,
    marginBottom: 10,
  },

  regimeOptions: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 4,
  },

  regimeButton: {
    flex: 1,
    backgroundColor: COLORS.lightSurfaceBright,
    borderRadius: 12,
    padding: 12,
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 55,
    borderWidth: 1,
    borderColor: '#E8D0D0',
  },

  regimeButtonActive: {
    backgroundColor: COLORS.brandRose,
    borderColor: COLORS.brandRose,
  },

  regimeText: {
    fontFamily: 'Inter_500Medium',
    fontSize: 12,
    color: COLORS.lightOnSurface,
    textAlign: 'center',
  },

  regimeTextActive: {
    color: COLORS.lightOnPrimary,
  },

  offlineToggle: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 24,
    padding: 14,
    backgroundColor: COLORS.lightSurface,
    borderRadius: 12,
  },

  offlineTextContainer: {
    flex: 1,
  },

  offlineLabel: {
    fontFamily: 'Inter_600SemiBold',
    fontSize: 14,
    color: COLORS.lightOnSurface,
  },

  offlineDescription: {
    fontFamily: 'Inter_400Regular',
    fontSize: 12,
    color: COLORS.lightOnSurfaceVariant,
    marginTop: 4,
  },

  switchContainer: {
    width: 46,
    height: 26,
    borderRadius: 13,
    justifyContent: 'center',
    paddingHorizontal: 3,
  },

  switchOn: {
    backgroundColor: COLORS.brandRose,
  },

  switchOff: {
    backgroundColor: '#AAAAAA',
  },

  switchThumb: {
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: COLORS.lightOnPrimary,
  },

  switchThumbOn: {
    alignSelf: 'flex-end',
  },

  switchThumbOff: {
    alignSelf: 'flex-start',
  },

  navigationButtons: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 10,
  },

  backButton: {
    flex: 1,
    borderWidth: 1,
    borderColor: COLORS.brandRose,
    borderRadius: 28,
    padding: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },

  backButtonText: {
    fontFamily: 'Inter_600SemiBold',
    fontSize: 15,
    color: COLORS.brandRose,
  },

  nextButton: {
    flex: 1,
    backgroundColor: COLORS.brandRose,
    borderRadius: 28,
    padding: 16,
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 54,
  },

  nextButtonWithBack: {
    flex: 1,
  },

  nextButtonText: {
    fontFamily: 'Inter_600SemiBold',
    fontSize: 15,
    color: COLORS.lightOnPrimary,
  },

  buttonDisabled: {
    opacity: 0.6,
  },
});

export default RegisterScreen;
