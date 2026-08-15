import { StyleSheet, Text, View } from "react-native";
import { getSupabase } from "../src/lib/supabase/client";

export default function HomePlaceholder() {
  // Constructing the client here confirms env vars are wired correctly --
  // getSupabase() throws a clear error if EXPO_PUBLIC_SUPABASE_URL /
  // EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY are missing.
  getSupabase();

  return (
    <View style={styles.container}>
      <Text style={styles.title}>Warehouse Inventory</Text>
      <Text style={styles.body}>
        Scaffold is wired up. Supabase client constructed successfully. Build out
        AuthContext, WarehouseContext, and the screen tree next.
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    padding: 32,
  },
  title: {
    fontSize: 22,
    fontWeight: "600",
    marginBottom: 8,
  },
  body: {
    textAlign: "center",
    color: "#666",
  },
});
