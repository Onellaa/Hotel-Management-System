'use client';

import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';
import { ThemeProvider } from 'next-themes';
import { useRouter, usePathname } from 'next/navigation';
import { apiFetch } from '@/lib/api';

export interface AuthUser {
  id: string;
  email: string;
  fullName: string;
  isSuperAdmin: boolean;
  activePropertyId: string;
  activeProperty: {
    id: string;
    code: string;
    name: string;
    currency: string;
    timezone: string;
    isDemoData?: boolean;
  };
  roleCode: string;
  roleName: string;
  permissions: string[];
  properties: Array<{
    id: string;
    code: string;
    name: string;
    roleCode: string;
    roleName: string;
  }>;
}

interface AuthContextValue {
  user: AuthUser | null;
  loading: boolean;
  refreshUser: () => Promise<void>;
  logout: () => Promise<void>;
  switchProperty: (propertyId: string) => Promise<void>;
  hasPermission: (code: string) => boolean;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside Providers');
  return ctx;
}

export function Providers({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [loading, setLoading] = useState(true);
  const router = useRouter();
  const pathname = usePathname();

  const refreshUser = useCallback(async () => {
    const isPublicRoute =
      pathname === '/login' ||
      pathname === '/book' ||
      pathname.startsWith('/stay/');
    try {
      const data = await apiFetch<{ user: AuthUser }>('/auth/me');
      setUser(data.user);
    } catch {
      setUser(null);
      if (!isPublicRoute) {
        router.replace('/login');
      }
    } finally {
      setLoading(false);
    }
  }, [pathname, router]);

  useEffect(() => {
    refreshUser();
  }, [refreshUser]);

  const logout = async () => {
    try {
      await apiFetch('/auth/logout', { method: 'POST' });
    } catch {
      // ignore
    }
    setUser(null);
    router.replace('/login');
  };

  const switchProperty = async (propertyId: string) => {
    await apiFetch('/auth/switch-property', {
      method: 'POST',
      body: JSON.stringify({ propertyId }),
    });
    await refreshUser();
    router.refresh();
  };

  const hasPermission = (code: string) =>
    Boolean(user?.permissions.includes(code));

  return (
    <ThemeProvider attribute="class" defaultTheme="light" enableSystem>
      <AuthContext.Provider
        value={{ user, loading, refreshUser, logout, switchProperty, hasPermission }}
      >
        {children}
      </AuthContext.Provider>
    </ThemeProvider>
  );
}
