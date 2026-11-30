const palettes = {
  light: {
    ink: "#2B211A",
    inkSoft: "#4A3B30",
    muted: "#8A7A6D",
    canvas: "#FFF7EC",
    canvasDeep: "#FDEFE0",
    card: "#FFFFFF",
    cardAlt: "#FFFBF5",
    primary: "#D95324",
    primaryDark: "#A63C1B",
    primarySoft: "#FBE3D6",
    saffron: "#F0A93B",
    saffronSoft: "#FDEDD2",
    line: "#F0E3D4",
    lineStrong: "#E4D2BE",
    green: "#2C7350",
    paleGreen: "#E9F3EC",
    paleOrange: "#FFF0E6",
    error: "#B93828",
    errorSoft: "#FCE7E3",
    shadow: "#8C5A32",
    overlay: "#2B211A",
  },
  dark: {
    ink: "#F6EFE7",
    inkSoft: "#E4D8CC",
    muted: "#AE9F92",
    canvas: "#161311",
    canvasDeep: "#1D1916",
    card: "#241F1B",
    cardAlt: "#2B2521",
    primary: "#FF9A6C",
    primaryDark: "#FFCCB4",
    primarySoft: "#3E2820",
    saffron: "#E9BB5C",
    saffronSoft: "#3B3020",
    line: "#362F29",
    lineStrong: "#463C34",
    green: "#84CBA1",
    paleGreen: "#24352B",
    paleOrange: "#3D2C25",
    error: "#FF8B80",
    errorSoft: "#3D2320",
    shadow: "#000000",
    overlay: "#000000",
  },
};

let active = palettes.light;

export function setPalette(mode: "light" | "dark") {
  active = palettes[mode];
}

export const colors = new Proxy(palettes.light, {
  get: (_target, key: keyof typeof palettes.light) => active[key],
});

export type Palette = typeof palettes.light;

export const space = { xs: 4, sm: 8, md: 14, lg: 20, xl: 28, xxl: 36 };

export const radius = { sm: 10, md: 14, lg: 20, xl: 26, pill: 999 };

/** Warm, layered shadows that read as soft depth rather than a grey box. */
export function shadow(level: "low" | "mid" | "high" = "mid") {
  const map = {
    low: { offsetY: 2, radius: 6, opacity: 0.06, elevation: 2 },
    mid: { offsetY: 6, radius: 14, opacity: 0.09, elevation: 5 },
    high: { offsetY: 14, radius: 26, opacity: 0.14, elevation: 10 },
  } as const;
  const spec = map[level];
  return {
    shadowColor: colors.shadow,
    shadowOffset: { width: 0, height: spec.offsetY },
    shadowOpacity: spec.opacity,
    shadowRadius: spec.radius,
    elevation: spec.elevation,
  };
}

export const motion = {
  fast: 160,
  base: 260,
  slow: 460,
  spring: { damping: 18, stiffness: 180, mass: 0.9 },
  springSoft: { damping: 22, stiffness: 120, mass: 1 },
};
