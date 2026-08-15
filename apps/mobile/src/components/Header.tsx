import * as React from "react";
import { Image, Pressable, StyleSheet, Text, View } from "react-native";
import { useRouter } from "expo-router";
import { useAuth } from "../context/AuthContext";
import { AvatarMenu } from "./AvatarMenu";

function initialsFor(name: string | null, email: string | null): string {
  if (name?.trim()) {
    return name
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase())
      .join("");
  }
  return email?.[0]?.toUpperCase() ?? "?";
}

export function Header({ title }: { title: string }) {
  const { user, profile, signOut } = useAuth();
  const router = useRouter();
  const [menuVisible, setMenuVisible] = React.useState(false);

  async function handleLogout() {
    await signOut();
    router.replace("/sign-in");
  }

  return (
    <View style={styles.container}>
      <Text style={styles.title}>{title}</Text>
      <Pressable onPress={() => setMenuVisible(true)} accessibilityLabel="Open user menu">
        {profile?.avatar_url ? (
          <Image source={{ uri: profile.avatar_url }} style={styles.avatarImage} />
        ) : (
          <View style={styles.avatarFallback}>
            <Text style={styles.avatarFallbackText}>
              {initialsFor(profile?.full_name ?? null, user?.email ?? null)}
            </Text>
          </View>
        )}
      </Pressable>
      <AvatarMenu
        visible={menuVisible}
        onClose={() => setMenuVisible(false)}
        items={[
          { label: "Profile", onPress: () => router.push("/profile") },
          { label: "Settings", onPress: () => router.push("/settings") },
          { label: "Logout", onPress: handleLogout, destructive: true },
        ]}
      />
    </View>
  );
}

const AVATAR_SIZE = 36;

const styles = StyleSheet.create({
  container: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: "#e5e5e5",
  },
  title: {
    fontSize: 18,
    fontWeight: "600",
  },
  avatarImage: {
    width: AVATAR_SIZE,
    height: AVATAR_SIZE,
    borderRadius: AVATAR_SIZE / 2,
  },
  avatarFallback: {
    width: AVATAR_SIZE,
    height: AVATAR_SIZE,
    borderRadius: AVATAR_SIZE / 2,
    backgroundColor: "#e5e5e5",
    alignItems: "center",
    justifyContent: "center",
  },
  avatarFallbackText: {
    fontSize: 14,
    fontWeight: "600",
    color: "#525252",
  },
});
