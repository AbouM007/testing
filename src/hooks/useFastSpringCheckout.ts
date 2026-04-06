import { useEffect, useRef, useState } from 'react';

interface UseFastSpringCheckoutOptions {
  storefrontPath: string;
  enabled: boolean;
}

export function useFastSpringCheckout({ storefrontPath, enabled }: UseFastSpringCheckoutOptions) {
  const [ready, setReady] = useState(false);
  const scriptLoaded = useRef(false);

  useEffect(() => {
    if (!enabled || !storefrontPath || scriptLoaded.current) return;

    // FastSpring SBL callback
    (window as any).fscSession = (data: any) => {
      console.log('[FastSpring] Session data:', data);
    };

    const script = document.createElement('script');
    script.id = 'fsc-api';
    script.src = 'https://sbl.onfastspring.com/sbl/1.0.3/fastspring-builder.min.js';
    script.type = 'text/javascript';
    script.dataset.storefrontId = storefrontPath;
    script.dataset.dataCallback = 'fscSession';
    script.dataset.continuous = 'true';

    script.onload = () => {
      scriptLoaded.current = true;
      setReady(true);
      console.log('[FastSpring] SBL loaded');
    };

    document.head.appendChild(script);

    return () => {
      // Don't remove — SBL should stay loaded
    };
  }, [enabled, storefrontPath]);

  const openCheckout = (productPath: string, userId: string, email: string) => {
    const builder = (window as any).fastspring?.builder;
    if (!builder) {
      console.error('[FastSpring] Builder not ready');
      return;
    }

    builder.push({
      products: [{ path: productPath, quantity: 1 }],
      tags: { user_id: userId },
      contact: { email },
    });

    builder.checkout();
  };

  return { ready, openCheckout };
}
