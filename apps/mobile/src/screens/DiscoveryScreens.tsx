import { useEffect, useState } from "react";
import { Alert, Linking, Pressable, ScrollView, Text, TextInput, View } from "react-native";
import { Marker, Region } from "react-native-maps";
import ClusteredMapView from "react-native-map-clustering";
import * as Location from "expo-location";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import type { BottomTabScreenProps } from "@react-navigation/bottom-tabs";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import type { RootStackParamList, TabParamList } from "../navigation/types";
import type { NearbyVendor, SearchResult, Vendor, MenuItem, Review } from "../types";
import { api, errorMessage } from "../api/client";
import { useAuth } from "../store/auth";
import { Button, Card, Field, Heading, Loading, Notice, Page, Pill } from "../components/UI";
import { colors, space } from "../theme";
import { useLanguage } from "../i18n";

const initialRegion: Region = { latitude: 13.0358, longitude: 80.2676, latitudeDelta: 0.035, longitudeDelta: 0.035 };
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
    queryFn: async () => (await api.get<NearbyVendor[]>("/vendors/nearby", { params: { ...point, radius_meters: radius, limit: 100 } })).data,
    staleTime: 30_000,
  });
  const chooseArea = (next: typeof areaPresets[number]) => { setArea(next.name); setPoint({ latitude: next.latitude, longitude: next.longitude }); };
  const locateMe = async () => {
    const permission = await Location.requestForegroundPermissionsAsync();
    if (permission.status !== "granted") return Alert.alert("Location is off", "Choose an area manually, or allow location while using the app.");
    const result = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
    setArea("Near me"); setPoint({ latitude: result.coords.latitude, longitude: result.coords.longitude });
  };
  return { ...nearby, point, area, radius, setRadius, chooseArea, locateMe };
}

function VendorCard({ vendor, onPress }: { vendor: NearbyVendor; onPress: () => void }) {
  const distance = vendor.distance_meters < 1000 ? `${Math.round(vendor.distance_meters)} m` : `${(vendor.distance_meters / 1000).toFixed(1)} km`;
  const age = Math.max(0, Math.floor((Date.now() - new Date(vendor.location_updated_at).getTime()) / 60_000));
  return <Card onPress={onPress} style={{ padding: 16 }}>
    <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "flex-start" }}>
      <View style={{ flex: 1, paddingRight: 8 }}>
        <Text style={{ color: colors.ink, fontSize: 17, fontWeight: "800" }}>{vendor.name}</Text>
        <Text style={{ color: colors.muted, marginTop: 4, textTransform: "capitalize" }}>{vendor.vendor_type.replaceAll("_", " ")} · {distance}</Text>
      </View>
      <Pill text={vendor.status.replaceAll("_", " ")} positive={vendor.status === "open"} />
    </View>
    <Text style={{ color: colors.muted, fontSize: 12, marginTop: 11 }}>{vendor.location_freshness === "live" && age <= 30 ? `Live location · updated ${age < 1 ? "just now" : `${age} min ago`}` : vendor.location_freshness === "live" ? `Last shared ${age} min ago · stale` : "Fixed location"}</Text>
  </Card>;
}

