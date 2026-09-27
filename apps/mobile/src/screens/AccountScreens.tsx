import { useState } from "react";
import { Alert, ScrollView, Switch, Text, View } from "react-native";
import * as Location from "expo-location";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import type { RootStackParamList } from "../navigation/types";
import { api, errorMessage } from "../api/client";
import { useAuth } from "../store/auth";
import type { Vendor } from "../types";
import { Button, Card, Field, Heading, Loading, Notice, Page, Pill } from "../components/UI";
import { colors } from "../theme";
import { languages, useLanguage, type Language } from "../i18n";
import { enablePushNotifications } from "../api/notifications";
import type { NotificationResponse } from "../types";
import { CustomerOrderHistory, VendorDeliverySettings, VendorOrdersPanel } from "./VendorOrdersPanel";

export function ProfileScreen({ navigation }: { navigation: any }) {
  const auth = useAuth();
  const language = useLanguage((state) => state.language); const setLanguage = useLanguage((state) => state.setLanguage); const t = useLanguage((state) => state.t);
  const chooseLanguage = async (code: Language) => {
    await setLanguage(code);
    if (auth.user) await api.patch("/auth/me", { preferred_language: code }).catch(() => undefined);
  };
  return <Page><ScrollView showsVerticalScrollIndicator={false}>
    <Heading title="Your corner" subtitle={auth.user ? `Hello, ${auth.user.display_name}` : "Save places and share a local tip"} />
    {auth.user ? <>
      <Card><Text style={{ color: colors.ink, fontWeight: "800", fontSize: 18 }}>{auth.user.display_name}</Text><Text style={{ color: colors.muted, marginTop: 5 }}>{auth.user.email}</Text></Card>
      <Card><Text style={{ color: colors.ink, fontWeight: "800", marginBottom: 5 }}>{t("choose_language")}</Text><View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 11 }}>{languages.map((entry) => <Text key={entry.code} onPress={() => chooseLanguage(entry.code)} style={{ color: language === entry.code ? "white" : colors.ink, backgroundColor: language === entry.code ? colors.primary : colors.canvas, overflow: "hidden", borderRadius: 20, paddingVertical: 9, paddingHorizontal: 12, fontWeight: "700" }}>{entry.name}</Text>)}</View></Card>
      <Button title="Vendor dashboard" onPress={() => navigation.navigate("VendorDashboard")} />
      <CustomerOrderHistory />
      <View style={{ height: 12 }} /><Button title="Notifications & preferences" secondary onPress={() => navigation.navigate("Notifications")} />
      <View style={{ height: 12 }} /><Button title="Sign out" secondary onPress={() => auth.logout()} />
      <Text onPress={() => navigation.navigate("DeleteAccount")} style={{ color: colors.error, textAlign: "center", padding: 18, fontWeight: "700" }}>Delete account</Text>
    </> : <><Card><Text style={{ fontSize: 35, marginBottom: 10 }}>👋</Text><Text style={{ color: colors.ink, fontWeight: "800", fontSize: 18 }}>Welcome to your local food map</Text><Text style={{ color: colors.muted, marginTop: 8, lineHeight: 21 }}>Browse without an account. Sign in when you want to save a favourite or write a review.</Text></Card><Button title="Sign in" onPress={() => navigation.navigate("Login")} /><View style={{ height: 12 }} /><Button title="Create account" secondary onPress={() => navigation.navigate("Register")} /></>}
    <Text style={{ color: colors.muted, fontSize: 12, textAlign: "center", marginTop: 28, lineHeight: 18 }}>Community ratings are user-submitted and are not official food-safety certifications.</Text>
  </ScrollView></Page>;
}

