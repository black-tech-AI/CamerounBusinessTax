import { useSelector } from 'react-redux';
import type { RootState } from './store';

export const useAuth = () => {
  const { accessToken, refreshToken, expiresIn, isAuthenticated, userId } =
    useSelector((state: RootState) => state.auth);

  return {
    accessToken,
    refreshToken,
    expiresIn,
    isAuthenticated,
    userId,
    login: (token: string, refresh: string, expires: number) => {
      // Dispatch login action
    },
    logout: () => {},
  };
};