import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import { HelmetProvider } from "react-helmet-async";
import App from "./App";
import { TariffProvider } from "./lib/tariff/store";
import "./index.css";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <HelmetProvider>
      <BrowserRouter>
        <TariffProvider>
          <App />
        </TariffProvider>
      </BrowserRouter>
    </HelmetProvider>
  </StrictMode>,
);