export function NotificationsScreen({ navigation }: { navigation: any }) {
  const cache = useQueryClient();
  const inbox = useQuery({ queryKey: ["notifications"], queryFn: async () => (await api.get<NotificationResponse[]>("/notifications", { params: { limit: 50 } })).data, refetchInterval: 60_000 });
  const prefs = useQuery({ queryKey: ["notification-preferences"], queryFn: async () => (await api.get<any>("/notifications/preferences")).data });
  const change = async (field: string, value: boolean) => {
    try { await api.patch("/notifications/preferences", { [field]: value }); await cache.invalidateQueries({ queryKey: ["notification-preferences"] }); }
    catch (error) { Alert.alert("Couldn't save preference", errorMessage(error)); }
  };
  const enablePush = async () => {
    try { await enablePushNotifications(); Alert.alert("Notifications enabled", "You can change the types of updates below."); }
    catch (error) { Alert.alert("Push notifications unavailable", errorMessage(error)); }
  };
  const markRead = async (item: NotificationResponse) => {
    if (!item.read_at) await api.patch(`/notifications/${item.id}/read`).then(() => cache.invalidateQueries({ queryKey: ["notifications"] })).catch(() => undefined);
    if (typeof item.data.vendor_id === "string") navigation.navigate("Vendor", { vendorId: item.data.vendor_id, name: item.title.replace(/ is open$/, "") });
  };
  return <Page><ScrollView><Heading title="Notifications" subtitle="Choose updates and see recent activity" />
    <Button title="Enable push notifications" onPress={enablePush} />
    <Card style={{ marginTop: 18 }}><Text style={{ color: colors.ink, fontSize: 17, fontWeight: "800", marginBottom: 12 }}>Your preferences</Text>
      {([ ["vendor_updates", "Vendor updates"], ["favorites", "Saved vendors"], ["promotions", "Promotions"], ["system", "Service notices"] ] as const).map(([field, label]) => <View key={field} style={{ minHeight: 49, flexDirection: "row", alignItems: "center", justifyContent: "space-between", borderTopWidth: 1, borderTopColor: colors.line }}><Text style={{ color: colors.ink }}>{label}</Text><Switch value={prefs.data?.[field] ?? field !== "promotions"} onValueChange={(value) => change(field, value)} trackColor={{ true: colors.primary }} /></View>)}
    </Card>
    <Heading title="Recent activity" />{inbox.isLoading ? <Loading /> : inbox.isError ? <Notice text={errorMessage(inbox.error)} onRetry={() => inbox.refetch()} /> : inbox.data?.length ? inbox.data.map((item) => <Card key={item.id} onPress={() => markRead(item)} style={{ backgroundColor: item.read_at ? "white" : colors.paleOrange }}><Text style={{ color: colors.ink, fontWeight: "800" }}>{item.title}</Text><Text style={{ color: colors.muted, marginTop: 5, lineHeight: 20 }}>{item.body}</Text><Text style={{ color: colors.muted, fontSize: 11, marginTop: 8 }}>{new Date(item.created_at).toLocaleString()}</Text></Card>) : <Notice text="No notifications yet. Saved vendors can send an update when they open." />}
  </ScrollView></Page>;
}

export function DeleteAccountScreen({ navigation }: { navigation: any }) {
  const [password, setPassword] = useState(""); const [busy, setBusy] = useState(false); const auth = useAuth();
  const remove = () => Alert.alert("Permanently delete account?", "Your profile, reviews, saved vendors, and sole-managed listings will be removed or deactivated. This cannot be undone.", [
    { text: "Keep account", style: "cancel" },
    { text: "Delete account", style: "destructive", onPress: async () => {
      setBusy(true);
      try { await api.delete("/auth/me", { data: { password } }); await auth.logout(); navigation.reset({ index: 0, routes: [{ name: "Tabs" }] }); }
      catch (error) { Alert.alert("Account not deleted", errorMessage(error)); }
      finally { setBusy(false); }
    } },
  ]);
  return <Page><Heading title="Delete your account" subtitle="Confirm with your password to continue." /><Card><Text style={{ color: colors.ink, lineHeight: 22 }}>This removes your reviews and saved places, revokes all sessions, anonymizes your account, and hides vendor profiles you solely manage. Vendor profiles with other managers stay active.</Text></Card><Field label="Current password" value={password} onChangeText={setPassword} secureTextEntry /><Button title={busy ? "Deleting…" : "Continue to delete"} onPress={remove} disabled={busy || !password} /></Page>;
}

