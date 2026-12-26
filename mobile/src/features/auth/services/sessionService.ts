import {
  authApi,
  businessApi,
  type MeResponse,
  type Session,
  type User,
} from '../../../services/api/client';
import {
  clearSession,
  saveSession,
} from '../../../services/storage/secureStorage';
import {
  login,
  logout,
  setFiscalYears,
  setProfile,
  setRecoveryCode,
} from '../../../store/authSlice';
import { store } from '../../../store/store';

/** Normalizes a Cameroonian mobile number to the E.164 format expected by the API. */
export function toApiPhone(raw: string): string {
  let digits = raw.replace(/\D/g, '');
  if (digits.startsWith('00237')) digits = digits.slice(5);
  else if (digits.startsWith('237')) digits = digits.slice(3);
  if (digits.startsWith('0') && digits.length === 10) digits = digits.slice(1);
  if (!/^6\d{8}$/.test(digits)) {
    throw new Error('Saisissez un numéro camerounais valide : 6XX XX XX XX.');
  }
  return `+237${digits}`;
}

export async function persistAuthSnapshot(): Promise<void> {
  const auth = store.getState().auth;
  if (!auth.accessToken || !auth.refreshToken) return;
  await saveSession({
    accessToken: auth.accessToken,
    refreshToken: auth.refreshToken,
    expiresIn: auth.expiresIn ?? 3600,
    user: auth.user,
    businesses: auth.businesses,
    activeBusinessId: auth.activeBusinessId,
    fiscalYears: auth.fiscalYears,
    lastRecoveryCode: auth.lastRecoveryCode,
  });
}

/** Stores tokens immediately, before any additional profile request. */
export async function startSession(
  session: Session,
  user: User,
  recoveryCode?: string
): Promise<void> {
  store.dispatch(login({ ...session, user }));
  if (recoveryCode) store.dispatch(setRecoveryCode(recoveryCode));
  await persistAuthSnapshot();
}

/** Loads the account, its businesses and the active fiscal years after sign-in. */
export async function synchronizeProfile(): Promise<MeResponse> {
  const profile = await businessApi.getMe();
  store.dispatch(setProfile(profile));

  if (profile.activeBusinessId) {
    try {
      const { fiscalYears } = await businessApi.getFiscalYears(
        profile.activeBusinessId
      );
      store.dispatch(setFiscalYears(fiscalYears));
    } catch {
      store.dispatch(setFiscalYears([]));
    }
  } else {
    store.dispatch(setFiscalYears([]));
  }

  await persistAuthSnapshot();
  return profile;
}

export async function finishSignIn(
  session: Session,
  user: User,
  recoveryCode?: string
): Promise<MeResponse> {
  await startSession(session, user, recoveryCode);
  return synchronizeProfile();
}

export async function signOut(): Promise<void> {
  try {
    await authApi.logout();
  } catch {
    // Local sign-out must also work offline or with an expired token.
  } finally {
    store.dispatch(logout());
    await clearSession();
  }
}
