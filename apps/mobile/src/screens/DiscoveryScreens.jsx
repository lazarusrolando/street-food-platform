import { useEffect, useRef, useState } from "react";
import { Alert, Animated, Easing, Linking, Pressable, ScrollView, Text, TextInput, View } from "react-native";
import { Marker } from "react-native-maps";
import ClusteredMapView from "react-native-map-clustering";
import * as Location from "expo-location";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { api, errorMessage } from "../api/client";
import { useAuth } from "../store/auth";
import { Button, Card, Chip, Field, Heading, Loading, Notice, Page, Pill, PressableScale, Reveal, SectionLabel, Skeleton, useReducedMotion } from "../components/UI";
import { colors, radius, shadow, space } from "../theme";
import { useLanguage } from "../i18n";
const initialRegion = { latitude: 13.0358, longitude: 80.2676, latitudeDelta: 0.035, longitudeDelta: 0.035 };
const defaultArea = { name: "Mandaveli, Chennai", latitude: initialRegion.latitude, longitude: initialRegion.longitude };
const areaPresets = [
    { name: "Mandaveli, Chennai", latitude: 13.0358, longitude: 80.2676 },
    { name: "T. Nagar, Chennai", latitude: 13.0418, longitude: 80.2341 },
    { name: "Indiranagar, Bengaluru", latitude: 12.9784, longitude: 77.6408 },
    { name: "Fort Kochi", latitude: 9.9658, longitude: 76.2421 },
];
function useNearby() {
    const [point, setPoint] = useState({ latitude: initialRegion.latitude, longitude: initialRegion.longitude });
    const [area, setArea] = useState(defaultArea.name);
    const [radius, setRadius] = useState(2000);
    const nearby = useQuery({
        queryKey: ["nearby", point.latitude, point.longitude, radius],
        queryFn: async () => (await api.get("/vendors/nearby", { params: { ...point, radius_meters: radius, limit: 100 } })).data,
        staleTime: 30_000,
    });
    const chooseArea = (next) => { setArea(next.name); setPoint({ latitude: next.latitude, longitude: next.longitude }); };
    const locateMe = async () => {
        const permission = await Location.requestForegroundPermissionsAsync();
        if (permission.status !== "granted")
            return Alert.alert("Location is off", "Choose an area manually, or allow location while using the app.");
        const result = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
        setArea("Near me");
        setPoint({ latitude: result.coords.latitude, longitude: result.coords.longitude });
    };
    return { ...nearby, point, area, radius, setRadius, chooseArea, locateMe };
}
const dishTints = [
    { wash: "#FCEBD8", glyph: "🥞" },
    { wash: "#F2F1D6", glyph: "🍛" },
    { wash: "#F7E7DE", glyph: "🥣" },
    { wash: "#F6E9CF", glyph: "🍵" },
];

function tintFor(name) {
    const hash = (name ?? "").split("").reduce((sum, char) => sum + char.charCodeAt(0), 0);
    return dishTints[hash % dishTints.length];
}

/** Soft pulse behind the "open" dot so active vendors read at a glance. */
function LiveDot({ live }) {
    const reduced = useReducedMotion();
    const pulse = useRef(new Animated.Value(0)).current;
    useEffect(() => {
        if (!live || reduced)
            return;
        const loop = Animated.loop(Animated.sequence([
            Animated.timing(pulse, { toValue: 1, duration: 1300, easing: Easing.out(Easing.quad), useNativeDriver: true }),
            Animated.timing(pulse, { toValue: 0, duration: 700, easing: Easing.in(Easing.quad), useNativeDriver: true }),
        ]));
        loop.start();
        return () => loop.stop();
    }, [live, pulse, reduced]);
    return <View style={{ height: 14, width: 14, alignItems: "center", justifyContent: "center" }}>
        {live ? <Animated.View style={{
            position: "absolute", height: 14, width: 14, borderRadius: 7, backgroundColor: colors.green,
            opacity: pulse.interpolate({ inputRange: [0, 1], outputRange: [0.32, 0] }),
            transform: [{ scale: pulse.interpolate({ inputRange: [0, 1], outputRange: [0.6, 1.25] }) }],
        }} /> : null}
        <View style={{ height: 7, width: 7, borderRadius: 4, backgroundColor: live ? colors.green : colors.muted }} />
    </View>;
}

