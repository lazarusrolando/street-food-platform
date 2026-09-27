import { useEffect } from "react";
import { ActivityIndicator, Text, View } from "react-native";
import { NavigationContainer, DefaultTheme } from "@react-navigation/native";
import { createBottomTabNavigator } from "@react-navigation/bottom-tabs";
import { createNativeStackNavigator } from "@react-navigation/native-stack";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { PersistQueryClientProvider } from "@tanstack/react-query-persist-client";
import { createAsyncStoragePersister } from "@tanstack/query-async-storage-persister";
import AsyncStorage from "@react-native-async-storage/async-storage";
import type { RootStackParamList, TabParamList } from "./src/navigation/types";
import { useAuth } from "./src/store/auth";
import { useLanguage } from "./src/i18n";
import { colors } from "./src/theme";
import { AuthScreen } from "./src/screens/AuthScreens";
import { HomeScreen, MapScreen, SearchScreen, SavedScreen, VendorScreen } from "./src/screens/DiscoveryScreens";
import { ProfileScreen, VendorDashboardScreen, CreateVendorScreen, VendorMenuScreen, VendorScheduleScreen, DeleteAccountScreen, NotificationsScreen } from "./src/screens/AccountScreens";

const queryClient = new QueryClient({ defaultOptions: { queries: { retry: 1, refetchOnWindowFocus: false, staleTime: 20_000 } } });
const persister = createAsyncStoragePersister({ storage: AsyncStorage, key: "streetfood-query-cache-v1" });
const Stack = createNativeStackNavigator<RootStackParamList>();
const Tabs = createBottomTabNavigator<TabParamList>();
const navTheme = { ...DefaultTheme, colors: { ...DefaultTheme.colors, background: colors.canvas, card: "white", primary: colors.primary, text: colors.ink, border: colors.line } };
const icons: Record<keyof TabParamList, string> = { Home: "⌂", Map: "◎", Search: "⌕", Saved: "♡", Profile: "☻" };

function MainTabs() {
  const t = useLanguage((state) => state.t);
  return <Tabs.Navigator screenOptions={({ route }) => ({
    headerShown: false,
    tabBarActiveTintColor: colors.primary,
    tabBarInactiveTintColor: colors.muted,
    tabBarLabelStyle: { fontSize: 11, fontWeight: "700", paddingBottom: 3 },
    tabBarStyle: { height: 64, paddingTop: 7, borderTopColor: colors.line, backgroundColor: "white" },
    tabBarIcon: ({ color }) => <Text style={{ color, fontSize: 23, fontWeight: "600" }}>{icons[route.name]}</Text>,
  })}>
    <Tabs.Screen name="Home" component={HomeScreen} options={{ title: t("home") }} />
    <Tabs.Screen name="Map" component={MapScreen} options={{ title: t("map") }} />
    <Tabs.Screen name="Search" component={SearchScreen} options={{ title: t("search") }} />
    <Tabs.Screen name="Saved" component={SavedScreen} options={{ title: t("saved") }} />
    <Tabs.Screen name="Profile" component={ProfileScreen} options={{ title: t("profile") }} />
  </Tabs.Navigator>;
}

function RootNavigator() {
  const ready = useAuth((state) => state.ready);
  const restore = useAuth((state) => state.restore);
  const restoreLanguage = useLanguage((state) => state.restore);
  useEffect(() => { void restore(); void restoreLanguage(); }, [restore, restoreLanguage]);
  if (!ready) return <View style={{ flex: 1, justifyContent: "center", alignItems: "center", backgroundColor: colors.canvas }}><ActivityIndicator size="large" color={colors.primary} /></View>;
  return <NavigationContainer theme={navTheme}><Stack.Navigator screenOptions={{ headerTintColor: colors.primary, headerTitleStyle: { color: colors.ink, fontWeight: "800" }, headerBackTitle: "Back", contentStyle: { backgroundColor: colors.canvas } }}>
    <Stack.Screen name="Tabs" component={MainTabs} options={{ headerShown: false }} />
    <Stack.Screen name="Vendor" component={VendorScreen} options={({ route }) => ({ title: route.params.name ?? "Vendor" })} />
    <Stack.Screen name="Login" component={AuthScreen} options={{ title: "Sign in", presentation: "modal" }} />
    <Stack.Screen name="Register" component={AuthScreen} options={{ title: "Create account", presentation: "modal" }} />
    <Stack.Screen name="VendorDashboard" component={VendorDashboardScreen} options={{ title: "Vendor dashboard" }} />
    <Stack.Screen name="CreateVendor" component={CreateVendorScreen} options={{ title: "New vendor" }} />
    <Stack.Screen name="VendorMenu" component={VendorMenuScreen} options={({ route }) => ({ title: `${route.params.name} · Menu` })} />
    <Stack.Screen name="VendorSchedule" component={VendorScheduleScreen} options={({ route }) => ({ title: `${route.params.name} · Hours` })} />
    <Stack.Screen name="DeleteAccount" component={DeleteAccountScreen} options={{ title: "Privacy" }} />
    <Stack.Screen name="Notifications" component={NotificationsScreen} options={{ title: "Notifications" }} />
  </Stack.Navigator></NavigationContainer>;
}

export default function App() {
  return <PersistQueryClientProvider client={queryClient} persistOptions={{ persister, maxAge: 12 * 60 * 60 * 1000, dehydrateOptions: {
    shouldDehydrateQuery: (query) => query.state.status === "success" && !["favorites", "favorite", "my-vendors", "notifications", "notification-preferences"].includes(String(query.queryKey[0])),
  } }}><RootNavigator /></PersistQueryClientProvider>;
}
