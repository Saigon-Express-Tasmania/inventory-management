import { useAuth } from "@/context/AuthContext";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

// Static mockup only -- proves auth + routing + the avatar-driven nav work
// end to end. Real widgets (stock levels, pending drafts, etc.) are
// follow-up work tracked in the original scaffold plan's Phase 3+.
const MOCK_STATS = [
  { label: "Warehouses", value: "2" },
  { label: "Open transactions today", value: "5" },
  { label: "Pending email drafts", value: "1" },
];

export default function DashboardPage() {
  const { profile, user } = useAuth();

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-2xl font-semibold">Welcome back{profile?.full_name ? `, ${profile.full_name}` : ""}</h1>
        <p className="text-sm text-muted-foreground">{user?.email}</p>
      </div>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        {MOCK_STATS.map((stat) => (
          <Card key={stat.label}>
            <CardHeader>
              <CardDescription>{stat.label}</CardDescription>
              <CardTitle className="text-3xl">{stat.value}</CardTitle>
            </CardHeader>
            <CardContent />
          </Card>
        ))}
      </div>
    </div>
  );
}
