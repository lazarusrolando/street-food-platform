import type { PropsWithChildren, ReactNode } from "react";
import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { colors, space } from "../theme";

export function Page({ children }: PropsWithChildren) {
  return <View style={styles.page}>{children}</View>;
}
export function Heading({ title, subtitle, action }: { title: string; subtitle?: string; action?: ReactNode }) {
  return <View style={styles.heading}><View style={{ flex: 1 }}><Text style={styles.title}>{title}</Text>{subtitle ? <Text style={styles.subtitle}>{subtitle}</Text> : null}</View>{action}</View>;
}
export function Button({ title, onPress, secondary = false, disabled = false }: { title: string; onPress: () => void; secondary?: boolean; disabled?: boolean }) {
  return <Pressable accessibilityRole="button" disabled={disabled} onPress={onPress} style={[styles.button, secondary && styles.buttonSecondary, disabled && { opacity: 0.55 }]}><Text style={[styles.buttonText, secondary && styles.buttonTextSecondary]}>{title}</Text></Pressable>;
}
export function Field({ label, value, onChangeText, placeholder, secureTextEntry, keyboardType, multiline = false }: {
  label: string; value: string; onChangeText: (value: string) => void; placeholder?: string;
  secureTextEntry?: boolean; keyboardType?: "default" | "email-address" | "numeric"; multiline?: boolean;
}) {
  return <View style={styles.fieldWrap}><Text style={styles.fieldLabel}>{label}</Text><TextInput
    accessibilityLabel={label} value={value} onChangeText={onChangeText} placeholder={placeholder}
    placeholderTextColor={colors.muted} secureTextEntry={secureTextEntry} keyboardType={keyboardType}
    multiline={multiline} autoCapitalize={keyboardType === "email-address" ? "none" : "sentences"}
    style={[styles.field, multiline && { minHeight: 92, textAlignVertical: "top" }]}
  /></View>;
}
export function Card({ children, onPress, style }: PropsWithChildren<{ onPress?: () => void; style?: object }>) {
  const content = <View style={[styles.card, style]}>{children}</View>;
  return onPress ? <Pressable onPress={onPress}>{content}</Pressable> : content;
}
export function Loading() { return <View style={styles.center}><ActivityIndicator color={colors.primary} size="large" /></View>; }
export function Notice({ text, onRetry }: { text: string; onRetry?: () => void }) {
  return <View style={styles.notice}><Text style={styles.noticeText}>{text}</Text>{onRetry ? <Text accessibilityRole="button" onPress={onRetry} style={styles.retry}>Retry</Text> : null}</View>;
}
export function Pill({ text, positive = false }: { text: string; positive?: boolean }) {
  return <View style={[styles.pill, positive && styles.pillPositive]}><Text style={[styles.pillText, positive && styles.pillTextPositive]}>{text}</Text></View>;
}
const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.canvas, paddingHorizontal: space.lg, paddingTop: space.lg },
  heading: { flexDirection: "row", alignItems: "center", marginBottom: space.lg, gap: space.md },
  title: { color: colors.ink, fontSize: 25, fontWeight: "800", letterSpacing: -0.5 },
  subtitle: { color: colors.muted, fontSize: 14, marginTop: 4 },
  button: { minHeight: 50, justifyContent: "center", alignItems: "center", paddingHorizontal: space.lg, borderRadius: 15, backgroundColor: colors.primary },
  buttonSecondary: { backgroundColor: colors.paleOrange, borderWidth: 1, borderColor: "#F4D1BF" },
  buttonText: { color: "white", fontSize: 15, fontWeight: "800" },
  buttonTextSecondary: { color: colors.primaryDark },
  fieldWrap: { marginBottom: space.md }, fieldLabel: { color: colors.ink, fontSize: 13, fontWeight: "700", marginBottom: 7 },
  field: { backgroundColor: colors.card, borderColor: colors.line, borderWidth: 1, borderRadius: 14, minHeight: 50, paddingHorizontal: 14, color: colors.ink, fontSize: 15 },
  card: { backgroundColor: colors.card, borderColor: colors.line, borderWidth: 1, borderRadius: 20, padding: space.md, marginBottom: space.md },
  center: { flex: 1, alignItems: "center", justifyContent: "center" },
  notice: { padding: space.lg, alignItems: "center", backgroundColor: colors.card, borderRadius: 16 },
  noticeText: { textAlign: "center", color: colors.muted, fontSize: 15 }, retry: { color: colors.primary, fontWeight: "800", padding: 12 },
  pill: { alignSelf: "flex-start", backgroundColor: colors.paleOrange, borderRadius: 30, paddingHorizontal: 11, paddingVertical: 6 },
  pillPositive: { backgroundColor: colors.paleGreen }, pillText: { color: colors.primaryDark, fontSize: 12, fontWeight: "700" },
  pillTextPositive: { color: colors.green },
});
