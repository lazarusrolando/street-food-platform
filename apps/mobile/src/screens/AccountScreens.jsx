import appConfig from "../../app.json";
import MaterialIcon from "../components/MaterialIcon";
import { useEffect, useRef, useState } from "react";
import { useIsFocused } from "@react-navigation/native";
import { Alert, AppState, Pressable, RefreshControl, ScrollView, Switch, Text, View } from "react-native";
import * as Location from "expo-location";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { api, errorMessage } from "../api/client";
import { useAuth } from "../store/auth";
import { useTheme } from "../store/theme";
import { Button, Card, Chip, Field, Heading, Loading, Notice, Page, Pill, PressableScale, Reveal, SectionLabel } from "../components/UI";
import { colors, radius } from "../theme";
import { languages, useLanguage } from "../i18n";
import { dateText, vendorState, vendorType } from "../i18n/format";
import { devicePushConfigured, enablePushNotifications } from "../api/notifications";
import { CustomerOrderHistory, VendorDeliverySettings, VendorOrdersPanel } from "./VendorOrdersPanel";
import { DriverDeliveries } from "./DeliveryTracking";
import VendorLiveLocation from "../components/VendorLiveLocation";
import {AdminFreshBatches} from "../components/FreshBatches";
import ShopOfferSettings from "../components/ShopOfferSettings";
import { canModerate } from "./moderationModel.mjs";

/** Icon bubble + label + optional value/chevron. Shared by the account and settings screens. */
function SettingsRow({ glyph, label, value, onPress, accessibilityLabel, danger = false, first = false }) {
    return <PressableScale onPress={onPress} accessibilityLabel={accessibilityLabel ?? label} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 14, paddingHorizontal: 15, borderTopWidth: first ? 0 : 1, borderTopColor: colors.line }}>
            <View style={{ height: 36, width: 36, borderRadius: 18, backgroundColor: danger ? colors.errorSoft : colors.primarySoft, alignItems: "center", justifyContent: "center" }}>
                <MaterialIcon name={glyph} color={danger ? colors.error : colors.primary} size={17}/>
            </View>
            <Text style={{ flex: 1, color: danger ? colors.error : colors.ink, fontSize: 14.5, fontWeight: "700" }}>{label}</Text>
            {value ? <Text style={{ color: colors.muted, fontSize: 12.5, maxWidth: 140, textAlign: "right" }} numberOfLines={1}>{value}</Text> : null}
            <MaterialIcon name="chevron-right" color={danger ? colors.error : colors.muted} size={20}/>
        </View>
    </PressableScale>;
}

/** Card that hugs a stack of SettingsRow children without inner padding. */
function RowGroup({ children }) {
    return <Card style={{ padding: 0, overflow: "hidden", borderRadius: radius.lg, borderColor: colors.line, borderWidth: 1 }}>{children}</Card>;
}
export function ProfileScreen({ navigation }) {
    const user = useAuth(state => state.user);
    const t = useLanguage(state => state.t);
    return <Page><ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: 34 }}>
      <Reveal><Heading title={t("your_corner")} subtitle={user ? t("hello_user", { name: user.display_name }) : t("save_and_share")} /></Reveal>
      {user ? <Reveal index={1}><Card style={{ flexDirection: "row", alignItems: "center", gap: 13 }}>
        <View style={{ height: 52, width: 52, borderRadius: 26, backgroundColor: colors.primarySoft, alignItems: "center", justifyContent: "center" }}>
          <Text style={{ fontSize: 22, color: colors.primaryDark, fontWeight: "900" }}>{(user.display_name ?? "?").slice(0, 1).toUpperCase()}</Text>
        </View>
        <View style={{ flex: 1 }}>
          <Text style={{ color: colors.ink, fontWeight: "900", fontSize: 18 }} numberOfLines={1}>{user.display_name}</Text>
          <Text style={{ color: colors.muted, marginTop: 4, fontSize: 12.5 }} numberOfLines={1}>{user.email}</Text>
        </View>
      </Card></Reveal> : null}
      <Reveal index={2} style={{ marginTop: 16 }}>
        <RowGroup>
          <SettingsRow first glyph="settings" label={t("account_settings")} onPress={() => navigation.navigate("AccountSettings")} />
          {user?.platform_role === "admin" && <SettingsRow glyph="dashboard" label={t("admin_tab")} onPress={() => navigation.navigate("AdminDashboard")} />}
          {canModerate(user?.platform_role) && <SettingsRow glyph="report-problem" label={t("moderation_title")} onPress={() => navigation.navigate("Moderation")} />}
          {user && <SettingsRow glyph="local-shipping" label={t("driver_deliveries")} onPress={() => navigation.navigate("DriverDeliveries")} accessibilityLabel={t("driver_deliveries")} />}
        </RowGroup>
      </Reveal>
      {user ? <Reveal index={3}><CustomerOrderHistory /></Reveal> : <>
        <Reveal index={3} style={{ marginTop: 16 }}><Button title={t("sign_in")} onPress={() => navigation.navigate("Login")} /></Reveal>
        <Reveal index={4} style={{ marginTop: 12 }}><Button title={t("create_account")} secondary onPress={() => navigation.navigate("Register")} /></Reveal>
      </>}
      <Reveal index={5}><Text style={{ color: colors.muted, fontSize: 12, textAlign: "center", marginTop: 28, lineHeight: 18 }}>{t("community_disclaimer")}{"\n"}Namma Saapadu · v{appConfig.expo.version} ({appConfig.expo.android.versionCode})</Text></Reveal>
    </ScrollView></Page>;
}

