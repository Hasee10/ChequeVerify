import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import App from "./App";
import "./styles.css";
import "./workspace.css";
import "./results.css";
import "./editorial.css";
import "./workspace-polish.css";
import "./vision-study.css";
import "./visual-system.css";
import "./workspace-live.css";
import "./workspace-console.css";
import "./workspace-refine.css";
import "./depth-specimens.css";
import "./opening-presentation.css";
createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
