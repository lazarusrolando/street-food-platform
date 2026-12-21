import { ActivityIndicator, Text, View } from "react-native";
import { colors } from "../theme";

export default function LaunchScreen({ label }) {
    return <View style={{ flex: 1, justifyContent: "center", alignItems: "center", padding: 28, backgroundColor: colors.canvas }}>
        <View style={{ width: 68, height: 68, borderRadius: 25, backgroundColor: "#B94420", alignItems: "center", justifyContent: "center", marginBottom: 18 }} importantForAccessibility="no-hide-descendants">
            <Text allowFontScaling={false} style={{ fontFamily: "serif", fontWeight: "bold", fontSize: 42, color: "#FFFFFF", includeFontPadding: false }}>N</Text>
        </View>
        <Text style={{ textAlign: "center", fontSize: 24, fontWeight: "800", color: colors.ink }}>Namma Saapadu</Text>
        <View accessible accessibilityRole="progressbar" accessibilityLabel={label} accessibilityState={{ busy: true }} style={{ marginTop: 20, flexDirection: "row", alignItems: "center", gap: 10 }}>
            <ActivityIndicator size="small" color={colors.primary} />
            <Text style={{ color: colors.inkSoft, fontSize: 15 }}>{label}</Text>
        </View>
    </View>;
}
