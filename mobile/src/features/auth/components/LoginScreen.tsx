
import { useRouter } from 'expo-router';
import React, { useState, useRef } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  Image,
  StyleSheet,
  ScrollView,
  KeyboardAvoidingView,
  Alert,
  Platform,
} from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useDispatch } from 'react-redux';
import { login } from '../../../store/authSlice';

const COLORS = {
  brandRose: '#E8325F',
  lightPrimary: '#B90041',
  lightOnPrimary: '#FFFFFF',
  lightSurfaceBright: '#FFFFFF',
  lightOutline: '#8F6F72',
  lightOnSurface: '#271719',
  lightOnSurfaceVariant: '#5B4042',
  lightBackground: '#FFF5F7',
  lightOnBackground: '#271719',
  lightSurface: '#FFF8F7',
  lightSurfaceDim: '#F0D3D5',
  lightError: '#BA1A1A',
  lightOnError: '#FFFFFF',
};

export const LoginScreen: React.FC = () => {
  const router = useRouter();
  const dispatch = useDispatch();

  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);

  const phoneRef = useRef<React.ComponentRef<typeof TextInput>>(null);

  const handleLogin = async () => {
    if (!phone.trim() || !password.trim()) {
      Alert.alert(
        'Erreur',
        'Veuillez entrer votre téléphone et votre mot de passe.'
      );
      return;
    }

    setLoading(true);

    try {
      const response = await fetch(
        'http://10.0.2.2:3000/v1/auth/login',
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            phone: phone.trim(),
            password,
          }),
        }
      );

      const data = await response.json();

      if (response.ok) {
        if (data.accessToken) {
          dispatch(
            login({
              accessToken: data.accessToken,
              refreshToken: data.refreshToken,
              expiresIn: data.expiresIn,
            })
          );

          router.replace('/(tabs)');
        } else {
          Alert.alert(
            'Erreur',
            data.message || 'Le serveur n’a pas retourné de jeton de connexion.'
          );
        }
      } else {
        const errorCode = data.error?.code;
        let errorMessage =
          data.error?.message || 'Échec de la connexion.';

        switch (errorCode) {
          case 'ACCOUNT_LOCKED':
            errorMessage = `Compte verrouillé. Réessayez dans ${
              data.retryAfterSeconds ?? 0
            } secondes.`;
            break;

          case 'INVALID_CREDENTIALS':
            errorMessage = 'Mot de passe incorrect. Veuillez réessayer.';
            break;

          case 'INVALID_PHONE':
            errorMessage = 'Numéro de téléphone invalide.';
            break;

          default:
            errorMessage =
              data.error?.message || 'Une erreur de connexion est survenue.';
        }

        Alert.alert('Erreur de connexion', errorMessage);
      }
    } catch (error) {
      console.error('Login error:', error);

      Alert.alert(
        'Erreur',
        'Impossible de joindre le serveur. Vérifiez votre connexion.'
      );
    } finally {
      setLoading(false);
    }
  };

  const handleForgotPassword = () => {
    router.push('/(auth)/forgot-password');
  };

  const handleRegister = () => {
    router.push('/(auth)/register');
  };

  return (
    <KeyboardAvoidingView
      style={styles.keyboardContainer}
      keyboardVerticalOffset={Platform.OS === 'ios' ? 60 : 0}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ScrollView
        contentContainerStyle={styles.scrollContainer}
        showsHorizontalScrollIndicator={false}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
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

        <View style={styles.section}>
          <Text style={styles.sectionTitle}>
            Connexion
          </Text>

          <Text style={styles.subText}>
            Saisissez vos ventes et préparez votre DSF, même sans réseau.
          </Text>
        </View>

        <View style={styles.inputGroup}>
          <View style={styles.inputCard}>
            <TextInput
              ref={phoneRef}
              placeholder="+237 6XX XX XX XX"
              value={phone}
              onChangeText={setPhone}
              keyboardType="phone-pad"
              autoCapitalize="none"
              autoCorrect={false}
              style={styles.input}
              placeholderTextColor={COLORS.lightOnSurfaceVariant}
              returnKeyType="next"
              onSubmitEditing={() => {
                setShowPassword(false);
              }}
            />
          </View>

          <View style={styles.passwordCard}>
            <TextInput
              secureTextEntry={!showPassword}
              onChangeText={setPassword}
              value={password}
              placeholder="Mot de passe"
              style={styles.passwordInput}
              placeholderTextColor={COLORS.lightOnSurfaceVariant}
              autoCapitalize="none"
              autoCorrect={false}
              returnKeyType="done"
              onSubmitEditing={handleLogin}
            />

            <TouchableOpacity
              onPress={() => setShowPassword(!showPassword)}
              style={styles.iconButton}
              accessibilityLabel={
                showPassword
                  ? 'Masquer le mot de passe'
                  : 'Afficher le mot de passe'
              }
            >
              <MaterialCommunityIcons
                name={showPassword ? 'eye-off' : 'eye'}
                size={22}
                color={COLORS.lightOnSurfaceVariant}
              />
            </TouchableOpacity>
          </View>
        </View>

        <View style={styles.forgotPassword}>
          <TouchableOpacity onPress={handleForgotPassword}>
            <Text style={styles.forgotText}>
              Mot de passe oublié ?
            </Text>
          </TouchableOpacity>
        </View>

        <TouchableOpacity
          style={[
            styles.loginButton,
            loading && styles.disabledButton,
          ]}
          onPress={handleLogin}
          disabled={loading}
          activeOpacity={0.8}
        >
          <Text style={styles.buttonText}>
            {loading ? 'Connexion...' : 'Se connecter'}
          </Text>

          {!loading && (
            <MaterialCommunityIcons
              name="login"
              size={20}
              color={COLORS.lightOnPrimary}
              style={styles.loginIcon}
            />
          )}
        </TouchableOpacity>

        <View style={styles.divider}>
          <View style={styles.dividerLine} />
          <Text style={styles.dividerText}>OU</Text>
          <View style={styles.dividerLine} />
        </View>

        <TouchableOpacity
          style={styles.signupButton}
          onPress={handleRegister}
          activeOpacity={0.8}
        >
          <Text style={styles.signupText}>
            Créer un compte
          </Text>

          <MaterialCommunityIcons
            name="account-plus"
            size={20}
            color={COLORS.brandRose}
          />
        </TouchableOpacity>
      </ScrollView>
    </KeyboardAvoidingView>
  );
};

