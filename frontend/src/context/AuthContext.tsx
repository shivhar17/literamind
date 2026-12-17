import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { onAuthStateChanged } from 'firebase/auth';
import {
  auth as firebaseAuth,
  createUserWithEmailAndPassword,
  isFirebaseConfigured,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signOut as firebaseSignOut,
  updateProfile,
} from '../services/firebase';
import { api, getStoredToken, setStoredToken } from '../services/api';
import type { User } from '../types';

interface AuthContextValue {
  user: User | null;
  loading: boolean;
  isFirebaseMode: boolean;
  login: (email: string, password: string) => Promise<void>;
  register: (fullName: string, email: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
  resetPassword: (email: string) => Promise<string>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

  const hydrateUser = useCallback(async () => {
    try {
      const profile = await api.me();
      setUser(profile);
    } catch {
      setStoredToken(null);
      setUser(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (isFirebaseConfigured && firebaseAuth) {
      const unsubscribe = onAuthStateChanged(firebaseAuth, async (fbUser) => {
        if (fbUser) {
          const token = await fbUser.getIdToken();
          setStoredToken(token);
          await hydrateUser();
        } else {
          if (getStoredToken()) {
            await hydrateUser();
          } else {
            setUser(null);
            setLoading(false);
          }
        }
      });
      return () => unsubscribe();
    }

    if (getStoredToken()) {
      void hydrateUser();
    } else {
      setLoading(false);
    }
  }, [hydrateUser]);

  const login = useCallback(async (email: string, password: string) => {
    if (isFirebaseConfigured && firebaseAuth) {
      const cred = await signInWithEmailAndPassword(firebaseAuth, email, password);
      const token = await cred.user.getIdToken();
      setStoredToken(token);
      const profile = await api.me();
      setUser(profile);
      return;
    }

    const res = await api.login({ email, password });
    setStoredToken(res.access_token);
    setUser(res.user);
  }, []);

  const register = useCallback(async (fullName: string, email: string, password: string) => {
    if (isFirebaseConfigured && firebaseAuth) {
      const cred = await createUserWithEmailAndPassword(firebaseAuth, email, password);
      await updateProfile(cred.user, { displayName: fullName });
      const token = await cred.user.getIdToken(true);
      setStoredToken(token);
      const profile = await api.me();
      setUser(profile);
      return;
    }

    const res = await api.register({ full_name: fullName, email, password });
    setStoredToken(res.access_token);
    setUser(res.user);
  }, []);

  const logout = useCallback(async () => {
    if (isFirebaseConfigured && firebaseAuth?.currentUser) {
      await firebaseSignOut(firebaseAuth);
    }
    setStoredToken(null);
    setUser(null);
  }, []);

  const resetPassword = useCallback(async (email: string) => {
    if (isFirebaseConfigured && firebaseAuth) {
      await sendPasswordResetEmail(firebaseAuth, email);
      return 'Password reset email sent via Firebase. Check your inbox.';
    }
    const res = await api.forgotPassword(email);
    return res.message;
  }, []);

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        isFirebaseMode: isFirebaseConfigured,
        login,
        register,
        logout,
        resetPassword,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used within AuthProvider');
  }
  return ctx;
}
