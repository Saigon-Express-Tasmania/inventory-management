import * as React from "react";
import {
  ActivityIndicator,
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import * as ImagePicker from "expo-image-picker";
import {
  ALLOWED_AVATAR_CONTENT_TYPES,
  type AllowedAvatarContentType,
  updateAvatarUrl,
  updateProfile,
  uploadAvatarImage,
} from "@inventory/shared";
import { useAuth } from "../../src/context/AuthContext";
import { getSupabase } from "../../src/lib/supabase/client";

const EXT_BY_CONTENT_TYPE: Record<AllowedAvatarContentType, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
};

function inferContentType(asset: ImagePicker.ImagePickerAsset): AllowedAvatarContentType | null {
  if (asset.mimeType && ALLOWED_AVATAR_CONTENT_TYPES.includes(asset.mimeType as AllowedAvatarContentType)) {
    return asset.mimeType as AllowedAvatarContentType;
  }
  const ext = asset.uri.split(".").pop()?.toLowerCase();
  if (ext === "png") return "image/png";
  if (ext === "webp") return "image/webp";
  if (ext === "jpg" || ext === "jpeg") return "image/jpeg";
  return null;
}

export default function ProfileScreen() {
  const { user, profile, refreshProfile } = useAuth();
  const [fullName, setFullName] = React.useState(profile?.full_name ?? "");
  const [phone, setPhone] = React.useState(profile?.phone ?? "");
  const [saving, setSaving] = React.useState(false);
  const [saveMessage, setSaveMessage] = React.useState<string | null>(null);
  const [uploading, setUploading] = React.useState(false);
  const [uploadError, setUploadError] = React.useState<string | null>(null);

  React.useEffect(() => {
    setFullName(profile?.full_name ?? "");
    setPhone(profile?.phone ?? "");
  }, [profile?.full_name, profile?.phone]);

  async function handleSave() {
    if (!user) return;
    setSaving(true);
    setSaveMessage(null);
    try {
      await updateProfile(getSupabase(), user.id, { full_name: fullName, phone });
      await refreshProfile();
      setSaveMessage("Saved.");
    } catch (err) {
      setSaveMessage(err instanceof Error ? err.message : "Failed to save profile");
    } finally {
      setSaving(false);
    }
  }

  async function handlePickAvatar() {
    if (!user) return;
    setUploadError(null);

    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) {
      setUploadError("Photo library permission is required to change your avatar.");
      return;
    }

    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      quality: 0.8,
    });
    if (result.canceled || result.assets.length === 0) return;

    const asset = result.assets[0]!;
    const contentType = inferContentType(asset);
    if (!contentType) {
      setUploadError("Please choose a JPEG, PNG, or WEBP image.");
      return;
    }

    setUploading(true);
    try {
      const blob = await (await fetch(asset.uri)).blob();
      const { publicUrl } = await uploadAvatarImage(getSupabase(), {
        blob,
        contentType,
        fileExt: EXT_BY_CONTENT_TYPE[contentType],
      });
      await updateAvatarUrl(getSupabase(), user.id, publicUrl);
      await refreshProfile();
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : "Avatar upload failed");
    } finally {
      setUploading(false);
    }
  }

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Avatar</Text>
        <Text style={styles.sectionSubtitle}>
          Uploaded to Cloudflare R2 and saved to your profile immediately.
        </Text>
        <View style={styles.avatarRow}>
          {profile?.avatar_url ? (
            <Image source={{ uri: profile.avatar_url }} style={styles.avatarImage} />
          ) : (
            <View style={styles.avatarFallback}>
              <Text style={styles.avatarFallbackText}>
                {(profile?.full_name ?? user?.email ?? "?")[0]?.toUpperCase()}
              </Text>
            </View>
          )}
          <Pressable style={styles.outlineButton} onPress={handlePickAvatar} disabled={uploading}>
            {uploading ? (
              <ActivityIndicator />
            ) : (
              <Text style={styles.outlineButtonText}>Change avatar</Text>
            )}
          </Pressable>
        </View>
        {uploadError && <Text style={styles.error}>{uploadError}</Text>}
      </View>

      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Basic information</Text>
        <Text style={styles.sectionSubtitle}>{user?.email}</Text>

        <Text style={styles.label}>Full name</Text>
        <TextInput style={styles.input} value={fullName} onChangeText={setFullName} />

        <Text style={styles.label}>Phone</Text>
        <TextInput style={styles.input} keyboardType="phone-pad" value={phone} onChangeText={setPhone} />

        <Pressable style={[styles.button, saving && styles.buttonDisabled]} onPress={handleSave} disabled={saving}>
          {saving ? <ActivityIndicator color="white" /> : <Text style={styles.buttonText}>Save changes</Text>}
        </Pressable>
        {saveMessage && <Text style={styles.sectionSubtitle}>{saveMessage}</Text>}
      </View>
    </ScrollView>
  );
}

const AVATAR_SIZE = 64;

const styles = StyleSheet.create({
  container: {
    padding: 20,
    gap: 20,
  },
  section: {
    borderWidth: 1,
    borderColor: "#e5e5e5",
    borderRadius: 12,
    padding: 16,
    gap: 8,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: "700",
  },
  sectionSubtitle: {
    color: "#737373",
  },
  avatarRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 16,
    marginTop: 8,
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
    fontSize: 20,
    fontWeight: "700",
    color: "#525252",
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
    paddingVertical: 10,
    paddingHorizontal: 16,
    alignItems: "center",
  },
  outlineButtonText: {
    fontWeight: "600",
  },
  error: {
    color: "#dc2626",
  },
});
