import { useEffect } from 'react';

const FB_PIXEL_ID = '778537715326114';

export function FacebookPixel() {
  useEffect(() => {
    // Skip if already loaded
    if (window.fbq) {
      console.log('[FacebookPixel] Already loaded, skipping');
      return;
    }

    console.log('[FacebookPixel] Initializing...');

    // Setup the fbq function stub (must be done BEFORE loading the SDK)
    const fbq = function (...args: any[]) {
      if ((fbq as any).callMethod) {
        (fbq as any).callMethod.apply(fbq, args);
      } else {
        (fbq as any).queue.push(args);
      }
    };
    (fbq as any).push = fbq;
    (fbq as any).loaded = true;
    (fbq as any).version = '2.0';
    (fbq as any).queue = [] as any[];

    window.fbq = fbq;
    window._fbq = fbq;

    // Load fbevents.js via src (not inline textContent — avoids CSP issues)
    const script = document.createElement('script');
    script.async = true;
    script.src = 'https://connect.facebook.net/en_US/fbevents.js';
    script.onload = () => {
      console.log('[FacebookPixel] fbevents.js loaded successfully');
    };
    script.onerror = (e) => {
      console.error('[FacebookPixel] Failed to load fbevents.js', e);
    };
    document.head.appendChild(script);

    // Queue init + PageView (SDK will process queue on load)
    window.fbq('init', FB_PIXEL_ID);
    window.fbq('track', 'PageView');

    console.log('[FacebookPixel] Init & PageView queued for pixel', FB_PIXEL_ID);
  }, []);

  return null;
}
