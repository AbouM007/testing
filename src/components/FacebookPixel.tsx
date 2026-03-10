import { useEffect } from 'react';

const FB_PIXEL_ID = '778537715326114';

export function FacebookPixel() {
  useEffect(() => {
    // Skip if already loaded
    if (window.fbq) return;

    // Initialize fbq
    const n = (window.fbq = function (...args: any[]) {
      n.callMethod ? n.callMethod.apply(n, args) : n.queue.push(args);
    } as any);
    if (!window._fbq) window._fbq = n;
    n.push = n;
    n.loaded = true;
    n.version = '2.0';
    n.queue = [] as any[];

    // Load the SDK script
    const script = document.createElement('script');
    script.async = true;
    script.src = 'https://connect.facebook.net/en_US/fbevents.js';
    document.head.appendChild(script);

    // Init & track
    window.fbq('init', FB_PIXEL_ID);
    window.fbq('track', 'PageView');
  }, []);

  return null;
}