const styles = StyleSheet.create({
  keyboardContainer: {
    flex: 1,
    backgroundColor: COLORS.lightBackground,
  },

  scrollContainer: {
    flexGrow: 1,
    padding: 20,
  },

  headerContainer: {
    paddingTop: 40,
    alignItems: 'center',
    marginBottom: 30,
  },

  logoWrapper: {
    alignItems: 'center',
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

  section: {
    marginBottom: 24,
  },

  sectionTitle: {
    fontFamily: 'Inter_600SemiBold',
    fontSize: 18,
    color: COLORS.lightOnSurface,
    marginBottom: 4,
    textAlign: 'center',
  },

  subText: {
    fontFamily: 'Inter_400Regular',
    fontSize: 12,
    color: COLORS.lightOnSurfaceVariant,
    textAlign: 'center',
    marginBottom: 20,
    lineHeight: 19,
  },

  inputGroup: {
    marginBottom: 12,
  },

  inputCard: {
    backgroundColor: COLORS.lightSurfaceBright,
    borderRadius: 12,
    paddingHorizontal: 16,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: '#E8D0D0',
    justifyContent: 'center',
  },

  input: {
    fontFamily: 'Red Hat Mono',
    fontSize: 16,
    height: 54,
    color: COLORS.lightOnSurface,
  },

  passwordCard: {
    backgroundColor: COLORS.lightSurfaceBright,
    borderRadius: 12,
    paddingHorizontal: 16,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: '#E8D0D0',
    flexDirection: 'row',
    alignItems: 'center',
  },

  passwordInput: {
    flex: 1,
    fontFamily: 'Red Hat Mono',
    fontSize: 16,
    height: 54,
    color: COLORS.lightOnSurface,
  },

  iconButton: {
    padding: 8,
    justifyContent: 'center',
    alignItems: 'center',
  },

  forgotPassword: {
    marginBottom: 24,
    alignItems: 'center',
  },

  forgotText: {
    fontFamily: 'Inter_400Regular',
    fontSize: 14,
    color: COLORS.lightPrimary,
    textDecorationLine: 'underline',
  },

  loginButton: {
    backgroundColor: COLORS.brandRose,
    borderRadius: 28,
    padding: 16,
    marginBottom: 16,
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
  },

  disabledButton: {
    opacity: 0.6,
  },

  buttonText: {
    fontFamily: 'Inter_600SemiBold',
    fontSize: 16,
    color: COLORS.lightOnPrimary,
  },

  loginIcon: {
    marginLeft: 10,
  },

  divider: {
    flexDirection: 'row',
    alignItems: 'center',
    marginVertical: 16,
  },

  dividerLine: {
    flex: 1,
    height: 1,
    backgroundColor: COLORS.lightSurfaceDim,
  },

  dividerText: {
    fontFamily: 'Inter_500Medium',
    fontSize: 12,
    color: COLORS.lightOnSurfaceVariant,
    paddingVertical: 0,
    paddingHorizontal: 8,
  },

  signupButton: {
    width: '100%',
    backgroundColor: 'rgba(255,255,255,0.5)',
    borderRadius: 12,
    padding: 16,
    justifyContent: 'center',
    alignItems: 'center',
    flexDirection: 'row',
    marginBottom: 24,
  },

  signupText: {
    fontFamily: 'Inter_500Medium',
    fontSize: 14,
    color: COLORS.lightOnSurface,
    marginRight: 8,
  },
});

export default LoginScreen;
