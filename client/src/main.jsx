import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "bootstrap/dist/css/bootstrap.min.css";
import "./index.css";
import "./styles/ambient.css";
import "./api.js";
import App from "./App.jsx";
import { registerSW } from "virtual:pwa-register";

registerSW({ immediate: true });

if ("serviceWorker" in navigator) {
  navigator.serviceWorker.addEventListener("message", (event) => {
    if (event.data?.type !== "CHATME_PUSH_NAV" || !event.data.url) return;
    const next = event.data.url;
    if (next && next !== window.location.href) {
      window.location.assign(next);
    }
  });
}

createRoot(document.getElementById("root")).render(
  <>
    <App />
  </>,
);
