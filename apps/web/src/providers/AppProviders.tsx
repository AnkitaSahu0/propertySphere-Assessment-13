'use client';

import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { apiFetch, getStoredSession, setStoredSession, StoredSession } from '@/lib/api';

type User = StoredSession['user'];

interface AuthContextValue {
  user: User | null;
  isReady: boolean;
  login: (email: string, password: string) => Promise<User>;
  register: (input: {
    email: string;
    password: string;
    fullName: string;
    phone?: string;
    role: 'prospective_tenant' | 'owner' | 'broker';
  }) => Promise<User>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AppProviders({ children }: { children: React.ReactNode }) {
  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            staleTime: 20_000,
            retry: 1,
            refetchOnWindowFocus: false,
          },
        },
      })
  );

  const [user, setUser] = useState<User | null>(null);
  const [isReady, setIsReady] = useState(false);

  useEffect(() => {
    const existing = getStoredSession();
    if (existing?.user) {
      setUser(existing.user);
    }
    setIsReady(true);

    const handleExpired = () => {
      setUser(null);
      queryClient.clear();
    };
    window.addEventListener('ps:auth-expired', handleExpired);
    return () => window.removeEventListener('ps:auth-expired', handleExpired);
  }, [queryClient]);

  const login = useCallback(async (email: string, password: string) => {
    const data = await apiFetch<{
      user: User;
      accessToken: string;
      refreshToken: string;
    }>('/auth/login', {
      method: 'POST',
      skipAuth: true,
      body: JSON.stringify({ email, password }),
    });

    setStoredSession({
      user: data.user,
      accessToken: data.accessToken,
      refreshToken: data.refreshToken,
    });
    setUser(data.user);
    queryClient.clear();
    return data.user;
  }, [queryClient]);

  const register = useCallback(
    async (input: {
      email: string;
      password: string;
      fullName: string;
      phone?: string;
      role: 'prospective_tenant' | 'owner' | 'broker';
    }) => {
      const data = await apiFetch<{
        user: User;
        accessToken: string;
        refreshToken: string;
      }>('/auth/register', {
        method: 'POST',
        skipAuth: true,
        body: JSON.stringify(input),
      });

      setStoredSession({
        user: data.user,
        accessToken: data.accessToken,
        refreshToken: data.refreshToken,
      });
      setUser(data.user);
      queryClient.clear();
      return data.user;
    },
    [queryClient]
  );

  const logout = useCallback(async () => {
    const session = getStoredSession();
    try {
      if (session?.accessToken) {
        await apiFetch('/auth/logout', {
          method: 'POST',
          body: JSON.stringify({ refreshToken: session.refreshToken }),
        });
      }
    } catch {
      // Clear local session regardless
    }
    setStoredSession(null);
    setUser(null);
    queryClient.clear();
  }, [queryClient]);

  return (
    <QueryClientProvider client={queryClient}>
      <AuthContext.Provider value={{ user, isReady, login, register, logout }}>
        {children}
      </AuthContext.Provider>
    </QueryClientProvider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AppProviders');
  return ctx;
}
