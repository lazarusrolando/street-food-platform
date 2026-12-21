import React from "react";
import ReactDOM from "react-dom/client";
import App from "./App";
import AuthPage from "./AuthPage";
import { LanguageProvider } from "./i18n";
import "./styles.css";
import "./design.css";
import "./webTheme.css";
import {initializeTheme} from "./webTheme.mjs";
initializeTheme();
function LaunchReady() {
    React.useLayoutEffect(() => document.getElementById("launch-screen")?.remove(), []);
    return null;
}
ReactDOM.createRoot(document.getElementById("root")).render(<React.StrictMode><LanguageProvider><LaunchReady />{["/login", "/register"].includes(window.location.pathname) ? <AuthPage /> : <App />}</LanguageProvider></React.StrictMode>);
