import { createRoot } from "react-dom/client";
import { App } from "./panel.js";
import "./panel.css";

createRoot(document.getElementById("root")!).render(<App />);
