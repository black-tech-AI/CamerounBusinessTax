import { Redirect } from 'expo-router';

export default function VerifyEmail() {
  return <Redirect href="/(auth)/login" />;
}
