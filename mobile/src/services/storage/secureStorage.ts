import AsyncStorage from '@react-native-async-storage/async-storage';
import type { Business, FiscalYear, Session, User } from '../api/client';

const SESSION_KEY = '@cbt:session';

export interface StoredSession extends Session {
  user?: User | null;
  businesses?: Business[];
  activeBusinessId?: string | null;
  fiscalYears?: FiscalYear[];
  lastRecoveryCode?: string | null;
}

export async function saveSession(session: StoredSession): Promise<void> {
  await AsyncStorage.setItem(SESSION_KEY, JSON.stringify(session));
}

export async function loadSession(): Promise<StoredSession | null> {
  try {
    const raw = await AsyncStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as StoredSession;
    if (!parsed?.accessToken || !parsed?.refreshToken) return null;
    return parsed;
  } catch {
    return null;
  }
}

export async function clearSession(): Promise<void> {
  await AsyncStorage.removeItem(SESSION_KEY);
}
