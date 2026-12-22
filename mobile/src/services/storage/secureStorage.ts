import AsyncStorage from '@react-native-async-storage/async-storage';

const SESSION_KEY = '@cbt/session/v1';

export interface StoredSession {
  accessToken: string;
  refreshToken: string;
  expiresIn: number;
  user?: {
    id: string;
    phone: string;
    createdAt: number;
    activeBusinessId: string | null;
  } | null;
  activeBusinessId?: string | null;
  lastRecoveryCode?: string | null;
}

export async function saveSession(session: StoredSession): Promise<void> {
  try {
    await AsyncStorage.setItem(SESSION_KEY, JSON.stringify(session));
  } catch {
    // Ignore storage write errors in restricted runtimes.
  }
}

export async function loadSession(): Promise<StoredSession | null> {
  try {
    const raw = await AsyncStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<StoredSession>;
    if (
      typeof parsed.accessToken === 'string' &&
      typeof parsed.refreshToken === 'string' &&
      typeof parsed.expiresIn === 'number'
    ) {
      return parsed as StoredSession;
    }
    return null;
  } catch {
    return null;
  }
}

export async function clearSession(): Promise<void> {
  try {
    await AsyncStorage.removeItem(SESSION_KEY);
  } catch {
    // Ignore storage clear errors.
  }
}
