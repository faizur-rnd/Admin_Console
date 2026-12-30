import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';
import {
  onAuthStateChanged,
  signInWithPopup,
  signOut as firebaseSignOut,
  type User,
} from 'firebase/auth';
import {
  doc,
  getDoc,
  setDoc,
  updateDoc,
  serverTimestamp,
} from 'firebase/firestore';
import {
  auth,
  db,
  googleProvider,
  BOOTSTRAP_ADMIN_EMAIL,
  OperationType,
  handleFirestoreError,
  testConnection,
} from '../lib/firebase';
import { getInitials } from '../lib/utils';

export interface CloudUserProfile {
  uid: string;
  email: string;
  displayName: string;
  phone?: string;
  bio?: string;
  timezone?: string;
  dateFormat?: 'MMM DD, YYYY' | 'YYYY-MM-DD (ISO)' | 'DD/MM/YYYY';
  landingScreen?: string;
  themePreference?: 'light' | 'dark' | 'system';
  defaultWorkspaceId?: string;
}

interface AuthContextValue {
  user: User | null;
  authReady: boolean;
  isPlatformAdmin: boolean;
  userProfile: CloudUserProfile | null;
  authError: string | null;
  signingIn: boolean;
  clearAuthError: () => void;
  signInWithGoogle: () => Promise<void>;
  signOut: () => Promise<void>;
  saveUserProfile: (patch: Partial<Omit<CloudUserProfile, 'uid' | 'email'>>) => Promise<void>;
  displayName: string;
  displayEmail: string;
  displayInitials: string;
  roleLabel: string;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [isPlatformAdmin, setIsPlatformAdmin] = useState(false);
  const [userProfile, setUserProfile] = useState<CloudUserProfile | null>(null);
  const [authError, setAuthError] = useState<string | null>(null);
  const [signingIn, setSigningIn] = useState(false);

  const loadAccountMetadata = useCallback(async (firebaseUser: User) => {
    const emailVerified = firebaseUser.emailVerified === true;
    const isBootstrap =
      emailVerified &&
      (firebaseUser.email || '').toLowerCase() === BOOTSTRAP_ADMIN_EMAIL.toLowerCase();

    let adminFlag = isBootstrap;
    if (!adminFlag && emailVerified) {
      try {
        const adminSnap = await getDoc(doc(db, 'admins', firebaseUser.uid));
        adminFlag = adminSnap.exists();
      } catch {
        adminFlag = false;
      }
    }
    setIsPlatformAdmin(adminFlag);

    const profileRef = doc(db, 'users', firebaseUser.uid);
    try {
      const snap = await getDoc(profileRef);
      if (snap.exists()) {
        const data = snap.data() as CloudUserProfile;
        setUserProfile(data);
      } else if (emailVerified && firebaseUser.email) {
        const fallbackName = (firebaseUser.displayName || firebaseUser.email.split('@')[0] || 'Admin User').slice(0, 120);
        const created: CloudUserProfile = {
          uid: firebaseUser.uid,
          email: firebaseUser.email,
          displayName: fallbackName,
          timezone: 'America/New_York (UTC-5)',
          dateFormat: 'MMM DD, YYYY',
          landingScreen: 'DASH-01',
          themePreference: 'light',
        };
        await setDoc(profileRef, {
          ...created,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        setUserProfile(created);
      } else {
        setUserProfile(null);
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.GET, `users/${firebaseUser.uid}`);
    }
  }, []);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async nextUser => {
      setUser(nextUser);
      if (nextUser) {
        void testConnection();
        try {
          await loadAccountMetadata(nextUser);
        } catch (err) {
          console.error('Failed loading account metadata:', err);
        }
      } else {
        setIsPlatformAdmin(false);
        setUserProfile(null);
      }
      setAuthReady(true);
    });
    return () => unsubscribe();
  }, [loadAccountMetadata]);

  const signInWithGoogle = useCallback(async () => {
    setAuthError(null);
    setSigningIn(true);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      const code = (err as { code?: string })?.code || '';
      if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
        setAuthError('Sign-in was cancelled before completing.');
      } else if (code === 'auth/popup-blocked') {
        setAuthError('Your browser blocked the sign-in popup. Allow popups for this site and try again.');
      } else if (code === 'auth/unauthorized-domain') {
        setAuthError('This domain is not yet authorized in Firebase Authentication settings.');
      } else {
        setAuthError('Could not complete Google Sign-In. Please try again.');
      }
    } finally {
      setSigningIn(false);
    }
  }, []);

  const signOut = useCallback(async () => {
    const prevUid = user?.uid;
    try {
      localStorage.removeItem('adm_con_enterprise_state_v1');
      if (prevUid) {
        localStorage.removeItem(`adm_con_enterprise_state_v2_${prevUid}`);
      }
      // Sweep any stale per-user cache keys on shared devices
      const keysToRemove: string[] = [];
      for (let i = 0; i < localStorage.length; i += 1) {
        const key = localStorage.key(i);
        if (key && key.startsWith('adm_con_enterprise_state_v2_')) {
          keysToRemove.push(key);
        }
      }
      keysToRemove.forEach(k => localStorage.removeItem(k));
    } catch {
      // Ignore storage access restrictions
    }
    await firebaseSignOut(auth);
    setIsPlatformAdmin(false);
    setUserProfile(null);
    setAuthError(null);
  }, [user?.uid]);

  const saveUserProfile = useCallback(
    async (patch: Partial<Omit<CloudUserProfile, 'uid' | 'email'>>) => {
      if (!user || !user.emailVerified) return;
      const profileRef = doc(db, 'users', user.uid);
      const allowedPatch: Record<string, unknown> = { updatedAt: serverTimestamp() };
      if (patch.displayName !== undefined) allowedPatch.displayName = patch.displayName.trim().slice(0, 120) || 'Admin User';
      if (patch.phone !== undefined) allowedPatch.phone = patch.phone.slice(0, 40);
      if (patch.bio !== undefined) allowedPatch.bio = patch.bio.slice(0, 500);
      if (patch.timezone !== undefined) allowedPatch.timezone = patch.timezone.slice(0, 80);
      if (patch.dateFormat !== undefined) allowedPatch.dateFormat = patch.dateFormat;
      if (patch.landingScreen !== undefined) allowedPatch.landingScreen = patch.landingScreen.slice(0, 64);
      if (patch.themePreference !== undefined) allowedPatch.themePreference = patch.themePreference;
      if (patch.defaultWorkspaceId !== undefined) allowedPatch.defaultWorkspaceId = patch.defaultWorkspaceId.slice(0, 120);

      try {
        await updateDoc(profileRef, allowedPatch);
        setUserProfile(prev => (prev ? { ...prev, ...patch } : prev));
      } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, `users/${user.uid}`);
      }
    },
    [user]
  );

  const displayName = userProfile?.displayName || user?.displayName || user?.email?.split('@')[0] || 'Signed Out';
  const displayEmail = user?.email || '';
  const displayInitials = getInitials(displayName, displayEmail);
  const roleLabel = isPlatformAdmin ? 'Platform Admin' : 'Org Admin';

  return (
    <AuthContext.Provider
      value={{
        user,
        authReady,
        isPlatformAdmin,
        userProfile,
        authError,
        signingIn,
        clearAuthError: () => setAuthError(null),
        signInWithGoogle,
        signOut,
        saveUserProfile,
        displayName,
        displayEmail,
        displayInitials,
        roleLabel,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
