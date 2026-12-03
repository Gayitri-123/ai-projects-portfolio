import AsyncStorage from '@react-native-async-storage/async-storage';
import type { Session } from '@supabase/supabase-js';
import * as Linking from 'expo-linking';
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';

import { LocalRepository } from '@/data/localRepository';
import { DEMO_EMAIL } from '@/data/mock';
import { getSupabase, isSupabaseConfigured } from '@/services/supabase';

/**
 * Authentication state.
 *
 * Two modes, kept visibly distinct in the UI:
 * - `supabase`: real email/password accounts (only when env vars are set).
 * - `demo`: no account at all — data lives on this device only. Email forms
 *   do not pretend to sign in when the backend isn't configured.
 */

export type AuthUser =
  | { mode: 'demo'; id: 'demo-user'; email: string; displayName: string; seed: boolean }
  | { mode: 'supabase'; id: string; email: string; displayName: string };

type AuthState = { status: 'loading' } | { status: 'signedOut' } | { status: 'signedIn'; user: AuthUser };

export type AuthResult = { ok: true; message?: string } | { ok: false; error: string };

interface AuthContextValue {
  state: AuthState;
  backendConfigured: boolean;
  signIn(email: string, password: string): Promise<AuthResult>;
  signUp(name: string, email: string, password: string): Promise<AuthResult>;
  resetPassword(email: string): Promise<AuthResult>;
  /** Sets a new password for the signed-in user (after following a reset link). */
  updatePassword(password: string): Promise<AuthResult>;
  startDemo(opts: { seed: boolean; displayName?: string }): Promise<void>;
  signOut(): Promise<void>;
}

const DEMO_KEY = 'spendwise:demo-session';
const AuthContext = createContext<AuthContextValue | null>(null);

function fromSession(s: Session): AuthUser {
  const meta = (s.user.user_metadata ?? {}) as { display_name?: string };
  return { mode: 'supabase', id: s.user.id, email: s.user.email ?? '', displayName: meta.display_name ?? s.user.email?.split('@')[0] ?? 'there' };
}

/** Maps Supabase auth errors to messages a person can act on. */
function friendly(message: string): string {
  const m = message.toLowerCase();
  if (m.includes('invalid login')) return 'That email and password don’t match an account.';
  if (m.includes('email not confirmed')) return 'Please confirm your email first — check your inbox for the link.';
  if (m.includes('already registered')) return 'An account with this email already exists. Try signing in.';
  if (m.includes('rate limit')) return 'Too many attempts. Please wait a minute and try again.';
  if (m.includes('network') || m.includes('fetch')) return 'Can’t reach the server. Check your connection and try again.';
  return message;
}

const NOT_CONFIGURED: AuthResult = {
  ok: false,
  error: 'Email accounts need a Supabase backend, which isn’t configured in this build. Add your keys to .env (see README) or continue with the demo.',
};

export function AuthProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<AuthState>({ status: 'loading' });

  useEffect(() => {
    let unsub: (() => void) | undefined;
    (async () => {
      if (isSupabaseConfigured) {
        const db = getSupabase();
        const { data } = await db.auth.getSession();
        if (data.session) {
          setState({ status: 'signedIn', user: fromSession(data.session) });
        }
        const sub = db.auth.onAuthStateChange((_event, session) => {
          if (session) setState({ status: 'signedIn', user: fromSession(session) });
          else setState((prev) => (prev.status === 'signedIn' && prev.user.mode === 'demo' ? prev : { status: 'signedOut' }));
        });
        unsub = () => sub.data.subscription.unsubscribe();
        if (data.session) return;
      }
      try {
        const raw = await AsyncStorage.getItem(DEMO_KEY);
        if (raw) {
          const demo = JSON.parse(raw) as { displayName: string; seed: boolean };
          setState({ status: 'signedIn', user: { mode: 'demo', id: 'demo-user', email: DEMO_EMAIL, displayName: demo.displayName, seed: demo.seed } });
          return;
        }
      } catch {
        // ignore unreadable session
      }
      setState({ status: 'signedOut' });
    })();
    return () => unsub?.();
  }, []);

  const signIn = useCallback(async (email: string, password: string): Promise<AuthResult> => {
    if (!isSupabaseConfigured) return NOT_CONFIGURED;
    const { error } = await getSupabase().auth.signInWithPassword({ email, password });
    return error ? { ok: false, error: friendly(error.message) } : { ok: true };
  }, []);

  const signUp = useCallback(async (name: string, email: string, password: string): Promise<AuthResult> => {
    if (!isSupabaseConfigured) return NOT_CONFIGURED;
    const { data, error } = await getSupabase().auth.signUp({
      email,
      password,
      options: { data: { display_name: name }, emailRedirectTo: Linking.createURL('/sign-in') },
    });
    if (error) return { ok: false, error: friendly(error.message) };
    if (!data.session) return { ok: true, message: `We sent a confirmation link to ${email}. Open it to activate your account.` };
    return { ok: true };
  }, []);

  const resetPassword = useCallback(async (email: string): Promise<AuthResult> => {
    if (!isSupabaseConfigured) return NOT_CONFIGURED;
    const { error } = await getSupabase().auth.resetPasswordForEmail(email, { redirectTo: Linking.createURL('/reset-password') });
    // Same response whether or not the account exists, to avoid account enumeration.
    if (error && !error.message.toLowerCase().includes('not found')) return { ok: false, error: friendly(error.message) };
    return { ok: true, message: `If an account exists for ${email}, a reset link is on its way.` };
  }, []);

  const updatePassword = useCallback(async (password: string): Promise<AuthResult> => {
    if (!isSupabaseConfigured) return NOT_CONFIGURED;
    const { error } = await getSupabase().auth.updateUser({ password });
    return error ? { ok: false, error: friendly(error.message) } : { ok: true, message: 'Your password has been updated.' };
  }, []);

  const startDemo = useCallback(async ({ seed, displayName = 'Aarav' }: { seed: boolean; displayName?: string }) => {
    await LocalRepository.reset();
    await AsyncStorage.setItem(DEMO_KEY, JSON.stringify({ displayName, seed }));
    setState({ status: 'signedIn', user: { mode: 'demo', id: 'demo-user', email: DEMO_EMAIL, displayName, seed } });
  }, []);

  const signOut = useCallback(async () => {
    // Demo data lives only on this device; signing out of the demo removes it.
    if (await AsyncStorage.getItem(DEMO_KEY)) await LocalRepository.reset();
    await AsyncStorage.removeItem(DEMO_KEY);
    if (isSupabaseConfigured) await getSupabase().auth.signOut();
    setState({ status: 'signedOut' });
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({ state, backendConfigured: isSupabaseConfigured, signIn, signUp, resetPassword, updatePassword, startDemo, signOut }),
    [state, signIn, signUp, resetPassword, updatePassword, startDemo, signOut],
  );
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
