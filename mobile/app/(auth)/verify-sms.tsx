import { Redirect } from 'expo-router';

// The API deliberately uses a recovery code instead of SMS verification (D32).
export default function VerifySms() {
  return <Redirect href="/(auth)/login" />;
}
