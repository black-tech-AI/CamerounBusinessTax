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
  MaterialCommunityIcons,
} from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { useDispatch, useSelector } from 'react-redux';
import { login } from '../../redux/authSlice';
import { Alert } from 'react-native';

// Import the app's color constants from the design system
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
  lightError: '#BA1A1A',
  lightOnError: '#FFFFFF',
};

export const LoginScreen: React.FC = () => {
  const navigation = useNavigation();
  const [phone, setPhone] = useState('677 42 18 90');
  const [password, setPassword] = useState('Mokolo2026!');
  const [showPassword, setShowPassword] = useState(false);
  const phoneRef = useRef<TextInput>(null);

  const dispatch = useDispatch();
  const [loading, setLoading] = useState(false);

  const handleLogin = async () => {
    if (!phone.trim() || !password.trim()) {
      Alert.alert('Erreur', 'Veuillez entrer votre téléphone et mot de passe');
      return;
    }

    setLoading(true);
    try {
      const response = await fetch('http://10.0.2.2:3000/v1/auth/login', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ phone, password }),
      });

      const data = await response.json();

      if (response.ok) {
        // Store the Supabase token received from the backend
        // This token should be used for all subsequent API calls
        if (data.accessToken) {
          // Dispatch the login action with the token
          dispatch(login(data.accessToken, data.refreshToken, data.expiresIn));
          navigation.replace('AppTabs');
        } else {
          Alert.alert('Erreur', data.message || 'Connexion réussie');
        }
      } else {
        // Handle specific error codes
        const errorCode = data.error?.code;
        let errorMessage = data.error?.message || 'Connexion échouée';

        switch (errorCode) {
          case 'ACCOUNT_LOCKED':
            errorMessage = `Compte verrouillé. Réessayez dans ${data.retryAfterSeconds}s`;
            break;
          case 'INVALID_CREDENTIALS':
            errorMessage = 'Mot de passe incorrect, réessayez';
            break;
          case 'INVALID_PHONE':
            errorMessage = 'Numéro de téléphone invalide';
            break;
          default:
            errorMessage = data.error?.message || 'Erreur de connexion';
        }
        Alert.alert('Erreur de connexion', errorMessage);
      }
    } catch (error) {
      console.error('Login error:', error);
      Alert.alert('Erreur', 'Impossible de joindre le serveur');
    } finally {
      setLoading(false);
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
          <Text style={styles.subtitle}>Mode hors réseau prêt</Text>
        </View>

        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Connexion</Text>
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
              keyboardType="phone"
              autoCapitalize="none"
              style={styles.input}
              placeholderTextColor={COLORS.lightOnSurfaceVariant}
            />
          </View>

          <View style={styles.inputCard}>
            <TextInput
              secureTextEntry={!showPassword}
              onChangeText={setPassword}
              value={password}
              placeholder="Mot de passe"
              style={styles.input}
              placeholderTextColor={COLORS.lightOnSurfaceVariant}
              rightIcon={
                showPassword ? (
                  <TouchableOpacity onPress={setPasswordModeFalse} style={styles.iconButton}>
                    <MaterialCommunityIcons name="eye-off" size={20} color={COLORS.lightOnSurfaceVariant} />
                  </TouchableOpacity>
                ) : (
                  <TouchableOpacity onPress={setPasswordModeTrue} style={styles.iconButton}>
                    <MaterialCommunityIcons name="eye" size={20} color={COLORS.lightOnSurfaceVariant} />
                  </TouchableOpacity>
                )
              }
            />
          </View>
        </View>

        <View style={styles.forgotPassword}>
          <Text style={styles.forgotText} onPress={() => navigation('ForgotPassword)}>
            Mot de passe oublié ?
          </Text>
        </View>

        <TouchableOpacity style={styles.loginButton} onPress={handleLogin} disabled={loading}>
          {loading ? (
            <Text style={styles.buttonLoading}>Connexion...</Text>
          ) : (
            <Text style={styles.buttonText}>Se connecter</Text>
          )}
          <MaterialCommunityIcons name="login" size={20} className={styles.icon} />
        </TouchableOpacity>

        <View style={styles.divider}>
          <Text style={styles.dividerText}>OU</Text>
        </View>

        <TouchableOpacity style={styles.signupButton} onPress={() => navigation('RegisterScreen')}>
          <Text style={styles.signupText}>Créer un compte</Text>
          <MaterialCommunityIcons name="account-plus" size={20} color={COLORS.brandRose} />
        </TouchableOpacity>
      </ScrollView>
    </KeyboardAvoidingView>
  );
};

const setPasswordModeTrue = () => setShowPassword(true);
const setPasswordModeFalse = () => setShowPassword(false);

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
  },
  inputGroup: {
    marginBottom: 24,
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
  iconButton: {
    position: 'absolute',
    right: 12,
    top: 50,
    padding: 4,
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
  },
  buttonLoading: {
    color: COLORS.lightOnPrimary,
  },
  buttonText: {
    fontFamily: 'Inter_600SemiBold',
    fontSize: 16,
    color: COLORS.lightOnPrimary,
  },
  divider: {
    flexDirection: 'row',
    alignItems: 'center',
    marginVertical: 16,
  },
  dividerText: {
    fontFamily: 'Inter_500Medium',
    fontSize: 12,
    color: COLORS.lightOnSurfaceVariant,
    padding: 0 8,
  },
  signupButton: {
    width: '100%',
    backgroundColor: 'rgba(255,255,255,0.5)',
    borderRadius: 12,
    padding: 16,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 24,
  },
  signupText: {
    fontFamily: 'Inter_500Medium',
    fontSize: 14,
    color: COLORS.lightOnSurface,
  },
});