import { Stack } from "expo-router";
import { SafeAreaProvider } from "react-native-safe-area-context";

// Screen tree to build out per the project plan's "Mobile App" section:
//   (auth)/login
//   (app)/index                 warehouse list / switcher
//   (app)/warehouse/[id]        stock levels + recent transactions
//   (app)/dispatch/new          create output transaction
//   (app)/transactions/[id]     read-only detail
//
// Kept as a single root Stack with one placeholder route for now so this
// scaffold boots and proves the Supabase client wiring works.
export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <Stack />
    </SafeAreaProvider>
  );
}
