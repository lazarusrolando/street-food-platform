import MaterialIcons from "@expo/vector-icons/MaterialIcons";

const compatibility = {
  "⌖": "my-location", "✓": "check", "➜": "arrow-forward", "↗": "open-in-new",
  "×": "close", "■": "stop", "☷": "layers", "🗺": "map", "🗺️": "map",
};

export default function MaterialIcon({name, size=18, color, style}) {
  const glyph = compatibility[name] ?? name;
  return <MaterialIcons name={glyph} size={size} color={color} style={style} accessible={false} importantForAccessibility="no" />;
}
