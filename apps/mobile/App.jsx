import { useEffect, useState } from "react";
import { Appearance, StatusBar, Text, View } from "react-native";
import { NavigationContainer, DefaultTheme } from "@react-navigation/native";
import { createBottomTabNavigator } from "@react-navigation/bottom-tabs";
import { createNativeStackNavigator } from "@react-navigation/native-stack";
import { QueryClient } from "@tanstack/react-query";
import { PersistQueryClientProvider } from "@tanstack/react-query-persist-client";
import { createAsyncStoragePersister } from "@tanstack/query-async-storage-persister";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useAuth } from "./src/store/auth";
import { restoreApiBaseUrl } from "./src/api/client";
import { useLanguage } from "./src/i18n";
import { useTheme } from "./src/store/theme";
import { colors, radius, shadow } from "./src/theme";
import MaterialIcon from "./src/components/MaterialIcon";
import LaunchScreen from "./src/components/LaunchScreen";
import { startupDeadline } from "./src/startupDeadline.mjs";
import { AuthScreen } from "./src/screens/AuthScreens";
import { HomeScreen, MapScreen, SearchScreen, SavedScreen, VendorScreen } from "./src/screens/DiscoveryScreens";
import FoodTrailScreen from "./src/screens/FoodTrailScreen";
import ModerationScreen from "./src/screens/ModerationScreen";
import { canModerate } from "./src/screens/moderationModel.mjs";
import { ProfileScreen, AccountSettingsScreen, VendorDashboardScreen, CreateVendorScreen, VendorMenuScreen, VendorScheduleScreen, DriverDeliveriesScreen, DeleteAccountScreen, NotificationsScreen } from "./src/screens/AccountScreens";
const queryClient = new QueryClient({ defaultOptions: { queries: { retry: 1, refetchOnWindowFocus: false, staleTime: 20_000 } } });
const persister = createAsyncStoragePersister({ storage: AsyncStorage, key: "streetfood-query-cache-v1" });
const Stack = createNativeStackNavigator();
const Tabs = createBottomTabNavigator();
const icons = { Home: "home", Map: "map", Search: "search", Saved: "favorite-border", Profile: "person-outline" };
const tabLabels = { Home: "home", Map: "map", Search: "search", Saved: "saved", Profile: "profile" };

/** Tab icon that lifts and warms into a filled bubble when active. */
function TabIcon({ name, focused, color }) {
    return <View style={{ alignItems: "center", justifyContent: "center" }}>
        <View style={{
            height: 30, width: focused ? 52 : 34, borderRadius: 15,
            alignItems: "center", justifyContent: "center",
            backgroundColor: focused ? colors.primarySoft : "transparent",
        }}>
            <MaterialIcon name={icons[name]} color={color} size={21}/>
        </View>
        <View style={{
            marginTop: 2, height: 3, width: focused ? 14 : 0, borderRadius: 2,
            backgroundColor: colors.primary,
        }} />
    </View>;
}

function MainTabs() {
    const t = useLanguage((state) => state.t);
    const order = ["Home", "Map", "Search", "Saved", "Profile"];
    return <Tabs.Navigator screenOptions={({ route }) => ({
            headerShown: false,
            tabBarActiveTintColor: colors.primary,
            tabBarInactiveTintColor: colors.muted,
            tabBarLabel: ({ focused, color }) => <Text style={{ color, fontSize: 10, fontWeight: focused ? "900" : "700", letterSpacing: 0.1, marginTop: -1 }}>{t(tabLabels[route.name])}</Text>,
            tabBarIcon: ({ focused, color }) => <TabIcon name={route.name} focused={focused} color={color} />,
            tabBarItemStyle: { paddingTop: 6 },
            tabBarStyle: {
                height: 70, paddingBottom: 8, paddingTop: 0,
                borderTopWidth: 0, backgroundColor: colors.card,
                ...shadow("high"),
            },
            tabBarBackground: () => <View style={{
                flex: 1, backgroundColor: colors.card,
                borderTopLeftRadius: radius.xl, borderTopRightRadius: radius.xl,
                borderTopWidth: 1, borderColor: colors.line,
            }} />,
        })}>
    {order.map((name, index) => {
        const Component = { Home: HomeScreen, Map: MapScreen, Search: SearchScreen, Saved: SavedScreen, Profile: ProfileScreen }[name];
        return <Tabs.Screen key={name} name={name} component={Component} options={{ title: t(tabLabels[name]) }}/>;
    })}
  </Tabs.Navigator>;
}
// Share a single restore when React remounts the startup effect.
let startup;
function prepareApp() {
    startup ??= Promise.allSettled([
        startupDeadline(signal => useLanguage.getState().restore(signal), 1800),
        startupDeadline(signal => useTheme.getState().restore(signal), 1800),
        startupDeadline(signal => restoreApiBaseUrl(signal), 1800)
            .catch(() => undefined)
            .then(() => startupDeadline(signal => useAuth.getState().restore(signal), 5200)),
    ]).then(() => {
        if (!useAuth.getState().ready) useAuth.setState({ ready: true });
    });
    return startup;
}

