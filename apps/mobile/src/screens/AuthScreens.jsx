import { useLanguage } from "../i18n";
import { useEffect, useRef, useState } from "react";
import { Alert, KeyboardAvoidingView, Platform, ScrollView, Text, View, useWindowDimensions } from "react-native";
import { Button, Card, Chip, Field, Page, Reveal } from "../components/UI";
import { useAuth } from "../store/auth";
import { submitOnce, validAuthForm } from "./mobileFormRules.mjs";
import { colors, radius, shadow } from "../theme";
import { api, checkApiConnection, errorMessage, normalizeApiBaseUrl, resetApiBaseUrl, saveApiBaseUrl } from "../api/client";
export function AuthScreen({ navigation, route }) {
    const t = useLanguage(state => state.t);
    const registering = route.name === "Register";
    const {width,fontScale} = useWindowDimensions();
    const compact = width / Math.max(fontScale,1) < 410;
    const actionLock = useRef(false);
    const [name, setName] = useState("");
    const [email, setEmail] = useState("");
    const [password, setPassword] = useState("");
    const [busy, setBusy] = useState(false);
    const [serverSettingsOpen, setServerSettingsOpen] = useState(false);
    const [serverAddress, setServerAddress] = useState(api.defaults.baseURL || "");
    const [serverBusy, setServerBusy] = useState(false);
    const [serverOutcome, setServerMessage] = useState(null);
    const serverMessage = serverOutcome?.host ? t("connected_to",{host:serverOutcome.host}) : serverOutcome ? errorMessage(serverOutcome.error) : "";
    const login = useAuth((state) => state.login);
    const register = useAuth((state) => state.register);
    useEffect(() => {
        let mounted = true;
        checkApiConnection()
            .then((message) => {
                if (mounted) setServerMessage({host:message});
            })
            .catch((error) => {
                if (!mounted) return;
                setServerSettingsOpen(true);
                setServerMessage({error});
            });
        return () => { mounted = false; };
    }, []);
    const saveAndCheckServer = () => submitOnce(actionLock, async () => {
        setServerBusy(true);
        setServerMessage(null);
        try {
            const candidate = normalizeApiBaseUrl(serverAddress);
            const result = await checkApiConnection(candidate);
            const saved = await saveApiBaseUrl(candidate);
            setServerAddress(saved);
            setServerMessage({host:result});
        }
        catch (error) {
            setServerMessage({error});
        }
        finally {
            setServerBusy(false);
        }
    });
    const useDetectedServer = () => submitOnce(actionLock, async () => {
        setServerBusy(true);
        setServerMessage(null);
        try {
            const base = await resetApiBaseUrl();
            setServerAddress(base);
            setServerMessage({host:await checkApiConnection(base)});
        }
        catch (error) {
            setServerMessage({error});
        }
        finally {
            setServerBusy(false);
        }
    });
    const formValid = validAuthForm({registering,name,email,password});
    const submit = () => submitOnce(actionLock, async () => {
        if(!formValid) return;
        setBusy(true);
        try {
            registering ? await register(name.trim(), email.trim(), password) : await login(email.trim(), password);
            navigation.goBack();
        }
        catch (error) {
            Alert.alert(t("couldnt_sign_in"), errorMessage(error));
        }
        finally {
            setBusy(false);
        }
    });
    return <Page><KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={{ flex: 1 }}><ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ flexGrow: 1, justifyContent: "center", paddingVertical: 36 }}>
    <Reveal>
      <View style={{ alignItems: "flex-start", marginBottom: 22 }}>
        <View style={{ height: 76, width: 76, borderRadius: 24, backgroundColor: colors.primarySoft, alignItems: "center", justifyContent: "center", transform: [{ rotate: "-6deg" }], ...shadow("mid") }}>
          <Text style={{ fontSize: 38 }}>🍲</Text>
        </View>
        <View style={{ height: 10, width: 10, borderRadius: 5, backgroundColor: colors.saffron, position: "absolute", right: 8, top: -4 }} />
      </View>
    </Reveal>
    <Reveal index={1}>
      <Text style={{ color: colors.ink, fontSize: 32, fontWeight: "900", marginBottom: 9, letterSpacing: -0.9, lineHeight: 37 }}>{registering ? t("join_table") : t("welcome_back")}</Text>
      <Text style={{ color: colors.muted, fontSize: 14.5, lineHeight: 22, marginBottom: 28 }}>{registering ? t("find_favourite") : t("neighbourhood_best")}</Text>
    </Reveal>
    <Reveal index={2}>
    {registering ? <Field label={t("your_name")} value={name} onChangeText={setName} placeholder={t("name_placeholder")}/> : null}
    <Field label={t("email")} value={email} onChangeText={setEmail} placeholder={t("email_placeholder")} keyboardType="email-address"/>
    <Field label={t("password")} value={password} onChangeText={setPassword} placeholder={registering ? t("password_placeholder") : t("password_short")} secureTextEntry/>
    <View style={{ height: 6 }} />
    <Button title={registering ? t("create_account_btn") : t("sign_in_btn")} onPress={submit} loading={busy} disabled={busy || serverBusy || !formValid}/>
    </Reveal>
    <Text onPress={() => { setServerSettingsOpen((open) => !open); setServerMessage(null); }} style={{ color: colors.primary, fontWeight: "800", textAlign: "center", paddingTop: 18, paddingBottom: 8, fontSize: 13 }}>{t("connection_settings")}</Text>
    {serverSettingsOpen ? <Card style={{ marginTop: 8, backgroundColor: colors.card, borderColor: colors.line }}>
      <Text style={{ color: colors.ink, fontWeight: "800", marginBottom: 6 }}>{t("backend_server")}</Text>
      <Text style={{ color: colors.muted, fontSize: 12, lineHeight: 18, marginBottom: 10 }}>{t("wifi_address_note")}</Text>
      <Field label={t("server_address")} value={serverAddress} onChangeText={setServerAddress} placeholder="http://192.168.1.13:8000"/>
      <View style={{ flexDirection: compact ? "column" : "row", gap: 8, marginTop: 4 }}>
        <View style={compact ? undefined : { flex: 1 }}>
          <Button title={serverBusy ? t("checking") : t("save_test_connection")} onPress={saveAndCheckServer} disabled={busy || serverBusy || !serverAddress.trim()}/>
        </View>
        <View style={compact ? undefined : { flex: 1 }}>
          <Button title={serverBusy ? t("checking") : t("use_detected_server")} onPress={useDetectedServer} secondary disabled={busy || serverBusy}/>
        </View>
      </View>
      {serverMessage ? <Text accessibilityRole="text" style={{ color: serverOutcome?.host ? colors.green : colors.error, fontSize: 12, lineHeight: 18, textAlign: "center", marginTop: 10 }}>{serverMessage}</Text> : null}
    </Card> : null}
    <Text onPress={() => navigation.replace(registering ? "Login" : "Register")} style={{ color: colors.primary, fontWeight: "800", textAlign: "center", padding: 20 }}>{registering ? t("already_have_account") : t("new_here")}</Text>
    <Text style={{ color: colors.muted, textAlign: "center", fontSize: 12, marginTop: 12 }}>{t("discovery_open")}</Text>
  </ScrollView></KeyboardAvoidingView></Page>;
}
