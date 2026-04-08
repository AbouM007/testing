import { createRoot } from "react-dom/client";
import { DodoPayments } from "dodopayments-checkout";
import App from "./App.tsx";
import "./index.css";

// Initialize DodoPayments overlay checkout SDK
DodoPayments.Initialize({
  mode: import.meta.env.PROD ? "live" : "test",
  displayType: "overlay",
  onEvent: (event) => {
    if (event.event_type === "checkout.closed") {
      console.log("DodoPayments checkout closed");
    }

    if (event.event_type === "checkout.error") {
      console.error("DodoPayments checkout error", event.data);
    }
  },
});

createRoot(document.getElementById("root")!).render(<App />);
