import { Platform } from "react-native";
import Constants from "expo-constants";
import * as Notifications from "expo-notifications";
import * as SecureStore from "expo-secure-store";
import { api } from "./client";

export async function enablePushNotifications(): Promise<void> {
  if (Platform.OS === "android") {
    await Notifications.setNotificationChannelAsync("vendor-updates", {
      name: "Vendor updates", importance: Notifications.AndroidImportance.DEFAULT,
    });
  }
  const existing = await Notifications.getPermissionsAsync();
  const permission = existing.status === "granted" ? existing : await Notifications.requestPermissionsAsync();
  if (permission.status !== "granted") throw new Error("Notification permission was not granted.");
  const projectId = Constants.expoConfig?.extra?.eas?.projectId ?? Constants.easConfig?.projectId;
  if (!projectId) throw new Error("Push notifications need an Expo project ID. Set EXPO_PROJECT_ID in the mobile environment.");
  const token = (await Notifications.getExpoPushTokenAsync({ projectId })).data;
  await api.put("/notifications/device", { token, platform: Platform.OS === "ios" ? "ios" : "android" });
  await SecureStore.setItemAsync("expo_push_token", token);
}
