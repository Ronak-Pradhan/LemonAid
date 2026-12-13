import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router";
import { App } from "./App.tsx";
import { LangProvider } from "./lib/i18n.tsx";
import "./styles/tokens.css";
import { captureDemoKey } from "./lib/demoKey.ts";

captureDemoKey();

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <BrowserRouter>
      <LangProvider>
        <App />
      </LangProvider>
    </BrowserRouter>
  </StrictMode>,
);
