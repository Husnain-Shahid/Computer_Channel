'use client';

import { invalidateCache } from '@/lib/quickCache';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from 'react';
import {
  apiClient,
  registerAuthCallbacks,
  setMemoryAccessToken,
} from '@/lib/apiClient';
import type { AuthResponse, User } from '@/types';

interface RegisterInput {
  name: string;
  email: string;
  phone: string;
  password: string;
}

interface AuthContextValue {
  user: User | null;
  accessToken: string | null;
  loading: boolean;
  login: (email: string, password: string) => Promise<User>;
  register: (input: RegisterInput) => Promise<User>;
  logout: () => Promise<void>;
  refreshProfile: () => Promise<User | null>;
  setAccessToken: (token: string | null) => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [accessToken, setAccessTokenState] = useState<string | null>(null);
  const [loading, setLoading] = useState<boolean>(true);

  const applySession = useCallback((token: string | null, userData?: User | null) => {
    invalidateCache();
    setMemoryAccessToken(token);
    setAccessTokenState(token || null);
    if (userData !== undefined) {
      setUser(userData);
    }
  }, []);

  const clearSession = useCallback(() => {
    invalidateCache();
    setMemoryAccessToken(null);
    setAccessTokenState(null);
    setUser(null);
  }, []);

  useEffect(() => {
    registerAuthCallbacks({
      onRefresh: (token, refreshedUser) => {
        setAccessTokenState(token);
        if (refreshedUser) {
          setUser((prev) => ({
            ...(prev || { email: '', name: refreshedUser.name, role: refreshedUser.role }),
            ...refreshedUser,
          }));
        }
      },
      onFailure: () => {
        clearSession();
      },
    });
  }, [clearSession]);

  useEffect(() => {
    let active = true;

    async function restoreSession() {
      try {
        const refreshRes = await apiClient.post<AuthResponse>('/auth/refresh');
        const token = refreshRes.data?.accessToken;
        if (!token) {
          if (active) clearSession();
          return;
        }
        setMemoryAccessToken(token);
        const meRes = await apiClient.get<{ user: User }>('/auth/me');
        if (active) {
          const restoredUser: User =
            meRes.data?.user ||
            ({
              id: refreshRes.data.user.id,
              name: refreshRes.data.user.name,
              role: refreshRes.data.user.role,
              email: '',
            } as User);
          applySession(token, restoredUser);
        }
      } catch {
        if (active) clearSession();
      } finally {
        if (active) setLoading(false);
      }
    }

    restoreSession();
    return () => {
      active = false;
    };
  }, [applySession, clearSession]);

  const login = useCallback(
    async (email: string, password: string): Promise<User> => {
      const res = await apiClient.post<AuthResponse>('/auth/login', { email, password });
      const token = res.data.accessToken;
      setMemoryAccessToken(token);
      const meRes = await apiClient.get<{ user: User }>('/auth/me');
      const fullUser: User =
        meRes.data?.user ||
        ({
          id: res.data.user.id,
          name: res.data.user.name,
          role: res.data.user.role,
          email,
        } as User);
      applySession(token, fullUser);
      return fullUser;
    },
    [applySession]
  );

  const register = useCallback(
    async ({ name, email, phone, password }: RegisterInput): Promise<User> => {
      const res = await apiClient.post<AuthResponse>('/auth/register', {
        name,
        email,
        phone,
        password,
      });
      const token = res.data.accessToken;
      setMemoryAccessToken(token);
      const meRes = await apiClient.get<{ user: User }>('/auth/me');
      const fullUser: User =
        meRes.data?.user ||
        ({
          id: res.data.user.id,
          name: res.data.user.name,
          role: res.data.user.role,
          email,
          phone,
        } as User);
      applySession(token, fullUser);
      return fullUser;
    },
    [applySession]
  );

  const logout = useCallback(async (): Promise<void> => {
    try {
      await apiClient.post('/auth/logout');
    } catch {
      // Clear local memory even if request fails
    } finally {
      clearSession();
    }
  }, [clearSession]);

  const refreshProfile = useCallback(async (): Promise<User | null> => {
    const res = await apiClient.get<{ user: User }>('/auth/me');
    const nextUser = res.data?.user || null;
    setUser(nextUser);
    return nextUser;
  }, []);

  return (
    <AuthContext.Provider
      value={{
        user,
        accessToken,
        loading,
        login,
        register,
        logout,
        refreshProfile,
        setAccessToken: (token) => applySession(token, undefined),
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside an AuthProvider');
  }
  return ctx;
}
