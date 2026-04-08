import { DodoPayments } from "dodopayments-checkout";

let currentMode: "test" | "live" | null = null;

/**
 * (Re-)initialise the DodoPayments SDK for the given mode.
 * Safe to call multiple times — only re-inits when mode actually changes.
 */
export function initDodoSdk(mode: "test" | "live") {
  if (mode === currentMode) return;

  DodoPayments.Initialize({
    mode,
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

  currentMode = mode;
}

/**
 * Detect the SDK mode from a checkout URL and ensure the SDK is
 * initialised with the matching mode before opening.
 */
export function openDodoCheckout(checkoutUrl: string) {
  const mode: "test" | "live" = checkoutUrl.includes("test.checkout.dodopayments.com")
    ? "test"
    : "live";

  initDodoSdk(mode);
  DodoPayments.Checkout.open({ checkoutUrl });
}

// Eagerly initialise with a sensible default so isOpen() / close() work
initDodoSdk("live");