function VendorCard({ vendor, onPress, index = 0 }) {
    const distance = vendor.distance_meters < 1000 ? `${Math.round(vendor.distance_meters)} m` : `${(vendor.distance_meters / 1000).toFixed(1)} km`;
    const age = Math.max(0, Math.floor((Date.now() - new Date(vendor.location_updated_at).getTime()) / 60_000));
    const live = vendor.status === "open";
    const tint = tintFor(vendor.name);
    return <Card onPress={onPress} entrance index={index} style={{ padding: 0, overflow: "hidden" }}>
      <View style={{ height: 96, backgroundColor: tint.wash, alignItems: "center", justifyContent: "center", position: "relative" }}>
        <View style={{ position: "absolute", height: 150, width: 150, borderRadius: 75, borderWidth: 1, borderColor: "#FFFFFF70" }} />
        <View style={{ position: "absolute", height: 96, width: 96, borderRadius: 48, borderWidth: 1, borderColor: "#FFFFFF90" }} />
        <View style={{ height: 58, width: 58, borderRadius: 29, backgroundColor: "#FFFDF7", alignItems: "center", justifyContent: "center", ...shadow("low") }}>
          <Text style={{ fontSize: 28 }}>{tint.glyph}</Text>
        </View>
        <View style={{ position: "absolute", left: 12, bottom: 12, backgroundColor: "#FFFDF7E6", borderRadius: radius.pill, paddingHorizontal: 10, paddingVertical: 4 }}>
          <Text style={{ color: colors.inkSoft, fontSize: 9.5, fontWeight: "800", letterSpacing: 0.8, textTransform: "uppercase" }}>{vendor.vendor_type.replaceAll("_", " ")}</Text>
        </View>
        <View style={{ position: "absolute", right: 12, top: 12, backgroundColor: "#FFFDF7E6", borderRadius: radius.pill, paddingHorizontal: 10, paddingVertical: 5 }}>
          <Text style={{ color: colors.inkSoft, fontSize: 10, fontWeight: "800" }}>{distance}</Text>
        </View>
      </View>
      <View style={{ padding: 16 }}>
        <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 10 }}>
          <Text style={{ flex: 1, color: colors.ink, fontSize: 18, fontWeight: "900", letterSpacing: -0.35 }} numberOfLines={1}>{vendor.name}</Text>
          <LiveDot live={live} />
        </View>
        <Text style={{ color: colors.inkSoft, fontSize: 13, marginTop: 8, lineHeight: 19 }} numberOfLines={2}>{vendor.location_label || `Pin: ${vendor.latitude.toFixed(5)}, ${vendor.longitude.toFixed(5)}`}</Text>
        <Text style={{ color: colors.muted, fontSize: 11.5, marginTop: 6 }}>{vendor.location_freshness === "live" && age <= 30 ? `Live · updated ${age < 1 ? "just now" : `${age} min ago`}` : vendor.location_freshness === "live" ? `Last shared ${age} min ago · stale` : vendor.location_freshness === "scheduled" ? "Scheduled location" : "Fixed location"}{vendor.accuracy_m ? ` · GPS ±${vendor.accuracy_m} m` : ""}</Text>
        <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", borderTopWidth: 1, borderTopColor: colors.line, marginTop: 14, paddingTop: 12 }}>
          <Pill text={live ? "Open now" : vendor.status.replaceAll("_", " ")} positive={live} />
          <Text style={{ color: colors.primary, fontWeight: "800", fontSize: 12 }}>View profile →</Text>
        </View>
      </View>
    </Card>;
}

/** Large tappable search entry that looks like a real search field. */
function SearchEntry({ hint, onPress }) {
    return <PressableScale onPress={onPress} accessibilityLabel={hint}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 10, backgroundColor: colors.card, borderColor: colors.line, borderWidth: 1.5, borderRadius: radius.lg, paddingHorizontal: 15, height: 56, ...shadow("low") }}>
            <Text style={{ fontSize: 18, color: colors.primary, lineHeight: 22 }}>⌕</Text>
            <Text style={{ flex: 1, color: colors.muted, fontSize: 15, lineHeight: 22 }}>{hint}</Text>
            <View style={{ backgroundColor: colors.primary, borderRadius: radius.sm, paddingHorizontal: 14, paddingVertical: 6, justifyContent: "center", alignItems: "center" }}>
                <Text style={{ color: "white", fontSize: 12, fontWeight: "800", lineHeight: 16 }}>Search</Text>
            </View>
        </View>
    </PressableScale>;
}

