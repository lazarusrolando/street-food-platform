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
  if (process.env.ANDROID_MAPS_API_KEY) {
    plugins.push(["react-native-maps", { androidGoogleMapsApiKey: process.env.ANDROID_MAPS_API_KEY }]);
  }
  return {
    ...config,
    name: config.name ?? "Namma Saapadu",
    slug: config.slug ?? "street-food-platform",
    version: config.version ?? "0.1.0",
    extra: {
      ...config.extra,
      apiBaseUrl,
      eas: { ...(config.extra?.eas ?? {}), projectId: process.env.EXPO_PROJECT_ID || config.extra?.eas?.projectId },
    },
    plugins,
  };
};
