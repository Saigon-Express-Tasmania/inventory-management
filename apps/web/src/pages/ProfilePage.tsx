import * as React from "react";
import {
  ALLOWED_AVATAR_CONTENT_TYPES,
  type AllowedAvatarContentType,
  updateAvatarUrl,
  updateProfile,
  uploadAvatarImage,
} from "@inventory/shared";
import { useAuth } from "@/context/AuthContext";
import { getSupabase } from "@/lib/supabase/client";
import { ChangePasswordDialog } from "@/components/ChangePasswordDialog";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

function extFromContentType(contentType: string): string {
  if (contentType === "image/jpeg") return "jpg";
  return contentType.split("/")[1] ?? "bin";
}

export default function ProfilePage() {
  const { user, profile, refreshProfile } = useAuth();
  const [fullName, setFullName] = React.useState(profile?.full_name ?? "");
  const [phone, setPhone] = React.useState(profile?.phone ?? "");
  const [saving, setSaving] = React.useState(false);
  const [saveError, setSaveError] = React.useState<string | null>(null);
  const [saved, setSaved] = React.useState(false);

  const [uploading, setUploading] = React.useState(false);
  const [uploadError, setUploadError] = React.useState<string | null>(null);

  const [resetSending, setResetSending] = React.useState(false);
  const [resetSent, setResetSent] = React.useState(false);
  const [resetError, setResetError] = React.useState<string | null>(null);

  React.useEffect(() => {
    setFullName(profile?.full_name ?? "");
    setPhone(profile?.phone ?? "");
  }, [profile?.full_name, profile?.phone]);

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    if (!user) return;
    setSaving(true);
    setSaveError(null);
    setSaved(false);
    try {
      await updateProfile(getSupabase(), user.id, { full_name: fullName, phone });
      await refreshProfile();
      setSaved(true);
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : "Failed to save profile");
    } finally {
      setSaving(false);
    }
  }

  async function handleAvatarChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file || !user) return;

    if (!ALLOWED_AVATAR_CONTENT_TYPES.includes(file.type as AllowedAvatarContentType)) {
      setUploadError("Please choose a JPEG, PNG, or WEBP image.");
      return;
    }

    setUploading(true);
    setUploadError(null);
    try {
      const { publicUrl } = await uploadAvatarImage(getSupabase(), {
        blob: file,
        contentType: file.type as AllowedAvatarContentType,
        fileExt: extFromContentType(file.type),
      });
      await updateAvatarUrl(getSupabase(), user.id, publicUrl);
      await refreshProfile();
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : "Avatar upload failed");
    } finally {
      setUploading(false);
    }
  }

  async function handleForgotPassword() {
    if (!user?.email) return;
    setResetSending(true);
    setResetError(null);
    setResetSent(false);
    try {
      const redirectTo = `${window.location.origin}${window.location.pathname}#/reset-password`;
      const { error } = await getSupabase().auth.resetPasswordForEmail(user.email, { redirectTo });
      if (error) throw error;
      setResetSent(true);
    } catch (err) {
      setResetError(err instanceof Error ? err.message : "Failed to send reset email");
    } finally {
      setResetSending(false);
    }
  }

  return (
    <div className="flex max-w-xl flex-col gap-6">
      <Card>
        <CardHeader>
          <CardTitle>Avatar</CardTitle>
          <CardDescription>Uploaded to Cloudflare R2 and saved to your profile immediately.</CardDescription>
        </CardHeader>
        <CardContent className="flex items-center gap-4">
          <Avatar className="h-16 w-16">
            <AvatarImage src={profile?.avatar_url ?? undefined} alt={profile?.full_name ?? user?.email ?? "User"} />
            <AvatarFallback>{(profile?.full_name ?? user?.email ?? "?")[0]?.toUpperCase()}</AvatarFallback>
          </Avatar>
          <div className="flex flex-col gap-1">
            <Label htmlFor="avatar-upload" className="cursor-pointer">
              <Button asChild variant="outline" size="sm" disabled={uploading}>
                <span>{uploading ? "Uploading..." : "Change avatar"}</span>
              </Button>
            </Label>
            <input
              id="avatar-upload"
              type="file"
              accept="image/jpeg,image/png,image/webp"
              className="hidden"
              disabled={uploading}
              onChange={handleAvatarChange}
            />
            {uploadError && <p className="text-sm text-destructive">{uploadError}</p>}
          </div>
        </CardContent>
      </Card>

      <Card>
        <form onSubmit={handleSave}>
          <CardHeader>
            <CardTitle>Basic information</CardTitle>
            <CardDescription>{user?.email}</CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-4">
            {saveError && <p className="text-sm text-destructive">{saveError}</p>}
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="full_name">Full name</Label>
              <Input id="full_name" value={fullName} onChange={(e) => setFullName(e.target.value)} />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="phone">Phone</Label>
              <Input id="phone" type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} />
            </div>
          </CardContent>
          <CardFooter className="flex items-center gap-3">
            <Button type="submit" disabled={saving}>
              {saving ? "Saving..." : "Save changes"}
            </Button>
            {saved && <span className="text-sm text-muted-foreground">Saved.</span>}
          </CardFooter>
        </form>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Security</CardTitle>
          <CardDescription>Manage your password.</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          {resetError && <p className="text-sm text-destructive">{resetError}</p>}
          <div className="flex items-center gap-3">
            <ChangePasswordDialog />
            <Button variant="ghost" size="sm" disabled={resetSending} onClick={handleForgotPassword}>
              {resetSending ? "Sending..." : "Forgot password?"}
            </Button>
          </div>
          {resetSent && (
            <p className="text-sm text-muted-foreground">Reset email sent to {user?.email}.</p>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