type HomeProps = BottomTabScreenProps<TabParamList, "Home"> & { navigation: any };
export function HomeScreen({ navigation }: HomeProps) {
  const n = useNearby();
  const t = useLanguage((state) => state.t);
  const jumpToSearch = () => navigation.navigate("Search");
  return <Page><ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: 30 }}>
    <View style={{ marginBottom: 18 }}>
      <Text style={{ color: colors.muted, fontSize: 14 }}>{t("food_close").toLocaleUpperCase()}</Text>
      <Text style={{ color: colors.ink, fontSize: 27, fontWeight: "900", marginTop: 4 }}>{t("whats_cooking")}</Text>
      <Pressable onPress={n.locateMe} style={{ marginTop: 8 }}><Text style={{ color: colors.primary, fontWeight: "700" }}>⌖  {n.area}  ·  Change</Text></Pressable>
    </View>
    <Pressable onPress={jumpToSearch} style={{ backgroundColor: "white", borderColor: colors.line, borderWidth: 1, borderRadius: 16, padding: 16, marginBottom: 22 }}><Text style={{ color: colors.muted }}>⌕  {t("search_hint")}</Text></Pressable>
    <View style={{ flexDirection: "row", gap: 9, marginBottom: 22 }}>
      {areaPresets.slice(0, 3).map((a) => <Pressable key={a.name} onPress={() => n.chooseArea(a)} style={{ backgroundColor: n.area === a.name ? colors.primary : "white", borderRadius: 24, paddingVertical: 10, paddingHorizontal: 13 }}><Text style={{ color: n.area === a.name ? "white" : colors.ink, fontSize: 12, fontWeight: "700" }}>{a.name.split(",")[0]}</Text></Pressable>)}
    </View>
    <View style={{ flexDirection: "row", gap: 8, marginBottom: 12 }}>{[500, 1000, 2000, 5000].map((meters) => <Text key={meters} onPress={() => n.setRadius(meters)} style={{ backgroundColor: n.radius === meters ? colors.primary : "white", color: n.radius === meters ? "white" : colors.ink, overflow: "hidden", borderRadius: 20, paddingHorizontal: 12, paddingVertical: 8, fontSize: 12, fontWeight: "700" }}>{meters < 1000 ? `${meters} m` : `${meters / 1000} km`}</Text>)}</View>
    <Heading title={t("nearby")} subtitle="Small spots worth knowing about" action={<Text onPress={() => navigation.navigate("Map")} style={{ color: colors.primary, fontWeight: "800" }}>{t("map")} ›</Text>} />
    {n.isLoading ? <Loading /> : n.isError ? <Notice text={errorMessage(n.error)} onRetry={() => n.refetch()} /> : n.data?.length ? n.data.slice(0, 10).map((v) => <VendorCard key={v.id} vendor={v} onPress={() => navigation.navigate("Vendor", { vendorId: v.id, name: v.name })} />) : <Notice text="No vendors in this area yet. Try another neighbourhood." />}
  </ScrollView></Page>;
}

export function MapScreen({ navigation }: { navigation: any }) {
  const n = useNearby();
  const region = { ...n.point, latitudeDelta: 0.035, longitudeDelta: 0.035 };
  return <View style={{ flex: 1, backgroundColor: colors.canvas }}>
    <ClusteredMapView style={{ flex: 1 }} region={region} onRegionChangeComplete={(r) => n.chooseArea({ name: "Map area", latitude: r.latitude, longitude: r.longitude })} showsUserLocation>
      {n.data?.map((v) => {
        const age = Math.max(0, Math.floor((Date.now() - new Date(v.location_updated_at).getTime()) / 60_000));
        const freshness = v.location_freshness === "live" && age <= 30 ? `Live updated ${age} min ago` : v.location_freshness === "live" ? `Stale, last shared ${age} min ago` : "Fixed location";
        return <Marker key={v.id} coordinate={{ latitude: v.latitude, longitude: v.longitude }} title={v.name} description={`${Math.round(v.distance_meters)} m · ${freshness} · ${v.status}`} onCalloutPress={() => navigation.navigate("Vendor", { vendorId: v.id, name: v.name })} pinColor={v.status === "open" ? colors.primary : colors.muted} />;
      })}
    </ClusteredMapView>
    <View style={{ position: "absolute", top: 12, left: 14, right: 14 }}><Card style={{ padding: 12, marginBottom: 0 }}><Text style={{ color: colors.ink, fontWeight: "800" }}>Food around {n.area}</Text><Text style={{ color: colors.muted, marginTop: 4 }}>{n.data?.length ?? 0} places in this area</Text></Card></View>
    <Pressable onPress={n.locateMe} style={{ position: "absolute", right: 20, bottom: 24, backgroundColor: "white", width: 52, height: 52, alignItems: "center", justifyContent: "center", borderRadius: 26, elevation: 4 }}><Text style={{ fontSize: 22 }}>⌖</Text></Pressable>
    {n.isError ? <View style={{ position: "absolute", left: 12, right: 12, bottom: 20 }}><Notice text="Map results couldn't load. Check your connection." onRetry={() => n.refetch()} /></View> : null}
  </View>;
}

