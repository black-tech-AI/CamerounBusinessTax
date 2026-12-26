import { useCallback, useState } from 'react';
import { authApi, type MeResponse } from '../../../services/api/client';
import { finishSignIn, toApiPhone } from '../services/sessionService';

export function useSignIn() {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const signIn = useCallback(async (phone: string, password: string): Promise<MeResponse> => {
    setLoading(true);
    setError(null);
    try {
      const result = await authApi.login(toApiPhone(phone), password);
      const profile = await finishSignIn(result.session, result.user);
      setLoading(false);
      return profile;
    } catch (cause) {
      setLoading(false);
      const message = cause instanceof Error ? cause.message : 'Connexion impossible.';
      setError(message);
      throw cause;
    }
  }, []);

  const clearError = useCallback(() => setError(null), []);

  return { signIn, loading, error, clearError };
}
