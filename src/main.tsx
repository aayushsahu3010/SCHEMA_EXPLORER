import { createRoot } from "react-dom/client";
import { HashRouter } from "react-router-dom";
import { restore } from "./stores/app";
import "./styles/main.css";
import { Layout } from "./pages/Layout";
restore();
createRoot(document.getElementById("root")!).render(
  <HashRouter>
    <Layout />
  </HashRouter>,
);

if (import.meta.env.PROD && "serviceWorker" in navigator)
  navigator.serviceWorker
    .register("./sw.js")
    .catch(() => console.warn("Offline cache unavailable"));
