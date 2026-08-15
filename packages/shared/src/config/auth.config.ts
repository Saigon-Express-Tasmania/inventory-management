// Single source of truth for which sign-in methods the UI renders, shared
// by apps/web and apps/mobile so they can never drift out of sync with
// each other. Flipping a flag here only controls the *button* -- the
// backend provider must also be enabled (and, for OAuth, configured with
// real credentials) in supabase/config.toml's [auth.external.*] blocks, or
// signInWithOAuth() will fail at runtime even with the button showing.
export interface AuthConfig {
  enableEmailPasswordLogin: boolean;
  enableGoogleLogin: boolean;
  enableAppleLogin: boolean;
}

export const authConfig: AuthConfig = {
  enableEmailPasswordLogin: true,
  enableGoogleLogin: false,
  enableAppleLogin: false,
};