export function VendorDashboardScreen({ navigation }: { navigation: any }) {
  const cache = useQueryClient();
  const mine = useQuery({ queryKey: ["my-vendors"], queryFn: async () => (await api.get<Vendor[]>("/vendors/mine")).data });
  const [busy, setBusy] = useState<string | null>(null);
  const setStatus = async (vendor: Vendor, status: "open" | "closed" | "temporarily_closed" | "sold_out") => {
    setBusy(vendor.id);
    try { await api.patch(`/vendors/${vendor.id}/status`, { status }); await cache.invalidateQueries({ queryKey: ["my-vendors"] }); }
    catch (error) { Alert.alert("Couldn't update status", errorMessage(error)); }
    finally { setBusy(null); }
  };
  const imHere = async (vendor: Vendor) => {
    setBusy(vendor.id);
    try {
      const permission = await Location.requestForegroundPermissionsAsync();
      if (permission.status !== "granted") throw new Error("Allow location while using the app to share your current place.");
      const location = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High });
      await api.post(`/vendors/${vendor.id}/location/live`, {
        latitude: location.coords.latitude, longitude: location.coords.longitude,
        accuracy_m: Math.round(location.coords.accuracy ?? 0),
      });
      Alert.alert("You're on the map", "Your live location is shared until the freshness window expires. You can stop sharing any time.");
      await cache.invalidateQueries({ queryKey: ["nearby"] });
    } catch (error) { Alert.alert("Couldn't share location", errorMessage(error)); }
    finally { setBusy(null); }
  };
  const stopHere = async (vendor: Vendor) => {
    setBusy(vendor.id);
    try { await api.delete(`/vendors/${vendor.id}/location/live`); Alert.alert("Live location stopped"); await cache.invalidateQueries({ queryKey: ["nearby"] }); }
    catch (error) { Alert.alert("Couldn't stop sharing", errorMessage(error)); }
    finally { setBusy(null); }
  };
  if (mine.isLoading) return <Loading />;
  return <Page><ScrollView><Heading title="Vendor dashboard" subtitle="Quick updates help customers find you" />
    <Button title="＋ Add your food business" onPress={() => navigation.navigate("CreateVendor")} />
    {mine.isError ? <Notice text={errorMessage(mine.error)} onRetry={() => mine.refetch()} /> : mine.data?.length ? mine.data.map((v) => <Card key={v.id} style={{ marginTop: 16 }}>
      <Text style={{ color: colors.ink, fontSize: 19, fontWeight: "900" }}>{v.name}</Text>
      <Text style={{ color: colors.muted, textTransform: "capitalize", marginTop: 4 }}>{v.vendor_type.replaceAll("_", " ")}</Text>
      <View style={{ marginTop: 11, marginBottom: 14 }}><Pill text={v.status.replaceAll("_", " ")} positive={v.status === "open"} /></View>
      <View style={{ gap: 9 }}><Button title={busy === v.id ? "Updating…" : "I'm Here · share live location"} onPress={() => imHere(v)} disabled={busy === v.id} /><View style={{ flexDirection: "row", gap: 8 }}><View style={{ flex: 1 }}><Button title="I'm Open" onPress={() => setStatus(v, "open")} disabled={busy === v.id} /></View><View style={{ flex: 1 }}><Button title="I'm Closed" onPress={() => setStatus(v, "closed")} secondary disabled={busy === v.id} /></View></View><Button title="Sold out for now" onPress={() => setStatus(v, "sold_out")} secondary disabled={busy === v.id} /><Button title="Stop live location" onPress={() => stopHere(v)} secondary disabled={busy === v.id} /><Button title="Manage menu" onPress={() => navigation.navigate("VendorMenu", { vendorId: v.id, name: v.name })} secondary /><Button title="Weekly schedule" onPress={() => navigation.navigate("VendorSchedule", { vendorId: v.id, name: v.name })} secondary /></View>
      <VendorOrdersPanel vendorId={v.id} />
      <VendorDeliverySettings vendor={v} />
    </Card>) : <Notice text="No vendor profiles yet. Create one to manage your menu and location." />}
  </ScrollView></Page>;
}

