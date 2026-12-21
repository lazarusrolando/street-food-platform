import type { ExpoConfig, ConfigContext } from "expo/config";
import { withAndroidManifest } from "@expo/config-plugins";

const withLocalApiCleartext = (expoConfig: ExpoConfig): ExpoConfig =>
  withAndroidManifest(expoConfig, (modConfig) => {
    const application = modConfig.modResults.manifest.application?.[0];
    if (application) application.$["android:usesCleartextTraffic"] = "true";
    return modConfig;
  });

export default ({ config }: ConfigContext): ExpoConfig => {
  const apiBaseUrl = process.env.EXPO_PUBLIC_API_URL || config.extra?.apiBaseUrl || "http://localhost:8000/api/v1";
  const plugins: ExpoConfig["plugins"] = [...(config.plugins ?? [])];
  // Expo supports runtime ConfigPlugin functions here, though ExpoConfig's declaration omits them.
  // @ts-expect-error Runtime plugin callback used to preserve local HTTP support during prebuild.
  plugins.push(withLocalApiCleartext);

  // Only configure react-native-maps for iOS (Android is handled natively in android/app/)
  const iosMapsApiKey = process.env.IOS_MAPS_API_KEY || "YOUR_IOS_MAPS_API_KEY_HERE";

  plugins.push([
    "react-native-maps",
    {
      iosGoogleMapsApiKey: iosMapsApiKey,
    },
  ]);

  return {
    ...config,
    name: config.name ?? "Namma Saapadu",
    slug: config.slug ?? "street-food-platform",
    extra: {
      ...config.extra,
      apiBaseUrl,
      eas: { ...(config.extra?.eas ?? {}), projectId: process.env.EXPO_PROJECT_ID || config.extra?.eas?.projectId },
    },
    plugins,
    ios: {
      ...config.ios,
      infoPlist: {
        ...config.ios?.infoPlist,
        NSLocationWhenInUseUsageDescription: "Allow Namma Saapadu to find food vendors near you.",
        NSLocationAlwaysAndWhenInUseUsageDescription: "Allow Namma Saapadu to find food vendors near you.",
        // Required for Google Maps on iOS
        LSApplicationQueriesSchemes: ["googlechromes", "comgooglemaps"],
      },
    },
    android: {
      ...config.android,
      permissions: [
        "ACCESS_COARSE_LOCATION",
        "ACCESS_FINE_LOCATION",
        "ACCESS_BACKGROUND_LOCATION",
      ],
    },
  };
};
