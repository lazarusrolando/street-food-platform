import { useEffect, useRef, useState } from "react";
import { Alert, Animated, Easing, Linking, Pressable, ScrollView, Text, TextInput, View } from "react-native";
import MapView, { Marker } from "react-native-maps";
import {checkoutGpsPoint,confirmDropoff} from "./deliveryPins.mjs";
import { useIsFocused } from "@react-navigation/native";
import VendorGoogleMap from "../components/VendorGoogleMap";
import {CustomerFreshBatches} from "../components/FreshBatches";
import {useShopOffer} from "../components/ShopOfferSettings";
import CheckoutOffers from "../components/CheckoutOffers";
import MaterialIcon from "../components/MaterialIcon";
import {eligibleOffer} from "./offerRules.mjs";
import { GoogleMapStatus, isMapPoint, useGoogleMap } from "../components/GoogleMapTheme";
import ClusteredMapView from "react-native-map-clustering";
import * as Location from "expo-location";
import { checkoutFields, favoriteKey, favoritesKey, OPEN_AVAILABILITY, submitOnce, toggleOpenAvailability } from "./mobileFormRules.mjs";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { api, errorMessage } from "../api/client";
import { useAuth } from "../store/auth";
import { Button, Card, Chip, Field, Heading, Loading, Notice, Page, Pill, PressableScale, Reveal, SectionLabel, Skeleton, useReducedMotion } from "../components/UI";
import { colors, radius, shadow, space } from "../theme";
import { useLanguage } from "../i18n";
import { amount, dateText, deliveryType, vendorState, vendorType, verified } from "../i18n/format";
const initialRegion = { latitude: 13.0358, longitude: 80.2676, latitudeDelta: 0.035, longitudeDelta: 0.035 };
const defaultArea = { name: "Mandaveli, Chennai", latitude: initialRegion.latitude, longitude: initialRegion.longitude };
const areaPresets = [
    { name: "Mandaveli, Chennai", latitude: 13.0358, longitude: 80.2676 },
    { name: "T. Nagar, Chennai", latitude: 13.0418, longitude: 80.2341 },
    { name: "Indiranagar, Bengaluru", latitude: 12.9784, longitude: 77.6408 },
    { name: "Fort Kochi", latitude: 9.9658, longitude: 76.2421 },
];
function useNearby() {
    const t = useLanguage(state => state.t);
    const [point, setPoint] = useState({ latitude: initialRegion.latitude, longitude: initialRegion.longitude });
    const [area, setArea] = useState(defaultArea.name);
    const [radius, setRadius] = useState(2000);
    const nearby = useQuery({
        queryKey: ["nearby", point.latitude, point.longitude, radius],
        queryFn: async () => (await api.get("/vendors/nearby", { params: { ...point, radius_meters: radius, limit: 100 } })).data,
        staleTime: 8000,
        refetchInterval: 10000,
    });
    const chooseArea = (next) => { setArea(next.name); setPoint({ latitude: next.latitude, longitude: next.longitude }); };
    const locateMe = async () => {
        const permission = await Location.requestForegroundPermissionsAsync();
        if (permission.status !== "granted")
            return Alert.alert(t("location_unavailable"), t("permission_location_delivery"));
        const result = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
        setArea(null);
        setPoint({ latitude: result.coords.latitude, longitude: result.coords.longitude });
    };
    return { ...nearby, point, area: area === null ? t("near_me") : area === "Map area" ? t("map_area") : area, radius, setRadius, chooseArea, locateMe };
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
    const t = useLanguage(state => state.t);
    const distance = vendor.distance_meters < 1000 ? t("m_away",{distance:Math.round(vendor.distance_meters)}) : t("km_away",{distance:(vendor.distance_meters/1000).toFixed(1)});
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
          <Text style={{ color: colors.inkSoft, fontSize: 9.5, fontWeight: "800", letterSpacing: 0.8, textTransform: "uppercase" }}>{vendorType(t,vendor.vendor_type)}</Text>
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
        <Text style={{ color: colors.inkSoft, fontSize: 13, marginTop: 8, lineHeight: 19 }} numberOfLines={2}>{vendor.location_label || t("coordinates",{lat:vendor.latitude.toFixed(5),lng:vendor.longitude.toFixed(5)})}</Text>
        <Text style={{ color: colors.muted, fontSize: 11.5, marginTop: 6 }}>{vendor.location_freshness === "live" && age <= 30 ? (age < 1 ? t("updated_just_now") : t("live_updated_min_ago",{minutes:age})) : vendor.location_freshness === "live" ? t("stale_last_shared",{minutes:age}) : vendor.location_freshness === "scheduled" ? t("scheduled_location") : t("fixed_location")}{vendor.accuracy_m ?  " · " + t("gps_accuracy",{meters:vendor.accuracy_m}) : ""}</Text>
        <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", borderTopWidth: 1, borderTopColor: colors.line, marginTop: 14, paddingTop: 12 }}>
          <Pill text={live ? t("open_now") : vendorState(t,vendor.status)} positive={live} />
          <Text style={{ color: colors.primary, fontWeight: "800", fontSize: 12 }}>{t("vendor_profile")}</Text>
        </View>
      </View>
    </Card>;
}

