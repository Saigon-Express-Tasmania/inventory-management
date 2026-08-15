import * as React from "react";
import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { authConfig } from "@inventory/shared";
import { useAuth } from "../../src/context/AuthContext";

export default function SignInScreen() {
  const { signInWithPassword, signInWithOAuth } = useAuth();
  const [email, setEmail] = React.useState("");
  const [password, setPassword] = React.useState("");
  const [error, setError] = React.useState<string | null>(null);
  const [submitting, setSubmitting] = React.useState(false);

  async function handleSubmit() {
    setError(null);
    setSubmitting(true);
    try {
      await signInWithPassword(email, password);
      // On success, session updates and (auth)/_layout redirects to "/".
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
    <View style={styles.container}>
      <View style={styles.card}>
        <Text style={styles.title}>Sign in</Text>
        <Text style={styles.subtitle}>Warehouse Inventory Management</Text>

        {error && <Text style={styles.error}>{error}</Text>}

        {authConfig.enableEmailPasswordLogin && (
          <View style={styles.form}>
            <Text style={styles.label}>Email</Text>
            <TextInput
              style={styles.input}
              autoCapitalize="none"
              autoComplete="email"
              keyboardType="email-address"
              value={email}
              onChangeText={setEmail}
            />
            <Text style={styles.label}>Password</Text>
            <TextInput
              style={styles.input}
              secureTextEntry
              autoComplete="current-password"
              value={password}
              onChangeText={setPassword}
            />
            <Pressable
              style={[styles.button, submitting && styles.buttonDisabled]}
              onPress={handleSubmit}
              disabled={submitting}
            >
              {submitting ? <ActivityIndicator color="white" /> : <Text style={styles.buttonText}>Sign in</Text>}
            </Pressable>
          </View>
        )}

        {authConfig.enableGoogleLogin && (
          <Pressable style={styles.outlineButton} onPress={() => handleOAuth("google")}>
            <Text style={styles.outlineButtonText}>Continue with Google</Text>
          </Pressable>
        )}
        {authConfig.enableAppleLogin && (
          <Pressable style={styles.outlineButton} onPress={() => handleOAuth("apple")}>
            <Text style={styles.outlineButtonText}>Continue with Apple</Text>
          </Pressable>
        )}

        {!authConfig.enableEmailPasswordLogin && !showSocial && (
          <Text style={styles.subtitle}>
            No sign-in methods are enabled. Check packages/shared/src/config/auth.config.ts.
          </Text>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    padding: 24,
    backgroundColor: "#fafafa",
  },
  card: {
    width: "100%",
    maxWidth: 360,
    backgroundColor: "white",
    borderRadius: 12,
    padding: 24,
    gap: 12,
  },
  title: {
    fontSize: 22,
    fontWeight: "700",
  },
  subtitle: {
    color: "#737373",
    marginBottom: 8,
  },
  error: {
    color: "#dc2626",
  },
  form: {
    gap: 6,
  },
  label: {
    fontSize: 13,
    fontWeight: "600",
    color: "#404040",
    marginTop: 6,
  },
  input: {
    borderWidth: 1,
    borderColor: "#d4d4d4",
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  button: {
    backgroundColor: "#18181b",
    borderRadius: 8,
    paddingVertical: 12,
    alignItems: "center",
    marginTop: 10,
  },
  buttonDisabled: {
    opacity: 0.6,
  },
  buttonText: {
    color: "white",
    fontWeight: "600",
  },
  outlineButton: {
    borderWidth: 1,
    borderColor: "#d4d4d4",
    borderRadius: 8,
    paddingVertical: 12,
    alignItems: "center",
    marginTop: 10,
  },
  outlineButtonText: {
    fontWeight: "600",
  },
});
