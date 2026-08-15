import { ScrollView, StyleSheet, Text, View } from "react-native";
import { useAuth } from "../../src/context/AuthContext";

// Static mockup only -- mirrors apps/web/src/pages/DashboardPage.tsx.
const MOCK_STATS = [
  { label: "Warehouses", value: "2" },
  { label: "Open transactions today", value: "5" },
  { label: "Pending email drafts", value: "1" },
];

export default function DashboardScreen() {
  const { profile, user } = useAuth();

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <Text style={styles.heading}>Welcome back{profile?.full_name ? `, ${profile.full_name}` : ""}</Text>
      <Text style={styles.subheading}>{user?.email}</Text>
      <View style={styles.statsRow}>
        {MOCK_STATS.map((stat) => (
          <View key={stat.label} style={styles.statCard}>
            <Text style={styles.statValue}>{stat.value}</Text>
            <Text style={styles.statLabel}>{stat.label}</Text>
          </View>
        ))}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    padding: 20,
    gap: 16,
  },
  heading: {
    fontSize: 22,
    fontWeight: "700",
  },
  subheading: {
    color: "#737373",
  },
  statsRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 12,
    marginTop: 8,
  },
  statCard: {
    flexGrow: 1,
    minWidth: 140,
    borderWidth: 1,
    borderColor: "#e5e5e5",
    borderRadius: 12,
    padding: 16,
  },
  statValue: {
    fontSize: 26,
    fontWeight: "700",
  },
  statLabel: {
    color: "#737373",
    marginTop: 4,
  },
});