type ManageProps = NativeStackScreenProps<RootStackParamList, "VendorMenu">;
export function VendorMenuScreen({ route }: ManageProps) {
  const { vendorId, name } = route.params; const cache = useQueryClient(); const [itemName, setItemName] = useState(""); const [price, setPrice] = useState(""); const [busy, setBusy] = useState(false);
  const menu = useQuery({ queryKey: ["menu", vendorId], queryFn: async () => (await api.get<any[]>(`/vendors/${vendorId}/menu`)).data });
  const add = async () => {
    const amount = Number(price);
    if (!Number.isFinite(amount) || amount < 0) return Alert.alert("Check price", "Enter a valid price in rupees.");
    setBusy(true);
    try { await api.post(`/vendors/${vendorId}/menu/items`, { name: itemName.trim(), price: amount, is_available: true }); setItemName(""); setPrice(""); await cache.invalidateQueries({ queryKey: ["menu", vendorId] }); }
    catch (error) { Alert.alert("Couldn't add item", errorMessage(error)); }
    finally { setBusy(false); }
  };
  const available = async (item: any) => {
    try { await api.patch(`/vendors/${vendorId}/menu/items/${item.id}`, { is_available: !item.is_available }); await cache.invalidateQueries({ queryKey: ["menu", vendorId] }); }
    catch (error) { Alert.alert("Couldn't update item", errorMessage(error)); }
  };
  const remove = (item: any) => Alert.alert("Remove menu item?", item.name, [
    { text: "Cancel", style: "cancel" }, { text: "Remove", style: "destructive", onPress: async () => { await api.delete(`/vendors/${vendorId}/menu/items/${item.id}`).then(() => cache.invalidateQueries({ queryKey: ["menu", vendorId] })).catch((e) => Alert.alert("Couldn't remove", errorMessage(e))); } },
  ]);
  return <Page><ScrollView><Heading title={name} subtitle="Menu management" /><Card><Text style={{ color: colors.ink, fontWeight: "800", fontSize: 17, marginBottom: 13 }}>Add an item</Text><Field label="Food name" value={itemName} onChangeText={setItemName} placeholder="e.g. Masala dosa" /><Field label="Price (₹)" value={price} onChangeText={setPrice} placeholder="50" keyboardType="numeric" /><Button title={busy ? "Adding…" : "Add to menu"} onPress={add} disabled={busy || !itemName.trim() || !price} /></Card>
    <Heading title="Current menu" />{menu.isLoading ? <Loading /> : menu.isError ? <Notice text={errorMessage(menu.error)} onRetry={() => menu.refetch()} /> : menu.data?.length ? menu.data.map((item) => <Card key={item.id}><View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}><View style={{ flex: 1 }}><Text style={{ color: colors.ink, fontWeight: "800", fontSize: 16 }}>{item.name}</Text><Text style={{ color: colors.primary, fontWeight: "800", marginTop: 4 }}>₹{Number(item.price).toFixed(0)}</Text></View><View style={{ gap: 4, alignItems: "flex-end" }}><Text onPress={() => available(item)} style={{ color: item.is_available ? colors.green : colors.error, fontWeight: "700", padding: 6 }}>{item.is_available ? "Available · tap" : "Sold out · tap"}</Text><Text onPress={() => remove(item)} style={{ color: colors.muted, fontSize: 12, padding: 5 }}>Remove item</Text></View></View></Card>) : <Notice text="Your menu is empty. Add your first item above." />}</ScrollView></Page>;
}

