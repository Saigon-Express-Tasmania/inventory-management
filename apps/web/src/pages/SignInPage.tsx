import * as React from "react";
import { Navigate, useNavigate } from "react-router-dom";
import { authConfig } from "@inventory/shared";
import { useAuth } from "@/context/AuthContext";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export default function SignInPage() {
  const { session, signInWithPassword, signInWithOAuth } = useAuth();
  const navigate = useNavigate();
  const [email, setEmail] = React.useState("");
  const [password, setPassword] = React.useState("");
  const [error, setError] = React.useState<string | null>(null);
  const [submitting, setSubmitting] = React.useState(false);

  if (session) return <Navigate to="/" replace />;

  async function handlePasswordSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      await signInWithPassword(email, password);
      navigate("/", { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Sign in failed");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleOAuth(provider: "google" | "apple") {
    setError(null);
    try {
      await signInWithOAuth(provider);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Sign in failed");
    }
  }

  const showSocial = authConfig.enableGoogleLogin || authConfig.enableAppleLogin;

  return (
    <main className="flex min-h-screen items-center justify-center bg-muted/30 p-4">
      <Card className="w-full max-w-sm">
        <CardHeader>
          <CardTitle>Sign in</CardTitle>
          <CardDescription>Warehouse Inventory Management</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          {error && <p className="text-sm text-destructive">{error}</p>}

          {authConfig.enableEmailPasswordLogin && (
            <form onSubmit={handlePasswordSubmit} className="flex flex-col gap-3">
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="email">Email</Label>
                <Input
                  id="email"
                  type="email"
                  autoComplete="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                />
              </div>
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="password">Password</Label>
                <Input
                  id="password"
                  type="password"
                  autoComplete="current-password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                />
              </div>
              <Button type="submit" disabled={submitting} className="mt-1">
                {submitting ? "Signing in..." : "Sign in"}
              </Button>
            </form>
          )}

          {authConfig.enableEmailPasswordLogin && showSocial && (
            <div className="flex items-center gap-2 text-xs text-muted-foreground">
              <div className="h-px flex-1 bg-border" />
              or continue with
              <div className="h-px flex-1 bg-border" />
            </div>
          )}

          {authConfig.enableGoogleLogin && (
            <Button variant="outline" type="button" onClick={() => handleOAuth("google")}>
              Continue with Google
            </Button>
          )}
          {authConfig.enableAppleLogin && (
            <Button variant="outline" type="button" onClick={() => handleOAuth("apple")}>
              Continue with Apple
            </Button>
          )}

          {!authConfig.enableEmailPasswordLogin && !showSocial && (
            <p className="text-sm text-muted-foreground">
              No sign-in methods are enabled. Check packages/shared/src/config/auth.config.ts.
            </p>
          )}
        </CardContent>
      </Card>
    </main>
  );
}
