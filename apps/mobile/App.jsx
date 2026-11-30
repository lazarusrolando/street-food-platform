import { useEffect } from "react";
import { ActivityIndicator, Appearance, Pressable, StatusBar, Text, View } from "react-native";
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
import { AuthScreen } from "./src/screens/AuthScreens";
import { HomeScreen, MapScreen, SearchScreen, SavedScreen, VendorScreen } from "./src/screens/DiscoveryScreens";
import { ProfileScreen, VendorDashboardScreen, CreateVendorScreen, VendorMenuScreen, VendorScheduleScreen, DeleteAccountScreen, NotificationsScreen } from "./src/screens/AccountScreens";
const queryClient = new QueryClient({ defaultOptions: { queries: { retry: 1, refetchOnWindowFocus: false, staleTime: 20_000 } } });
const persister = createAsyncStoragePersister({ storage: AsyncStorage, key: "streetfood-query-cache-v1" });
const Stack = createNativeStackNavigator();
const Tabs = createBottomTabNavigator();
const icons = { Home: "⌂", Map: "◎", Search: "⌕", Saved: "♡", Profile: "☻" };
const tabLabels = { Home: "home", Map: "map", Search: "search", Saved: "saved", Profile: "profile" };

/** Tab icon that lifts and warms into a filled bubble when active. */
function TabIcon({ name, focused, color }) {
    return <View style={{ alignItems: "center", justifyContent: "center" }}>
        <View style={{
            height: 30, width: focused ? 52 : 34, borderRadius: 15,
            alignItems: "center", justifyContent: "center",
            backgroundColor: focused ? colors.primarySoft : "transparent",
        }}>
            <Text style={{ color, fontSize: 21, fontWeight: "600", includeFontPadding: false }}>{icons[name]}</Text>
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
function RootNavigator() {
    const ready = useAuth((state) => state.ready);
    const restore = useAuth((state) => state.restore);
    const restoreLanguage = useLanguage((state) => state.restore);
    const restoreTheme = useTheme((state) => state.restore);
    const resolvedTheme = useTheme((state) => state.resolved);
    const refreshSystemTheme = useTheme((state) => state.refreshSystem);
    useEffect(() => {
        void restoreApiBaseUrl().then(() => restore());
        void restoreLanguage();
        void restoreTheme();
        const subscription = Appearance.addChangeListener(refreshSystemTheme);
        return () => subscription.remove();
    }, [restore, restoreLanguage, restoreTheme, refreshSystemTheme]);
    if (!ready)
        return <View style={{ flex: 1, justifyContent: "center", alignItems: "center", backgroundColor: colors.canvas }}><ActivityIndicator size="large" color={colors.primary}/></View>;
    const navTheme = { ...DefaultTheme, dark: resolvedTheme === "dark", colors: { ...DefaultTheme.colors, background: colors.canvas, card: colors.card, primary: colors.primary, text: colors.ink, border: colors.line } };
    return <><StatusBar barStyle={resolvedTheme === "dark" ? "light-content" : "dark-content"} backgroundColor={colors.canvas}/><NavigationContainer key={resolvedTheme} theme={navTheme}><Stack.Navigator screenOptions={{ headerTintColor: colors.primary, headerStyle: { backgroundColor: colors.canvas }, headerTitleStyle: { color: colors.ink, fontWeight: "800" }, headerShadowVisible: false, headerBackTitle: "Back", contentStyle: { backgroundColor: colors.canvas } }}>
    <Stack.Screen name="Tabs" component={MainTabs} options={{ headerShown: false }}/>
    <Stack.Screen name="Vendor" component={VendorScreen} options={({ route }) => ({ title: route.params.name ?? "Vendor" })}/>
    <Stack.Screen name="Login" component={AuthScreen} options={{ title: "Sign in", presentation: "modal" }}/>
    <Stack.Screen name="Register" component={AuthScreen} options={{ title: "Create account", presentation: "modal" }}/>
    <Stack.Screen name="VendorDashboard" component={VendorDashboardScreen} options={{ title: "Vendor dashboard" }}/>
    <Stack.Screen name="CreateVendor" component={CreateVendorScreen} options={{ title: "New vendor" }}/>
    <Stack.Screen name="VendorMenu" component={VendorMenuScreen} options={({ route }) => ({ title: `${route.params.name} · Menu` })}/>
    <Stack.Screen name="VendorSchedule" component={VendorScheduleScreen} options={({ route }) => ({ title: `${route.params.name} · Hours` })}/>
    <Stack.Screen name="DeleteAccount" component={DeleteAccountScreen} options={{ title: "Privacy" }}/>
    <Stack.Screen name="Notifications" component={NotificationsScreen} options={{ title: "Notifications" }}/>
  </Stack.Navigator></NavigationContainer></>;
}
export default function App() {
    return <PersistQueryClientProvider client={queryClient} persistOptions={{ persister, maxAge: 12 * 60 * 60 * 1000, dehydrateOptions: {
                shouldDehydrateQuery: (query) => query.state.status === "success" && !["favorites", "favorite", "my-vendors", "notifications", "notification-preferences"].includes(String(query.queryKey[0])),
            } }}><RootNavigator /></PersistQueryClientProvider>;
}
