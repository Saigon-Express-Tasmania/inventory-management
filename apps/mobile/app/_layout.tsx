import { ActivityIndicator, StyleSheet, View } from "react-native";
import { Slot } from "expo-router";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { AuthProvider, useAuth } from "../src/context/AuthContext";

// Root layout: wraps the whole app in AuthProvider, then shows a splash
// view while the initial `getSession()` call is in flight. Once that
// resolves, <Slot/> hands control to whichever route group applies --
// (auth)/_layout.tsx and (app)/_layout.tsx each re-check auth state and
// redirect as needed (see those files).
export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <AuthProvider>
        <RootNavigator />
      </AuthProvider>
    </SafeAreaProvider>
  );
}

function RootNavigator() {
  const { loading } = useAuth();

  if (loading) {
    return (
      <View style={styles.splash}>
        <ActivityIndicator size="large" />
      </View>
    );
  }

  return <Slot />;
}

const styles = StyleSheet.create({
  splash: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
  },
});
