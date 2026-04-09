import { createRoot } from "react-dom/client";
import { DodoPayments } from "dodopayments-checkout";
import App from "./App.tsx";
import "./index.css";

// DodoPayments SDK is initialized lazily — see initDodoSdk() in lib/dodo-sdk.ts

createRoot(document.getElementById("root")!).render(<App />);
