import React from "react";
import ReactDOM from "react-dom/client";
import App from "./App";
import AuthPage from "./AuthPage";
import "./styles.css";
import "./design.css";
ReactDOM.createRoot(document.getElementById("root")).render(<React.StrictMode>{["/login", "/register"].includes(window.location.pathname) ? <AuthPage /> : <App />}</React.StrictMode>);
