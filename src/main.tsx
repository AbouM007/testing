import { createRoot } from "react-dom/client";
import { DodoPayments } from "dodopayments-checkout";
import App from "./App.tsx";
import "./index.css";

// Initialize DodoPayments overlay checkout SDK
DodoPayments.Initialize({
  mode: import.meta.env.PROD ? "live" : "test",
});

createRoot(document.getElementById("root")!).render(<App />);
