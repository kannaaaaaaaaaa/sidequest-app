import React, { createContext, useContext, useState, useEffect, ReactNode, useCallback } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { 
  User, 
  setAuthTokenGetter,
  getMe,
  useMockSignIn,
  useSignOut,
  useUpdateMe,
  getGetMeQueryKey,
} from '@workspace/api-client-react';
import { useQueryClient } from '@tanstack/react-query';

let _tokenRef: { current: string | null } = { current: null };
setAuthTokenGetter(() => _tokenRef.current);

interface AuthContextValue {
  user: User | null;
  sessionToken: string | null;
  isLoading: boolean;
  signIn: (provider: 'apple' | 'google', displayName: string) => Promise<void>;
  signOut: () => Promise<void>;
  updateUser: (updates: Partial<User>) => Promise<void>;
  setOnboardingDone: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [sessionToken, setSessionToken] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const queryClient = useQueryClient();

  const mockSignInMutation = useMockSignIn();
  const signOutMutation = useSignOut();
  const updateMeMutation = useUpdateMe();

  useEffect(() => {
    _tokenRef.current = sessionToken;
  }, [sessionToken]);

  useEffect(() => {
    const restoreSession = async () => {
      try {
        const token = await AsyncStorage.getItem('sidequest_session_token');
        if (token) {
          _tokenRef.current = token;
          try {
            const me = await getMe();
            setSessionToken(token);
            setUser(me);
          } catch (e) {
            await AsyncStorage.removeItem('sidequest_session_token');
            _tokenRef.current = null;
          }
        }
      } catch (e) {
        console.error('Failed to restore session', e);
      } finally {
        setIsLoading(false);
      }
    };
    restoreSession();
  }, []);

  const signIn = useCallback(async (provider: 'apple' | 'google', displayName: string) => {
    try {
      const res = await mockSignInMutation.mutateAsync({ data: { provider, display_name: displayName } });
      await AsyncStorage.setItem('sidequest_session_token', res.session_token);
      setSessionToken(res.session_token);
      setUser(res.user);
      queryClient.invalidateQueries({ queryKey: getGetMeQueryKey() });
    } catch (e) {
      console.error('Sign in failed', e);
      throw e;
    }
  }, [mockSignInMutation, queryClient]);

  const signOutUser = useCallback(async () => {
    try {
      if (sessionToken) {
        await signOutMutation.mutateAsync();
      }
    } catch (e) {
      console.error('Sign out failed', e);
    } finally {
      await AsyncStorage.removeItem('sidequest_session_token');
      setSessionToken(null);
      setUser(null);
      queryClient.invalidateQueries({ queryKey: getGetMeQueryKey() });
    }
  }, [signOutMutation, sessionToken, queryClient]);

  const updateUser = useCallback(async (updates: any) => {
    try {
      const updatedUser = await updateMeMutation.mutateAsync({ data: updates });
      setUser(updatedUser);
      queryClient.invalidateQueries({ queryKey: getGetMeQueryKey() });
    } catch (e) {
      console.error('Update user failed', e);
      throw e;
    }
  }, [updateMeMutation, queryClient]);

  const setOnboardingDone = useCallback(async () => {
    await updateUser({ onboarding_completed: true });
  }, [updateUser]);

  return (
    <AuthContext.Provider value={{ user, sessionToken, isLoading, signIn, signOut: signOutUser, updateUser, setOnboardingDone }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
