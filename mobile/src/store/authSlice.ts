import { createSlice, type PayloadAction } from '@reduxjs/toolkit';
import type {
  Business,
  FiscalYear,
  Session,
  User,
} from '../services/api/client';
import type { StoredSession } from '../services/storage/secureStorage';

export interface AuthState {
  accessToken: string | null;
  refreshToken: string | null;
  expiresIn: number | null;
  user: User | null;
  businesses: Business[];
  activeBusinessId: string | null;
  fiscalYears: FiscalYear[];
  lastRecoveryCode: string | null;
  failedLoginAttempts: number;
  hydrated: boolean;
  isAuthenticated: boolean;
}

const initialState: AuthState = {
  accessToken: null,
  refreshToken: null,
  expiresIn: null,
  user: null,
  businesses: [],
  activeBusinessId: null,
  fiscalYears: [],
  lastRecoveryCode: null,
  failedLoginAttempts: 0,
  hydrated: false,
  isAuthenticated: false,
};

const applySession = (state: AuthState, session: Session) => {
  state.accessToken = session.accessToken;
  state.refreshToken = session.refreshToken;
  state.expiresIn = session.expiresIn;
  state.isAuthenticated = true;
};

export const authSlice = createSlice({
  name: 'auth',
  initialState,
  reducers: {
    login: (
      state,
      action: PayloadAction<Session & { user?: User | null }>
    ) => {
      applySession(state, action.payload);
      if (action.payload.user) state.user = action.payload.user;
      state.failedLoginAttempts = 0;
    },
    setTokens: (state, action: PayloadAction<Session>) => {
      applySession(state, action.payload);
    },
    hydrateSession: (state, action: PayloadAction<StoredSession | null>) => {
      if (!action.payload) {
        state.hydrated = true;
        return;
      }
      applySession(state, action.payload);
      state.user = action.payload.user ?? null;
      state.businesses = action.payload.businesses ?? [];
      state.activeBusinessId = action.payload.activeBusinessId ?? null;
      state.fiscalYears = action.payload.fiscalYears ?? [];
      state.lastRecoveryCode = action.payload.lastRecoveryCode ?? null;
      state.hydrated = true;
    },
    setProfile: (
      state,
      action: PayloadAction<{ user: User; businesses: Business[]; activeBusinessId: string | null }>
    ) => {
      state.user = action.payload.user;
      state.businesses = action.payload.businesses;
      state.activeBusinessId = action.payload.activeBusinessId;
    },
    addBusiness: (
      state,
      action: PayloadAction<{ business: Business; fiscalYear: FiscalYear; activeBusinessId: string }>
    ) => {
      state.businesses = [...state.businesses.filter((b) => b.id !== action.payload.business.id), action.payload.business];
      state.activeBusinessId = action.payload.activeBusinessId;
      state.fiscalYears = [action.payload.fiscalYear];
    },
    setActiveBusiness: (state, action: PayloadAction<string>) => {
      state.activeBusinessId = action.payload;
      if (state.user) state.user.activeBusinessId = action.payload;
    },
    setFiscalYears: (state, action: PayloadAction<FiscalYear[]>) => {
      state.fiscalYears = action.payload;
    },
    setRecoveryCode: (state, action: PayloadAction<string | null>) => {
      state.lastRecoveryCode = action.payload;
    },
    incrementFailedLoginAttempts: (state) => {
      state.failedLoginAttempts += 1;
    },
    resetFailedLoginAttempts: (state) => {
      state.failedLoginAttempts = 0;
    },
    logout: (state) => {
      Object.assign(state, initialState, { hydrated: true });
    },
    setHydrated: (state) => {
      state.hydrated = true;
    },
  },
});

export const {
  login,
  setTokens,
  hydrateSession,
  setProfile,
  addBusiness,
  setActiveBusiness,
  setFiscalYears,
  setRecoveryCode,
  incrementFailedLoginAttempts,
  resetFailedLoginAttempts,
  logout,
  setHydrated,
} = authSlice.actions;

export default authSlice.reducer;