export function HomeScreen({ navigation }) {
    const n = useNearby();
    const t = useLanguage((state) => state.t);
    const jumpToSearch = () => navigation.navigate("Search");
    return <Page><ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: 36 }}>
    <Reveal>
      <View style={{ marginBottom: 20 }}>
        <Text style={{ color: colors.muted, fontSize: 10.5, fontWeight: "800", letterSpacing: 1.6 }}>{t("food_close").toLocaleUpperCase()}</Text>
        <Text style={{ color: colors.ink, fontSize: 32, fontWeight: "900", marginTop: 8, letterSpacing: -0.9, lineHeight: 38 }}>{t("whats_cooking")}</Text>
        <PressableScale onPress={n.locateMe} accessibilityLabel="Change area">
          <View style={{ flexDirection: "row", alignItems: "center", gap: 8, marginTop: 12, alignSelf: "flex-start", backgroundColor: colors.paleOrange, borderRadius: radius.pill, paddingHorizontal: 14, paddingVertical: 9 }}>
            <Text style={{ color: colors.primary, fontSize: 14, fontWeight: "800" }}>⌖</Text>
            <Text style={{ color: colors.primaryDark, fontSize: 13.5, fontWeight: "700" }}>{n.area}</Text>
            <Text style={{ color: colors.primary, fontSize: 12, fontWeight: "800" }}>· Change</Text>
          </View>
        </PressableScale>
      </View>
    </Reveal>

    <Reveal index={1} style={{ marginBottom: 18 }}><SearchEntry hint={t("search_hint")} onPress={jumpToSearch} /></Reveal>

    <Reveal index={2}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 10, paddingBottom: 18, paddingLeft: 2 }}>
        {areaPresets.map((a) => <Chip key={a.name} label={a.name.split(",")[0]} active={n.area === a.name} onPress={() => n.chooseArea(a)} />)}
      </ScrollView>
    </Reveal>

    <Reveal index={3}>
      <View style={{ marginBottom: 22 }}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingLeft: 2 }}>
          {[500, 1000, 2000, 5000].map((meters) => <Chip key={meters} label={meters < 1000 ? `${meters} m` : `${meters / 1000} km`} active={n.radius === meters} onPress={() => n.setRadius(meters)} />)}
        </ScrollView>
      </View>
    </Reveal>

    <SectionLabel>{t("nearby")}</SectionLabel>
    <Heading title={t("nearby")} subtitle="Small spots worth knowing about" action={<PressableScale onPress={() => navigation.navigate("Map")} accessibilityLabel={t("map")}><View style={{ flexDirection: "row", alignItems: "center", gap: 4, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.line, borderRadius: radius.pill, paddingHorizontal: 14, paddingVertical: 9 }}>
      <Text style={{ color: colors.primary, fontWeight: "800", fontSize: 13 }}>{t("map")}</Text>
      <Text style={{ color: colors.primary, fontSize: 13 }}>›</Text>
    </View></PressableScale>}/>
    {n.isLoading ? <View>{[0, 1, 2].map((key) => <Skeleton key={key} height={200} />)}</View> : n.isError ? <Notice text={errorMessage(n.error)} onRetry={() => n.refetch()}/> : n.data?.length ? n.data.slice(0, 10).map((v, index) => <VendorCard key={v.id} vendor={v} index={index} onPress={() => navigation.navigate("Vendor", { vendorId: v.id, name: v.name })}/>) : <Notice text="No vendors in this area yet. Try another neighbourhood."/>}
  </ScrollView></Page>;
}
export function MapScreen({ navigation }) {
    const n = useNearby();
    const liveCount = n.data?.filter((v) => v.status === "open" && v.location_freshness === "live").length ?? 0;
    const region = { ...n.point, latitudeDelta: 0.035, longitudeDelta: 0.035 };
    return <View style={{ flex: 1, backgroundColor: colors.canvas }}>
    <ClusteredMapView style={{ flex: 1 }} region={region} onRegionChangeComplete={(r) => n.chooseArea({ name: "Map area", latitude: r.latitude, longitude: r.longitude })} showsUserLocation>
      {n.data?.map((v) => {
            const age = Math.max(0, Math.floor((Date.now() - new Date(v.location_updated_at).getTime()) / 60_000));
            const freshness = v.location_freshness === "live" && age <= 30 ? `Live updated ${age} min ago` : v.location_freshness === "live" ? `Stale, last shared ${age} min ago` : v.location_freshness === "scheduled" ? "Scheduled location" : "Fixed location";
            return <Marker key={v.id} coordinate={{ latitude: v.latitude, longitude: v.longitude }} title={v.name} description={`${v.location_label || `${v.latitude.toFixed(5)}, ${v.longitude.toFixed(5)}`} · ${Math.round(v.distance_meters)} m · ${freshness} · ${v.status}`} onCalloutPress={() => navigation.navigate("Vendor", { vendorId: v.id, name: v.name })} pinColor={v.status === "open" ? colors.primary : colors.muted}/>;
        })}
    </ClusteredMapView>
    <View style={{ position: "absolute", top: 14, left: 16, right: 16 }}>
      <Reveal>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 12, backgroundColor: colors.card, borderRadius: radius.lg, padding: 14, ...shadow("mid") }}>
          <View style={{ height: 38, width: 38, borderRadius: 19, backgroundColor: colors.primarySoft, alignItems: "center", justifyContent: "center" }}><Text style={{ fontSize: 18 }}>⌖</Text></View>
          <View style={{ flex: 1 }}>
            <Text style={{ color: colors.ink, fontWeight: "900", fontSize: 15 }} numberOfLines={1}>Food around {n.area}</Text>
            <Text style={{ color: colors.muted, fontSize: 12, marginTop: 2 }}>{n.data?.length ?? 0} places · {liveCount} live now</Text>
          </View>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
            <LiveDot live={liveCount > 0} />
            <Text style={{ color: liveCount > 0 ? colors.green : colors.muted, fontSize: 10.5, fontWeight: "800", letterSpacing: 0.5 }}>{liveCount > 0 ? "LIVE" : "STATIC"}</Text>
          </View>
        </View>
      </Reveal>
    </View>
    <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ position: "absolute", left: 0, right: 0, bottom: 100 }} contentContainerStyle={{ paddingHorizontal: 16, gap: 10, paddingBottom: 8 }}>
      {[500, 1000, 2000, 5000].map((meters) => <Chip key={meters} label={meters < 1000 ? `${meters} m` : `${meters / 1000} km`} active={n.radius === meters} onPress={() => n.setRadius(meters)} />)}
    </ScrollView>
    <PressableScale onPress={n.locateMe} accessibilityLabel="Recentre on my location">
      <View style={{ position: "absolute", right: 16, bottom: 100, backgroundColor: colors.card, width: 52, height: 52, alignItems: "center", justifyContent: "center", borderRadius: 26, ...shadow("high") }}><Text style={{ fontSize: 22 }}>⌖</Text></View>
    </PressableScale>
    {n.isError ? <View style={{ position: "absolute", left: 16, right: 16, bottom: 100 }}><Notice text="Map results couldn't load. Check your connection." onRetry={() => n.refetch()}/></View> : null}
  </View>;
}
export function SearchScreen({ navigation }) {
    const [text, setText] = useState("");
    const [maxPrice, setMaxPrice] = useState(null);
    const [availability, setAvailability] = useState(null);
    const n = useNearby();
    const q = useQuery({
        queryKey: ["search", text, n.point, maxPrice, availability], enabled: text.trim().length >= 2,
        queryFn: async () => (await api.get("/search", { params: { q: text.trim(), latitude: n.point.latitude, longitude: n.point.longitude, max_price: maxPrice ?? undefined, availability: availability ?? undefined, limit: 40 } })).data,
    });
    const filtered = Boolean(maxPrice || availability);
    return <Page><Heading title="Find your craving" subtitle="Search by dish, vendor, cuisine or area"/>
    <View style={{ flexDirection: "row", alignItems: "center", gap: 12, backgroundColor: colors.card, borderColor: colors.line, borderWidth: 1.5, borderRadius: radius.lg, paddingHorizontal: 16, marginBottom: 16, ...shadow("low") }}>
      <Text style={{ fontSize: 18, color: colors.primary, lineHeight: 24 }}>⌕</Text>
      <TextInput value={text} onChangeText={setText} placeholder="Try 'masala dosa'" placeholderTextColor={colors.muted} autoFocus style={{ flex: 1, minHeight: 52, color: colors.ink, fontSize: 15, lineHeight: 22 }}/>
      {text ? <Pressable onPress={() => setText("")} accessibilityLabel="Clear search" hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}><Text style={{ color: colors.muted, fontSize: 20, lineHeight: 24 }}>×</Text></Pressable> : null}
    </View>
    <View style={{ flexDirection: "row", gap: 8, marginBottom: 20, alignItems: "center", flexWrap: "wrap" }}>
      <Chip label="Under ₹50" active={maxPrice === 50} onPress={() => setMaxPrice(maxPrice === 50 ? null : 50)} />
      <Chip label="Open now" active={availability === "open"} onPress={() => setAvailability(availability === "open" ? null : "open")} />
      {filtered ? <Pressable onPress={() => { setMaxPrice(null); setAvailability(null); }} style={{ paddingHorizontal: 10, paddingVertical: 8, backgroundColor: colors.primarySoft, borderRadius: radius.pill }}><Text style={{ color: colors.primary, fontSize: 12, fontWeight: "800" }}>Reset filters</Text></Pressable> : null}
    </View>
    {text.length < 2 ? <Notice text="Search for a dish or neighbourhood to get started."/> : q.isLoading ? <View>{[0, 1, 2].map((key) => <Skeleton key={key} height={90} />)}</View> : q.isError ? <Notice text={errorMessage(q.error)} onRetry={() => q.refetch()}/> : q.data?.length ? <ScrollView contentContainerStyle={{ paddingBottom: space.md }}>{q.data.map((result, i) => <Card key={`${result.result_type}-${result.vendor_id}-${result.menu_item_id ?? i}`} entrance index={i} onPress={() => navigation.navigate("Vendor", { vendorId: result.vendor_id, name: result.vendor_name })}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
        <View style={{ height: 44, width: 44, borderRadius: 22, backgroundColor: tintFor(result.vendor_name).wash, alignItems: "center", justifyContent: "center" }}>
          <Text style={{ fontSize: 20 }}>{tintFor(result.vendor_name).glyph}</Text>
        </View>
        <View style={{ flex: 1 }}>
          <Text style={{ fontSize: 17, fontWeight: "900", color: colors.ink, letterSpacing: -0.3 }} numberOfLines={1}>{result.menu_item_name || result.vendor_name}</Text>
          <Text style={{ color: colors.muted, marginTop: 4, fontSize: 13 }} numberOfLines={1}>{result.menu_item_name ? `${result.vendor_name} · ₹${result.price}` : result.vendor_type.replaceAll("_", " ")}{result.distance_meters != null ? ` · ${Math.round(result.distance_meters)} m` : ""}</Text>
        </View>
        <View style={{ alignItems: "flex-end", gap: 6 }}>
          <LiveDot live={result.status === "open"} />
          <Text style={{ color: result.status === "open" ? colors.green : colors.muted, fontSize: 10, fontWeight: "900", letterSpacing: 0.6 }}>{result.status.replaceAll("_", " ").toUpperCase()}</Text>
        </View>
      </View>
    </Card>)}</ScrollView> : <Notice text="No matching vendors yet. Try another spelling or dish."/>}
  </Page>;
}
export function SavedScreen({ navigation }) {
    const auth = useAuth();
    const favorites = useQuery({ queryKey: ["favorites"], queryFn: async () => (await api.get("/favorites")).data, enabled: !!auth.user });
    if (!auth.user)
        return <Page><Heading title="Your saved places" subtitle="Sign in to keep your neighbourhood favourites."/><Button title="Sign in" onPress={() => navigation.navigate("Login")}/></Page>;
    return <Page><Heading title="Saved places" subtitle="Your personal list of local favourites"/>{favorites.isLoading ? <View>{[0, 1].map((key) => <Skeleton key={key} height={84} />)}</View> : favorites.isError ? <Notice text={errorMessage(favorites.error)} onRetry={() => favorites.refetch()}/> : favorites.data?.length ? <ScrollView contentContainerStyle={{ paddingBottom: space.md }}>{favorites.data.map((v, index) => <Card key={v.id} entrance index={index} onPress={() => navigation.navigate("Vendor", { vendorId: v.id, name: v.name })}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
        <View style={{ height: 44, width: 44, borderRadius: 22, backgroundColor: tintFor(v.name).wash, alignItems: "center", justifyContent: "center" }}><Text style={{ fontSize: 20 }}>{tintFor(v.name).glyph}</Text></View>
        <View style={{ flex: 1 }}>
          <Text style={{ color: colors.ink, fontSize: 17, fontWeight: "900", letterSpacing: -0.3 }}>{v.name}</Text>
          <Text style={{ color: colors.muted, marginTop: 4, fontSize: 13, textTransform: "capitalize" }}>{v.vendor_type.replaceAll("_", " ")} · {v.status.replaceAll("_", " ")}</Text>
        </View>
        <Text style={{ color: colors.primary, fontSize: 20 }}>♥</Text>
      </View>
    </Card>)}</ScrollView> : <Notice text="Your saved vendors will show up here."/>}</Page>;
}
export function VendorScreen({ route, navigation }) {
    const { vendorId } = route.params;
    const user = useAuth((s) => s.user);
    const cache = useQueryClient();
    const [cart, setCart] = useState({});
    const [fulfillment, setFulfillment] = useState("pickup");
    const [deliveryAddress, setDeliveryAddress] = useState("");
    const [deliveryLatitude, setDeliveryLatitude] = useState("");
    const [deliveryLongitude, setDeliveryLongitude] = useState("");
    const [orderNote, setOrderNote] = useState("");
    const [ordering, setOrdering] = useState(false);
    const vendor = useQuery({ queryKey: ["vendor", vendorId], queryFn: async () => (await api.get(`/vendors/${vendorId}`)).data });
    const menu = useQuery({ queryKey: ["menu", vendorId], queryFn: async () => (await api.get(`/vendors/${vendorId}/menu`)).data });
    const location = useQuery({ queryKey: ["vendor-location", vendorId], queryFn: async () => (await api.get(`/vendors/${vendorId}/location`)).data });
    const ratings = useQuery({ queryKey: ["ratings", vendorId], queryFn: async () => (await api.get(`/vendors/${vendorId}/ratings`)).data });
    const reviews = useQuery({ queryKey: ["reviews", vendorId], queryFn: async () => (await api.get(`/vendors/${vendorId}/reviews`)).data });
    const cartItems = (menu.data ?? []).filter((item) => (cart[item.id] ?? 0) > 0 && item.is_available);
    const subtotal = cartItems.reduce((sum, item) => sum + Number(item.price) * (cart[item.id] ?? 0), 0);
    const deliveryFee = fulfillment === "delivery" ? Number(vendor.data?.delivery_fee ?? 0) : 0;
    const itemCount = cartItems.reduce((sum, item) => sum + (cart[item.id] ?? 0), 0);
    const locationAge = location.data ? Math.max(0, Math.floor((Date.now() - new Date(location.data.recorded_at).getTime()) / 60_000)) : null;
    const locationStale = location.data?.freshness === "stale" || (location.data?.location_type === "live" && (locationAge ?? 0) > 30);
    const saved = useQuery({ queryKey: ["favorite", vendorId], queryFn: async () => {
            const list = (await api.get("/favorites")).data;
            return list.some((item) => item.id === vendorId);
        }, enabled: !!user });
    const toggleSave = async () => {
        if (!user)
            return Alert.alert("Sign in to save", "Create an account to keep this vendor in your saved list.");
        try {
            saved.data ? await api.delete(`/favorites/${vendorId}`) : await api.put(`/favorites/${vendorId}`);
            await cache.invalidateQueries({ queryKey: ["favorite", vendorId] });
            await cache.invalidateQueries({ queryKey: ["favorites"] });
        }
        catch (err) {
            Alert.alert("Couldn't update saved places", errorMessage(err));
        }
    };
    const directions = async () => {
        const point = location.data ?? await api.get(`/vendors/${vendorId}/location`).then((response) => response.data).catch(() => null);
        if (!point)
            return Alert.alert("Location unavailable", "This vendor has not shared a location yet.");
        const openMap = () => Linking.openURL(`https://www.google.com/maps/dir/?api=1&destination=${point.latitude},${point.longitude}`).catch(() => Alert.alert("Couldn't open maps"));
        if (point.freshness === "stale" || (point.location_type === "live" && (Date.now() - new Date(point.recorded_at).getTime()) > 30 * 60_000))
            return Alert.alert("Location may be out of date", `Last shared ${new Date(point.recorded_at).toLocaleString()}. Check before travelling.`, [{ text: "Cancel", style: "cancel" }, { text: "Open directions", onPress: openMap }]);
        openMap();
    };
    const useDeliveryLocation = async () => {
        try {
            const permission = await Location.requestForegroundPermissionsAsync();
            if (permission.status !== "granted")
                throw new Error("Allow location or enter coordinates manually.");
            const point = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High });
            setDeliveryLatitude(point.coords.latitude.toFixed(6));
            setDeliveryLongitude(point.coords.longitude.toFixed(6));
        }
        catch (error) {
            Alert.alert("Delivery location unavailable", errorMessage(error));
        }
    };
    const placeOrder = async () => {
        if (!user)
            return navigation.navigate("Login");
        if (!itemCount)
            return;
        if (fulfillment === "delivery" && (deliveryAddress.trim().length < 5 || !deliveryLatitude || !deliveryLongitude))
            return Alert.alert("Add your delivery details", "Enter your address and share or enter its coordinates.");
        setOrdering(true);
        try {
            const response = await api.post("/orders", {
                vendor_id: vendorId, fulfillment_type: fulfillment,
                payment_method: fulfillment === "delivery" ? "cash_on_delivery" : "pay_at_vendor",
                delivery_address: fulfillment === "delivery" ? deliveryAddress.trim() : null,
                delivery_latitude: fulfillment === "delivery" ? Number(deliveryLatitude) : null,
                delivery_longitude: fulfillment === "delivery" ? Number(deliveryLongitude) : null,
                customer_note: orderNote.trim() || null,
                items: cartItems.map((item) => ({ menu_item_id: item.id, quantity: cart[item.id] })),
            });
            setCart({});
            setOrderNote("");
            Alert.alert("Order placed", `Order #${response.data.id.slice(0, 8)} · ${fulfillment} · ₹${Number(response.data.total).toFixed(0)}`);
            await cache.invalidateQueries({ queryKey: ["my-orders"] });
        }
        catch (error) {
            Alert.alert("Couldn't place order", errorMessage(error));
        }
        finally {
            setOrdering(false);
        }
    };
    if (vendor.isLoading)
        return <Loading />;
    if (!vendor.data)
        return <Page><Notice text={errorMessage(vendor.error)} onRetry={() => vendor.refetch()}/></Page>;
    return <Page><ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: 34 }}>
    <View style={{ alignItems: "center", paddingTop: 6 }}>
      <View style={{ height: 78, width: 78, borderRadius: 39, backgroundColor: tintFor(vendor.data.name).wash, alignItems: "center", justifyContent: "center", ...shadow("mid") }}>
        <Text style={{ fontSize: 38 }}>{tintFor(vendor.data.name).glyph}</Text>
      </View>
    </View>
    <Text style={{ color: colors.ink, fontSize: 28, fontWeight: "900", marginTop: 14, letterSpacing: -0.8, textAlign: "center" }}>{vendor.data.name}</Text>
    <Text style={{ color: colors.muted, marginTop: 6, textTransform: "capitalize", textAlign: "center", fontSize: 13 }}>{vendor.data.vendor_type.replaceAll("_", " ")} · {vendor.data.verification_level.replaceAll("_", " ")}</Text>
    <View style={{ flexDirection: "row", gap: 8, marginVertical: 15, justifyContent: "center" }}><Pill text={vendor.data.status.replaceAll("_", " ")} positive={vendor.data.status === "open"}/>{ratings.data?.review_count ? <Pill text={`★ ${ratings.data.food_rating} · ${ratings.data.review_count} reviews`} tone="green"/> : null}</View>
    {vendor.data.description ? <Text style={{ color: colors.inkSoft, lineHeight: 23, marginBottom: 16, textAlign: "center", fontSize: 14 }}>{vendor.data.description}</Text> : null}
    <Card style={{ flexDirection: "row", alignItems: "flex-start", gap: 11 }}>
      <View style={{ height: 32, width: 32, borderRadius: 16, backgroundColor: colors.primarySoft, alignItems: "center", justifyContent: "center" }}><Text style={{ fontSize: 15 }}>⌖</Text></View>
      <View style={{ flex: 1 }}><Text style={{ color: colors.ink, fontWeight: "800", fontSize: 13.5 }}>{locationStale ? "Last shared location · stale" : location.data?.location_type === "live" ? "Live location" : location.data?.location_type === "fixed" ? "Fixed location" : location.data?.location_type === "scheduled" ? "Scheduled location" : "Location not shared"}</Text>{location.data ? <><Text style={{ color: colors.inkSoft, fontSize: 12, marginTop: 4, lineHeight: 18 }}>{location.data.label || `${Number(location.data.latitude).toFixed(5)}, ${Number(location.data.longitude).toFixed(5)}`}</Text><Text style={{ color: colors.muted, fontSize: 11, marginTop: 3 }}>{`Updated ${new Date(location.data.recorded_at).toLocaleString()}${location.data.accuracy_m ? ` · GPS ±${location.data.accuracy_m} m` : ""}`}</Text></> : <Text style={{ color: colors.muted, fontSize: 12, marginTop: 3 }}>{location.isLoading ? "Loading vendor location…" : "The vendor has not added a location yet."}</Text>}</View>
    </Card>
    <View style={{ flexDirection: "row", gap: 10, marginBottom: 22 }}><View style={{ flex: 1 }}><Button title="Get directions" onPress={directions}/></View><View style={{ flex: 1 }}><Button title={saved.data ? "♥ Saved" : "♡ Save"} secondary onPress={toggleSave}/></View></View>
    <SectionLabel>On the menu</SectionLabel>
    <Heading title="Menu" subtitle="Prices shown in Indian rupees"/>
    {menu.isLoading ? <View>{[0, 1, 2].map((key) => <Skeleton key={key} height={82} />)}</View> : menu.data?.length ? menu.data.map((item, index) => <Reveal key={item.id} index={index}>
      <View style={{ backgroundColor: colors.card, borderColor: colors.line, borderWidth: 1, borderRadius: radius.lg, padding: 14, marginBottom: 11, flexDirection: "row", justifyContent: "space-between", alignItems: "center", ...shadow("low") }}>
        <View style={{ flex: 1, paddingRight: 12 }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
            <Text style={{ color: colors.ink, fontSize: 15.5, fontWeight: "800", letterSpacing: -0.2 }}>{item.name}</Text>
            {item.is_vegetarian ? <View style={{ borderWidth: 1.5, borderColor: colors.green, borderRadius: 3, padding: 2 }}><View style={{ height: 5, width: 5, borderRadius: 3, backgroundColor: colors.green }} /></View> : null}
            {item.is_house_special ? <View style={{ backgroundColor: colors.saffronSoft, borderRadius: radius.pill, paddingHorizontal: 7, paddingVertical: 2 }}><Text style={{ color: "#9A6416", fontSize: 9, fontWeight: "900", letterSpacing: 0.5 }}>★ SPECIAL</Text></View> : null}
          </View>
          {item.description ? <Text style={{ color: colors.muted, marginTop: 5, fontSize: 12.5, lineHeight: 18 }}>{item.description}</Text> : null}
          <Text style={{ color: colors.muted, fontSize: 11.5, marginTop: 6 }}>Ready in about {item.prep_time_minutes} min{item.serving_size ? ` · ${item.serving_size}` : ""}</Text>
          {!item.is_available ? <Text style={{ color: colors.error, marginTop: 5, fontWeight: "800", fontSize: 12 }}>Sold out</Text> : null}
        </View>
        <View style={{ alignItems: "flex-end", gap: 9 }}>
          <Text style={{ color: colors.primary, fontWeight: "900", fontSize: 16 }}>₹{Number(item.price).toFixed(0)}</Text>
          {item.is_available && vendor.data.status === "open" ? <View style={{ flexDirection: "row", alignItems: "center", gap: 4, backgroundColor: colors.canvasDeep, borderRadius: radius.pill, padding: 3 }}>
            <Pressable accessibilityRole="button" accessibilityLabel={`Remove one ${item.name}`} onPress={() => setCart((old) => ({ ...old, [item.id]: Math.max(0, (old[item.id] ?? 0) - 1) }))} style={{ height: 28, width: 28, alignItems: "center", justifyContent: "center" }}><Text style={{ color: colors.primaryDark, fontWeight: "900", fontSize: 17 }}>−</Text></Pressable>
            <Text style={{ color: colors.ink, fontWeight: "800", minWidth: 14, textAlign: "center" }}>{cart[item.id] ?? 0}</Text>
            <Pressable accessibilityRole="button" accessibilityLabel={`Add one ${item.name}`} onPress={() => setCart((old) => ({ ...old, [item.id]: Math.min(20, (old[item.id] ?? 0) + 1) }))} style={{ height: 28, width: 28, alignItems: "center", justifyContent: "center", backgroundColor: colors.primary, borderRadius: 14 }}><Text style={{ color: "white", fontWeight: "900", fontSize: 16 }}>+</Text></Pressable>
          </View> : null}
        </View>
      </View>
    </Reveal>) : <Notice text="Menu not added yet."/>}
    {itemCount > 0 && <><SectionLabel>Your order</SectionLabel><Heading title={`${itemCount} item${itemCount === 1 ? "" : "s"}`} subtitle={`Subtotal ₹${subtotal.toFixed(0)}`}/>
      <Card><Text style={{ color: colors.ink, fontWeight: "800", marginBottom: 10 }}>How would you like it?</Text><View style={{ flexDirection: "row", gap: 8, marginBottom: 12 }}><View style={{ flex: 1 }}><Button title={fulfillment === "pickup" ? "✓ Pickup" : "Pickup"} secondary={fulfillment !== "pickup"} onPress={() => setFulfillment("pickup")}/></View>{vendor.data.delivery_enabled && <View style={{ flex: 1 }}><Button title={fulfillment === "delivery" ? "✓ Delivery" : "Delivery"} secondary={fulfillment !== "delivery"} onPress={() => setFulfillment("delivery")}/></View>}</View>
        {fulfillment === "delivery" ? <><Field label="Delivery address" value={deliveryAddress} onChangeText={setDeliveryAddress} placeholder="House / flat, street, area, city" multiline/><Button title={deliveryLatitude && deliveryLongitude ? "Location added · change" : "Use my current location"} secondary onPress={useDeliveryLocation}/><Text style={{ color: colors.muted, fontSize: 12, marginTop: 6 }}>Delivery fee ₹{deliveryFee.toFixed(0)} · within {(vendor.data.delivery_radius_m / 1000).toFixed(1)} km · cash on delivery</Text>{deliveryLatitude && <Text style={{ color: colors.muted, fontSize: 11 }}>Coordinates: {deliveryLatitude}, {deliveryLongitude}</Text>}</> : <Text style={{ color: colors.muted, fontSize: 12, marginBottom: 12 }}>Collect at the vendor · pay at pickup</Text>}
        <Field label="Note for the vendor (optional)" value={orderNote} onChangeText={setOrderNote} placeholder="Less spicy, no onions…" multiline/><Text style={{ color: colors.ink, fontWeight: "900", marginBottom: 12 }}>Total ₹{(subtotal + deliveryFee).toFixed(0)}</Text><Button title={ordering ? "Placing order…" : user ? `Place ${fulfillment} order` : "Sign in to order"} onPress={placeOrder} disabled={ordering || vendor.data.status !== "open" || (fulfillment === "delivery" && !vendor.data.delivery_enabled)}/></Card>
    </>}
    <Heading title="Community hygiene" subtitle={ratings.data?.review_count ? `${ratings.data.community_hygiene_rating} / 5 · ${ratings.data.review_count} community reviews` : "Community rated, not an official certification"}/>
    {user ? <ReviewForm vendorId={vendorId}/> : <Button title="Sign in to review" secondary onPress={() => navigation.navigate("Login")}/>}
    {reviews.data?.map((r) => <Card key={r.id}><View style={{ flexDirection: "row", justifyContent: "space-between" }}><Text style={{ color: colors.ink, fontWeight: "800" }}>{r.display_name}</Text><Text style={{ color: colors.primary, fontWeight: "800" }}>★ {r.overall_rating.toFixed(1)}</Text></View><Text style={{ color: colors.muted, fontSize: 12, marginTop: 5 }}>Food {r.food_rating} · Hygiene {r.hygiene_rating} · Value {r.value_rating}</Text>{r.comment ? <Text style={{ color: colors.ink, lineHeight: 21, marginTop: 9 }}>{r.comment}</Text> : null}</Card>)}
  </ScrollView></Page>;
}
function ReviewForm({ vendorId }) {
    const cache = useQueryClient();
    const [comment, setComment] = useState("");
    const [food, setFood] = useState(5);
    const [hygiene, setHygiene] = useState(5);
    const [value, setValue] = useState(5);
    const [busy, setBusy] = useState(false);
    const rate = (label, val, set) => <View style={{ marginBottom: 11 }}><Text style={{ color: colors.ink, fontWeight: "700", marginBottom: 6 }}>{label}</Text><View style={{ flexDirection: "row", gap: 13 }}>{[1, 2, 3, 4, 5].map((n) => <Text key={n} onPress={() => set(n)} style={{ color: n <= val ? colors.saffron : colors.line, fontSize: 25 }}>★</Text>)}</View></View>;
    const submit = async () => {
        setBusy(true);
        try {
            await api.post(`/vendors/${vendorId}/reviews`, { food_rating: food, hygiene_rating: hygiene, value_rating: value, comment: comment || null });
            await cache.invalidateQueries({ queryKey: ["reviews", vendorId] });
            await cache.invalidateQueries({ queryKey: ["ratings", vendorId] });
            Alert.alert("Thanks", "Your community review has been added.");
        }
        catch (error) {
            Alert.alert("Review not submitted", errorMessage(error));
        }
        finally {
            setBusy(false);
        }
    };
    return <Card><Text style={{ color: colors.ink, fontSize: 17, fontWeight: "800", marginBottom: 14 }}>How was it?</Text>{rate("Food", food, setFood)}{rate("Community hygiene", hygiene, setHygiene)}{rate("Value", value, setValue)}<TextInput value={comment} onChangeText={setComment} placeholder="Add a comment (optional)" maxLength={2000} multiline style={{ minHeight: 70, backgroundColor: colors.canvas, borderRadius: 12, padding: 12, color: colors.ink, marginBottom: 12, textAlignVertical: "top" }}/><Button title={busy ? "Sending…" : "Post review"} onPress={submit} disabled={busy}/></Card>;
}