export function SearchScreen({ navigation }: { navigation: any }) {
  const [text, setText] = useState(""); const [maxPrice, setMaxPrice] = useState<number | null>(null); const [availability, setAvailability] = useState<string | null>(null); const n = useNearby();
  const q = useQuery({
    queryKey: ["search", text, n.point, maxPrice, availability], enabled: text.trim().length >= 2,
    queryFn: async () => (await api.get<SearchResult[]>("/search", { params: { q: text.trim(), latitude: n.point.latitude, longitude: n.point.longitude, max_price: maxPrice ?? undefined, availability: availability ?? undefined, limit: 40 } })).data,
  });
  return <Page><Heading title="Find your craving" subtitle="Search by dish, vendor, cuisine or area" />
    <TextInput value={text} onChangeText={setText} placeholder="Try ‘masala dosa’" placeholderTextColor={colors.muted} autoFocus style={{ backgroundColor: "white", borderColor: colors.line, borderWidth: 1, borderRadius: 15, minHeight: 52, paddingHorizontal: 16, color: colors.ink, marginBottom: 18 }} />
    <View style={{ flexDirection: "row", gap: 8, marginBottom: 15 }}><Text onPress={() => setMaxPrice(maxPrice === 50 ? null : 50)} style={{ backgroundColor: maxPrice === 50 ? colors.primary : "white", color: maxPrice === 50 ? "white" : colors.ink, overflow: "hidden", borderRadius: 20, paddingHorizontal: 12, paddingVertical: 8, fontWeight: "700", fontSize: 12 }}>Under ₹50</Text><Text onPress={() => setAvailability(availability === "open" ? null : "open")} style={{ backgroundColor: availability === "open" ? colors.primary : "white", color: availability === "open" ? "white" : colors.ink, overflow: "hidden", borderRadius: 20, paddingHorizontal: 12, paddingVertical: 8, fontWeight: "700", fontSize: 12 }}>Open now</Text><Text onPress={() => { setMaxPrice(null); setAvailability(null); }} style={{ color: colors.primary, padding: 8, fontSize: 12, fontWeight: "700" }}>Reset</Text></View>
    {text.length < 2 ? <Notice text="Search for a dish or neighbourhood to get started." /> : q.isLoading ? <Loading /> : q.isError ? <Notice text={errorMessage(q.error)} onRetry={() => q.refetch()} /> : q.data?.length ? <ScrollView>{q.data.map((result, i) => <Card key={`${result.result_type}-${result.vendor_id}-${result.menu_item_id ?? i}`} onPress={() => navigation.navigate("Vendor", { vendorId: result.vendor_id, name: result.vendor_name })}>
      <Text style={{ fontSize: 17, fontWeight: "800", color: colors.ink }}>{result.menu_item_name || result.vendor_name}</Text>
      <Text style={{ color: colors.muted, marginTop: 4 }}>{result.menu_item_name ? `${result.vendor_name} · ₹${result.price}` : result.vendor_type.replaceAll("_", " ")}{result.distance_meters != null ? ` · ${Math.round(result.distance_meters)} m` : ""}</Text>
      <Text style={{ color: result.status === "open" ? colors.green : colors.muted, marginTop: 8, fontSize: 12, fontWeight: "700" }}>{result.status.replaceAll("_", " ").toUpperCase()}</Text>
    </Card>)}</ScrollView> : <Notice text="No matching vendors yet. Try another spelling or dish." />}
  </Page>;
}

