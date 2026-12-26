import { Stack } from 'expo-router';
import React, { useEffect } from 'react';
import { Provider } from 'react-redux';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { configureApiAuth, type Session } from '../src/services/api/client';
import {
  clearSession,
  loadSession,
  saveSession,
} from '../src/services/storage/secureStorage';
import { hydrateSession, logout, setHydrated, setTokens } from '../src/store/authSlice';
import { store } from '../src/store/store';

// Bridge between the fetch client and Redux so every request automatically
// uses the current token, refreshes on 401 and persists refreshed sessions.
configureApiAuth({
  getAccessToken: () => store.getState().auth.accessToken,
  getRefreshToken: () => store.getState().auth.refreshToken,
  onSessionRefreshed: (session: Session) => {
    store.dispatch(setTokens(session));
    const { user, businesses, activeBusinessId, fiscalYears, lastRecoveryCode } =
      store.getState().auth;
    void saveSession({
      ...session,
      user,
      businesses,
      activeBusinessId,
      fiscalYears,
      lastRecoveryCode,
    });
  },
  onUnauthorized: () => {
    store.dispatch(logout());
    void clearSession();
  },
});

function SessionHydrator({ children }: { children: React.ReactNode }) {
  useEffect(() => {
    let active = true;
    loadSession()
      .then((session) => {
        if (active) store.dispatch(hydrateSession(session));
      })
      .catch(() => {
        if (active) store.dispatch(setHydrated());
      });
    return () => {
      active = false;
    };
  }, []);

  return <>{children}</>;
}

export default function RootLayout() {
  return (
    <Provider store={store}>
      <SafeAreaProvider>
        <SessionHydrator>
          <Stack screenOptions={{ headerShown: false }} />
        </SessionHydrator>
      </SafeAreaProvider>
    </Provider>
  );
}