export function AccountSettingsScreen({ navigation }) {
    const user = useAuth(state => state.user);
    const logout = useAuth(state => state.logout);
    const themePreference = useTheme(state => state.preference);
    const setThemePreference = useTheme(state => state.setPreference);
    const language = useLanguage(state => state.language);
    const setLanguage = useLanguage(state => state.setLanguage);
    const t = useLanguage(state => state.t);
    const [nameDraft, setNameDraft] = useState(null);
    const [busy, setBusy] = useState(null);
    const [message, setMessage] = useState("");
    const working = useRef(false);
    const displayName = nameDraft ?? user?.display_name ?? "";

    async function run(kind, task) {
        if (working.current) return;
        working.current = true;
        setBusy(kind);
        setMessage("");
        try { await task(); }
        catch (error) { setMessage(errorMessage(error)); }
        finally { working.current = false; setBusy(null); }
    }

    const saveName = () => run("name", async () => {
        const value = displayName.trim();
        if (!user || value === user.display_name || value.length < 2 || value.length > 120) return;
        const { data } = await api.patch("/auth/me", { display_name: value });
        const current = useAuth.getState().user;
        if (current?.id !== user.id || data.id !== user.id) return;
        useAuth.setState({ user: { ...current, display_name: data.display_name } });
        setNameDraft(null);
        setMessage(t("profile_saved"));
    });
    const chooseLanguage = code => run("language", async () => {
        if (code === language) return;
        await setLanguage(code);
        if (user && useAuth.getState().user?.id === user.id) {
            try { await api.patch("/auth/me", { preferred_language: code }); }
            catch { setMessage(useLanguage.getState().t("language_not_synced")); }
        }
    });
    const signOut = () => run("logout", async () => {
        await logout();
        setNameDraft(null);
        if (navigation.canGoBack()) navigation.goBack();
    });

    return <Page><ScrollView keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: 34 }}>
      {user && <Reveal><Card style={{ gap: 8 }}>
        <Text style={{ color: colors.inkSoft, fontSize: 13 }}>{t("email")}: {user.email}</Text>
        <Field label={t("account_display_name")} value={displayName} onChangeText={setNameDraft} />
        <Button title={t("account_save_changes")} onPress={() => void saveName()} disabled={Boolean(busy) || displayName.trim() === user.display_name || displayName.trim().length < 2 || displayName.trim().length > 120} />
      </Card></Reveal>}
      {message ? <Text accessibilityLiveRegion="polite" style={{ color: colors.inkSoft, marginVertical: 8 }}>{message}</Text> : null}
    <Reveal index={1}><SectionLabel>{t("appearance")}</SectionLabel></Reveal>
    <Reveal index={2}>
      <Card style={{ backgroundColor: colors.cardAlt }}>
        <Text style={{ color: colors.inkSoft, fontSize: 12.5, lineHeight: 18 }}>{t("theme_description")}</Text>
        <View style={{ flexDirection: "row", alignItems: "stretch", gap: radius.sm, marginTop: 14 }}>
          {[["system", "system_default"], ["light", "light_mode"], ["dark", "dark_mode"]].map(([mode, labelKey]) => {
            const selected = themePreference === mode;
            return <Pressable
              key={mode}
              accessibilityRole="button"
              accessibilityLabel={t(labelKey)}
              accessibilityState={{ selected }}
              onPress={() => void run("theme", () => setThemePreference(mode))} disabled={Boolean(busy)}
              style={{ flex: 1, minWidth: 0, minHeight: 64, alignItems: "center", justifyContent: "center", paddingHorizontal: 8, paddingVertical: 10, borderRadius: radius.md, borderWidth: 1.5, borderColor: selected ? colors.primary : colors.lineStrong, backgroundColor: selected ? colors.primarySoft : colors.card }}
            >
              <Text style={{ color: selected ? colors.primaryDark : colors.inkSoft, fontSize: 12, lineHeight: 16, textAlign: "center", fontWeight: "800", includeFontPadding: false }}>
                {t(labelKey)}
              </Text>
            </Pressable>;
          })}
        </View>
      </Card>
    </Reveal>
    <Reveal index={4}>
        <SectionLabel>{t("choose_language")}</SectionLabel>
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8, marginBottom: 18 }}>{languages.map((entry) => <Chip key={entry.code} label={entry.name} active={language === entry.code} onPress={() => chooseLanguage(entry.code)} />)}</View>
      </Reveal>
      {user && <Reveal index={5}>
        <SectionLabel>{t("session")}</SectionLabel>
        <RowGroup>
          <SettingsRow first glyph="notifications" label={t("notifications_preferences")} onPress={() => navigation.navigate("Notifications")} />
          <SettingsRow glyph="logout" label={t("sign_out")} onPress={() => void signOut()} />
          <SettingsRow glyph="delete-outline" label={t("delete_account")} danger onPress={() => navigation.navigate("DeleteAccount")} />
        </RowGroup>
      </Reveal>}
    </ScrollView></Page>;
}
export function NotificationsScreen({ navigation }) {
    const isFocused = useIsFocused();
    const [appState, setAppState] = useState(AppState.currentState);
    useEffect(() => {
        const subscription = AppState.addEventListener("change", setAppState);
        return () => subscription.remove();
    }, []);
    const language = useLanguage(state => state.language);
    const cache = useQueryClient();
    const userId = useAuth(state => state.user?.id);
    const t = useLanguage(state => state.t);
    const [saving, setSaving] = useState(null);
    const [saveError, setSaveError] = useState("");
    const [pushBusy, setPushBusy] = useState(false);
    const [refreshing, setRefreshing] = useState(false);
    const saveLock = useRef(false);
    const pendingRead = useRef(new Set());
    const inboxKey = ["notifications", userId];
    const prefsKey = ["notification-preferences", userId];
    const visible = Boolean(userId && isFocused && (appState === "active" || appState === null));
    const inbox = useQuery({ queryKey: inboxKey, queryFn: async ({signal}) => (await api.get("/notifications", { params: { limit: 50 }, signal })).data, enabled: visible, gcTime: 0, refetchInterval: visible ? 15_000 : false });
    const prefs = useQuery({ queryKey: prefsKey, queryFn: async ({signal}) => (await api.get("/notifications/preferences", {signal})).data,
        enabled: visible && !saving, gcTime: 0, refetchInterval: visible && !saving ? 15_000 : false });
    useEffect(() => {
        if (!visible) {
            void cache.cancelQueries({ queryKey: inboxKey, exact: true });
            void cache.cancelQueries({ queryKey: prefsKey, exact: true });
        }
    }, [visible, userId]);

    const change = async (field, value) => {
        if (!userId || !prefs.data || saveLock.current) return;
        saveLock.current = true;
        setSaving(field);
        setSaveError("");
        try {
            await cache.cancelQueries({ queryKey: prefsKey, exact: true });
            const { data } = await api.patch("/notifications/preferences", { [field]: value });
            if (useAuth.getState().user?.id === userId) {
                cache.setQueryData(prefsKey, data);
                if (field === "vendor_updates") {
                    await cache.cancelQueries({ queryKey: inboxKey, exact: true });
                    if (useAuth.getState().user?.id===userId) {
                        if (!value) cache.setQueryData(inboxKey, rows => rows?.filter(item => item.data?.kind !== "fresh_batch"));
                        void cache.invalidateQueries({ queryKey: inboxKey, exact: true });
                    }
                }
            }
        } catch (error) {
            if (useAuth.getState().user?.id === userId) setSaveError(errorMessage(error));
        } finally {
            saveLock.current = false;
            setSaving(null);
        }
    };
    const refresh = async () => {
        if (!userId || refreshing) return;
        setRefreshing(true);
        try {
            // Don't let a refresh replace a preference change that is still saving.
            await Promise.all([inbox.refetch(), ...(saveLock.current ? [] : [prefs.refetch()])]);
        } finally {
            setRefreshing(false);
        }
    };
    const enablePush = async () => {
        if (pushBusy) return;
        setPushBusy(true);
        try {
            await enablePushNotifications();
            Alert.alert(t("notifications_enabled"), t("notifications_enabled"));
        } catch (error) {
            Alert.alert(t("push_unavailable"), errorMessage(error));
        } finally { setPushBusy(false); }
    };
    const markRead = async (item) => {
        if (pendingRead.current.has(item.id)) return;
        pendingRead.current.add(item.id);
        try {
            if (!item.read_at) {
                await api.patch(`/notifications/${item.id}/read`);
                if (useAuth.getState().user?.id !== userId) return;
                await cache.cancelQueries({ queryKey: inboxKey, exact: true });
                cache.setQueryData(inboxKey, rows => rows?.map(row =>
                    row.id === item.id ? { ...row, read_at: new Date().toISOString() } : row));
            }
            if (useAuth.getState().user?.id !== userId) return;
            if (typeof item.data?.vendor_id === "string") {
                navigation.navigate("Vendor", { vendorId: item.data.vendor_id, name: item.data.vendor_name ?? item.title.replace(/ is open$/, "") });
            }
        } catch (error) {
            if (useAuth.getState().user?.id === userId) Alert.alert(t("couldnt_update"), errorMessage(error));
        } finally { pendingRead.current.delete(item.id); }
    };
    if (!userId) return null;
    const options = [["vendor_updates", "vendor_updates"], ["favorites", "favorites_updates"], ["promotions", "promotions"], ["system", "service_notices"]];
    return <Page><ScrollView showsVerticalScrollIndicator={false}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void refresh()} tintColor={colors.primary} colors={[colors.primary]} />}
      contentContainerStyle={{ paddingBottom: 34 }}>
      <Reveal><Heading title={t("notifications_title")} subtitle={t("notifications_subtitle")} /></Reveal>
      {devicePushConfigured && <Reveal index={1}>
        <Button title={pushBusy ? t("loading") : t("enable_push")} disabled={pushBusy} onPress={enablePush} />
      </Reveal>}
      <Reveal index={2}>
        <SectionLabel>{t("what_you_hear_about")}</SectionLabel>
        {prefs.isLoading ? <Loading label={t("loading")} /> :
          !prefs.data ? <Notice text={errorMessage(prefs.error)} onRetry={() => void prefs.refetch()} /> :
          <RowGroup>{options.map(([field, key], index) => <View key={field} style={{ minHeight: 56, flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12, paddingHorizontal: 15, borderTopWidth: index === 0 ? 0 : 1, borderTopColor: colors.line }}>
            <Text style={{ color: colors.ink, fontSize: 14.5, fontWeight: "600", flex: 1 }}>{t(key)}</Text>
            <Switch accessibilityLabel={t(key)} disabled={saving !== null} value={Boolean(prefs.data[field])} onValueChange={value => void change(field, value)} trackColor={{ true: colors.primary }} />
          </View>)}</RowGroup>}
        {saving && <Text accessibilityLiveRegion="polite" style={{ color: colors.muted, marginTop: 6 }}>{t("saving")}</Text>}
        {saveError ? <Notice text={t("couldnt_save_preference") + ": " + saveError} /> : null}
        {prefs.data && prefs.isError && <Notice text={t("error_loading")} onRetry={() => void prefs.refetch()} />}
      </Reveal>
      <Reveal index={3}><SectionLabel>{t("recent_activity")}</SectionLabel></Reveal>
      {inbox.isError && <Notice text={errorMessage(inbox.error)} onRetry={() => void inbox.refetch()} />}
      {inbox.isLoading ? <Loading label={t("loading")} /> : inbox.data?.length ? inbox.data.map((item, index) => <Reveal key={item.id} index={Math.min(index, 6)}><Card onPress={() => void markRead(item)} style={{ backgroundColor: item.read_at ? colors.card : colors.paleOrange, borderColor: item.read_at ? colors.line : colors.lineStrong, marginTop: 8 }}>
        <View style={{ flexDirection: "row", alignItems: "flex-start", gap: 10 }}>
          <View style={{ height: 8, width: 8, borderRadius: 4, marginTop: 6, backgroundColor: item.read_at ? colors.lineStrong : colors.primary }}/>
          <View style={{ flex: 1 }}>
            <Text style={{ color: colors.ink, fontWeight: "800", fontSize: 14.5 }}>{item.data?.kind === "fresh_batch" ? t("batch_title") : item.category === "favorites" && item.data?.vendor_id && item.title.endsWith(" is open") ? t("shop_open_message",{name:item.title.slice(0,-8)}) : item.title}</Text>
            <Text style={{ color: colors.inkSoft, marginTop: 5, lineHeight: 20, fontSize: 13 }}>{item.data?.kind === "fresh_batch" ? t("batch_notice",{dish:item.data.item_name,shop:item.data.vendor_name}) : item.category === "favorites" && item.body === "A vendor you saved says it is open now." ? t("saved_shop_open_body") : item.body}</Text>
            <Text style={{ color: colors.muted, fontSize: 11, marginTop: 8 }}>{dateText(language,item.created_at)}</Text>
          </View>
        </View>
      </Card></Reveal>) : !inbox.isError ? <Notice text={t("no_notifications")} /> : null}
    </ScrollView></Page>;
}
export function DeleteAccountScreen({ navigation }) {
    const t = useLanguage(state => state.t);
    const [password, setPassword] = useState("");
    const [busy, setBusy] = useState(false);
    const auth = useAuth();
    const remove = () => Alert.alert(t("delete_account_title"), t("delete_warning"), [
        { text: t("cancel"), style: "cancel" },
        { text: t("delete_account"), style: "destructive", onPress: async () => {
                setBusy(true);
                try {
                    await api.delete("/auth/me", { data: { password } });
                    await auth.logout();
                    navigation.reset({ index: 0, routes: [{ name: "Tabs" }] });
                }
                catch (error) {
                    Alert.alert(t("delete_error"), errorMessage(error));
                }
                finally {
                    setBusy(false);
                }
            } },
    ]);
    return <Page><ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: 34 }}>
    <Reveal><Heading title={t("delete_account_title")} subtitle={t("delete_account_subtitle")}/></Reveal>
    <Reveal index={1}>
      <Card style={{ backgroundColor: colors.errorSoft, borderColor: colors.error }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 9, marginBottom: 8 }}>
          <MaterialIcon name="warning" color={colors.error} size={18}/>
          <Text style={{ color: colors.error, fontWeight: "900", fontSize: 13.5, letterSpacing: 0.2 }}>{t("cannot_undo")}</Text>
        </View>
        <Text style={{ color: colors.inkSoft, lineHeight: 22, fontSize: 13.5 }}>{t("delete_warning")}</Text>
      </Card>
    </Reveal>
    <Reveal index={2}>
      <Field label={t("current_password")} value={password} onChangeText={setPassword} secureTextEntry/>
      <Button title={busy ? t("deleting") : t("continue_delete")} onPress={remove} disabled={busy || !password}/>
    </Reveal>
  </ScrollView></Page>;
}
export function VendorDashboardScreen({ navigation }) {
    const isAdmin = useAuth(state => state.user?.platform_role === "admin");
    const t = useLanguage(state => state.t);
    const cache = useQueryClient();
    const mine = useQuery({ queryKey: ["my-vendors"], queryFn: async () => (await api.get("/vendors/mine")).data, enabled: isAdmin });
    const [busy, setBusy] = useState(null);
    const setStatus = async (vendor, status) => {
        setBusy(vendor.id);
        try {
            await api.patch(`/vendors/${vendor.id}/status`, { status });
            await cache.invalidateQueries({ queryKey: ["my-vendors"] });
        }
        catch (error) {
            Alert.alert(t("couldnt_update_status"), errorMessage(error));
        }
        finally {
            setBusy(null);
        }
    };

    const deleteShop = async (vendor) => {
        Alert.alert(
            t("delete_shop_confirm",{name:vendor.name}),
            t("delete_shop_warning"),
            [
                { text: t("keep_shop"), style: "cancel" },
                {
                    text: t("delete_shop_btn"),
                    style: "destructive",
                    onPress: async () => {
                        setBusy(vendor.id);
                        try {
                            await api.delete(`/vendors/${vendor.id}`);
                            await cache.invalidateQueries({ queryKey: ["my-vendors"] });
                            Alert.alert(t("shop_deleted"), t("shop_removed",{name:vendor.name}));
                        }
                        catch (error) {
                            Alert.alert(t("delete_error"), errorMessage(error));
                        }
                        finally {
                            setBusy(null);
                        }
                    },
                },
            ],
        );
    };
    if (!isAdmin) return null;
    if (mine.isLoading)
        return <Loading label={t("loading")}/>;
    return <Page><ScrollView keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag" showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: 34 }}><Reveal><Heading title={t("vendor_dashboard_title")} subtitle={t("vendor_dashboard_subtitle")}/></Reveal>
    <Reveal index={1}><Button title={t("add_business")} onPress={() => navigation.navigate("CreateVendor")}/></Reveal>
    {mine.isError ? <Notice text={errorMessage(mine.error)} onRetry={() => mine.refetch()}/> : mine.data?.length ? mine.data.map((v, index) => <Reveal key={v.id} index={Math.min(index + 2, 6)}><Card style={{ marginTop: 16 }}>
      <Text style={{ color: colors.ink, fontSize: 19, fontWeight: "900", letterSpacing: -0.35 }}>{v.name}</Text>
      <Text style={{ color: colors.inkSoft, textTransform: "capitalize", marginTop: 4, fontSize: 12.5 }}>{vendorType(t,v.vendor_type)}</Text>
      <View style={{ marginTop: 11, marginBottom: 14 }}><Pill text={vendorState(t,v.status)} positive={v.status === "open"}/></View>
      <View style={{ gap: 8 }}>
        <VendorLiveLocation vendorId={v.id} locked={busy === v.id}/>
        <View style={{ flexDirection: "row", gap: 8 }}>
          <View style={{ flex: 1 }}><Button title={t("im_open")} onPress={() => setStatus(v, "open")} disabled={busy === v.id}/></View>
          <View style={{ flex: 1 }}><Button title={t("im_closed")} onPress={() => setStatus(v, "closed")} secondary disabled={busy === v.id}/></View>
        </View>
        <View style={{ flexDirection: "row", gap: 8 }}>
          <View style={{ flex: 1 }}><Button title={t("sold_out_btn")} onPress={() => setStatus(v, "sold_out")} secondary disabled={busy === v.id}/></View>
        </View>
        <View style={{ flexDirection: "row", gap: 8 }}>
          <View style={{ flex: 1 }}><Button title={t("manage_menu")} onPress={() => navigation.navigate("VendorMenu", { vendorId: v.id, name: v.name })} secondary/></View>
          <View style={{ flex: 1 }}><Button title={t("weekly_schedule")} onPress={() => navigation.navigate("VendorSchedule", { vendorId: v.id, name: v.name })} secondary/></View>
        </View>
        <View style={{ flexDirection: "row", gap: 8 }}>
          <View style={{ flex: 1 }}><Button title={t("delete_shop")} onPress={() => deleteShop(v)} secondary danger disabled={busy === v.id}/></View>
        </View>
      </View>
      <VendorOrdersPanel vendorId={v.id}/><VendorDeliverySettings vendor={v}/><ShopOfferSettings key={v.id} vendorId={v.id}/>
    </Card></Reveal>) : <Notice text={t("no_vendors_yet")}/>}
  </ScrollView></Page>;
}
export function DriverDeliveriesScreen() {
    const t = useLanguage(state => state.t);
    const userId = useAuth(state => state.user?.id);
    const shops = useQuery({
        queryKey: ["driver-shops", userId], enabled: !!userId, refetchOnMount: "always",
        queryFn: async () => (await api.get("/vendors/driver-shops")).data,
    });
    return <Page><ScrollView contentContainerStyle={{padding:16,gap:12}}>
      <Heading title={t("driver_deliveries")} subtitle={t("driver_intro")}/>
      {shops.isLoading ? <Loading label={t("loading")}/> : shops.isError ?
        <Notice text={errorMessage(shops.error)} onRetry={() => void shops.refetch()}/> :
        shops.data?.length ? shops.data.map(v => <Card key={v.id}><Heading title={v.name}/><DriverDeliveries key={userId+v.id} vendorId={v.id}/></Card>) :
        <Notice text={t("no_driver_shops")}/>}
    </ScrollView></Page>;
}
export function VendorMenuScreen({ route }) {
    const t = useLanguage(state => state.t);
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
    const menu = useQuery({ queryKey: ["menu", vendorId], queryFn: async () => (await api.get(`/discovery/vendors/${vendorId}/menu`)).data });
    const add = async () => {
        const amount = Number(price);
        if (!Number.isFinite(amount) || amount < 0)
            return Alert.alert(t("check_price"), t("valid_price"));
        const minutes = Number(prepTime);
        if (!Number.isInteger(minutes) || minutes < 1 || minutes > 240)
            return Alert.alert(t("check_prep_time"), t("valid_prep_time"));
        setBusy(true);
        try {
            await api.post(`/discovery/vendors/${vendorId}/menu/items`, { name: itemName.trim(), price: amount, prep_time_minutes: minutes, serving_size: servingSize.trim() || null, is_house_special: isSpecial, is_available: true });
            setItemName("");
            setPrice("");
            setPrepTime("10");
            setServingSize("");
            setIsSpecial(false);
            await cache.invalidateQueries({ queryKey: ["menu", vendorId] });
        }
        catch (error) {
            Alert.alert(t("couldnt_add_item"), errorMessage(error));
        }
        finally {
            setBusy(false);
        }
    };
    const saveDetails = async (itemId) => {
        const minutes = Number(editPrepTime);
        if (!Number.isInteger(minutes) || minutes < 1 || minutes > 240)
            return Alert.alert(t("check_prep_time"), t("valid_prep_time"));
        setBusy(true);
        try {
            await api.patch(`/discovery/vendors/${vendorId}/menu/items/${itemId}`, { prep_time_minutes: minutes, serving_size: editServingSize.trim() || null, is_house_special: editIsSpecial });
            setEditingId(null);
            await cache.invalidateQueries({ queryKey: ["menu", vendorId] });
        }
        catch (error) {
            Alert.alert(t("couldnt_update"), errorMessage(error));
        }
        finally {
            setBusy(false);
        }
    };
    const available = async (item) => {
        try {
            await api.patch(`/discovery/vendors/${vendorId}/menu/items/${item.id}`, { is_available: !item.is_available });
            await cache.invalidateQueries({ queryKey: ["menu", vendorId] });
        }
        catch (error) {
            Alert.alert(t("couldnt_update"), errorMessage(error));
        }
    };
    const remove = (item) => Alert.alert(t("remove_item_confirm"), item.name, [
        { text: t("cancel"), style: "cancel" }, { text: t("remove_schedule"), style: "destructive", onPress: async () => { await api.delete(`/discovery/vendors/${vendorId}/menu/items/${item.id}`).then(() => cache.invalidateQueries({ queryKey: ["menu", vendorId] })).catch((e) => Alert.alert(t("couldnt_remove"), errorMessage(e))); } },
    ]);
    return <Page><ScrollView keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag" showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: 34 }}><Reveal><Heading title={name} subtitle={t("menu_management")}/></Reveal>
    <Reveal index={1}><Card>
      <SectionLabel>{t("add_item")}</SectionLabel>
      <Field label={t("food_name")} value={itemName} onChangeText={setItemName} placeholder={t("food_name_placeholder")}/>
      <Field label={t("price")} value={price} onChangeText={setPrice} placeholder="50" keyboardType="numeric"/>
      <View style={{ flexDirection: "row", gap: 10, marginTop: 4 }}>
        <View style={{ flex: 1 }}><Field label={t("prep_time_minutes")} value={prepTime} onChangeText={setPrepTime} placeholder="10" keyboardType="numeric"/></View>
        <View style={{ flex: 1 }}><Field label={t("serving_size_label")} value={servingSize} onChangeText={setServingSize} placeholder={t("serving_size_placeholder")}/></View>
      </View>
      <Text onPress={() => setIsSpecial((value) => !value)} style={{ color: isSpecial ? colors.primary : colors.muted, fontWeight: "700", paddingVertical: 10, fontSize: 13 }}>{isSpecial ? t("house_special_selected") : t("mark_house_special")}</Text>
      <Button title={busy ? t("adding") : t("add_to_menu")} onPress={add} disabled={busy || !itemName.trim() || !price}/>
    </Card></Reveal>
    {menu.data && <AdminFreshBatches key={vendorId} vendorId={vendorId} items={menu.data}/>}
    <Reveal index={2}><SectionLabel>{t("current_menu")}</SectionLabel></Reveal>
    {menu.isLoading ? <Loading label={t("loading")}/> : menu.isError ? <Notice text={errorMessage(menu.error)} onRetry={() => menu.refetch()}/> : menu.data?.length ? menu.data.map((item, index) => <Reveal key={item.id} index={Math.min(index + 3, 6)}><Card style={{ marginTop: 8 }}>
      <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "flex-start", gap: 12 }}>
        <View style={{ flex: 1 }}>
          <Text style={{ color: colors.ink, fontWeight: "800", fontSize: 16 }}>{item.name}{item.is_house_special ? " · " + t("house_special") : ""}</Text>
          <Text style={{ color: colors.primary, fontWeight: "800", marginTop: 4 }}>₹{Number(item.price).toFixed(0)}</Text>
          <Text style={{ color: colors.muted, fontSize: 12, marginTop: 5 }}>{t("ready_in",{minutes:item.prep_time_minutes})}{item.serving_size ? ` · ${item.serving_size}` : ""}</Text>
        </View>
        <View style={{ gap: 6, alignItems: "flex-end" }}>
          <Text accessibilityRole="button" onPress={() => available(item)} style={{ color: item.is_available ? colors.green : colors.error, fontWeight: "700", padding: 8 }}>{item.is_available ? t("available") : t("sold_out_tap")}</Text>
          <Text accessibilityRole="button" onPress={() => { if (editingId === item.id) {
            setEditingId(null);
            return;
        } setEditingId(item.id); setEditPrepTime(String(item.prep_time_minutes)); setEditServingSize(item.serving_size ?? ""); setEditIsSpecial(item.is_house_special); }} style={{ color: colors.primary, fontSize: 12, padding: 6 }}>{t("edit_food_details")}</Text>
          <Text accessibilityRole="button" onPress={() => remove(item)} style={{ color: colors.muted, fontSize: 12, padding: 6 }}>{t("remove_item")}</Text>
        </View>
      </View>
      {editingId === item.id && <View style={{ marginTop: 10, paddingTop: 10, borderTopWidth: 1, borderTopColor: colors.line }}>
        <Field label={t("prep_time_minutes")} value={editPrepTime} onChangeText={setEditPrepTime} keyboardType="numeric"/>
        <Field label={t("serving_size_label")} value={editServingSize} onChangeText={setEditServingSize} placeholder={t("serving_size_placeholder")}/>
        <Text onPress={() => setEditIsSpecial((value) => !value)} style={{ color: editIsSpecial ? colors.primary : colors.muted, fontWeight: "700", paddingVertical: 8 }}>{editIsSpecial ? t("house_special_selected") : t("mark_house_special")}</Text>
        <Button title={busy ? t("saving") : t("save_food_details")} onPress={() => saveDetails(item.id)} disabled={busy}/>
      </View>}</Card></Reveal>) : <Notice text={t("menu_empty")}/>}</ScrollView></Page>;
}
const days = ["monday","tuesday","wednesday","thursday","friday","saturday","sunday"];
const shortDays=["day_short_mon","day_short_tue","day_short_wed","day_short_thu","day_short_fri","day_short_sat","day_short_sun"];
export function VendorScheduleScreen({ route }) {
    const t = useLanguage(state => state.t);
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
                return Alert.alert(t("location_unavailable"),t("location_permission_denied"));
            const current = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High });
            const entry = { day_of_week: day, start_time: `${start}:00`, end_time: `${end}:00`, latitude: current.coords.latitude, longitude: current.coords.longitude, label: label.trim() || null, valid_from: null, valid_until: null };
            const entries = [...(schedule.data ?? []).map((s) => ({ day_of_week: s.day_of_week, start_time: s.start_time, end_time: s.end_time, latitude: s.latitude, longitude: s.longitude, label: s.label, valid_from: s.valid_from, valid_until: s.valid_until })), entry];
            await api.put(`/vendors/${vendorId}/schedule`, { entries });
            await cache.invalidateQueries({ queryKey: ["schedule", vendorId] });
            Alert.alert(t("schedule_saved"), `${t(days[day])} ${start}–${end}`);
        }
        catch (error) {
            Alert.alert(t("couldnt_save_schedule"), errorMessage(error));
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
            Alert.alert(t("couldnt_remove"), errorMessage(error));
        }
    };
    return <Page><ScrollView keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag" showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: 34 }}><Reveal><Heading title={name} subtitle={t("schedule_title")}/></Reveal>
    <Reveal index={1}><Card><SectionLabel>{t("add_weekly_time")}</SectionLabel><ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 12 }} contentContainerStyle={{ gap: 8, paddingRight: 4 }}>{days.map((value, index) => <Chip key={value} label={t(shortDays[index])} active={day === index} onPress={() => setDay(index)} />)}</ScrollView><View style={{ flexDirection: "row", gap: 10, marginBottom: 10 }}><View style={{ flex: 1 }}><Field label={t("from_24h")} value={start} onChangeText={setStart} placeholder="07:00"/></View><View style={{ flex: 1 }}><Field label={t("until_24h")} value={end} onChangeText={setEnd} placeholder="11:00"/></View></View><Field label={t("location_label")} value={label} onChangeText={setLabel} placeholder={t("location_label_placeholder")}/><Text style={{ color: colors.muted, fontSize: 12, marginBottom: 14, lineHeight: 18 }}>{t("schedule_note")}</Text><Button title={busy ? t("saving") : t("save_hours",{day:t(days[day])})} onPress={add} disabled={busy}/></Card></Reveal>
    <Reveal index={2}><SectionLabel>{t("usual_stops")}</SectionLabel></Reveal>
    {schedule.isLoading ? <Loading label={t("loading")}/> : schedule.data?.length ? schedule.data.map((s, index) => <Reveal key={s.id} index={Math.min(index + 3, 6)}><Card style={{ marginTop: 8 }}><View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12 }}><View style={{ flex: 1 }}><Text style={{ color: colors.ink, fontWeight: "800" }}>{t(days[s.day_of_week])} · {String(s.start_time).slice(0, 5)}–{String(s.end_time).slice(0, 5)}</Text><Text style={{ color: colors.muted, marginTop: 4, fontSize: 12.5 }}>{s.label || `${Number(s.latitude).toFixed(4)}, ${Number(s.longitude).toFixed(4)}`}</Text></View><Text accessibilityRole="button" accessibilityLabel={t("remove_schedule") + " · " + t(days[s.day_of_week])} onPress={() => remove(s)} style={{ color: colors.error, padding: 10, fontSize: 13, fontWeight: "700" }}>{t("remove_schedule")}</Text></View></Card></Reveal>) : <Notice text={t("schedule_empty")}/>}</ScrollView></Page>;
}
export function CreateVendorScreen({ navigation }) {
    const t = useLanguage(state => state.t);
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
            Alert.alert(t("profile_created"), t("add_location_menu"));
            navigation.goBack();
        }
        catch (error) {
            Alert.alert(t("couldnt_create_vendor"), errorMessage(error));
        }
        finally {
            setBusy(false);
        }
    };
    return <Page><ScrollView keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag" showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: 34 }}><Reveal><Heading title={t("create_vendor_title")} subtitle={t("create_vendor_subtitle")}/></Reveal>
    <Reveal index={1}>
      <Field label={t("business_name")} value={name} onChangeText={setName} placeholder={t("business_name_placeholder")}/>
      <SectionLabel>{t("what_kind")}</SectionLabel>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8, marginBottom: 18 }}>{kinds.map((k) => <Chip key={k} label={vendorType(t,k)} active={kind === k} onPress={() => setKind(k)} />)}</View>
      <Field label={t("short_description")} value={description} onChangeText={setDescription} placeholder={t("short_description_placeholder")} multiline/>
      <Button title={busy ? t("creating") : t("create_vendor_profile")} onPress={submit} disabled={busy || name.trim().length < 2}/>
    </Reveal>
  </ScrollView></Page>;
}
