import { StyleSheet, Text, View } from "react-native";

// Placeholder only -- exists to prove routing/navigation to this screen
// works. Mirrors apps/web/src/pages/SettingsPage.tsx.
export default function SettingsScreen() {
  return (
    <View style={styles.container}>
      <Text style={styles.heading}>Settings</Text>
      <Text style={styles.subheading}>Coming soon.</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    padding: 20,
  },
  heading: {
    fontSize: 22,
    fontWeight: "700",
  },
  subheading: {
    color: "#737373",
    marginTop: 8,
  },
});
