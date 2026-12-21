import { useLanguage } from "../i18n";
import { useEffect, useRef } from "react";
import { Platform } from "react-native";
import { Marker } from "react-native-maps";
import { useReducedMotion } from "../components/UI";

export function RiderMarker({ point, color }) {
    const t = useLanguage(state => state.t);
  const { latitude, longitude } = point;
  const marker = useRef(null);
  const reduced = useReducedMotion();
  const initial = useRef({ latitude, longitude });
  const animate = Platform.OS === "android" && !reduced;

  useEffect(() => {
    if (animate) marker.current?.animateMarkerToCoordinate({ latitude, longitude }, 700);
  }, [animate, latitude, longitude]);

  return <Marker ref={marker} coordinate={animate ? initial.current : { latitude, longitude }}
    title={t("delivery_rider")} description={t("last_shared")} pinColor={color} zIndex={3} />;
}
