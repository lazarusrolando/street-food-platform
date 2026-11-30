import { useState } from "react";
import { Alert, Pressable, ScrollView, Switch, Text, View } from "react-native";
import * as Location from "expo-location";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { api, errorMessage } from "../api/client";
import { useAuth } from "../store/auth";
import { useTheme } from "../store/theme";
import { Button, Card, Chip, Field, Heading, Loading, Notice, Page, Pill, PressableScale, Reveal, SectionLabel } from "../components/UI";
import { colors, radius } from "../theme";
import { languages, useLanguage } from "../i18n";
import { enablePushNotifications } from "../api/notifications";
import { CustomerOrderHistory, VendorDeliverySettings, VendorOrdersPanel } from "./VendorOrdersPanel";

/** Icon bubble + label + optional value/chevron. Shared by the account and settings screens. */
function SettingsRow({ glyph, label, value, onPress, accessibilityLabel, danger = false, first = false }) {
    return <PressableScale onPress={onPress} accessibilityLabel={accessibilityLabel ?? label} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 14, paddingHorizontal: 15, borderTopWidth: first ? 0 : 1, borderTopColor: colors.line }}>
            <View style={{ height: 36, width: 36, borderRadius: 18, backgroundColor: danger ? colors.errorSoft : colors.primarySoft, alignItems: "center", justifyContent: "center" }}>
                <Text style={{ fontSize: 15, color: danger ? colors.error : colors.primary }}>{glyph}</Text>
            </View>
            <Text style={{ flex: 1, color: danger ? colors.error : colors.ink, fontSize: 14.5, fontWeight: "700" }}>{label}</Text>
            {value ? <Text style={{ color: colors.muted, fontSize: 12.5, maxWidth: 140, textAlign: "right" }} numberOfLines={1}>{value}</Text> : null}
            <Text style={{ color: danger ? colors.error : colors.muted, fontSize: 18, lineHeight: 20 }}>›</Text>
        </View>
    </PressableScale>;
}