function RootNavigator() {
    const t = useLanguage(state => state.t);
    const [starting, setStarting] = useState(true);
    const user = useAuth((state) => state.user);
    const resolvedTheme = useTheme((state) => state.resolved);
    const refreshSystemTheme = useTheme((state) => state.refreshSystem);
    useEffect(() => {
        let mounted = true;
        void prepareApp().then(() => { if (mounted) setStarting(false); });
        const subscription = Appearance.addChangeListener(refreshSystemTheme);
        return () => { mounted = false; subscription.remove(); };
    }, [refreshSystemTheme]);
    if (starting)
        return <><StatusBar barStyle={resolvedTheme === "dark" ? "light-content" : "dark-content"} backgroundColor={colors.canvas}/><LaunchScreen label={t("loading")} /></>;
    const navTheme = { ...DefaultTheme, dark: resolvedTheme === "dark", colors: { ...DefaultTheme.colors, background: colors.canvas, card: colors.card, primary: colors.primary, text: colors.ink, border: colors.line } };
    return <><StatusBar barStyle={resolvedTheme === "dark" ? "light-content" : "dark-content"} backgroundColor={colors.canvas}/><NavigationContainer key={resolvedTheme} theme={navTheme}><Stack.Navigator screenOptions={{ headerTintColor: colors.primary, headerStyle: { backgroundColor: colors.canvas }, headerTitleStyle: { color: colors.ink, fontWeight: "800" }, headerShadowVisible: false, headerBackTitle: t("back"), contentStyle: { backgroundColor: colors.canvas } }}>
    <Stack.Screen name="Tabs" component={MainTabs} options={{ headerShown: false }}/>
    <Stack.Screen name="FoodTrail" component={FoodTrailScreen} options={{title:t("food_trail")}}/>
      <Stack.Screen name="Vendor" component={VendorScreen} options={({ route }) => ({ title: route.params.name ?? t("vendor_profile") })}/>
    <Stack.Screen name="Login" component={AuthScreen} options={{ title: t("sign_in"), presentation: "modal" }}/>
    <Stack.Screen name="Register" component={AuthScreen} options={{ title: t("create_account"), presentation: "modal" }}/>
    <Stack.Screen name="AccountSettings" component={AccountSettingsScreen} options={{ title: t("account_settings") }} />
    {user?.platform_role === "admin" && <Stack.Group>
    <Stack.Screen name="AdminDashboard" component={VendorDashboardScreen} options={{ title: t("vendor_dashboard") }} />
    <Stack.Screen name="CreateVendor" component={CreateVendorScreen} options={{ title: t("create_vendor_title") }}/>
    <Stack.Screen name="VendorMenu" component={VendorMenuScreen} options={({ route }) => ({ title: [route.params.name, t("menu")].filter(Boolean).join(" · ") })}/>
    <Stack.Screen name="VendorSchedule" component={VendorScheduleScreen} options={({ route }) => ({ title: [route.params.name, t("weekly_schedule")].filter(Boolean).join(" · ") })}/>
    </Stack.Group>}
    {canModerate(user?.platform_role) && <Stack.Screen name="Moderation" component={ModerationScreen} options={{title:t("moderation_title")}}/>}
    {user && <Stack.Screen name="DriverDeliveries" component={DriverDeliveriesScreen} options={{title:t("driver_deliveries")}}/>}
    {user && <Stack.Screen name="DeleteAccount" component={DeleteAccountScreen} options={{ title: t("privacy") }}/>}
    {user && <Stack.Screen name="Notifications" component={NotificationsScreen} options={{ title: t("notifications_title") }}/>}
  </Stack.Navigator></NavigationContainer></>;
}
export default function App() {
    return <PersistQueryClientProvider client={queryClient} persistOptions={{ persister, buster: "admin-dashboard-v2", maxAge: 12 * 60 * 60 * 1000, dehydrateOptions: {
                shouldDehydrateQuery: (query) => query.state.status === "success" && !["favorites", "favorite", "my-vendors", "vendor-orders", "my-orders", "driver-shops", "driver-deliveries", "delivery-tracking", "delivery-road-route", "notifications", "notification-preferences"].includes(String(query.queryKey[0])),
            } }}><RootNavigator /></PersistQueryClientProvider>;
}
