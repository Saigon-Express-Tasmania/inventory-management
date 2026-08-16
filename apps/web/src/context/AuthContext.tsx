import * as React from "react";
import type { Session, User } from "@supabase/supabase-js";
import { authConfig, fetchProfile, type Profile } from "@inventory/shared";
import { getSupabase } from "@/lib/supabase/client";

type OAuthProvider = "google" | "apple";

interface AuthContextValue {
  session: Session | null;
  user: User | null;
  profile: Profile | null;
  loading: boolean;
  signInWithPassword: (email: string, password: string) => Promise<void>;
  signInWithOAuth: (provider: OAuthProvider) => Promise<void>;
  signOut: () => Promise<void>;
  refreshProfile: () => Promise<void>;
}

const AuthContext = React.createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [session, setSession] = React.useState<Session | null>(null);
  const [profile, setProfile] = React.useState<Profile | null>(null);
  const [loading, setLoading] = React.useState(true);
  const accessTokenRef = React.useRef<string | null>(null);
  const userIdRef = React.useRef<string | null>(null);

  const loadProfile = React.useCallback(async (userId: string) => {
    try {
      setProfile(await fetchProfile(getSupabase(), userId));
    } catch (err) {
      console.error("Failed to load profile:", err);
      setProfile(null);
    }
  }, []);

  React.useEffect(() => {
    const supabase = getSupabase();

    // Supabase re-emits SIGNED_IN on every document visibilitychange (tab
    // focus) so a backgrounded tab can recover its session. Treat that as a
    // no-op unless the access token or user actually changed, otherwise the
    // whole tree re-renders and pages remount/refetch as if the app refreshed.
    const { data: subscription } = supabase.auth.onAuthStateChange((event, newSession) => {
      const nextToken = newSession?.access_token ?? null;
      const nextUserId = newSession?.user.id ?? null;
      const tokenUnchanged = nextToken === accessTokenRef.current;
      const userUnchanged = nextUserId === userIdRef.current;

      if (event === "SIGNED_IN" && newSession && tokenUnchanged && userUnchanged) {
        return;
      }

      accessTokenRef.current = nextToken;
      setSession(newSession);

      if (!newSession) {
        userIdRef.current = null;
        setProfile(null);
      } else if (!userUnchanged || event === "USER_UPDATED" || event === "INITIAL_SESSION") {
        userIdRef.current = newSession.user.id;
        void loadProfile(newSession.user.id);
      }

      setLoading(false);
    });

    return () => subscription.subscription.unsubscribe();
  }, [loadProfile]);

  const signInWithPassword = React.useCallback(async (email: string, password: string) => {
    const { error } = await getSupabase().auth.signInWithPassword({ email, password });
    if (error) throw error;
  }, []);

  const signInWithOAuth = React.useCallback(async (provider: OAuthProvider) => {
    const enabled = provider === "google" ? authConfig.enableGoogleLogin : authConfig.enableAppleLogin;
    if (!enabled) throw new Error(`${provider} login is disabled in auth.config.ts`);
    const { error } = await getSupabase().auth.signInWithOAuth({
      provider,
      options: { redirectTo: `${window.location.origin}${window.location.pathname}` },
    });
    if (error) throw error;
  }, []);

  const signOut = React.useCallback(async () => {
    await getSupabase().auth.signOut();
  }, []);

  const refreshProfile = React.useCallback(async () => {
    if (session) await loadProfile(session.user.id);
  }, [loadProfile, session]);

  const value = React.useMemo<AuthContextValue>(
    () => ({
      session,
      user: session?.user ?? null,
      profile,
      loading,
      signInWithPassword,
      signInWithOAuth,
      signOut,
      refreshProfile,
    }),
    [session, profile, loading, signInWithPassword, signInWithOAuth, signOut, refreshProfile],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = React.useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used within an AuthProvider");
  return ctx;
}
