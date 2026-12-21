import { Platform } from "react-native";
import Constants from "expo-constants";
import * as Notifications from "expo-notifications";
import * as SecureStore from "expo-secure-store";
import { api } from "./client";

const projectId = Constants.expoConfig?.extra?.eas?.projectId ?? Constants.easConfig?.projectId;

// Only enable this after the native push credentials and delivery worker are configured.
export const devicePushConfigured = (Platform.OS === "android" || Platform.OS === "ios") &&
  process.env.EXPO_PUBLIC_ENABLE_PUSH_NOTIFICATIONS === "true" && Boolean(projectId);

export async function enablePushNotifications(): Promise<void> {
  if (!devicePushConfigured || !projectId) throw new Error("Phone push alerts are not configured for this build.");
  if (Platform.OS === "android") {
    await Notifications.setNotificationChannelAsync("vendor-updates", {
      name: "Vendor updates", importance: Notifications.AndroidImportance.DEFAULT,
    });
  }
  const existing = await Notifications.getPermissionsAsync();
  const permission = existing.status === "granted" ? existing : await Notifications.requestPermissionsAsync();
  if (permission.status !== "granted") throw new Error("Notification permission was not granted.");
  const token = (await Notifications.getExpoPushTokenAsync({ projectId })).data;
  await api.put("/notifications/device", { token, platform: Platform.OS === "ios" ? "ios" : "android" });
  await SecureStore.setItemAsync("expo_push_token", token);
}
