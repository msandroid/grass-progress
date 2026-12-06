import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import type { VisualProgressPayload } from "../core/types";
import { App } from "./App";
import "./styles.css";

declare global {
  interface Window {
    __GRASS_PROGRESS_DATA__?: VisualProgressPayload;
  }
}

const container = document.getElementById("root");
if (container && window.__GRASS_PROGRESS_DATA__) {
  createRoot(container).render(
    <StrictMode>
      <App initialPayload={window.__GRASS_PROGRESS_DATA__} serverless={true} />
    </StrictMode>
  );
}
