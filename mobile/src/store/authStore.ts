import { store } from './store';
import { login as loginAction, logout as logoutAction } from './authSlice';

export const authStore = {
  getState: () => store.getState().auth,
  login: (accessToken: string, refreshToken: string, expiresIn: number) =>
    store.dispatch(loginAction({ accessToken, refreshToken, expiresIn })),
  logout: () => store.dispatch(logoutAction()),
};

export default authStore;