type ScheduleProps = NativeStackScreenProps<RootStackParamList, "VendorSchedule">;
const days = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
export function VendorScheduleScreen({ route }: ScheduleProps) {
  const { vendorId, name } = route.params; const cache = useQueryClient(); const [day, setDay] = useState(0); const [start, setStart] = useState("07:00"); const [end, setEnd] = useState("11:00"); const [label, setLabel] = useState(""); const [busy, setBusy] = useState(false);
  const schedule = useQuery({ queryKey: ["schedule", vendorId], queryFn: async () => (await api.get<any[]>(`/vendors/${vendorId}/schedule`)).data });
  const add = async () => {
    setBusy(true);
    try {
      const permission = await Location.requestForegroundPermissionsAsync();
      if (permission.status !== "granted") throw new Error("Allow location to set where customers can find you during these hours.");
      const current = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High });
      const entry = { day_of_week: day, start_time: `${start}:00`, end_time: `${end}:00`, latitude: current.coords.latitude, longitude: current.coords.longitude, label: label.trim() || null, valid_from: null, valid_until: null };
      const entries = [...(schedule.data ?? []).map((s: any) => ({ day_of_week: s.day_of_week, start_time: s.start_time, end_time: s.end_time, latitude: s.latitude, longitude: s.longitude, label: s.label, valid_from: s.valid_from, valid_until: s.valid_until })), entry];
      await api.put(`/vendors/${vendorId}/schedule`, { entries }); await cache.invalidateQueries({ queryKey: ["schedule", vendorId] });
      Alert.alert("Schedule saved", `${days[day]} ${start}–${end}`);
    } catch (error) { Alert.alert("Couldn't save schedule", errorMessage(error)); }
    finally { setBusy(false); }
  };
  const remove = async (entry: any) => {
    try { const entries = (schedule.data ?? []).filter((s: any) => s.id !== entry.id).map((s: any) => ({ day_of_week: s.day_of_week, start_time: s.start_time, end_time: s.end_time, latitude: s.latitude, longitude: s.longitude, label: s.label, valid_from: s.valid_from, valid_until: s.valid_until })); await api.put(`/vendors/${vendorId}/schedule`, { entries }); await cache.invalidateQueries({ queryKey: ["schedule", vendorId] }); }
    catch (error) { Alert.alert("Couldn't remove schedule", errorMessage(error)); }
  };
  return <Page><ScrollView><Heading title={name} subtitle="Your usual location and hours · India time" /><Card><Text style={{ color: colors.ink, fontWeight: "800", fontSize: 17, marginBottom: 12 }}>Add a weekly time</Text><ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 15 }}>{days.map((value, index) => <Text key={value} onPress={() => setDay(index)} style={{ overflow: "hidden", marginRight: 7, borderRadius: 20, paddingVertical: 8, paddingHorizontal: 12, backgroundColor: day === index ? colors.primary : colors.canvas, color: day === index ? "white" : colors.ink, fontWeight: "700" }}>{value.slice(0, 3)}</Text>)}</ScrollView><View style={{ flexDirection: "row", gap: 10 }}><View style={{ flex: 1 }}><Field label="From (24h)" value={start} onChangeText={setStart} placeholder="07:00" /></View><View style={{ flex: 1 }}><Field label="Until (24h)" value={end} onChangeText={setEnd} placeholder="11:00" /></View></View><Field label="Location label" value={label} onChangeText={setLabel} placeholder="College gate, beach road…" /><Text style={{ color: colors.muted, fontSize: 12, marginBottom: 14 }}>We'll use your current GPS position for this stop. Schedules describe usual hours; customers still see your explicit open/closed status.</Text><Button title={busy ? "Saving…" : `Save ${days[day]} hours`} onPress={add} disabled={busy} /></Card>
    <Heading title="Usual stops" />{schedule.isLoading ? <Loading /> : schedule.data?.length ? schedule.data.map((s: any) => <Card key={s.id}><View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}><View><Text style={{ color: colors.ink, fontWeight: "800" }}>{days[s.day_of_week]} · {String(s.start_time).slice(0, 5)}–{String(s.end_time).slice(0, 5)}</Text><Text style={{ color: colors.muted, marginTop: 4 }}>{s.label || `${Number(s.latitude).toFixed(4)}, ${Number(s.longitude).toFixed(4)}`}</Text></View><Text onPress={() => remove(s)} style={{ color: colors.error, padding: 8 }}>Remove</Text></View></Card>) : <Notice text="No weekly schedule yet." />}</ScrollView></Page>;
}

type CreateProps = NativeStackScreenProps<RootStackParamList, "CreateVendor">;
export function CreateVendorScreen({ navigation }: CreateProps) {
  const cache = useQueryClient(); const [name, setName] = useState(""); const [kind, setKind] = useState("cart"); const [description, setDescription] = useState(""); const [busy, setBusy] = useState(false);
  const kinds = ["cart", "stall", "dhaba", "mess", "tiffin", "food_truck", "shop", "temporary"];
  const submit = async () => {
    setBusy(true);
    try {
      await api.post("/vendors", { name, vendor_type: kind, description: description || null });
      await cache.invalidateQueries({ queryKey: ["my-vendors"] });
      Alert.alert("Profile created", "Add your location and menu from the vendor dashboard."); navigation.goBack();
    } catch (error) { Alert.alert("Couldn't create vendor", errorMessage(error)); }
    finally { setBusy(false); }
  };
  return <Page><ScrollView><Heading title="Add your business" subtitle="Start with the basics. You can update this later." />
    <Field label="Business name" value={name} onChangeText={setName} placeholder="e.g. Amma's Idli Cart" />
    <Text style={{ color: colors.ink, fontWeight: "700", marginBottom: 10 }}>What kind of place?</Text>
    <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8, marginBottom: 18 }}>{kinds.map((k) => <Text key={k} onPress={() => setKind(k)} style={{ color: kind === k ? "white" : colors.ink, backgroundColor: kind === k ? colors.primary : "white", overflow: "hidden", borderRadius: 20, paddingVertical: 9, paddingHorizontal: 13, textTransform: "capitalize" }}>{k.replaceAll("_", " ")}</Text>)}</View>
    <Field label="Short description" value={description} onChangeText={setDescription} placeholder="What do people come here for?" multiline />
    <Button title={busy ? "Creating…" : "Create vendor profile"} onPress={submit} disabled={busy || name.trim().length < 2} />
  </ScrollView></Page>;
}
