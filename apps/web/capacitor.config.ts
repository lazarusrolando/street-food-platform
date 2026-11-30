import type { CapacitorConfig } from "@capacitor/cli";

const config: CapacitorConfig = {
  appId: "in.nammasaapadu.webapp",
  appName: "Namma Saapadu",
  webDir: "dist",
  android: {
    // The dev API runs over plain HTTP on the LAN; required for the WebView to call it.
    allowMixedContent: true,
  },
  server: {
    // Keeps Vite dev-server live reload working during development via `npx cap run android -l`.
    cleartext: true,
  },
};

export default config;