export function SavedScreen({ navigation }: { navigation: any }) {
  const auth = useAuth();
  const favorites = useQuery({ queryKey: ["favorites"], queryFn: async () => (await api.get<any[]>("/favorites")).data, enabled: !!auth.user });
  if (!auth.user) return <Page><Heading title="Your saved places" subtitle="Sign in to keep your neighbourhood favourites." /><Button title="Sign in" onPress={() => navigation.navigate("Login")} /></Page>;
  return <Page><Heading title="Saved places" subtitle="Your personal list of local favourites" />{favorites.isLoading ? <Loading /> : favorites.isError ? <Notice text={errorMessage(favorites.error)} onRetry={() => favorites.refetch()} /> : favorites.data?.length ? <ScrollView>{favorites.data.map((v) => <Card key={v.id} onPress={() => navigation.navigate("Vendor", { vendorId: v.id, name: v.name })}><Text style={{ color: colors.ink, fontSize: 17, fontWeight: "800" }}>{v.name}</Text><Text style={{ color: colors.muted, marginTop: 4 }}>{v.vendor_type.replaceAll("_", " ")} · {v.status.replaceAll("_", " ")}</Text></Card>)}</ScrollView> : <Notice text="Your saved vendors will show up here." />}</Page>;
}

type DetailProps = NativeStackScreenProps<RootStackParamList, "Vendor">;
export function VendorScreen({ route, navigation }: DetailProps) {
  const { vendorId } = route.params; const user = useAuth((s) => s.user); const cache = useQueryClient();
  const [cart, setCart] = useState<Record<string, number>>({});
  const [fulfillment, setFulfillment] = useState<"pickup" | "delivery">("pickup");
  const [deliveryAddress, setDeliveryAddress] = useState("");
  const [deliveryLatitude, setDeliveryLatitude] = useState("");
  const [deliveryLongitude, setDeliveryLongitude] = useState("");
  const [orderNote, setOrderNote] = useState("");
  const [ordering, setOrdering] = useState(false);
  const vendor = useQuery({ queryKey: ["vendor", vendorId], queryFn: async () => (await api.get<Vendor>(`/vendors/${vendorId}`)).data });
  const menu = useQuery({ queryKey: ["menu", vendorId], queryFn: async () => (await api.get<MenuItem[]>(`/vendors/${vendorId}/menu`)).data });
  const location = useQuery({ queryKey: ["vendor-location", vendorId], queryFn: async () => (await api.get<any>(`/vendors/${vendorId}/location`)).data });
  const ratings = useQuery({ queryKey: ["ratings", vendorId], queryFn: async () => (await api.get<any>(`/vendors/${vendorId}/ratings`)).data });
  const reviews = useQuery({ queryKey: ["reviews", vendorId], queryFn: async () => (await api.get<Review[]>(`/vendors/${vendorId}/reviews`)).data });
  const cartItems = (menu.data ?? []).filter((item) => (cart[item.id] ?? 0) > 0 && item.is_available);
  const subtotal = cartItems.reduce((sum, item) => sum + Number(item.price) * (cart[item.id] ?? 0), 0);
  const deliveryFee = fulfillment === "delivery" ? Number(vendor.data?.delivery_fee ?? 0) : 0;
  const itemCount = cartItems.reduce((sum, item) => sum + (cart[item.id] ?? 0), 0);
  const locationAge = location.data ? Math.max(0, Math.floor((Date.now() - new Date(location.data.recorded_at).getTime()) / 60_000)) : null;
  const locationStale = location.data?.location_type === "live" && (location.data.freshness === "stale" || (locationAge ?? 0) > 30);
  const saved = useQuery({ queryKey: ["favorite", vendorId], queryFn: async () => {
    const list = (await api.get<any[]>("/favorites")).data; return list.some((item) => item.id === vendorId);
  }, enabled: !!user });
  const toggleSave = async () => {
    if (!user) return Alert.alert("Sign in to save", "Create an account to keep this vendor in your saved list.");
    try { saved.data ? await api.delete(`/favorites/${vendorId}`) : await api.put(`/favorites/${vendorId}`); await cache.invalidateQueries({ queryKey: ["favorite", vendorId] }); await cache.invalidateQueries({ queryKey: ["favorites"] }); }
    catch (err) { Alert.alert("Couldn't update saved places", errorMessage(err)); }
  };
  const directions = async () => {
    const point = location.data ?? await api.get(`/vendors/${vendorId}/location`).then((response) => response.data).catch(() => null);
    if (!point) return Alert.alert("Location unavailable", "This vendor has not shared a location yet.");
    const openMap = () => Linking.openURL(`https://www.google.com/maps/dir/?api=1&destination=${point.latitude},${point.longitude}`).catch(() => Alert.alert("Couldn't open maps"));
    if (point.freshness === "stale" || (point.location_type === "live" && (Date.now() - new Date(point.recorded_at).getTime()) > 30 * 60_000)) return Alert.alert("Location may be out of date", `Last shared ${new Date(point.recorded_at).toLocaleString()}. Check before travelling.`, [{ text: "Cancel", style: "cancel" }, { text: "Open directions", onPress: openMap }]);
    openMap();
  };
  const useDeliveryLocation = async () => {
    try {
      const permission = await Location.requestForegroundPermissionsAsync();
      if (permission.status !== "granted") throw new Error("Allow location or enter coordinates manually.");
      const point = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High });
      setDeliveryLatitude(point.coords.latitude.toFixed(6)); setDeliveryLongitude(point.coords.longitude.toFixed(6));
    } catch (error) { Alert.alert("Delivery location unavailable", errorMessage(error)); }
  };
  const placeOrder = async () => {
    if (!user) return navigation.navigate("Login");
    if (!itemCount) return;
    if (fulfillment === "delivery" && (deliveryAddress.trim().length < 5 || !deliveryLatitude || !deliveryLongitude)) return Alert.alert("Add your delivery details", "Enter your address and share or enter its coordinates.");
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
      setCart({}); setOrderNote("");
      Alert.alert("Order placed", `Order #${response.data.id.slice(0, 8)} · ${fulfillment} · ₹${Number(response.data.total).toFixed(0)}`);
      await cache.invalidateQueries({ queryKey: ["my-orders"] });
    } catch (error) { Alert.alert("Couldn't place order", errorMessage(error)); }
    finally { setOrdering(false); }
  };
  if (vendor.isLoading) return <Loading />;
  if (!vendor.data) return <Page><Notice text={errorMessage(vendor.error)} onRetry={() => vendor.refetch()} /></Page>;
  return <Page><ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: 30 }}>
    <Text style={{ fontSize: 45 }}>🥘</Text><Text style={{ color: colors.ink, fontSize: 29, fontWeight: "900", marginTop: 8 }}>{vendor.data.name}</Text>
    <Text style={{ color: colors.muted, marginTop: 6, textTransform: "capitalize" }}>{vendor.data.vendor_type.replaceAll("_", " ")} · {vendor.data.verification_level.replaceAll("_", " ")}</Text>
    <View style={{ flexDirection: "row", gap: 8, marginVertical: 14 }}><Pill text={vendor.data.status.replaceAll("_", " ")} positive={vendor.data.status === "open"} />{ratings.data?.review_count ? <Pill text={`★ ${ratings.data.food_rating} · ${ratings.data.review_count} reviews`} /> : null}</View>
    {vendor.data.description ? <Text style={{ color: colors.ink, lineHeight: 23, marginBottom: 14 }}>{vendor.data.description}</Text> : null}
    <Card style={{ flexDirection: "row", alignItems: "center", gap: 10 }}><Text style={{ fontSize: 21 }}>⌖</Text><View style={{ flex: 1 }}><Text style={{ color: colors.ink, fontWeight: "800" }}>{locationStale ? "Last shared location · stale" : location.data?.location_type === "live" ? "Live location" : location.data?.location_type === "fixed" ? "Fixed location" : "Location not shared"}</Text><Text style={{ color: colors.muted, fontSize: 12, marginTop: 3 }}>{location.data ? `Updated ${new Date(location.data.recorded_at).toLocaleString()}${location.data.accuracy_m ? ` · GPS ±${location.data.accuracy_m} m` : ""}` : "The vendor has not added a location yet."}</Text></View></Card>
    <View style={{ flexDirection: "row", gap: 10, marginBottom: 22 }}><View style={{ flex: 1 }}><Button title="Get directions" onPress={directions} /></View><View style={{ flex: 1 }}><Button title={saved.data ? "♥ Saved" : "♡ Save"} secondary onPress={toggleSave} /></View></View>
    <Heading title="Menu" subtitle="Prices shown in Indian rupees" />
    {menu.isLoading ? <Loading /> : menu.data?.length ? menu.data.map((item) => <Card key={item.id} style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}><View style={{ flex: 1, paddingRight: 12 }}><Text style={{ color: colors.ink, fontSize: 16, fontWeight: "800" }}>{item.name}{item.is_vegetarian ? "  🟢" : ""}</Text>{item.description ? <Text style={{ color: colors.muted, marginTop: 4 }}>{item.description}</Text> : null}{!item.is_available ? <Text style={{ color: colors.error, marginTop: 5, fontWeight: "700" }}>Sold out</Text> : null}</View><View style={{ alignItems: "flex-end", gap: 8 }}><Text style={{ color: colors.primary, fontWeight: "900", fontSize: 16 }}>₹{Number(item.price).toFixed(0)}</Text>{item.is_available && vendor.data.status === "open" ? <View style={{ flexDirection: "row", alignItems: "center", gap: 11 }}><Pressable accessibilityRole="button" accessibilityLabel={`Remove one ${item.name}`} onPress={() => setCart((old) => ({ ...old, [item.id]: Math.max(0, (old[item.id] ?? 0) - 1) }))}><Text style={{ color: colors.primary, fontWeight: "900", fontSize: 19 }}>−</Text></Pressable><Text style={{ color: colors.ink, fontWeight: "800" }}>{cart[item.id] ?? 0}</Text><Pressable accessibilityRole="button" accessibilityLabel={`Add one ${item.name}`} onPress={() => setCart((old) => ({ ...old, [item.id]: Math.min(20, (old[item.id] ?? 0) + 1) }))}><Text style={{ color: colors.primary, fontWeight: "900", fontSize: 19 }}>+</Text></Pressable></View> : null}</View></Card>) : <Notice text="Menu not added yet." />}
    {itemCount > 0 && <><Heading title={`Your order · ${itemCount} item${itemCount === 1 ? "" : "s"}`} subtitle={`Subtotal ₹${subtotal.toFixed(0)}`} />
      <Card><Text style={{ color: colors.ink, fontWeight: "800", marginBottom: 10 }}>How would you like it?</Text><View style={{ flexDirection: "row", gap: 8, marginBottom: 12 }}><View style={{ flex: 1 }}><Button title={fulfillment === "pickup" ? "✓ Pickup" : "Pickup"} secondary={fulfillment !== "pickup"} onPress={() => setFulfillment("pickup")} /></View>{vendor.data.delivery_enabled && <View style={{ flex: 1 }}><Button title={fulfillment === "delivery" ? "✓ Delivery" : "Delivery"} secondary={fulfillment !== "delivery"} onPress={() => setFulfillment("delivery")} /></View>}</View>
        {fulfillment === "delivery" ? <><Field label="Delivery address" value={deliveryAddress} onChangeText={setDeliveryAddress} placeholder="House / flat, street, area, city" multiline /><Button title={deliveryLatitude && deliveryLongitude ? "Location added · change" : "Use my current location"} secondary onPress={useDeliveryLocation} /><Text style={{ color: colors.muted, fontSize: 12, marginTop: 6 }}>Delivery fee ₹{deliveryFee.toFixed(0)} · within {(vendor.data.delivery_radius_m / 1000).toFixed(1)} km · cash on delivery</Text>{deliveryLatitude && <Text style={{ color: colors.muted, fontSize: 11 }}>Coordinates: {deliveryLatitude}, {deliveryLongitude}</Text>}</> : <Text style={{ color: colors.muted, fontSize: 12, marginBottom: 12 }}>Collect at the vendor · pay at pickup</Text>}
        <Field label="Note for the vendor (optional)" value={orderNote} onChangeText={setOrderNote} placeholder="Less spicy, no onions…" multiline /><Text style={{ color: colors.ink, fontWeight: "900", marginBottom: 12 }}>Total ₹{(subtotal + deliveryFee).toFixed(0)}</Text><Button title={ordering ? "Placing order…" : user ? `Place ${fulfillment} order` : "Sign in to order"} onPress={placeOrder} disabled={ordering || vendor.data.status !== "open" || (fulfillment === "delivery" && !vendor.data.delivery_enabled)} /></Card>
    </>}
    <Heading title="Community hygiene" subtitle={ratings.data?.review_count ? `${ratings.data.community_hygiene_rating} / 5 · ${ratings.data.review_count} community reviews` : "Community rated, not an official certification"} />
    {user ? <ReviewForm vendorId={vendorId} /> : <Button title="Sign in to review" secondary onPress={() => navigation.navigate("Login")} />}
    {reviews.data?.map((r) => <Card key={r.id}><View style={{ flexDirection: "row", justifyContent: "space-between" }}><Text style={{ color: colors.ink, fontWeight: "800" }}>{r.display_name}</Text><Text style={{ color: colors.primary, fontWeight: "800" }}>★ {r.overall_rating.toFixed(1)}</Text></View><Text style={{ color: colors.muted, fontSize: 12, marginTop: 5 }}>Food {r.food_rating} · Hygiene {r.hygiene_rating} · Value {r.value_rating}</Text>{r.comment ? <Text style={{ color: colors.ink, lineHeight: 21, marginTop: 9 }}>{r.comment}</Text> : null}</Card>)}
  </ScrollView></Page>;
}

