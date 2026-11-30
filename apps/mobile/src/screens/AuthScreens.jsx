import { useEffect, useState } from "react";
import { Alert, KeyboardAvoidingView, Platform, ScrollView, Text, View } from "react-native";
import { Button, Card, Chip, Field, Page, Reveal } from "../components/UI";
import { useAuth } from "../store/auth";
import { colors, radius, shadow } from "../theme";
import { api, checkApiConnection, errorMessage, normalizeApiBaseUrl, resetApiBaseUrl, saveApiBaseUrl } from "../api/client";
export function AuthScreen({ navigation, route }) {
    const registering = route.name === "Register";
    const [name, setName] = useState("");
    const [email, setEmail] = useState("");
    const [password, setPassword] = useState("");
    const [busy, setBusy] = useState(false);
    const [serverSettingsOpen, setServerSettingsOpen] = useState(false);
    const [serverAddress, setServerAddress] = useState(api.defaults.baseURL || "");
    const [serverBusy, setServerBusy] = useState(false);
    const [serverMessage, setServerMessage] = useState("");
    const login = useAuth((state) => state.login);
    const register = useAuth((state) => state.register);
    useEffect(() => {
        let mounted = true;
        checkApiConnection()
            .then((message) => {
                if (mounted) setServerMessage(message);
            })
            .catch((error) => {
                if (!mounted) return;
                setServerSettingsOpen(true);
                setServerMessage(error instanceof Error ? error.message : errorMessage(error));
            });
        return () => { mounted = false; };
    }, []);
    const saveAndCheckServer = async () => {
        setServerBusy(true);
        setServerMessage("");
        try {
            const candidate = normalizeApiBaseUrl(serverAddress);
            const result = await checkApiConnection(candidate);
            const saved = await saveApiBaseUrl(candidate);
            setServerAddress(saved);
            setServerMessage(result);
        }
        catch (error) {
            setServerMessage(error instanceof Error ? error.message : errorMessage(error));
        }
        finally {
            setServerBusy(false);
        }
    };
    const useDetectedServer = async () => {
        setServerBusy(true);
        setServerMessage("");
        try {
            const base = await resetApiBaseUrl();
            setServerAddress(base);
            setServerMessage(await checkApiConnection(base));
        }
        catch (error) {
            setServerMessage(error instanceof Error ? error.message : errorMessage(error));
        }
        finally {
            setServerBusy(false);
        }
    };
    const submit = async () => {
        setBusy(true);
        try {
            registering ? await register(name.trim(), email.trim(), password) : await login(email.trim(), password);
            navigation.goBack();
        }
        catch (error) {
            Alert.alert("Couldn't sign in", errorMessage(error));
        }
        finally {
            setBusy(false);
        }
    };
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
      <Text style={{ color: colors.ink, fontSize: 32, fontWeight: "900", marginBottom: 9, letterSpacing: -0.9, lineHeight: 37 }}>{registering ? "Join the table" : "Welcome back"}</Text>
      <Text style={{ color: colors.muted, fontSize: 14.5, lineHeight: 22, marginBottom: 28 }}>{registering ? "Find your next favourite local bite." : "Your neighbourhood's best food is close by."}</Text>
    </Reveal>
    <Reveal index={2}>
    {registering ? <Field label="Your name" value={name} onChangeText={setName} placeholder="e.g. Arjun"/> : null}
    <Field label="Email" value={email} onChangeText={setEmail} placeholder="you@example.com" keyboardType="email-address"/>
    <Field label="Password" value={password} onChangeText={setPassword} placeholder={registering ? "At least 12 characters" : "Your password"} secureTextEntry/>
    <View style={{ height: 6 }} />
    <Button title={registering ? "Create account" : "Sign in"} onPress={submit} loading={busy} disabled={busy || !email || password.length < (registering ? 12 : 8) || (registering && !name.trim())}/>
    </Reveal>
    <Text onPress={() => { setServerSettingsOpen((open) => !open); setServerMessage(""); }} style={{ color: colors.primary, fontWeight: "800", textAlign: "center", paddingTop: 18, paddingBottom: 8, fontSize: 13 }}>Can't reach the server? Connection settings</Text>
    {serverSettingsOpen ? <Card style={{ marginTop: 8, backgroundColor: colors.card, borderColor: colors.line }}>
      <Text style={{ color: colors.ink, fontWeight: "800", marginBottom: 6 }}>Backend server</Text>
      <Text style={{ color: colors.muted, fontSize: 12, lineHeight: 18, marginBottom: 10 }}>Use the computer's Wi-Fi address. Keep your phone and computer on the same Wi-Fi network.</Text>
      <Field label="Server address" value={serverAddress} onChangeText={setServerAddress} placeholder="http://192.168.1.13:8000"/>
      <View style={{ flexDirection: "row", gap: 8, marginTop: 4 }}>
        <View style={{ flex: 1 }}>
          <Button title={serverBusy ? "Checking…" : "Save and test connection"} onPress={saveAndCheckServer} disabled={serverBusy || !serverAddress.trim()}/>
        </View>
        <View style={{ flex: 1 }}>
          <Button title={serverBusy ? "Please wait…" : "Use detected server"} onPress={useDetectedServer} secondary disabled={serverBusy}/>
        </View>
      </View>
      {serverMessage ? <Text accessibilityRole="text" style={{ color: serverMessage.startsWith("Connected") ? colors.green : colors.error, fontSize: 12, lineHeight: 18, textAlign: "center", marginTop: 10 }}>{serverMessage}</Text> : null}
    </Card> : null}
    <Text onPress={() => navigation.replace(registering ? "Login" : "Register")} style={{ color: colors.primary, fontWeight: "800", textAlign: "center", padding: 20 }}>{registering ? "I already have an account" : "New here? Create an account"}</Text>
    <Text style={{ color: colors.muted, textAlign: "center", fontSize: 12, marginTop: 12 }}>Discovery is open to everyone. Sign in to save places and share reviews.</Text>
  </ScrollView></KeyboardAvoidingView></Page>;
}
