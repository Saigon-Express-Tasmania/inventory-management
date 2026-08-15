import { Redirect, Slot } from "expo-router";
import { View, StyleSheet } from "react-native";
import { useAuth } from "../../src/context/AuthContext";
import { Header } from "../../src/components/Header";

export default function AppLayout() {
  const { session } = useAuth();

  if (!session) {
    return <Redirect href="/sign-in" />;
  }

  return (
    <View style={styles.container}>
      <Header title="Warehouse Inventory" />
      <Slot />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
});