function ReviewForm({ vendorId }: { vendorId: string }) {
  const cache = useQueryClient(); const [comment, setComment] = useState(""); const [food, setFood] = useState(5); const [hygiene, setHygiene] = useState(5); const [value, setValue] = useState(5); const [busy, setBusy] = useState(false);
  const rate = (label: string, val: number, set: (v: number) => void) => <View style={{ marginBottom: 11 }}><Text style={{ color: colors.ink, fontWeight: "700", marginBottom: 6 }}>{label}</Text><View style={{ flexDirection: "row", gap: 13 }}>{[1, 2, 3, 4, 5].map((n) => <Text key={n} onPress={() => set(n)} style={{ color: n <= val ? colors.saffron : colors.line, fontSize: 25 }}>★</Text>)}</View></View>;
  const submit = async () => {
    setBusy(true);
    try { await api.post(`/vendors/${vendorId}/reviews`, { food_rating: food, hygiene_rating: hygiene, value_rating: value, comment: comment || null }); await cache.invalidateQueries({ queryKey: ["reviews", vendorId] }); await cache.invalidateQueries({ queryKey: ["ratings", vendorId] }); Alert.alert("Thanks", "Your community review has been added."); }
    catch (error) { Alert.alert("Review not submitted", errorMessage(error)); }
    finally { setBusy(false); }
  };
  return <Card><Text style={{ color: colors.ink, fontSize: 17, fontWeight: "800", marginBottom: 14 }}>How was it?</Text>{rate("Food", food, setFood)}{rate("Community hygiene", hygiene, setHygiene)}{rate("Value", value, setValue)}<TextInput value={comment} onChangeText={setComment} placeholder="Add a comment (optional)" maxLength={2000} multiline style={{ minHeight: 70, backgroundColor: colors.canvas, borderRadius: 12, padding: 12, color: colors.ink, marginBottom: 12, textAlignVertical: "top" }} /><Button title={busy ? "Sending…" : "Post review"} onPress={submit} disabled={busy} /></Card>;
}
