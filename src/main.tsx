/// <reference types="vite/client" />
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";

import "@styles/index.css";

import { Bootstrap } from "@app/bootstrap";
import { InstallInvite } from "@features/install";
import { createInstallController } from "@infrastructure/pwa";

// Antes do React: no Android a oferta de instalação pode chegar antes da primeira tela.
const installController = createInstallController(window);

const rootElement = document.getElementById("root");

if (rootElement === null) {
  throw new Error("Root element not found.");
}

createRoot(rootElement).render(
  <StrictMode>
    <Bootstrap />
    <InstallInvite controller={installController} />
  </StrictMode>,
);
