import { useLanguage } from "../i18n";
import { useEffect, useState } from "react";
import { ActivityIndicator, Text, View } from "react-native";
import { PROVIDER_GOOGLE } from "react-native-maps";
import { useTheme } from "../store/theme";
import { colors, radius } from "../theme";
import { Button } from "./UI";

const paint = (featureType, elementType, color) => ({ featureType, elementType, stylers: [{ color }] });
const makeStyle = ({ land, road, roadEdge, highway, parks, water, label, halo }) => [
    paint("all", "geometry", land),
    paint("all", "labels.text.fill", label),
    paint("all", "labels.text.stroke", halo),
    paint("administrative", "geometry.stroke", roadEdge),
    paint("road", "geometry.fill", road),
    paint("road", "geometry.stroke", roadEdge),
    paint("road.highway", "geometry.fill", highway),
    paint("poi.park", "geometry.fill", parks),
    paint("water", "geometry.fill", water),
    { featureType: "poi.business", elementType: "labels", stylers: [{ visibility: "off" }] },
];

const styles = {
    light: makeStyle({ land: "#FFF7EC", road: "#FFFFFF", roadEdge: "#E4D2BE", highway: "#F8D8A7",
        parks: "#DCEBDF", water: "#C8DFE2", label: "#4A3B30", halo: "#FFFBF5" }),
    dark: makeStyle({ land: "#241F1B", road: "#3B312A", roadEdge: "#554538", highway: "#67462E",
        parks: "#243B30", water: "#20363D", label: "#E4D8CC", halo: "#161311" }),
};

export const isMapPoint = point => Boolean(point &&
    Number.isFinite(point.latitude) && Math.abs(point.latitude) <= 90 &&
    Number.isFinite(point.longitude) && Math.abs(point.longitude) <= 180);

export function useGoogleMap() {
    const theme = useTheme(state => state.resolved);
    const [attempt, setAttempt] = useState(0);
    const [status, setStatus] = useState("loading");
    useEffect(() => {
        if (status !== "loading") return;
        const timer = setTimeout(() => setStatus("slow"), 12000);
        return () => clearTimeout(timer);
    }, [attempt, status]);
    return {
        attempt, status,
        retry: () => { setStatus("loading"); setAttempt(value => value + 1); },
        mapProps: {
            provider: PROVIDER_GOOGLE,
            mapType: "standard",
            customMapStyle: styles[theme],
            backgroundColor: colors.canvasDeep,
            pitchEnabled: false,
            rotateEnabled: false,
            toolbarEnabled: false,
            onMapLoaded: () => setStatus("loaded"),
        },
    };
}

export function GoogleMapStatus({ map, onList }) {
    const t = useLanguage(state => state.t);
    if (map.status === "loaded") return null;
    const slow = map.status === "slow";
    return <View pointerEvents="box-none" style={{ position: "absolute", top: 0, bottom: 0, left: 12, right: 12,
        justifyContent: "center", alignItems: "center" }}>
        <View pointerEvents={slow ? "auto" : "none"} style={{ backgroundColor: colors.card, borderColor: colors.line,
            borderWidth: 1, borderRadius: radius.md, padding: 12, maxWidth: 280, alignItems: "center", gap: 8 }}>
            {!slow && <ActivityIndicator color={colors.primary} />}
            <Text accessibilityLiveRegion="polite" style={{ color: colors.ink, fontWeight: "700", textAlign: "center" }}>
                {slow ? t("error_loading") : t("map_loading")}
            </Text>
            {slow && <Button title={t("retry")} secondary onPress={map.retry} />}
            {slow && onList && <Button title={t("view_list")} secondary onPress={onList} />}
        </View>
    </View>;
}