/** Card that hugs a stack of SettingsRow children without inner padding. */
function RowGroup({ children }) {
    return <Card style={{ padding: 0, overflow: "hidden", borderRadius: radius.lg, borderColor: colors.line, borderWidth: 1 }}>{children}</Card>;
}
export function ProfileScreen({ navigation }) {
    const auth = useAuth();
    const themePreference = useTheme((state) => state.preference);
    const setThemePreference = useTheme((state) => state.setPreference);
    const language = useLanguage((state) => state.language);
    const setLanguage = useLanguage((state) => state.setLanguage);
    const t = useLanguage((state) => state.t);
    const chooseLanguage = async (code) => {
        await setLanguage(code);
        if (auth.user)
            await api.patch("/auth/me", { preferred_language: code }).catch(() => undefined);
    };
    return <Page><ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: 34 }}>
    <Reveal><Heading title="Your corner" subtitle={auth.user ? `Hello, ${auth.user.display_name}` : "Save places and share a local tip"}/></Reveal>
    <Reveal index={1}><SectionLabel>Appearance</SectionLabel></Reveal>
    <Reveal index={2}>
      <Card style={{ backgroundColor: colors.cardAlt }}>
        <Text style={{ color: colors.inkSoft, fontSize: 12.5, lineHeight: 18 }}>Choose how Namma Saapadu looks on this device.</Text>
        <View style={{ flexDirection: "row", alignItems: "stretch", gap: radius.sm, marginTop: 14 }}>
          {[["system", "System", "default", "System default"], ["light", "Light", "mode", "Light mode"], ["dark", "Dark", "mode", "Dark mode"]].map(([mode, labelTop, labelBottom, accessibleLabel]) => {
            const selected = themePreference === mode;
            return <Pressable
              key={mode}
              accessibilityRole="button"
              accessibilityLabel={accessibleLabel}
              accessibilityState={{ selected }}
              onPress={() => void setThemePreference(mode)}
              style={{ flex: 1, minWidth: 0, minHeight: 64, alignItems: "center", justifyContent: "center", paddingHorizontal: 8, paddingVertical: 10, borderRadius: radius.md, borderWidth: 1.5, borderColor: selected ? colors.primary : colors.lineStrong, backgroundColor: selected ? colors.primarySoft : colors.card }}
            >
              <Text style={{ color: selected ? colors.primaryDark : colors.inkSoft, fontSize: 12, lineHeight: 16, textAlign: "center", fontWeight: "800", includeFontPadding: false }}>
                {labelTop}{"\n"}{labelBottom}
              </Text>
            </Pressable>;
          })}
        </View>
      </Card>
    </Reveal>
    {auth.user ? <>
      <Reveal index={3}>
        <Card style={{ flexDirection: "row", alignItems: "center", gap: 13 }}>
          <View style={{ height: 52, width: 52, borderRadius: 26, backgroundColor: colors.primarySoft, alignItems: "center", justifyContent: "center" }}>
            <Text style={{ fontSize: 22, color: colors.primaryDark, fontWeight: "900" }}>{(auth.user.display_name ?? "?").slice(0, 1).toUpperCase()}</Text>
          </View>
          <View style={{ flex: 1 }}>
            <Text style={{ color: colors.ink, fontWeight: "900", fontSize: 18, letterSpacing: -0.3 }} numberOfLines={1}>{auth.user.display_name}</Text>
            <Text style={{ color: colors.muted, marginTop: 4, fontSize: 12.5 }} numberOfLines={1}>{auth.user.email}</Text>
          </View>
        </Card>
      </Reveal>
      <Reveal index={4}>
        <SectionLabel>{t("choose_language")}</SectionLabel>
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8, marginBottom: 18 }}>{languages.map((entry) => <Chip key={entry.code} label={entry.name} active={language === entry.code} onPress={() => chooseLanguage(entry.code)} />)}</View>
      </Reveal>
      <Reveal index={5}>
        <SectionLabel>Your activity</SectionLabel>
        <RowGroup>
          <SettingsRow first glyph="＋" label="Vendor dashboard" value="Manage listings" onPress={() => navigation.navigate("VendorDashboard")} accessibilityLabel="Open vendor dashboard"/>
          <SettingsRow glyph="🔔" label="Notifications & preferences" onPress={() => navigation.navigate("Notifications")} accessibilityLabel="Open notifications and preferences"/>
        </RowGroup>
      </Reveal>
      <Reveal index={6}><CustomerOrderHistory /></Reveal>
      <Reveal index={7}>
        <SectionLabel>Session</SectionLabel>
        <RowGroup>
          <SettingsRow first glyph="⏻" label="Sign out" onPress={() => auth.logout()} accessibilityLabel="Sign out of your account"/>
          <SettingsRow glyph="✕" label="Delete account" danger onPress={() => navigation.navigate("DeleteAccount")} accessibilityLabel="Delete your account"/>
        </RowGroup>
      </Reveal>
    </> : <>
      <Reveal index={3}>
        <Card style={{ alignItems: "flex-start" }}><Text style={{ fontSize: 38, marginBottom: 12 }}>👋</Text><Text style={{ color: colors.ink, fontWeight: "900", fontSize: 19, letterSpacing: -0.3 }}>Welcome to your local food map</Text><Text style={{ color: colors.inkSoft, marginTop: 8, lineHeight: 21, fontSize: 13.5 }}>Browse without an account. Sign in when you want to save a favourite or write a review.</Text></Card>
      </Reveal>
      <Reveal index={4}><Button title="Sign in" onPress={() => navigation.navigate("Login")}/></Reveal>
      <Reveal index={5} style={{ marginTop: 12 }}><Button title="Create account" secondary onPress={() => navigation.navigate("Register")}/></Reveal>
    </>}
    <Reveal index={8}><Text style={{ color: colors.muted, fontSize: 12, textAlign: "center", marginTop: 28, lineHeight: 18 }}>Community ratings are user-submitted and are not official food-safety certifications.</Text></Reveal>
  </ScrollView></Page>;
}
export function NotificationsScreen({ navigation }) {
    const cache = useQueryClient();
    const inbox = useQuery({ queryKey: ["notifications"], queryFn: async () => (await api.get("/notifications", { params: { limit: 50 } })).data, refetchInterval: 60_000 });
    const prefs = useQuery({ queryKey: ["notification-preferences"], queryFn: async () => (await api.get("/notifications/preferences")).data });
    const change = async (field, value) => {
        try {
            await api.patch("/notifications/preferences", { [field]: value });
            await cache.invalidateQueries({ queryKey: ["notification-preferences"] });
        }
        catch (error) {
            Alert.alert("Couldn't save preference", errorMessage(error));
        }
    };
    const enablePush = async () => {
        try {
            await enablePushNotifications();
            Alert.alert("Notifications enabled", "You can change the types of updates below.");
        }
        catch (error) {
            Alert.alert("Push notifications unavailable", errorMessage(error));
        }
    };
    const markRead = async (item) => {
        if (!item.read_at)
            await api.patch(`/notifications/${item.id}/read`).then(() => cache.invalidateQueries({ queryKey: ["notifications"] })).catch(() => undefined);
        if (typeof item.data.vendor_id === "string")
            navigation.navigate("Vendor", { vendorId: item.data.vendor_id, name: item.title.replace(/ is open$/, "") });
    };
    return <Page><ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: 34 }}><Reveal><Heading title="Notifications" subtitle="Choose updates and see recent activity"/></Reveal>
    <Reveal index={1}><Button title="Enable push notifications" onPress={enablePush}/></Reveal>
    <Reveal index={2}>
      <SectionLabel>What you hear about</SectionLabel>
      <RowGroup>
        {[["vendor_updates", "Vendor updates"], ["favorites", "Saved vendors"], ["promotions", "Promotions"], ["system", "Service notices"]].map(([field, label], index) => <View key={field} style={{ minHeight: 56, flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12, paddingHorizontal: 15, borderTopWidth: index === 0 ? 0 : 1, borderTopColor: colors.line }}><Text style={{ color: colors.ink, fontSize: 14.5, fontWeight: "600" }}>{label}</Text><Switch accessibilityLabel={label} value={prefs.data?.[field] ?? field !== "promotions"} onValueChange={(value) => change(field, value)} trackColor={{ true: colors.primary }}/></View>)}
      </RowGroup>
    </Reveal>
    <Reveal index={3}><SectionLabel>Recent activity</SectionLabel></Reveal>
    {inbox.isLoading ? <Loading label="Loading your updates…"/> : inbox.isError ? <Notice text={errorMessage(inbox.error)} onRetry={() => inbox.refetch()}/> : inbox.data?.length ? inbox.data.map((item, index) => <Reveal key={item.id} index={Math.min(index, 6)}><Card onPress={() => markRead(item)} style={{ backgroundColor: item.read_at ? colors.card : colors.paleOrange, borderColor: item.read_at ? colors.line : colors.lineStrong, marginTop: 8 }}>
      <View style={{ flexDirection: "row", alignItems: "flex-start", gap: 10 }}>
        <View style={{ height: 8, width: 8, borderRadius: 4, marginTop: 6, backgroundColor: item.read_at ? colors.lineStrong : colors.primary }}/>
        <View style={{ flex: 1 }}>
          <Text style={{ color: colors.ink, fontWeight: "800", fontSize: 14.5 }}>{item.title}</Text>
          <Text style={{ color: colors.inkSoft, marginTop: 5, lineHeight: 20, fontSize: 13 }}>{item.body}</Text>
          <Text style={{ color: colors.muted, fontSize: 11, marginTop: 8 }}>{new Date(item.created_at).toLocaleString()}</Text>
        </View>
      </View>
    </Card></Reveal>) : <Notice text="No notifications yet. Saved vendors can send an update when they open."/>}
  </ScrollView></Page>;
}
export function DeleteAccountScreen({ navigation }) {
    const [password, setPassword] = useState("");
    const [busy, setBusy] = useState(false);
    const auth = useAuth();
    const remove = () => Alert.alert("Permanently delete account?", "Your profile, reviews, saved vendors, and sole-managed listings will be removed or deactivated. This cannot be undone.", [
        { text: "Keep account", style: "cancel" },
        { text: "Delete account", style: "destructive", onPress: async () => {
                setBusy(true);
                try {
                    await api.delete("/auth/me", { data: { password } });
                    await auth.logout();
                    navigation.reset({ index: 0, routes: [{ name: "Tabs" }] });
                }
                catch (error) {
                    Alert.alert("Account not deleted", errorMessage(error));
                }
                finally {
                    setBusy(false);
                }
            } },
    ]);
    return <Page><ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: 34 }}>
    <Reveal><Heading title="Delete your account" subtitle="Confirm with your password to continue."/></Reveal>
    <Reveal index={1}>
      <Card style={{ backgroundColor: colors.errorSoft, borderColor: colors.error }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 9, marginBottom: 8 }}>
          <Text style={{ fontSize: 18, color: colors.error }}>⚠</Text>
          <Text style={{ color: colors.error, fontWeight: "900", fontSize: 13.5, letterSpacing: 0.2 }}>This cannot be undone</Text>
        </View>
        <Text style={{ color: colors.inkSoft, lineHeight: 22, fontSize: 13.5 }}>This removes your reviews and saved places, revokes all sessions, anonymizes your account, and hides vendor profiles you solely manage. Vendor profiles with other managers stay active.</Text>
      </Card>
    </Reveal>
    <Reveal index={2}>
      <Field label="Current password" value={password} onChangeText={setPassword} secureTextEntry/>
      <Button title={busy ? "Deleting…" : "Continue to delete"} onPress={remove} disabled={busy || !password}/>
    </Reveal>
  </ScrollView></Page>;
}
export function VendorDashboardScreen({ navigation }) {
    const cache = useQueryClient();
    const mine = useQuery({ queryKey: ["my-vendors"], queryFn: async () => (await api.get("/vendors/mine")).data });
    const [busy, setBusy] = useState(null);
    const setStatus = async (vendor, status) => {
        setBusy(vendor.id);
        try {
            await api.patch(`/vendors/${vendor.id}/status`, { status });
            await cache.invalidateQueries({ queryKey: ["my-vendors"] });
        }
        catch (error) {
            Alert.alert("Couldn't update status", errorMessage(error));
        }
        finally {
            setBusy(null);
        }
    };
    const imHere = async (vendor) => {
        setBusy(vendor.id);
        try {
            const permission = await Location.requestForegroundPermissionsAsync();
            if (permission.status !== "granted")
                throw new Error("Allow location while using the app to share your current place.");
            const location = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High });
            const { latitude, longitude, accuracy } = location.coords;
            let label = `${latitude.toFixed(5)}, ${longitude.toFixed(5)}`;
            try {
                const [address] = await Location.reverseGeocodeAsync({ latitude, longitude });
                if (address) {
                    const parts = [address.name, address.street, address.district, address.city, address.region]
                        .filter((part) => !!part?.trim())
                        .filter((part, index, all) => all.findIndex((candidate) => candidate.toLowerCase() === part.toLowerCase()) === index);
                    if (parts.length)
                        label = parts.slice(0, 3).join(", ").slice(0, 180);
                }
            }
            catch { /* Coordinates remain available when reverse geocoding is offline. */ }
            await api.post(`/vendors/${vendor.id}/location/live`, {
                latitude, longitude, accuracy_m: Math.round(accuracy ?? 0), label,
            });
            Alert.alert("You're on the map", `${label}${accuracy != null ? ` · GPS accuracy ±${Math.round(accuracy)} m` : ""}. Your live location is shared until it expires.`);
            await cache.invalidateQueries({ queryKey: ["nearby"] });
        }
        catch (error) {
            Alert.alert("Couldn't share location", errorMessage(error));
        }
        finally {
            setBusy(null);
        }
    };
    const stopHere = async (vendor) => {
        setBusy(vendor.id);
        try {
            await api.delete(`/vendors/${vendor.id}/location/live`);
            Alert.alert("Live location stopped");
            await cache.invalidateQueries({ queryKey: ["nearby"] });
        }
        catch (error) {
            Alert.alert("Couldn't stop sharing", errorMessage(error));
        }
        finally {
            setBusy(null);
        }
    };
    if (mine.isLoading)
        return <Loading label="Loading your businesses…"/>;
    return <Page><ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: 34 }}><Reveal><Heading title="Vendor dashboard" subtitle="Quick updates help customers find you"/></Reveal>
    <Reveal index={1}><Button title="＋ Add your food business" onPress={() => navigation.navigate("CreateVendor")}/></Reveal>
    {mine.isError ? <Notice text={errorMessage(mine.error)} onRetry={() => mine.refetch()}/> : mine.data?.length ? mine.data.map((v, index) => <Reveal key={v.id} index={Math.min(index + 2, 6)}><Card style={{ marginTop: 16 }}>
      <Text style={{ color: colors.ink, fontSize: 19, fontWeight: "900", letterSpacing: -0.35 }}>{v.name}</Text>
      <Text style={{ color: colors.inkSoft, textTransform: "capitalize", marginTop: 4, fontSize: 12.5 }}>{v.vendor_type.replaceAll("_", " ")}</Text>
      <View style={{ marginTop: 11, marginBottom: 14 }}><Pill text={v.status.replaceAll("_", " ")} positive={v.status === "open"}/></View>
      <View style={{ gap: 8 }}>
        <Button title={busy === v.id ? "Updating…" : "I'm Here · share live location"} onPress={() => imHere(v)} disabled={busy === v.id}/>
        <View style={{ flexDirection: "row", gap: 8 }}>
          <View style={{ flex: 1 }}><Button title="I'm Open" onPress={() => setStatus(v, "open")} disabled={busy === v.id}/></View>
          <View style={{ flex: 1 }}><Button title="I'm Closed" onPress={() => setStatus(v, "closed")} secondary disabled={busy === v.id}/></View>
        </View>
        <View style={{ flexDirection: "row", gap: 8 }}>
          <View style={{ flex: 1 }}><Button title="Sold out" onPress={() => setStatus(v, "sold_out")} secondary disabled={busy === v.id}/></View>
          <View style={{ flex: 1 }}><Button title="Stop live location" onPress={() => stopHere(v)} secondary disabled={busy === v.id}/></View>
        </View>
        <View style={{ flexDirection: "row", gap: 8 }}>
          <View style={{ flex: 1 }}><Button title="Manage menu" onPress={() => navigation.navigate("VendorMenu", { vendorId: v.id, name: v.name })} secondary/></View>
          <View style={{ flex: 1 }}><Button title="Weekly schedule" onPress={() => navigation.navigate("VendorSchedule", { vendorId: v.id, name: v.name })} secondary/></View>
        </View>
      </View>
      <VendorOrdersPanel vendorId={v.id}/>
      <VendorDeliverySettings vendor={v}/>
    </Card></Reveal>) : <Notice text="No vendor profiles yet. Create one to manage your menu and location."/>}
  </ScrollView></Page>;
}
export function VendorMenuScreen({ route }) {
    const { vendorId, name } = route.params;
    const cache = useQueryClient();
    const [itemName, setItemName] = useState("");
    const [price, setPrice] = useState("");
    const [prepTime, setPrepTime] = useState("10");
    const [servingSize, setServingSize] = useState("");
    const [isSpecial, setIsSpecial] = useState(false);
    const [editingId, setEditingId] = useState(null);
    const [editPrepTime, setEditPrepTime] = useState("10");
    const [editServingSize, setEditServingSize] = useState("");
    const [editIsSpecial, setEditIsSpecial] = useState(false);
    const [busy, setBusy] = useState(false);
    const menu = useQuery({ queryKey: ["menu", vendorId], queryFn: async () => (await api.get(`/vendors/${vendorId}/menu`)).data });
    const add = async () => {
        const amount = Number(price);
        if (!Number.isFinite(amount) || amount < 0)
            return Alert.alert("Check price", "Enter a valid price in rupees.");
        const minutes = Number(prepTime);
        if (!Number.isInteger(minutes) || minutes < 1 || minutes > 240)
            return Alert.alert("Check preparation time", "Enter a whole number from 1 to 240 minutes.");
        setBusy(true);
        try {
            await api.post(`/vendors/${vendorId}/menu/items`, { name: itemName.trim(), price: amount, prep_time_minutes: minutes, serving_size: servingSize.trim() || null, is_house_special: isSpecial, is_available: true });
            setItemName("");
            setPrice("");
            setPrepTime("10");
            setServingSize("");
            setIsSpecial(false);
            await cache.invalidateQueries({ queryKey: ["menu", vendorId] });
        }
        catch (error) {
            Alert.alert("Couldn't add item", errorMessage(error));
        }
        finally {
            setBusy(false);
        }
    };
    const saveDetails = async (itemId) => {
        const minutes = Number(editPrepTime);
        if (!Number.isInteger(minutes) || minutes < 1 || minutes > 240)
            return Alert.alert("Check preparation time", "Enter a whole number from 1 to 240 minutes.");
        setBusy(true);
        try {
            await api.patch(`/vendors/${vendorId}/menu/items/${itemId}`, { prep_time_minutes: minutes, serving_size: editServingSize.trim() || null, is_house_special: editIsSpecial });
            setEditingId(null);
            await cache.invalidateQueries({ queryKey: ["menu", vendorId] });
        }
        catch (error) {
            Alert.alert("Couldn't update food details", errorMessage(error));
        }
        finally {
            setBusy(false);
        }
    };
    const available = async (item) => {
        try {
            await api.patch(`/vendors/${vendorId}/menu/items/${item.id}`, { is_available: !item.is_available });
            await cache.invalidateQueries({ queryKey: ["menu", vendorId] });
        }
        catch (error) {
            Alert.alert("Couldn't update item", errorMessage(error));
        }
    };
    const remove = (item) => Alert.alert("Remove menu item?", item.name, [
        { text: "Cancel", style: "cancel" }, { text: "Remove", style: "destructive", onPress: async () => { await api.delete(`/vendors/${vendorId}/menu/items/${item.id}`).then(() => cache.invalidateQueries({ queryKey: ["menu", vendorId] })).catch((e) => Alert.alert("Couldn't remove", errorMessage(e))); } },
    ]);
    return <Page><ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: 34 }}><Reveal><Heading title={name} subtitle="Menu management · add prep time and portion details"/></Reveal>
    <Reveal index={1}><Card>
      <SectionLabel>Add an item</SectionLabel>
      <Field label="Food name" value={itemName} onChangeText={setItemName} placeholder="e.g. Masala dosa"/>
      <Field label="Price (₹)" value={price} onChangeText={setPrice} placeholder="50" keyboardType="numeric"/>
      <View style={{ flexDirection: "row", gap: 10, marginTop: 4 }}>
        <View style={{ flex: 1 }}><Field label="Prep time (minutes)" value={prepTime} onChangeText={setPrepTime} placeholder="10" keyboardType="numeric"/></View>
        <View style={{ flex: 1 }}><Field label="Serving size" value={servingSize} onChangeText={setServingSize} placeholder="1 plate / 2 pcs"/></View>
      </View>
      <Text onPress={() => setIsSpecial((value) => !value)} style={{ color: isSpecial ? colors.primary : colors.muted, fontWeight: "700", paddingVertical: 10, fontSize: 13 }}>{isSpecial ? "★ House special selected · tap to remove" : "☆ Mark as a house special"}</Text>
      <Button title={busy ? "Adding…" : "Add to menu"} onPress={add} disabled={busy || !itemName.trim() || !price}/>
    </Card></Reveal>
    <Reveal index={2}><SectionLabel>Current menu</SectionLabel></Reveal>
    {menu.isLoading ? <Loading label="Loading your menu…"/> : menu.isError ? <Notice text={errorMessage(menu.error)} onRetry={() => menu.refetch()}/> : menu.data?.length ? menu.data.map((item, index) => <Reveal key={item.id} index={Math.min(index + 3, 6)}><Card style={{ marginTop: 8 }}>
      <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "flex-start", gap: 12 }}>
        <View style={{ flex: 1 }}>
          <Text style={{ color: colors.ink, fontWeight: "800", fontSize: 16 }}>{item.name}{item.is_house_special ? "  ★ HOUSE SPECIAL" : ""}</Text>
          <Text style={{ color: colors.primary, fontWeight: "800", marginTop: 4 }}>₹{Number(item.price).toFixed(0)}</Text>
          <Text style={{ color: colors.muted, fontSize: 12, marginTop: 5 }}>Ready in about {item.prep_time_minutes} min{item.serving_size ? ` · ${item.serving_size}` : ""}</Text>
        </View>
        <View style={{ gap: 6, alignItems: "flex-end" }}>
          <Text accessibilityRole="button" onPress={() => available(item)} style={{ color: item.is_available ? colors.green : colors.error, fontWeight: "700", padding: 8 }}>{item.is_available ? "Available · tap" : "Sold out · tap"}</Text>
          <Text accessibilityRole="button" onPress={() => { if (editingId === item.id) {
            setEditingId(null);
            return;
        } setEditingId(item.id); setEditPrepTime(String(item.prep_time_minutes)); setEditServingSize(item.serving_size ?? ""); setEditIsSpecial(item.is_house_special); }} style={{ color: colors.primary, fontSize: 12, padding: 6 }}>Edit food details</Text>
          <Text accessibilityRole="button" onPress={() => remove(item)} style={{ color: colors.muted, fontSize: 12, padding: 6 }}>Remove item</Text>
        </View>
      </View>
      {editingId === item.id && <View style={{ marginTop: 10, paddingTop: 10, borderTopWidth: 1, borderTopColor: colors.line }}>
        <Field label="Prep time (minutes)" value={editPrepTime} onChangeText={setEditPrepTime} keyboardType="numeric"/>
        <Field label="Serving size" value={editServingSize} onChangeText={setEditServingSize} placeholder="1 plate / 2 pcs"/>
        <Text onPress={() => setEditIsSpecial((value) => !value)} style={{ color: editIsSpecial ? colors.primary : colors.muted, fontWeight: "700", paddingVertical: 8 }}>{editIsSpecial ? "★ House special · tap to remove" : "☆ Mark as a house special"}</Text>
        <Button title={busy ? "Saving…" : "Save food details"} onPress={() => saveDetails(item.id)} disabled={busy}/>
      </View>}</Card></Reveal>) : <Notice text="Your menu is empty. Add your first item above."/>}</ScrollView></Page>;
}
const days = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
export function VendorScheduleScreen({ route }) {
    const { vendorId, name } = route.params;
    const cache = useQueryClient();
    const [day, setDay] = useState(0);
    const [start, setStart] = useState("07:00");
    const [end, setEnd] = useState("11:00");
    const [label, setLabel] = useState("");
    const [busy, setBusy] = useState(false);
    const schedule = useQuery({ queryKey: ["schedule", vendorId], queryFn: async () => (await api.get(`/vendors/${vendorId}/schedule`)).data });
    const add = async () => {
        setBusy(true);
        try {
            const permission = await Location.requestForegroundPermissionsAsync();
            if (permission.status !== "granted")
                throw new Error("Allow location to set where customers can find you during these hours.");
            const current = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High });
            const entry = { day_of_week: day, start_time: `${start}:00`, end_time: `${end}:00`, latitude: current.coords.latitude, longitude: current.coords.longitude, label: label.trim() || null, valid_from: null, valid_until: null };
            const entries = [...(schedule.data ?? []).map((s) => ({ day_of_week: s.day_of_week, start_time: s.start_time, end_time: s.end_time, latitude: s.latitude, longitude: s.longitude, label: s.label, valid_from: s.valid_from, valid_until: s.valid_until })), entry];
            await api.put(`/vendors/${vendorId}/schedule`, { entries });
            await cache.invalidateQueries({ queryKey: ["schedule", vendorId] });
            Alert.alert("Schedule saved", `${days[day]} ${start}–${end}`);
        }
        catch (error) {
            Alert.alert("Couldn't save schedule", errorMessage(error));
        }
        finally {
            setBusy(false);
        }
    };
    const remove = async (entry) => {
        try {
            const entries = (schedule.data ?? []).filter((s) => s.id !== entry.id).map((s) => ({ day_of_week: s.day_of_week, start_time: s.start_time, end_time: s.end_time, latitude: s.latitude, longitude: s.longitude, label: s.label, valid_from: s.valid_from, valid_until: s.valid_until }));
            await api.put(`/vendors/${vendorId}/schedule`, { entries });
            await cache.invalidateQueries({ queryKey: ["schedule", vendorId] });
        }
        catch (error) {
            Alert.alert("Couldn't remove schedule", errorMessage(error));
        }
    };
    return <Page><ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: 34 }}><Reveal><Heading title={name} subtitle="Your usual location and hours · India time"/></Reveal>
    <Reveal index={1}><Card><SectionLabel>Add a weekly time</SectionLabel><ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 12 }} contentContainerStyle={{ gap: 8, paddingRight: 4 }}>{days.map((value, index) => <Chip key={value} label={value.slice(0, 3)} active={day === index} onPress={() => setDay(index)} />)}</ScrollView><View style={{ flexDirection: "row", gap: 10, marginBottom: 10 }}><View style={{ flex: 1 }}><Field label="From (24h)" value={start} onChangeText={setStart} placeholder="07:00"/></View><View style={{ flex: 1 }}><Field label="Until (24h)" value={end} onChangeText={setEnd} placeholder="11:00"/></View></View><Field label="Location label" value={label} onChangeText={setLabel} placeholder="College gate, beach road…"/><Text style={{ color: colors.muted, fontSize: 12, marginBottom: 14, lineHeight: 18 }}>We'll use your current GPS position for this stop. Schedules describe usual hours; customers still see your explicit open/closed status.</Text><Button title={busy ? "Saving…" : `Save ${days[day]} hours`} onPress={add} disabled={busy}/></Card></Reveal>
    <Reveal index={2}><SectionLabel>Usual stops</SectionLabel></Reveal>
    {schedule.isLoading ? <Loading label="Loading your schedule…"/> : schedule.data?.length ? schedule.data.map((s, index) => <Reveal key={s.id} index={Math.min(index + 3, 6)}><Card style={{ marginTop: 8 }}><View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12 }}><View style={{ flex: 1 }}><Text style={{ color: colors.ink, fontWeight: "800" }}>{days[s.day_of_week]} · {String(s.start_time).slice(0, 5)}–{String(s.end_time).slice(0, 5)}</Text><Text style={{ color: colors.muted, marginTop: 4, fontSize: 12.5 }}>{s.label || `${Number(s.latitude).toFixed(4)}, ${Number(s.longitude).toFixed(4)}`}</Text></View><Text accessibilityRole="button" accessibilityLabel={`Remove ${days[s.day_of_week]} schedule`} onPress={() => remove(s)} style={{ color: colors.error, padding: 10, fontSize: 13, fontWeight: "700" }}>Remove</Text></View></Card></Reveal>) : <Notice text="No weekly schedule yet."/>}</ScrollView></Page>;
}
export function CreateVendorScreen({ navigation }) {
    const cache = useQueryClient();
    const [name, setName] = useState("");
    const [kind, setKind] = useState("cart");
    const [description, setDescription] = useState("");
    const [busy, setBusy] = useState(false);
    const kinds = ["cart", "stall", "dhaba", "mess", "tiffin", "food_truck", "shop", "temporary"];
    const submit = async () => {
        setBusy(true);
        try {
            await api.post("/vendors", { name, vendor_type: kind, description: description || null });
            await cache.invalidateQueries({ queryKey: ["my-vendors"] });
            Alert.alert("Profile created", "Add your location and menu from the vendor dashboard.");
            navigation.goBack();
        }
        catch (error) {
            Alert.alert("Couldn't create vendor", errorMessage(error));
        }
        finally {
            setBusy(false);
        }
    };
    return <Page><ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: 34 }}><Reveal><Heading title="Add your business" subtitle="Start with the basics. You can update this later."/></Reveal>
    <Reveal index={1}>
      <Field label="Business name" value={name} onChangeText={setName} placeholder="e.g. Amma's Idli Cart"/>
      <SectionLabel>What kind of place?</SectionLabel>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8, marginBottom: 18 }}>{kinds.map((k) => <Chip key={k} label={k.replaceAll("_", " ")} active={kind === k} onPress={() => setKind(k)} />)}</View>
      <Field label="Short description" value={description} onChangeText={setDescription} placeholder="What do people come here for?" multiline/>
      <Button title={busy ? "Creating…" : "Create vendor profile"} onPress={submit} disabled={busy || name.trim().length < 2}/>
    </Reveal>
  </ScrollView></Page>;
}
