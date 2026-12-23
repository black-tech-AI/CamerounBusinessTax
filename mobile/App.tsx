import { useCallback, useEffect, useState } from 'react';
import { Linking, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';

const API_URL = 'https://camerounbusinesstax.onrender.com';
const FEEDBACK_EMAIL = 'nganyasharon@gmail.com'; // À REMPLACER avant le build

const PLANNED = [
  ['Ventes, achats et dépenses', 'Saisie avec photo du justificatif, même sans réseau.'],
  ['Tableau de bord', 'Chiffre d’affaires, dépenses et résultat estimatif.'],
  ['Contrôles de cohérence', 'Les oublis sont signalés avant la déclaration.'],
  ['DSF préparatoire', 'Export en PDF ou Excel.'],
];

const SERVER = {
  checking: 'Connexion au serveur… cela peut prendre une minute.',
  ok: 'Le serveur répond. Tout va bien.',
  error: 'Serveur injoignable. Vérifiez votre connexion puis réessayez.',
};

export default function App() {
  return (
    <SafeAreaProvider>
      <HomeScreen />
    </SafeAreaProvider>
  );
}

function HomeScreen() {
  const insets = useSafeAreaInsets();
  const [status, setStatus] = useState('checking');
  const [mailError, setMailError] = useState(false);

  const checkServer = useCallback(async () => {
    setStatus('checking');
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 90000);
    try {
      const response = await fetch(`${API_URL}/health`, { signal: controller.signal });
      setStatus(response.ok ? 'ok' : 'error');
    } catch {
      setStatus('error');
    } finally {
      clearTimeout(timer);
    }
  }, []);

  useEffect(() => {
    checkServer();
  }, [checkServer]);

  const sendFeedback = () => {
    const subject = encodeURIComponent('Test Cameroun Business Tax');
    Linking.openURL(`mailto:${FEEDBACK_EMAIL}?subject=${subject}`).catch(() => setMailError(true));
  };

  return (
    <View style={styles.screen}>
      <StatusBar style="light" />
      <ScrollView contentContainerStyle={{ paddingBottom: insets.bottom + 32 }}>
        <View style={[styles.header, { paddingTop: insets.top + 32 }]}>
          <Text style={styles.title}>Cameroun Business Tax</Text>
          <Text style={styles.subtitle}>
            Tenez vos comptes et préparez votre DSF depuis votre téléphone.
          </Text>
        </View>

        <View style={styles.body}>
          <Text style={styles.paragraph}>
            Ceci est une version de test. Les fonctions ci-dessous sont en cours de développement
            et arriveront par mises à jour.
          </Text>

          <Text style={styles.heading}>Bientôt dans l’application</Text>
          {PLANNED.map(([name, detail]) => (
            <View key={name} style={styles.row}>
              <Text style={styles.rowTitle}>{name}</Text>
              <Text style={styles.paragraph}>{detail}</Text>
            </View>
          ))}

          <Text style={styles.heading}>État du service</Text>
          <Text style={styles.paragraph} accessibilityLiveRegion="polite">{SERVER[status]}</Text>
          <Pressable
            style={[styles.secondary, status === 'checking' && styles.disabled]}
            disabled={status === 'checking'}
            onPress={checkServer}
            accessibilityRole="button"
          >
            <Text style={styles.secondaryText}>Vérifier à nouveau</Text>
          </Pressable>

          <Pressable style={styles.primary} onPress={sendFeedback} accessibilityRole="button">
            <Text style={styles.primaryText}>Envoyer un avis</Text>
          </Pressable>
          {mailError && (
            <Text style={styles.paragraph}>Écrivez-nous à {FEEDBACK_EMAIL}.</Text>
          )}

          <Text style={styles.note}>
            Document préparatoire, non transmis à l’administration.
          </Text>
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#F3F6F4' },
  header: {
    backgroundColor: '#0B4F3F',
    paddingHorizontal: 24,
    paddingBottom: 32,
    borderBottomWidth: 6,
    borderBottomColor: '#F2B705',
  },
  title: { color: '#FFFFFF', fontSize: 32, fontWeight: '800', marginBottom: 8 },
  subtitle: { color: '#DCEBE5', fontSize: 17, lineHeight: 25 },
  body: { paddingHorizontal: 24, paddingTop: 24 },
  heading: { fontSize: 20, fontWeight: '700', color: '#10231D', marginTop: 28, marginBottom: 8 },
  row: { paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: '#CFDCD6' },
  rowTitle: { fontSize: 16, fontWeight: '600', color: '#0B4F3F', marginBottom: 2 },
  paragraph: { fontSize: 15, lineHeight: 22, color: '#35493F' },
  primary: {
    marginTop: 28, minHeight: 52, borderRadius: 8, backgroundColor: '#0B4F3F',
    alignItems: 'center', justifyContent: 'center',
  },
  primaryText: { color: '#FFFFFF', fontSize: 16, fontWeight: '700' },
  secondary: {
    marginTop: 12, minHeight: 48, borderRadius: 8, borderWidth: 1.5, borderColor: '#0B4F3F',
    alignItems: 'center', justifyContent: 'center',
  },
  secondaryText: { color: '#0B4F3F', fontSize: 15, fontWeight: '600' },
  disabled: { opacity: 0.4 },
  note: { marginTop: 24, fontSize: 13, color: '#56685F', textAlign: 'center' },
});
