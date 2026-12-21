
import React, { useState } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
  Image,
  Alert,
} from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';

const COLORS = {
  brandRose: '#E8325F',
  lightPrimary: '#B90041',
  lightOnPrimary: '#FFFFFF',
  lightSurfaceBright: '#FFFFFF',
  lightOnSurface: '#271719',
  lightOnSurfaceVariant: '#5B4042',
  lightBackground: '#FFF5F7',
  lightOutline: '#8F6F72',
};

type FiscalRegime = 'impot liberatoire' | 'regime simplifie';

const STEPS = [
  {
    title: 'Identité et téléphone',
    subtitle: 'Créez votre espace en moins de 2 minutes',
  },
  {
    title: 'Votre activité',
    subtitle:
      'Ces informations figureront sur votre document préparatoire DSF',
  },
  {
    title: 'Régime fiscal et hors-ligne',
    subtitle: 'Modifiable à tout moment depuis votre profil',
  },
];

export const MobileRegisterScreen: React.FC = () => {
  const [step, setStep] = useState(1);

  // Informations du propriétaire
  const [ownerName, setOwnerName] = useState('');
  const [ownerPhone, setOwnerPhone] = useState('');

  // Informations de la boutique
  const [shopName, setShopName] = useState('Épicerie Mokolo');
  const [shopCity, setShopCity] = useState(
    'Yaoundé · Marché Mokolo'
  );

  // Informations fiscales
  const [niu, setNiu] = useState('');
  const [regime, setRegime] =
    useState<FiscalRegime>('impot liberatoire');

  // Mode hors ligne
  const [offlineEnabled, setOfflineEnabled] = useState(true);

  const nextStep = () => {
    if (step === 1) {
      if (!ownerName.trim()) {
        Alert.alert(
          'Champ obligatoire',
          'Veuillez saisir votre nom complet.'
        );
        return;
      }

      const digits = ownerPhone.replace(/\D/g, '');
      const localNumber = digits.startsWith('237')
        ? digits.slice(3)
        : digits;

      if (!/^[26]\d{8}$/.test(localNumber)) {
        Alert.alert(
          'Numéro invalide',
          'Veuillez saisir un numéro de téléphone camerounais valide.'
        );
        return;
      }
    }

    if (step === 2) {
      if (!shopName.trim() || !shopCity.trim()) {
        Alert.alert(
          'Champs obligatoires',
          'Veuillez renseigner le nom de votre boutique et sa localisation.'
        );
        return;
      }
    }

    if (step < 3) {
      setStep((currentStep) => currentStep + 1);
      return;
    }

    // TODO : envoyer les informations au backend
    // pour créer réellement le compte et la boutique.
    Alert.alert(
      'Inscription prête',
      'Les informations sont renseignées. La création effective du compte nécessite la connexion au backend.'
    );
  };

  const previousStep = () => {
    if (step > 1) {
      setStep((currentStep) => currentStep - 1);
    }
  };

  return (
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

      {/* Indicateur de progression */}
      <View style={styles.stepIndicator}>
        {STEPS.map((_, index) => (
          <View
            key={index}
            style={[
              styles.stepDot,
              step >= index + 1
                ? styles.stepDotFilled
                : styles.stepDotEmpty,
            ]}
          />
        ))}
      </View>

      {/* Titre de l'étape */}
      <View style={styles.stepHeading}>
        <Text style={styles.stepHeadingTitle}>
          {STEPS[step - 1].title}
        </Text>

        <Text style={styles.stepHeadingSubtitle}>
          {STEPS[step - 1].subtitle}
        </Text>
      </View>

      {/* ÉTAPE 1 : IDENTITÉ */}
      {step === 1 && (
        <View style={styles.stepContent}>
          <Text style={styles.sectionTitle}>
            Votre compte entrepreneur
          </Text>

          <Text style={styles.sectionSubtitle}>
            Créez votre espace en moins de 2 minutes pour suivre votre boutique.
          </Text>

          <View style={styles.inputCard}>
            <MaterialCommunityIcons
              name="account-outline"
              size={20}
              color={COLORS.lightOnSurfaceVariant}
            />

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
            <MaterialCommunityIcons
              name="phone-outline"
              size={20}
              color={COLORS.lightOnSurfaceVariant}
            />

            <TextInput
              placeholder="Téléphone mobile (+237)"
              value={ownerPhone}
              onChangeText={setOwnerPhone}
              keyboardType="phone-pad"
              autoCapitalize="none"
              style={styles.input}
              placeholderTextColor={COLORS.lightOnSurfaceVariant}
            />
          </View>
        </View>
      )}

      {/* ÉTAPE 2 : ACTIVITÉ */}
      {step === 2 && (
        <View style={styles.stepContent}>
          <Text style={styles.sectionTitle}>
            Votre activité
          </Text>

          <Text style={styles.sectionSubtitle}>
            Ces informations figureront sur votre document préparatoire DSF.
          </Text>

          <View style={styles.inputCard}>
            <MaterialCommunityIcons
              name="store-outline"
              size={20}
              color={COLORS.lightOnSurfaceVariant}
            />

            <TextInput
              placeholder="Nom de la boutique"
              value={shopName}
              onChangeText={setShopName}
              style={styles.input}
              placeholderTextColor={COLORS.lightOnSurfaceVariant}
            />
          </View>

          <View style={styles.inputCard}>
            <MaterialCommunityIcons
              name="map-marker-outline"
              size={20}
              color={COLORS.lightOnSurfaceVariant}
            />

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

      {/* ÉTAPE 3 : FISCALITÉ ET HORS LIGNE */}
      {step === 3 && (
        <View style={styles.stepContent}>
          <Text style={styles.sectionTitle}>
            Régime fiscal et hors-ligne
          </Text>

          <Text style={styles.sectionSubtitle}>
            Modifiable à tout moment depuis votre profil.
          </Text>

          <View style={styles.inputCard}>
            <MaterialCommunityIcons
              name="file-document-outline"
              size={20}
              color={COLORS.lightOnSurfaceVariant}
            />

            <TextInput
              placeholder="NIU (facultatif)"
              value={niu}
              onChangeText={setNiu}
              style={styles.input}
              placeholderTextColor={COLORS.lightOnSurfaceVariant}
              autoCapitalize="characters"
            />
          </View>

          <Text style={styles.regimeTitle}>
            Sélectionnez votre régime fiscal
          </Text>

          <View style={styles.regimeOptions}>
            <TouchableOpacity
              onPress={() => setRegime('impot liberatoire')}
              style={[
                styles.regimeButton,
                regime === 'impot liberatoire' &&
                  styles.regimeButtonActive,
              ]}
            >
              <MaterialCommunityIcons
                name="check-circle-outline"
                size={20}
                color={
                  regime === 'impot liberatoire'
                    ? COLORS.lightOnPrimary
                    : COLORS.lightPrimary
                }
              />

              <Text
                style={[
                  styles.regimeText,
                  regime === 'impot liberatoire' &&
                    styles.regimeTextActive,
                ]}
              >
                Impôt libératoire
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              onPress={() => setRegime('regime simplifie')}
              style={[
                styles.regimeButton,
                regime === 'regime simplifie' &&
                  styles.regimeButtonActive,
              ]}
            >
              <MaterialCommunityIcons
                name="check-circle-outline"
                size={20}
                color={
                  regime === 'regime simplifie'
                    ? COLORS.lightOnPrimary
                    : COLORS.lightPrimary
                }
              />

              <Text
                style={[
                  styles.regimeText,
                  regime === 'regime simplifie' &&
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
            onPress={() =>
              setOfflineEnabled((enabled) => !enabled)
            }
            activeOpacity={0.7}
          >
            <View style={styles.offlineInfo}>
              <MaterialCommunityIcons
                name="wifi-off"
                size={22}
                color={COLORS.lightPrimary}
              />

              <View style={styles.offlineTextContainer}>
                <Text style={styles.offlineLabel}>
                  Saisie sans réseau
                </Text>

                <Text style={styles.offlineDescription}>
                  {offlineEnabled
                    ? 'Mode hors ligne activé'
                    : 'Mode hors ligne désactivé'}
                </Text>
              </View>
            </View>

            <View
              style={[
                styles.switchContainer,
                offlineEnabled
                  ? styles.switchContainerOn
                  : styles.switchContainerOff,
              ]}
            >
              <View
                style={[
                  styles.switch,
                  offlineEnabled
                    ? styles.switchOn
                    : styles.switchOff,
                ]}
              />
            </View>
          </TouchableOpacity>
        </View>
      )}

      {/* Progression */}
      <View style={styles.progressText}>
        <Text style={styles.progressLabel}>
          Étape {step} sur 3
        </Text>
      </View>

      {/* Navigation */}
      <View style={styles.navigationButtons}>
        {step > 1 && (
          <TouchableOpacity
            style={styles.backBtn}
            onPress={previousStep}
          >
            <MaterialCommunityIcons
              name="arrow-left"
              size={20}
              color={COLORS.lightPrimary}
            />

            <Text style={styles.backBtnText}>
              Retour
            </Text>
          </TouchableOpacity>
        )}

        <TouchableOpacity
          style={styles.nextBtn}
          onPress={nextStep}
        >
          <Text style={styles.nextBtnText}>
            {step === 3
              ? 'Créer ma boutique'
              : 'Continuer'}
          </Text>

          <MaterialCommunityIcons
            name={step === 3 ? 'check' : 'arrow-right'}
            size={20}
            color={COLORS.lightOnPrimary}
          />
        </TouchableOpacity>
      </View>
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  container: {
    flexGrow: 1,
    backgroundColor: COLORS.lightBackground,
    paddingBottom: 30,
  },

  headerContainer: {
    paddingTop: 40,
    alignItems: 'center',
    marginBottom: 20,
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
    width: 32,
    height: 5,
    borderRadius: 3,
    marginHorizontal: 5,
  },

  stepDotFilled: {
    backgroundColor: COLORS.brandRose,
  },

  stepDotEmpty: {
    backgroundColor: 'rgba(185, 0, 65, 0.15)',
  },

  stepHeading: {
    paddingHorizontal: 20,
    marginBottom: 20,
  },

  stepHeadingTitle: {
    fontFamily: 'Inter_600SemiBold',
    fontSize: 18,
    color: COLORS.lightOnSurface,
    marginBottom: 5,
  },

  stepHeadingSubtitle: {
    fontFamily: 'Inter_400Regular',
    fontSize: 13,
    color: COLORS.lightOnSurfaceVariant,
  },

  stepContent: {
    paddingVertical: 0,
    paddingHorizontal: 20,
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
    paddingHorizontal: 16,
    paddingVertical: 8,
    marginBottom: 16,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },

  input: {
    flex: 1,
    fontFamily: 'Red Hat Mono',
    fontSize: 14,
    height: 50,
    color: COLORS.lightOnSurface,
  },

  regimeTitle: {
    fontFamily: 'Inter_600SemiBold',
    fontSize: 14,
    color: COLORS.lightOnSurface,
    marginTop: 8,
    marginBottom: 12,
  },

  regimeOptions: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 4,
  },

  regimeButton: {
    flex: 1,
    backgroundColor: COLORS.lightSurfaceBright,
    borderWidth: 1,
    borderColor: COLORS.lightOutline,
    borderRadius: 12,
    padding: 12,
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 65,
    gap: 6,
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
    backgroundColor: 'rgba(185, 0, 65, 0.08)',
    borderRadius: 12,
  },

  offlineInfo: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
    gap: 10,
  },

  offlineTextContainer: {
    flex: 1,
  },

  offlineLabel: {
    fontFamily: 'Inter_600SemiBold',
    fontSize: 13,
    color: COLORS.lightOnSurface,
  },

  offlineDescription: {
    fontFamily: 'Inter_400Regular',
    fontSize: 11,
    color: COLORS.lightOnSurfaceVariant,
    marginTop: 3,
  },

  switchContainer: {
    width: 42,
    height: 24,
    borderRadius: 12,
    justifyContent: 'center',
    paddingHorizontal: 3,
  },

  switchContainerOn: {
    backgroundColor: COLORS.brandRose,
  },

  switchContainerOff: {
    backgroundColor: '#BDBDBD',
  },

  switch: {
    width: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: COLORS.lightOnPrimary,
  },

  switchOn: {
    alignSelf: 'flex-end',
  },

  switchOff: {
    alignSelf: 'flex-start',
  },

  progressText: {
    marginTop: 25,
    marginBottom: 12,
    alignItems: 'center',
  },

  progressLabel: {
    fontFamily: 'Inter_500Medium',
    fontSize: 14,
    color: COLORS.lightPrimary,
  },

  navigationButtons: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    paddingHorizontal: 20,
    marginTop: 10,
  },

  backBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: COLORS.lightPrimary,
    borderRadius: 28,
    padding: 16,
    gap: 6,
  },

  backBtnText: {
    fontFamily: 'Inter_600SemiBold',
    fontSize: 14,
    color: COLORS.lightPrimary,
  },

  nextBtn: {
    flex: 1,
    backgroundColor: COLORS.brandRose,
    borderRadius: 28,
    padding: 16,
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
    gap: 8,
  },

  nextBtnText: {
    fontFamily: 'Inter_600SemiBold',
    fontSize: 16,
    color: COLORS.lightOnPrimary,
  },
});

export default MobileRegisterScreen;
