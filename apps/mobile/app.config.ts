import type { ExpoConfig, ConfigContext } from "expo/config";

export default ({ config }: ConfigContext): ExpoConfig => {
  const apiBaseUrl = process.env.EXPO_PUBLIC_API_URL || config.extra?.apiBaseUrl || "http://10.0.2.2:8000/api/v1";
  const plugins: ExpoConfig["plugins"] = [...(config.plugins ?? [])];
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
