import type { ExpoConfig } from "expo/config";

const config: ExpoConfig = {
  name: "Warehouse Inventory",
  slug: "warehouse-inventory",
  scheme: "warehouse-inventory",
  version: "0.1.0",
  orientation: "portrait",
  userInterfaceStyle: "automatic",
  ios: {
    supportsTablet: true,
    bundleIdentifier: "com.inventorymanagement.warehouse",
  },
  android: {
    package: "com.inventorymanagement.warehouse",
  },
  plugins: ["expo-router"],
  // EXPO_PUBLIC_*-prefixed vars in the repo-root .env are inlined into the
  // client bundle automatically by Expo -- no need to re-declare them here.
  // See src/lib/supabase/client.ts for how they're read.
};

export default config;
