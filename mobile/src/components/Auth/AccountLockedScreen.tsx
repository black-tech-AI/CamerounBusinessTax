import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
  Image } from 'react-native';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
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
  statusDanger: '#BA1A1A',
  lightOnError: '#FFFFFF' };

export const AccountLockedScreen: React.FC = ({
  onResetPassword }: {
  onResetPassword?: () => void;
}) => {
  const navigation = useNavigation();
  const [seconds, setSeconds] = useState(900); // 15 minutes = 900 seconds
  const [showResend, setShowResend] = useState(false);

  // Countdown timer
  useEffect(() => {
    if (seconds <= 0) {
      // Timer finished - could auto-enable login
      return;
    }
    const timer = setTimeout(() => {
      setSeconds((prev) => prev - 1);
    }, 1000);
    return () => clearTimeout(timer);
  }, [seconds]);

  const minutes = Math.floor(seconds / 60);
  const secs = seconds % 60;

  const goToReset = () => {
    navigation.navigate('ForgotPassword');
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
      </View>

      <View style={styles.header}>
        <MaterialCommunityIcons
          name="lock-open"
          size={40}
          color={COLORS.brandRose}
        />
      </View>

      <View style={styles.timerContainer}>
        <View style={styles.timerCircle}>
          <Text style={styles.timerMinutes}>{minutes}:</Text>
          <Text style={styles.timerSeconds}>
            {secs < 10 ? '0' + secs : secs}
          </Text>
        </View>
        <Text style={styles.timerLabel}>minutes restantes</Text>
      </View>

      <View style={styles.content}>
        <Text style={styles.title}>Compte temporairement verrouillÃ©</Text>
        <Text style={styles.subtitle}>
          Pour protÃ©ger la comptabilitÃ© d'Ã‰picerie Mokolo, attendez la fin du
          dÃ©lai ou rÃ©initialisez votre mot de passe par SMS.
        </Text>
      </View>

      {seconds > 60 && (
        <TouchableOpacity style={styles.resendBtn} onPress={goToReset}>
          <MaterialCommunityIcons name="sms" size={20} color={COLORS.brandRose} />
          <Text style={styles.resendText}>RÃ©initialiser par SMS</Text>
        </TouchableOpacity>
      )}

      {seconds <= 60 && (
        <TouchableOpacity style={styles.lockedBtn} disabled>
          <MaterialCommunityIcons name="lock" size={20} color={COLORS.statusDanger} />
          <Text style={styles.lockedText}>Connexion bloquÃ©e</Text>
        </TouchableOpacity>
      )}

      <View style={styles.footer}>
        <Text style={styles.supportText}>
          Support Cameroun Business Tax Â· +237 677 00 00 00
        </Text>
      </View>
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#FFF5F7',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20 },
  headerContainer: {
    alignItems: 'center',
    marginBottom: 30 },
  logoWrapper: {
    alignItems: 'center',
    marginBottom: 8 },
  logo: {
    width: 40,
    height: 40,
    marginBottom: 8 },
  appName: {
    fontFamily: 'Inter_700Bold',
    fontSize: 24,
    color: COLORS.brandRose,
    textAlign: 'center' },
  header: {
    width: '100%',
    marginBottom: 30 },
  timerContainer: {
    width: 120,
    height: 120,
    backgroundColor: 'rgba(232, 50, 95, 0.1)',
    borderRadius: 60,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 30 },
  timerCircle: {
    width: 80,
    height: 80,
    backgroundColor: '#FFF',
    borderRadius: 40,
    justifyContent: 'center',
    alignItems: 'center' },
  timerMinutes: {
    fontFamily: 'Inter_700Bold',
    fontSize: 36,
    color: COLORS.brandRose },
  timerSeconds: {
    fontFamily: 'Inter_700Bold',
    fontSize: 36,
    color: COLORS.lightPrimary,
    marginLeft: 4 },
  timerLabel: {
    fontFamily: 'Inter_400Regular',
    fontSize: 12,
    color: COLORS.lightOnSurfaceVariant,
    marginTop: 4 },
  content: {
    maxWidth: 300,
    textAlign: 'center' },
  title: {
    fontFamily: 'Inter_600SemiBold',
    fontSize: 20,
    color: COLORS.lightOnSurface,
    marginBottom: 8 },
  subtitle: {
    fontFamily: 'Inter_400Regular',
    fontSize: 14,
    color: COLORS.lightOnSurfaceVariant,
    marginBottom: 24,
    lineHeight: 20 },
  resendBtn: {
    width: '100%',
    backgroundColor: 'rgba(255,255,255,0.5)',
    borderRadius: 12,
    padding: 12,
    alignItems: 'center',
    marginBottom: 20 },
  resendText: {
    fontFamily: 'Inter_500Medium',
    fontSize: 14,
    color: COLORS.brandRose },
  lockedBtn: {
    width: '100%',
    backgroundColor: '#E0E0E0',
    borderRadius: 12,
    padding: 12,
    alignItems: 'center',
    marginBottom: 20 },
  lockedText: {
    fontFamily: 'Inter_500Medium',
    fontSize: 14,
    color: '#666' },
  footer: {
    width: '100%',
    marginTop: 40,
    padding: 12,
    backgroundColor: '#FFFFFF',
    borderTopWidth: 1,
    borderColor: '#E0E0E0' },
  supportText: {
    fontFamily: 'Inter_400Regular',
    fontSize: 12,
    color: COLORS.lightOnSurfaceVariant,
    textAlign: 'center' } });