/** Large tappable search entry that looks like a real search field. */
function SearchEntry({ hint, onPress }) {
    const t = useLanguage(state => state.t);
    return <PressableScale onPress={onPress} accessibilityLabel={hint}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 10, backgroundColor: colors.card, borderColor: colors.line, borderWidth: 1.5, borderRadius: radius.lg, paddingHorizontal: 15, height: 56, ...shadow("low") }}>
            <MaterialIcon name="search" size={18} color={colors.primary}/>
            <Text style={{ flex: 1, color: colors.muted, fontSize: 15, lineHeight: 22 }}>{hint}</Text>
            <View style={{ backgroundColor: colors.primary, borderRadius: radius.sm, paddingHorizontal: 14, paddingVertical: 6, justifyContent: "center", alignItems: "center" }}>
                <Text style={{ color: "white", fontSize: 12, fontWeight: "800", lineHeight: 16 }}>{t("search")}</Text>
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
        <PressableScale onPress={n.locateMe} accessibilityLabel={t("change_area")}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 8, marginTop: 12, alignSelf: "flex-start", backgroundColor: colors.paleOrange, borderRadius: radius.pill, paddingHorizontal: 14, paddingVertical: 9 }}>
            <MaterialIcon name="my-location" size={18} color={colors.primary}/>
            <Text style={{ color: colors.primaryDark, fontSize: 13.5, fontWeight: "700" }}>{n.area}</Text>
            <Text style={{ color: colors.primary, fontSize: 12, fontWeight: "800" }}>{t("change_area")}</Text>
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
          {[500, 1000, 2000, 5000].map((meters) => <Chip key={meters} label={meters < 1000 ? t("m_away",{distance:meters}) : t("km_away",{distance:meters/1000})} active={n.radius === meters} onPress={() => n.setRadius(meters)} />)}
        </ScrollView>
      </View>
    </Reveal>

    <Card style={{backgroundColor:colors.primarySoft, gap:8, marginBottom:12}}>
      <Heading title={t("food_trail")} subtitle={t("trail_intro")}/>
      <Button title={t("food_trail")} onPress={() => navigation.navigate("FoodTrail", {...n.point, area:n.area})}/>
    </Card>
    <SectionLabel>{t("nearby")}</SectionLabel>
    <Heading title={t("nearby")} subtitle={t("nearby")} action={<PressableScale onPress={() => navigation.navigate("Map")} accessibilityLabel={t("map")}><View style={{ flexDirection: "row", alignItems: "center", gap: 4, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.line, borderRadius: radius.pill, paddingHorizontal: 14, paddingVertical: 9 }}>
      <Text style={{ color: colors.primary, fontWeight: "800", fontSize: 13 }}>{t("map")}</Text>
      <MaterialIcon name="chevron-right" size={16} color={colors.primary}/>
    </View></PressableScale>}/>
    {n.isLoading ? <View>{[0, 1, 2].map((key) => <Skeleton key={key} height={200} />)}</View> : n.isError ? <Notice text={errorMessage(n.error)} onRetry={() => n.refetch()}/> : n.data?.length ? n.data.slice(0, 10).map((v, index) => <VendorCard key={v.id} vendor={v} index={index} onPress={() => navigation.navigate("Vendor", { vendorId: v.id, name: v.name })}/>) : <Notice text={t("no_vendors_area")}/>}
  </ScrollView></Page>;
}
export function MapScreen({ navigation }) {
    const t = useLanguage(state=>state.t);
    const n = useNearby();
    const map = useGoogleMap();
    const [listView, setListView] = useState(false);
    const [zoom, setZoom] = useState({latitudeDelta:0.035, longitudeDelta:0.035});
    const vendors = (n.data ?? []).filter(isMapPoint);
    const liveCount = vendors.filter(v => v.status === "open" && v.location_freshness === "live").length;
    const region = { ...n.point, ...zoom };
    const chooseVendor = v => navigation.navigate("Vendor", { vendorId: v.id, name: v.name });

    if (listView) {
        return <Page><ScrollView contentContainerStyle={{padding:16,gap:12}}>
            <Heading title={t("nearby")} subtitle={n.area + " · " + t("map_auto_refresh")}/>
            <Button icon="🗺" title={t("map_google")} secondary onPress={()=>{map.retry();setListView(false);}}/>
            <Button icon="⌖" title={t("use_current_location")} onPress={()=>void n.locateMe()}/>
            <ScrollView horizontal contentContainerStyle={{gap:6}}>{areaPresets.map(a=>
                <Chip key={a.name} label={a.name.split(",")[0]} active={n.area===a.name} onPress={()=>n.chooseArea(a)}/>)}</ScrollView>
            {n.isLoading ? <Loading /> : n.isError ? <Notice text={errorMessage(n.error)} onRetry={()=>void n.refetch()}/> :
                vendors.length ? vendors.map((v,index)=><VendorCard key={v.id} vendor={v} index={index} onPress={()=>chooseVendor(v)}/>) :
                <Notice text={t("no_vendors_area")}/>}
        </ScrollView></Page>;
    }

    return (
        <View style={{ flex: 1, backgroundColor: colors.canvas }}>
            <ClusteredMapView
                key={map.attempt}
                {...map.mapProps}
                clusterColor={colors.primary}
                clusterTextColor={colors.canvas}
                zoomControlEnabled={false}
                style={{ flex: 1 }}
                region={region}
                onRegionChangeComplete={(r, details) => {
                    if (!details?.isGesture) return;
                    setZoom({latitudeDelta:r.latitudeDelta, longitudeDelta:r.longitudeDelta});
                    n.chooseArea({name:"Map area",latitude:r.latitude,longitude:r.longitude});
                }}
                showsUserLocation
            >
                {vendors.map((v) => {
                    const age = Math.max(0, Math.floor((Date.now() - new Date(v.location_updated_at).getTime()) / 60_000));
                    const freshness = v.location_freshness === "live" && age <= 30
                        ? t("live_updated_min_ago",{minutes:age})
                        : v.location_freshness === "live"
                        ? t("stale_last_shared",{minutes:age})
                        : v.location_freshness === "scheduled"
                        ? t("scheduled_location")
                        : t("fixed_location");
                    return (
                        <Marker
                            key={v.id}
                            coordinate={{ latitude: v.latitude, longitude: v.longitude }}
                            title={v.name}
                            description={`${v.location_label || `${v.latitude.toFixed(5)}, ${v.longitude.toFixed(5)}`} · ${t("m_away",{distance:Math.round(v.distance_meters)})} · ${freshness} · ${vendorState(t,v.status)}`}
                            onCalloutPress={() => chooseVendor(v)}
                            pinColor={v.status === "open" ? colors.primary : colors.muted}
                        />
                    );
                })}
            </ClusteredMapView>
            <View style={{position:"absolute",left:16,bottom:30}}><Button icon="☷" title={t("view_list")} secondary onPress={()=>setListView(true)} /></View>
            <View style={{ position: "absolute", top: 14, left: 16, right: 16 }}>
                <Reveal>
                    <View style={{ flexDirection: "row", alignItems: "center", gap: 12, backgroundColor: colors.card, borderRadius: radius.lg, padding: 14, ...shadow("mid") }}>
                        <View style={{ height: 38, width: 38, borderRadius: 19, backgroundColor: colors.primarySoft, alignItems: "center", justifyContent: "center" }}>
                            <MaterialIcon name="my-location" size={18} color={colors.primary}/>
                        </View>
                        <View style={{ flex: 1 }}>
                            <Text style={{ color: colors.ink, fontWeight: "900", fontSize: 15 }} numberOfLines={1}>{t("nearby")} · {n.area}</Text>
                            <Text style={{ color: colors.muted, fontSize: 12, marginTop: 2 }}>{n.data?.length ?? 0} {t("places_found")} · {liveCount} {t("live_now")}</Text>
                        </View>
                        <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                            <LiveDot live={liveCount > 0} />
                            <Text style={{ color: liveCount > 0 ? colors.green : colors.muted, fontSize: 10.5, fontWeight: "800", letterSpacing: 0.5 }}>
                                {liveCount > 0 ? t("live_now") : t("static")}
                            </Text>
                        </View>
                    </View>
                </Reveal>
            </View>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ position: "absolute", left: 0, right: 0, bottom: 100 }} contentContainerStyle={{ paddingHorizontal: 16, gap: 10, paddingBottom: 8 }}>
                {[500, 1000, 2000, 5000].map((meters) => (
                    <Chip key={meters} label={meters < 1000 ? t("m_away",{distance:meters}) : t("km_away",{distance:meters/1000})} active={n.radius === meters} onPress={() => n.setRadius(meters)} />
                ))}
            </ScrollView>
            <PressableScale onPress={n.locateMe} accessibilityLabel={t("recenter_map")} style={{ position: "absolute", right: 16, bottom: 30 }}>
                <View style={{ backgroundColor: colors.card, width: 52, height: 52, alignItems: "center", justifyContent: "center", borderRadius: 26, ...shadow("high") }}>
                    <MaterialIcon name="my-location" size={18} color={colors.primary}/>
                </View>
            </PressableScale>
            {n.isError ? (
                <View style={{ position: "absolute", left: 16, right: 16, bottom: 100 }}>
                    <Notice text={t("error_loading")} onRetry={() => n.refetch()} />
                </View>
            ) : null}
            <GoogleMapStatus map={map} onList={() => setListView(true)} />
        </View>
    );
}
export function SearchScreen({ navigation }) {
    const t = useLanguage(state => state.t);
    const [text, setText] = useState("");
    const [maxPrice, setMaxPrice] = useState(null);
    const [availability, setAvailability] = useState(null);
    const n = useNearby();
    const q = useQuery({
        queryKey: ["search", text, n.point, maxPrice, availability], enabled: text.trim().length >= 2,
        queryFn: async () => (await api.get("/discovery/search", { params: { q: text.trim(), latitude: n.point.latitude, longitude: n.point.longitude, max_price: maxPrice ?? undefined, availability: availability ?? undefined, limit: 40 } })).data,
    });
    const filtered = Boolean(maxPrice || availability);
    return <Page><Heading title={t("search")} subtitle={t("search_hint")}/>
    <View style={{ flexDirection: "row", alignItems: "center", gap: 12, backgroundColor: colors.card, borderColor: colors.line, borderWidth: 1.5, borderRadius: radius.lg, paddingHorizontal: 16, marginBottom: 16, ...shadow("low") }}>
      <MaterialIcon name="search" size={18} color={colors.primary}/>
      <TextInput value={text} onChangeText={setText} placeholder={t("search_placeholder")} placeholderTextColor={colors.muted} autoFocus style={{ flex: 1, minHeight: 52, color: colors.ink, fontSize: 15, lineHeight: 22 }}/>
      {text ? <Pressable onPress={() => setText("")} accessibilityLabel={t("clear_search")} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}><MaterialIcon name="close" size={20} color={colors.muted}/></Pressable> : null}
    </View>
    <View style={{ flexDirection: "row", gap: 8, marginBottom: 20, alignItems: "center", flexWrap: "wrap" }}>
      <Chip label={t("under_fifty")} active={maxPrice === 50} onPress={() => setMaxPrice(maxPrice === 50 ? null : 50)} />
      <Chip label={t("open_now")} active={availability === OPEN_AVAILABILITY} onPress={() => setAvailability(toggleOpenAvailability)} />
      {filtered ? <Pressable onPress={() => { setMaxPrice(null); setAvailability(null); }} style={{ paddingHorizontal: 10, paddingVertical: 8, backgroundColor: colors.primarySoft, borderRadius: radius.pill }}><Text style={{ color: colors.primary, fontSize: 12, fontWeight: "800" }}>{t("reset_filters")}</Text></Pressable> : null}
    </View>
    {text.length < 2 ? <Notice text={t("start_search")}/> : q.isLoading ? <View>{[0, 1, 2].map((key) => <Skeleton key={key} height={90} />)}</View> : q.isError ? <Notice text={errorMessage(q.error)} onRetry={() => q.refetch()}/> : q.data?.length ? <ScrollView contentContainerStyle={{ paddingBottom: space.md }}>{q.data.map((result, i) => <Card key={`${result.result_type}-${result.vendor_id}-${result.menu_item_id ?? i}`} entrance index={i} onPress={() => navigation.navigate("Vendor", { vendorId: result.vendor_id, name: result.vendor_name })}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
        <View style={{ height: 44, width: 44, borderRadius: 22, backgroundColor: tintFor(result.vendor_name).wash, alignItems: "center", justifyContent: "center" }}>
          <Text style={{ fontSize: 20 }}>{tintFor(result.vendor_name).glyph}</Text>
        </View>
        <View style={{ flex: 1 }}>
          <Text style={{ fontSize: 17, fontWeight: "900", color: colors.ink, letterSpacing: -0.3 }} numberOfLines={1}>{result.menu_item_name || result.vendor_name}</Text>
          <Text style={{ color: colors.muted, marginTop: 4, fontSize: 13 }} numberOfLines={1}>{result.menu_item_name ? `${result.vendor_name} · ₹${result.price}` : vendorType(t,result.vendor_type)}{result.distance_meters != null ? ` · ${Math.round(result.distance_meters)} m` : ""}</Text>
        </View>
        <View style={{ alignItems: "flex-end", gap: 6 }}>
          <LiveDot live={result.status === "open"} />
          <Text style={{ color: result.status === "open" ? colors.green : colors.muted, fontSize: 10, fontWeight: "900", letterSpacing: 0.6 }}>{vendorState(t,result.status).toUpperCase()}</Text>
        </View>
      </View>
    </Card>)}</ScrollView> : <Notice text={t("no_search_results")}/>}
  </Page>;
}
export function SavedScreen({ navigation }) {
    const t = useLanguage(state => state.t);
    const auth = useAuth();
    const favorites = useQuery({ queryKey: favoritesKey(auth.user?.id), queryFn: async ({signal}) => (await api.get("/discovery/favorites",{signal})).data, enabled: !!auth.user });
    if (!auth.user)
        return <Page><Heading title={t("saved_title")} subtitle={t("sign_in_to_save")}/><Button title={t("sign_in_btn")} onPress={() => navigation.navigate("Login")}/></Page>;
    return <Page><Heading title={t("saved_title")} subtitle={t("saved_subtitle")}/>{favorites.isLoading ? <View>{[0, 1].map((key) => <Skeleton key={key} height={84} />)}</View> : favorites.isError ? <Notice text={errorMessage(favorites.error)} onRetry={() => favorites.refetch()}/> : favorites.data?.length ? <ScrollView contentContainerStyle={{ paddingBottom: space.md }}>{favorites.data.map((v, index) => <Card key={v.id} entrance index={index} onPress={() => navigation.navigate("Vendor", { vendorId: v.id, name: v.name })}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
        <View style={{ height: 44, width: 44, borderRadius: 22, backgroundColor: tintFor(v.name).wash, alignItems: "center", justifyContent: "center" }}><Text style={{ fontSize: 20 }}>{tintFor(v.name).glyph}</Text></View>
        <View style={{ flex: 1 }}>
          <Text style={{ color: colors.ink, fontSize: 17, fontWeight: "900", letterSpacing: -0.3 }}>{v.name}</Text>
          <Text style={{ color: colors.muted, marginTop: 4, fontSize: 13, textTransform: "capitalize" }}>{vendorType(t,v.vendor_type)} · {vendorState(t,v.status)}</Text>
        </View>
        <MaterialIcon name="favorite" size={20} color={colors.primary}/>
      </View>
    </Card>)}</ScrollView> : <Notice text={t("saved_empty")}/>}</Page>;
}
export function VendorScreen({ route, navigation }) {
    const language = useLanguage(state => state.language);
    const t = useLanguage(state => state.t);
    const { vendorId } = route.params;
    const user = useAuth((s) => s.user);
    const cache = useQueryClient();
    const [cart, setCart] = useState({});
    const [fulfillment, setFulfillment] = useState("pickup");
    const [deliveryAddress, setDeliveryAddress] = useState("");
    const [pinDraft, setPinDraft] = useState(null);
    const [dropoffPin, setDropoffPin] = useState(null);
    const [locatingDelivery, setLocatingDelivery] = useState(false);
    const gpsTicket = useRef(0);
    const gpsMap = useGoogleMap();
    const [orderNote, setOrderNote] = useState("");
    const [ordering, setOrdering] = useState(false);
    const checkoutLock = useRef(false);
    const vendor = useQuery({ queryKey: ["vendor", vendorId], queryFn: async () => (await api.get(`/vendors/${vendorId}`)).data });
    const menu = useQuery({ queryKey: ["menu", vendorId], queryFn: async () => (await api.get(`/discovery/vendors/${vendorId}/menu`)).data });
    const focused = useIsFocused();
    useEffect(() => {
        if (!focused) setLocatingDelivery(false);
        return () => { gpsTicket.current++; };
    }, [focused, user?.id, vendorId]);
    const location = useQuery({
        queryKey: ["vendor-location", vendorId],
        enabled: focused,
        refetchInterval: 5000,
        queryFn: async ({signal}) => {
            const response = await api.get(`/vendors/${vendorId}/location`, { signal, validateStatus: status => status === 200 || status === 404 });
            return response.status === 404 ? null : response.data;
        },
    });
    const ratings = useQuery({ queryKey: ["ratings", vendorId], queryFn: async () => (await api.get(`/discovery/vendors/${vendorId}/ratings`)).data });
    const reviews = useQuery({ queryKey: ["reviews", vendorId], queryFn: async () => (await api.get(`/discovery/vendors/${vendorId}/reviews`)).data });
    const cartItems = (menu.data ?? []).filter((item) => (cart[item.id] ?? 0) > 0 && item.is_available);
    const subtotal = cartItems.reduce((sum, item) => sum + Number(item.price) * (cart[item.id] ?? 0), 0);
    const offerQuery=useShopOffer(vendorId,focused);
    const offer=offerQuery.isError?null:offerQuery.data;
    const [selection,setSelection]=useState(null);
    const selected=selection?.vendorId===vendorId?selection.id:null;
    const eligible=eligibleOffer(offer,subtotal);
    const applied=eligible&&selected===offer.id?offer:null;
    const deliveryFee = fulfillment === "delivery" ? Number(vendor.data?.delivery_fee ?? 0) : 0;
    const itemCount = cartItems.reduce((sum, item) => sum + (cart[item.id] ?? 0), 0);
    const locationAge = location.data ? Math.max(0, Math.floor((Date.now() - new Date(location.data.recorded_at).getTime()) / 60_000)) : null;
    const locationStale = location.data?.freshness === "stale" || (location.data?.location_type === "live" && (locationAge ?? 0) > 30);
    const saved = useQuery({ queryKey: favoriteKey(user?.id,vendorId), queryFn: async ({signal}) => {
            const list = (await api.get("/discovery/favorites",{signal})).data;
            return list.some((item) => item.id === vendorId);
        }, enabled: !!user });
    const toggleSave = async () => {
        if (!user)
            return Alert.alert(t("sign_in_to_save_vendor"), t("create_account_to_save_vendor"));
        try {
            saved.data ? await api.delete(`/discovery/favorites/${vendorId}`) : await api.put(`/discovery/favorites/${vendorId}`);
            await cache.invalidateQueries({ queryKey: favoriteKey(user.id,vendorId) });
            await cache.invalidateQueries({ queryKey: favoritesKey(user.id) });
        }
        catch (err) {
            Alert.alert(t("couldnt_update"), errorMessage(err));
        }
    };
    const directions = async () => {
        const point = location.data ?? await api.get(`/vendors/${vendorId}/location`).then((response) => response.data).catch(() => null);
        if (!point)
            return Alert.alert(t("location_unavailable"), t("no_location_shared"));
        const openMap = () => Linking.openURL(`https://www.google.com/maps/dir/?api=1&destination=${point.latitude},${point.longitude}`).catch(() => Alert.alert(t("couldnt_open_google")));
        if (point.freshness === "stale" || (point.location_type === "live" && (Date.now() - new Date(point.recorded_at).getTime()) > 30 * 60_000))
            return Alert.alert(t("location_stale_warning"), t("check_before_travelling",{date:dateText(language,point.recorded_at)}), [{ text: t("cancel"), style: "cancel" }, { text: t("open_directions"), onPress: openMap }]);
        openMap();
    };
    const chooseFulfillment = mode => {
        gpsTicket.current++;
        setLocatingDelivery(false);
        setFulfillment(mode);
    };
    const useDeliveryLocation = async () => {
        const ticket = ++gpsTicket.current;
        setLocatingDelivery(true);
        setDropoffPin(null);
        setPinDraft(null);
        let timeout;
        try {
            const permission = await Location.requestForegroundPermissionsAsync();
            if (ticket !== gpsTicket.current) return;
            if (permission.status !== "granted") {
                Alert.alert(t("delivery_location_unavailable"), t("location_permission_denied"));
                return;
            }
            const fix = await Promise.race([
                Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Highest }),
                new Promise(resolve=>{timeout=setTimeout(()=>resolve(null),18000);}),
            ]);
            if(ticket !== gpsTicket.current)return;
            const pin=checkoutGpsPoint(fix);
            if(!pin) { Alert.alert(t("delivery_location_unavailable"),t("dropoff_gps_retry")); return; }
            gpsMap.retry();
            setPinDraft(pin);
        } catch {
            if(ticket===gpsTicket.current)Alert.alert(t("delivery_location_unavailable"),t("dropoff_gps_retry"));
        } finally {
            clearTimeout(timeout);
            if(ticket===gpsTicket.current)setLocatingDelivery(false);
        }
    };
    const placeOrder = () => submitOnce(checkoutLock, async () => {
        if (!user)
            return navigation.navigate("Login");
        if (!itemCount || vendor.data?.status !== "open" || (fulfillment === "delivery" && (!vendor.data.delivery_enabled || locatingDelivery || !dropoffPin)))
            return;
        const fields = checkoutFields({fulfillment,address:deliveryAddress,latitude:dropoffPin?.latitude,longitude:dropoffPin?.longitude,note:orderNote});
        if (!fields) return Alert.alert(t("add_delivery_details"), t("enter_address_coords"));
        if(selected&&!applied){setSelection(null);void offerQuery.refetch();return Alert.alert(t("offer_changed"));}
        setOrdering(true);
        try {
            const response = await api.post("/orders", {
                vendor_id: vendorId, fulfillment_type: fulfillment,
                ...fields,
                offer_id: applied?.id,
                items: cartItems.map((item) => ({ menu_item_id: item.id, quantity: cart[item.id] })),
            });
            setCart({});
            setOrderNote("");
            setSelection(null);
            setDeliveryAddress("");
            setPinDraft(null);
            setDropoffPin(null);
            Alert.alert(t("order_placed"), t("order_number",{id:response.data.id.slice(0,8),type:deliveryType(t,fulfillment),total:amount(language,response.data.total)}));
            await cache.invalidateQueries({ queryKey: ["my-orders"] });
        }
        catch (error) {
            if(["OFFER_CHANGED","OFFER_MINIMUM"].includes(error?.response?.data?.detail?.code)){
                setSelection(null);void offerQuery.refetch();Alert.alert(t("offer_changed"));
            }else Alert.alert(t("couldnt_place_order"), errorMessage(error));
        }
        finally {
            setOrdering(false);
        }
    });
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
    <Text style={{ color: colors.muted, marginTop: 6, textTransform: "capitalize", textAlign: "center", fontSize: 13 }}>{vendorType(t,vendor.data.vendor_type)} · {verified(t,vendor.data.verification_level)}</Text>
    <View style={{ flexDirection: "row", gap: 8, marginVertical: 15, justifyContent: "center" }}><Pill text={vendorState(t,vendor.data.status)} positive={vendor.data.status === "open"}/>{ratings.data?.review_count ? <Pill text={t("community_rating_subtitle",{rating:ratings.data.food_rating,count:ratings.data.review_count})} tone="green"/> : null}</View>
    {vendor.data.description ? <Text style={{ color: colors.inkSoft, lineHeight: 23, marginBottom: 16, textAlign: "center", fontSize: 14 }}>{vendor.data.description}</Text> : null}
    <Card style={{ flexDirection: "row", alignItems: "flex-start", gap: 11 }}>
      <View style={{ height: 32, width: 32, borderRadius: 16, backgroundColor: colors.primarySoft, alignItems: "center", justifyContent: "center" }}><MaterialIcon name="my-location" size={18} color={colors.primary}/></View>
      <View style={{ flex: 1 }}><Text style={{ color: colors.ink, fontWeight: "800", fontSize: 13.5 }}>{locationStale ? t("location_stale_warning") : location.data?.location_type === "live" ? t("live_location") : location.data?.location_type === "fixed" ? t("fixed_location") : location.data?.location_type === "scheduled" ? t("scheduled_location") : t("location_not_shared")}</Text>{location.data ? <><Text style={{ color: colors.inkSoft, fontSize: 12, marginTop: 4, lineHeight: 18 }}>{location.data.label || `${Number(location.data.latitude).toFixed(5)}, ${Number(location.data.longitude).toFixed(5)}`}</Text><Text style={{ color: colors.muted, fontSize: 11, marginTop: 3 }}>{t("last_shared")}: {dateText(language,location.data.recorded_at)}{location.data.accuracy_m ? " · " + t("gps_accuracy",{meters:location.data.accuracy_m}) : ""}</Text></> : <Text style={{ color: colors.muted, fontSize: 12, marginTop: 3 }}>{location.isLoading ? t("loading") : t("no_location_shared")}</Text>}</View>
    </Card>
    {location.isError && <Text style={{color:colors.muted, marginBottom:8}}>{t("error_loading")}</Text>}
    {focused && Number.isFinite(location.data?.latitude) && Number.isFinite(location.data?.longitude) &&
        <View style={{marginBottom: 12}}><VendorGoogleMap key={vendorId} point={location.data} name={vendor.data.name}/></View>}
    <View style={{ flexDirection: "row", gap: 10, marginBottom: 22 }}><View style={{ flex: 1 }}><Button icon="➜" title={t("get_directions")} onPress={directions}/></View><View style={{ flex: 1 }}><Button title={saved.data ? t("unsave_vendor") : t("save_vendor")} secondary onPress={toggleSave}/></View></View>
    <CustomerFreshBatches key={vendorId+":"+String(user?.id)} vendorId={vendorId} navigation={navigation}/>
    {offer&&offer.expires_at*1000>Date.now()&&<Card style={{marginBottom:12,gap:4}}><SectionLabel>{t("offer_title")}</SectionLabel><Text style={{color:colors.ink}}>{t("offer_terms",{discount:"₹"+amount(language,offer.discount_paise/100),minimum:"₹"+amount(language,offer.minimum_paise/100)})}</Text></Card>}
    <SectionLabel>{t("menu")}</SectionLabel>
    <Heading title={t("menu")} subtitle={t("prices_in_inr")}/>
    {menu.isLoading ? <View>{[0, 1, 2].map((key) => <Skeleton key={key} height={82} />)}</View> : menu.data?.length ? menu.data.map((item, index) => <Reveal key={item.id} index={index}>
      <View style={{ backgroundColor: colors.card, borderColor: colors.line, borderWidth: 1, borderRadius: radius.lg, padding: 14, marginBottom: 11, flexDirection: "row", justifyContent: "space-between", alignItems: "center", ...shadow("low") }}>
        <View style={{ flex: 1, paddingRight: 12 }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
            <Text style={{ color: colors.ink, fontSize: 15.5, fontWeight: "800", letterSpacing: -0.2 }}>{item.name}</Text>
            {item.is_vegetarian ? <View style={{ borderWidth: 1.5, borderColor: colors.green, borderRadius: 3, padding: 2 }}><View style={{ height: 5, width: 5, borderRadius: 3, backgroundColor: colors.green }} /></View> : null}
            {item.is_house_special ? <View style={{ backgroundColor: colors.saffronSoft, borderRadius: radius.pill, paddingHorizontal: 7, paddingVertical: 2 }}><Text style={{ color: "#9A6416", fontSize: 9, fontWeight: "900", letterSpacing: 0.5 }}>{t("house_special")}</Text></View> : null}
          </View>
          {item.description ? <Text style={{ color: colors.muted, marginTop: 5, fontSize: 12.5, lineHeight: 18 }}>{item.description}</Text> : null}
          <Text style={{ color: colors.muted, fontSize: 11.5, marginTop: 6 }}>{t("prep_time",{minutes:item.prep_time_minutes})}{item.serving_size ? ` · ${item.serving_size}` : ""}</Text>
          {!item.is_available ? <Text style={{ color: colors.error, marginTop: 5, fontWeight: "800", fontSize: 12 }}>{t("sold_out_btn")}</Text> : null}
        </View>
        <View style={{ alignItems: "flex-end", gap: 9 }}>
          <Text style={{ color: colors.primary, fontWeight: "900", fontSize: 16 }}>₹{Number(item.price).toFixed(0)}</Text>
          {item.is_available && vendor.data.status === "open" ? <View style={{ flexDirection: "row", alignItems: "center", gap: 4, backgroundColor: colors.canvasDeep, borderRadius: radius.pill, padding: 3 }}>
            <Pressable accessibilityRole="button" accessibilityLabel={t("remove") + ": " + item.name} onPress={() => setCart((old) => ({ ...old, [item.id]: Math.max(0, (old[item.id] ?? 0) - 1) }))} style={{ height: 28, width: 28, alignItems: "center", justifyContent: "center" }}><MaterialIcon name="remove" size={17} color={colors.primaryDark}/></Pressable>
            <Text style={{ color: colors.ink, fontWeight: "800", minWidth: 14, textAlign: "center" }}>{cart[item.id] ?? 0}</Text>
            <Pressable accessibilityRole="button" accessibilityLabel={t("add_to_order") + ": " + item.name} onPress={() => setCart((old) => ({ ...old, [item.id]: Math.min(20, (old[item.id] ?? 0) + 1) }))} style={{ height: 28, width: 28, alignItems: "center", justifyContent: "center", backgroundColor: colors.primary, borderRadius: 14 }}><MaterialIcon name="add" size={17} color={"white"}/></Pressable>
          </View> : null}
        </View>
      </View>
    </Reveal>) : <Notice text={t("menu_empty")}/>}
    {itemCount > 0 && <><SectionLabel>{t("your_order")}</SectionLabel><Heading title={t("items_count",{count:itemCount})} subtitle={t("subtotal",{amount:amount(language,subtotal)})}/>
      <CheckoutOffers offer={offer} subtotal={subtotal} selected={selected} busy={ordering} loading={offerQuery.isPending} error={offerQuery.isError} onRetry={()=>offerQuery.refetch()} onToggle={()=>setSelection(selected?null:{vendorId,id:offer.id})}/>
      <Card><Text style={{ color: colors.ink, fontWeight: "800", marginBottom: 10 }}>{t("order_type_prompt")}</Text><View style={{ flexDirection: "row", gap: 8, marginBottom: 12 }}><View style={{ flex: 1 }}><Button title={fulfillment === "pickup" ? t("pickup") : t("pickup")} secondary={fulfillment !== "pickup"} onPress={() => chooseFulfillment("pickup")}/></View>{vendor.data.delivery_enabled && <View style={{ flex: 1 }}><Button title={fulfillment === "delivery" ? t("delivery") : t("delivery")} secondary={fulfillment !== "delivery"} onPress={() => chooseFulfillment("delivery")}/></View>}</View>
        {fulfillment === "delivery" ? <><Field label={t("delivery_address")} value={deliveryAddress} onChangeText={text=>setDeliveryAddress(text.slice(0,500))} placeholder={t("delivery_address_placeholder")} multiline/><Button title={locatingDelivery ? t("loading") : t("use_current_location")} secondary onPress={useDeliveryLocation} disabled={locatingDelivery || ordering}/>
        {pinDraft && <View style={{gap:8,marginTop:10}}>
          <Text style={{color:colors.ink,fontWeight:"800"}}>{t("dropoff")}</Text>
          <Text style={{color:colors.inkSoft}}>{t(dropoffPin?"dropoff_confirmed":"dropoff_pin_hint")}</Text>
          <View style={{height:165,borderRadius:radius.md,overflow:"hidden",backgroundColor:colors.canvasDeep}}>
            <MapView key={gpsMap.attempt} {...gpsMap.mapProps} style={{flex:1}} initialRegion={{
              latitude:pinDraft.latitude,longitude:pinDraft.longitude,latitudeDelta:0.006,longitudeDelta:0.006
            }}>
              <Marker coordinate={{latitude:pinDraft.latitude,longitude:pinDraft.longitude}} title={t("dropoff")}
                pinColor={colors.saffron} draggable={!ordering} onDragEnd={event=>{
                  const moved=confirmDropoff(event.nativeEvent.coordinate);
                  if(moved){setDropoffPin(null);setPinDraft(moved);}
                }}/>
            </MapView>
            <GoogleMapStatus map={gpsMap}/>
          </View>
          <Text style={{color:colors.inkSoft}}>{t("coordinates",{lat:pinDraft.latitude.toFixed(6),lng:pinDraft.longitude.toFixed(6)})}
            {pinDraft.accuracy!=null ? " · "+t("gps_accuracy",{meters:Math.round(pinDraft.accuracy)}) : ""}</Text>
          {!dropoffPin && <Button title={t("dropoff_confirm_pin")} secondary disabled={ordering} onPress={()=>setDropoffPin(confirmDropoff(pinDraft))}/>}
        </View>}<Text style={{ color: colors.muted, fontSize: 12, marginTop: 6 }}>{t("delivery_fee",{fee:amount(language,deliveryFee),distance:amount(language,vendor.data.delivery_radius_m/1000)})}</Text></> : <Text style={{ color: colors.muted, fontSize: 12, marginBottom: 12 }}>{t("collect_at_vendor")}</Text>}
        {applied&&<Text style={{color:colors.ink,fontWeight:"700",marginVertical:6}}>{t("offer_discount")}: −₹{amount(language,applied.discount_paise/100)}</Text>}
        <Field label={t("order_note")} value={orderNote} onChangeText={text=>setOrderNote(text.slice(0,500))} placeholder={t("note_placeholder")} multiline/><Text style={{ color: colors.ink, fontWeight: "900", marginBottom: 12 }}>{t("total",{amount:amount(language,subtotal + deliveryFee - (applied?.discount_paise??0)/100)})}</Text><Button title={ordering ? t("placing_order") : user ? t("place_order",{type:deliveryType(t,fulfillment)}) : t("sign_in_to_order")} onPress={placeOrder} disabled={ordering || vendor.data.status !== "open" || (fulfillment === "delivery" && (!vendor.data.delivery_enabled || locatingDelivery || !dropoffPin))}/></Card>
    </>}
    <Heading title={t("hygiene_rating")} subtitle={ratings.data?.review_count ? t("community_rating_subtitle",{rating:ratings.data.community_hygiene_rating,count:ratings.data.review_count}) : t("not_official_certification")}/>
    {user ? <ReviewForm vendorId={vendorId}/> : <Button title={t("sign_in_to_review")} secondary onPress={() => navigation.navigate("Login")}/>}
    {reviews.data?.map((r) => <Card key={r.id}><View style={{ flexDirection: "row", justifyContent: "space-between" }}><Text style={{ color: colors.ink, fontWeight: "800" }}>{r.display_name}</Text><Text style={{ color: colors.primary, fontWeight: "800" }}>★ {r.overall_rating.toFixed(1)}</Text></View><Text style={{ color: colors.muted, fontSize: 12, marginTop: 5 }}>{t("food_rating")}: {r.food_rating} · {t("hygiene_rating")}: {r.hygiene_rating} · {t("value_rating")}: {r.value_rating}</Text>{r.comment ? <Text style={{ color: colors.ink, lineHeight: 21, marginTop: 9 }}>{r.comment}</Text> : null}</Card>)}
  </ScrollView></Page>;
}
function ReviewForm({ vendorId }) {
    const t = useLanguage(state => state.t);
    const cache = useQueryClient();
    const [comment, setComment] = useState("");
    const [food, setFood] = useState(5);
    const [hygiene, setHygiene] = useState(5);
    const [value, setValue] = useState(5);
    const [busy, setBusy] = useState(false);
    const rate = (label, val, set) => <View style={{ marginBottom: 11 }}><Text style={{ color: colors.ink, fontWeight: "700", marginBottom: 6 }}>{label}</Text><View style={{ flexDirection: "row", gap: 13 }}>{[1, 2, 3, 4, 5].map((n) => <Pressable key={n} accessibilityRole="button" accessibilityLabel={label+": "+n+" / 5"} accessibilityState={{selected:n===val}} onPress={()=>set(n)} hitSlop={6}><MaterialIcon name={n<=val?"star":"star-border"} size={25} color={n<=val?colors.saffron:colors.muted}/></Pressable>)}</View></View>;
    const submit = async () => {
        setBusy(true);
        try {
            await api.post(`/discovery/vendors/${vendorId}/reviews`, { food_rating: food, hygiene_rating: hygiene, value_rating: value, comment: comment || null });
            await cache.invalidateQueries({ queryKey: ["reviews", vendorId] });
            await cache.invalidateQueries({ queryKey: ["ratings", vendorId] });
            Alert.alert(t("review_thanks"), t("review_added"));
        }
        catch (error) {
            Alert.alert(t("review_error"), errorMessage(error));
        }
        finally {
            setBusy(false);
        }
    };
    return <Card><Text style={{ color: colors.ink, fontSize: 17, fontWeight: "800", marginBottom: 14 }}>{t("write_review")}</Text>{rate(t("food_rating"), food, setFood)}{rate(t("hygiene_rating"), hygiene, setHygiene)}{rate(t("value_rating"), value, setValue)}<TextInput value={comment} onChangeText={setComment} placeholder={t("comment_placeholder")} maxLength={2000} multiline style={{ minHeight: 70, backgroundColor: colors.canvas, borderRadius: 12, padding: 12, color: colors.ink, marginBottom: 12, textAlignVertical: "top" }}/><Button title={busy ? t("sending") : t("post_review")} onPress={submit} disabled={busy}/></Card>;
}
