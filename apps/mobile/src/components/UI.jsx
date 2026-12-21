import { useLanguage } from "../i18n";
import MaterialIcon from "./MaterialIcon";
import { useEffect, useMemo, useRef, useState } from "react";
import { AccessibilityInfo, ActivityIndicator, Animated, Easing, Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { colors, motion, radius, shadow, space } from "../theme";

/**
 * Respect the OS "reduce motion" setting. Every animated primitive below
 * checks this so the app stays calm for anyone who asks for it.
 */
export function useReducedMotion() {
    const [reduced, setReduced] = useState(false);
    useEffect(() => {
        let mounted = true;
        AccessibilityInfo.isReduceMotionEnabled().then((value) => { if (mounted) setReduced(value); }).catch(() => undefined);
        const subscription = AccessibilityInfo.addEventListener("reduceMotionChanged", setReduced);
        return () => { mounted = false; subscription.remove(); };
    }, []);
    return reduced;
}

/** Fade + rise entrance. Stagger with `index` to cascade a list. */
export function Reveal({ children, index = 0, style, distance = 16 }) {
    const reduced = useReducedMotion();
    const progress = useRef(new Animated.Value(reduced ? 1 : 0)).current;
    useEffect(() => {
        if (reduced) {
            progress.setValue(1);
            return;
        }
        Animated.timing(progress, {
            toValue: 1,
            duration: motion.slow,
            delay: Math.min(index, 8) * 55,
            easing: Easing.out(Easing.cubic),
            useNativeDriver: true,
        }).start();
    }, [index, progress, reduced]);
    const translateY = progress.interpolate({ inputRange: [0, 1], outputRange: [distance, 0] });
    return <Animated.View style={[style, { opacity: progress, transform: [{ translateY }] }]}>{children}</Animated.View>;
}

/** Pressable that springs slightly inward, giving taps physical weight. */
export function PressableScale({ children, onPress, disabled = false, style, accessibilityLabel, accessibilityRole = "button", hitSlop }) {
    const reduced = useReducedMotion();
    const scale = useRef(new Animated.Value(1)).current;
    const animate = (toValue) => Animated.spring(scale, { toValue, useNativeDriver: true, ...motion.spring }).start();
    return <Pressable
        accessibilityRole={accessibilityRole}
        accessibilityLabel={accessibilityLabel}
        accessibilityState={{ disabled }}
        disabled={disabled}
        hitSlop={hitSlop}
        onPressIn={() => { if (!reduced && !disabled) animate(0.965); }}
        onPressOut={() => { if (!reduced) animate(1); }}
        onPress={onPress}
        style={style}>
        <Animated.View style={{ transform: [{ scale }] }}>{children}</Animated.View>
    </Pressable>;
}

export function Page({ children }) {
    const styles = useStyles();
    return <View style={styles.page}>
        <View pointerEvents="none" style={styles.bloomTop} />
        <View pointerEvents="none" style={styles.bloomBottom} />
        {children}
    </View>;
}

export function Heading({ title, subtitle, action }) {
    const styles = useStyles();
    return <View style={styles.heading}>
        <View style={{ flex: 1 }}>
            <Text style={styles.title}>{title}</Text>
            {subtitle ? <Text style={styles.subtitle}>{subtitle}</Text> : null}
        </View>
        {action}
    </View>;
}

export function Button({ title, onPress, secondary = false, danger = false, disabled = false, loading = false, icon }) {
    const styles = useStyles();
    const busy = disabled || loading;
    return <PressableScale onPress={onPress} disabled={busy} accessibilityLabel={title}>
        <View style={[styles.button, secondary && styles.buttonSecondary, danger && styles.buttonDanger, busy && { opacity: 0.55 }]}>
            {loading ? (
                <View style={styles.buttonLoading}>
                    <ActivityIndicator size="small" color={secondary ? colors.primaryDark : danger ? colors.error : "white"} />
                    <Text style={[styles.buttonText, secondary && styles.buttonTextSecondary, danger && styles.buttonTextDanger]}>{title}</Text>
                </View>
            ) : (
                <View style={styles.buttonLoading}>
                    {icon ? <MaterialIcon name={icon} color={danger ? colors.error : secondary ? colors.primaryDark : "white"} size={18}/> : null}
                <Text style={[styles.buttonText, secondary && styles.buttonTextSecondary, danger && styles.buttonTextDanger]}>{title}</Text>
                </View>
            )}
        </View>
    </PressableScale>;
}

export function Field({ label, value, onChangeText, placeholder, secureTextEntry, keyboardType, multiline = false }) {
    const styles = useStyles();
    const [focused, setFocused] = useState(false);
    return <View style={styles.fieldWrap}>
        <Text style={styles.fieldLabel}>{label}</Text>
        <TextInput
            accessibilityLabel={label}
            value={value}
            onChangeText={onChangeText}
            placeholder={placeholder}
            placeholderTextColor={colors.muted}
            secureTextEntry={secureTextEntry}
            keyboardType={keyboardType}
            multiline={multiline}
            autoCapitalize={keyboardType === "email-address" ? "none" : "sentences"}
            onFocus={() => setFocused(true)}
            onBlur={() => setFocused(false)}
            style={[styles.field, focused && styles.fieldFocused, multiline && { minHeight: 92, textAlignVertical: "top" }]}
        />
    </View>;
}

export function Card({ children, onPress, style, entrance = false, index = 0 }) {
    const styles = useStyles();
    const reduced = useReducedMotion();
    const scale = useRef(new Animated.Value(1)).current;
    const body = <View style={[styles.card, style]}>{children}</View>;
    const content = onPress
        ? <Pressable
            accessible
            onPressIn={() => { if (!reduced) Animated.spring(scale, { toValue: 0.985, useNativeDriver: true, ...motion.spring }).start(); }}
            onPressOut={() => { if (!reduced) Animated.spring(scale, { toValue: 1, useNativeDriver: true, ...motion.spring }).start(); }}
            onPress={onPress}>
            <Animated.View style={{ transform: [{ scale }] }}>{body}</Animated.View>
        </Pressable>
        : body;
    return entrance ? <Reveal index={index}>{content}</Reveal> : content;
}

/** Three dots that bounce in sequence — friendlier than a lone spinner. */
export function Loading({ label }) {
    const styles = useStyles();
    const reduced = useReducedMotion();
    const dots = useMemo(() => [new Animated.Value(0), new Animated.Value(0), new Animated.Value(0)], []);
    useEffect(() => {
        if (reduced) return;
        const loops = dots.map((dot, index) => Animated.loop(Animated.sequence([
            Animated.delay(index * 140),
            Animated.timing(dot, { toValue: 1, duration: 420, easing: Easing.out(Easing.quad), useNativeDriver: true }),
            Animated.timing(dot, { toValue: 0, duration: 420, easing: Easing.in(Easing.quad), useNativeDriver: true }),
            Animated.delay((2 - index) * 140),
        ])));
        loops.forEach((loop) => loop.start());
        return () => loops.forEach((loop) => loop.stop());
    }, [dots, reduced]);
    return <View style={styles.center}>
        <View style={{ flexDirection: "row", gap: 7, alignItems: "center" }}>
            {dots.map((dot, index) => <Animated.View key={index} style={{
                height: 9, width: 9, borderRadius: 5, backgroundColor: colors.primary,
                opacity: dot.interpolate({ inputRange: [0, 1], outputRange: [0.35, 1] }),
                transform: [{ translateY: dot.interpolate({ inputRange: [0, 1], outputRange: [0, -7] }) }],
            }} />)}
        </View>
        {label ? <Text style={styles.loadingLabel}>{label}</Text> : null}
    </View>;
}

export function Notice({ text, onRetry }) {
    const t = useLanguage(state => state.t);
    const styles = useStyles();
    return <Reveal><View style={styles.notice}>
        <MaterialIcon name="info-outline" size={22} color={colors.primary} />
        <Text style={styles.noticeText}>{text}</Text>
        {onRetry ? <Text accessibilityRole="button" onPress={onRetry} style={styles.retry}>{t("retry")}</Text> : null}
    </View></Reveal>;
}

export function Pill({ text, positive = false, tone = "warm" }) {
    const styles = useStyles();
    const palette = positive ? styles.pillPositive : tone === "green" ? styles.pillPositive : styles.pill;
    return <View style={palette}>
        {positive ? <View style={styles.pillDot} /> : null}
        <Text style={[styles.pillText, positive && styles.pillTextPositive]}>{text}</Text>
    </View>;
}

/** Compact filter chip with an animated pressed state. */
export function Chip({ label, active = false, onPress, icon }) {
    const styles = useStyles();
    return <PressableScale onPress={onPress}>
        <View style={[styles.chip, active && styles.chipActive]}>
            {icon ? <Text style={[styles.chipIcon, active && styles.chipIconActive]}>{icon}</Text> : null}
            <Text style={[styles.chipText, active && styles.chipTextActive]}>{label}</Text>
        </View>
    </PressableScale>;
}

/** Shimmering placeholder used while lists load. */
export function Skeleton({ height = 96, style }) {
    const styles = useStyles();
    const reduced = useReducedMotion();
    const sweep = useRef(new Animated.Value(0)).current;
    useEffect(() => {
        if (reduced) return;
        const loop = Animated.loop(Animated.timing(sweep, {
            toValue: 1, duration: 1150, easing: Easing.inOut(Easing.ease), useNativeDriver: true,
        }));
        loop.start();
        return () => loop.stop();
    }, [reduced, sweep]);
    const translateX = sweep.interpolate({ inputRange: [0, 1], outputRange: [-220, 320] });
    return <View style={[styles.skeleton, { height }, style]}>
        <Animated.View style={[styles.skeletonSweep, { transform: [{ translateX }] }]} />
    </View>;
}

/** Section label with a short rule — gives long scrolls a rhythm. */
export function SectionLabel({ children }) {
    const styles = useStyles();
    return <View style={styles.sectionLabel}>
        <View style={styles.sectionRule} />
        <Text style={styles.sectionLabelText}>{children}</Text>
    </View>;
}

function useStyles() {
    return StyleSheet.create({
        page: { flex: 1, backgroundColor: colors.canvas, paddingHorizontal: space.lg, paddingTop: space.lg },
        // Subtle bloom effects that don't overwhelm the content
        bloomTop: { position: "absolute", top: -120, right: -100, height: 280, width: 280, borderRadius: 140, backgroundColor: colors.saffronSoft, opacity: 0.35 },
        bloomBottom: { position: "absolute", bottom: -160, left: -120, height: 300, width: 300, borderRadius: 150, backgroundColor: colors.paleGreen, opacity: 0.3 },

        heading: { flexDirection: "row", alignItems: "center", marginBottom: space.lg, gap: space.md },
        title: { color: colors.ink, fontSize: 26, fontWeight: "900", letterSpacing: -0.6 },
        subtitle: { color: colors.muted, fontSize: 13.5, marginTop: 5, lineHeight: 19 },

        button: {
            minHeight: 52, flexDirection: "row", justifyContent: "center", alignItems: "center",
            paddingHorizontal: space.lg, borderRadius: radius.lg,
            backgroundColor: colors.primary, ...shadow("mid"),
        },
        buttonSecondary: { backgroundColor: colors.cardAlt, borderWidth: 1, borderColor: colors.lineStrong, shadowOpacity: 0 },
        buttonText: { color: "white", fontSize: 15, fontWeight: "800", letterSpacing: 0.1 },
        buttonTextSecondary: { color: colors.primaryDark },
        buttonDanger: { backgroundColor: colors.error, borderColor: colors.error, shadowOpacity: 0 },
        buttonTextDanger: { color: "white" },
        buttonLoading: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8 },

        fieldWrap: { marginBottom: space.md },
        fieldLabel: { color: colors.inkSoft, fontSize: 12.5, fontWeight: "800", marginBottom: 7, letterSpacing: 0.2 },
        field: {
            backgroundColor: colors.card, borderColor: colors.line, borderWidth: 1.5, borderRadius: radius.md,
            minHeight: 52, paddingHorizontal: 15, color: colors.ink, fontSize: 15,
        },
        fieldFocused: { borderColor: colors.primary, backgroundColor: colors.cardAlt },

        card: {
            backgroundColor: colors.card, borderColor: colors.line, borderWidth: 1, borderRadius: radius.lg,
            padding: space.md, marginBottom: space.md, ...shadow("low"),
        },

        center: { flex: 1, alignItems: "center", justifyContent: "center", paddingVertical: 40 },
        loadingLabel: { color: colors.muted, fontSize: 13, marginTop: 14, fontWeight: "600" },

        notice: {
            padding: space.lg, alignItems: "center", backgroundColor: colors.cardAlt,
            borderRadius: radius.lg, borderWidth: 1, borderColor: colors.line, marginBottom: space.md,
        },
        noticeGlyph: { fontSize: 26, marginBottom: 8, opacity: 0.8 },
        noticeText: { textAlign: "center", color: colors.muted, fontSize: 14.5, lineHeight: 21 },
        retry: { color: colors.primary, fontWeight: "800", padding: 12, marginTop: 4 },

        pill: {
            alignSelf: "flex-start", flexDirection: "row", alignItems: "center", gap: 6,
            backgroundColor: colors.primarySoft, borderRadius: radius.pill, paddingHorizontal: 11, paddingVertical: 6,
        },
        pillPositive: {
            alignSelf: "flex-start", flexDirection: "row", alignItems: "center", gap: 6,
            backgroundColor: colors.paleGreen, borderRadius: radius.pill, paddingHorizontal: 11, paddingVertical: 6,
        },
        pillDot: { height: 6, width: 6, borderRadius: 3, backgroundColor: colors.green },
        pillText: { color: colors.primaryDark, fontSize: 11.5, fontWeight: "800", letterSpacing: 0.3, textTransform: "uppercase" },
        pillTextPositive: { color: colors.green },

        chip: {
            flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 7, borderRadius: radius.pill,
            paddingVertical: 8, paddingHorizontal: 14, backgroundColor: colors.card,
            borderWidth: 1, borderColor: colors.line, minHeight: 38,
        },
        chipActive: { backgroundColor: colors.primary, borderColor: colors.primary, ...shadow("low") },
        chipIcon: { fontSize: 13, color: colors.primary, lineHeight: 16 },
        chipIconActive: { color: "white" },
        chipText: { color: colors.inkSoft, fontSize: 12.5, fontWeight: "700", lineHeight: 16 },
        chipTextActive: { color: "white" },

        skeleton: { backgroundColor: colors.canvasDeep, borderRadius: radius.lg, overflow: "hidden", marginBottom: space.md },
        skeletonSweep: { width: 200, height: "100%", backgroundColor: "#FFFFFF88", transform: [{ skewX: "-18deg" }] },

        sectionLabel: { flexDirection: "row", alignItems: "center", gap: 9, marginBottom: 10, marginTop: 4 },
        sectionRule: { height: 1, width: 16, backgroundColor: colors.lineStrong },
        sectionLabelText: { color: colors.muted, fontSize: 10.5, fontWeight: "800", letterSpacing: 1.6, textTransform: "uppercase" },
    });
}
