import { useState } from "react";
import { Alert, KeyboardAvoidingView, Platform, ScrollView, Text } from "react-native";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import type { RootStackParamList } from "../navigation/types";
import { Button, Field, Page } from "../components/UI";
import { useAuth } from "../store/auth";
import { colors } from "../theme";
import { errorMessage } from "../api/client";

type Props = NativeStackScreenProps<RootStackParamList, "Login" | "Register">;
export function AuthScreen({ navigation, route }: Props) {
  const registering = route.name === "Register";
  const [name, setName] = useState(""); const [email, setEmail] = useState(""); const [password, setPassword] = useState(""); const [busy, setBusy] = useState(false);
  const login = useAuth((state) => state.login); const register = useAuth((state) => state.register);
  const submit = async () => {
    setBusy(true);
    try { registering ? await register(name.trim(), email.trim(), password) : await login(email.trim(), password); navigation.goBack(); }
    catch (error) { Alert.alert("Couldn't sign in", errorMessage(error)); }
    finally { setBusy(false); }
  };
  return <Page><KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={{ flex: 1 }}><ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ flexGrow: 1, justifyContent: "center", paddingVertical: 36 }}>
    <Text style={{ fontSize: 50, marginBottom: 12 }}>🍲</Text>
    <Text style={{ color: colors.ink, fontSize: 30, fontWeight: "900", marginBottom: 8 }}>{registering ? "Join the table" : "Welcome back"}</Text>
    <Text style={{ color: colors.muted, fontSize: 15, lineHeight: 22, marginBottom: 28 }}>{registering ? "Find your next favourite local bite." : "Your neighbourhood's best food is close by."}</Text>
    {registering ? <Field label="Your name" value={name} onChangeText={setName} placeholder="e.g. Arjun" /> : null}
    <Field label="Email" value={email} onChangeText={setEmail} placeholder="you@example.com" keyboardType="email-address" />
    <Field label="Password" value={password} onChangeText={setPassword} placeholder={registering ? "At least 12 characters" : "Your password"} secureTextEntry />
    <Button title={busy ? "Please wait…" : registering ? "Create account" : "Sign in"} onPress={submit} disabled={busy || !email || password.length < (registering ? 12 : 8) || (registering && !name.trim())} />
    <Text onPress={() => navigation.replace(registering ? "Login" : "Register")} style={{ color: colors.primary, fontWeight: "800", textAlign: "center", padding: 20 }}>{registering ? "I already have an account" : "New here? Create an account"}</Text>
    <Text style={{ color: colors.muted, textAlign: "center", fontSize: 12, marginTop: 12 }}>Discovery is open to everyone. Sign in to save places and share reviews.</Text>
  </ScrollView></KeyboardAvoidingView></Page>;
}
