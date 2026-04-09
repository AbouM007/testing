import { useCallback, useEffect, useRef, useState } from 'react';

interface UseFastSpringCheckoutOptions {
  storefrontPath: string;
  enabled: boolean;
  onMarkupReady?: () => void;
}

export function useFastSpringCheckout({ storefrontPath, enabled, onMarkupReady }: UseFastSpringCheckoutOptions) {
  const [ready, setReady] = useState(false);
  const scriptLoaded = useRef(false);
  const markupReadyRef = useRef(onMarkupReady);

  useEffect(() => {
    markupReadyRef.current = onMarkupReady;
  }, [onMarkupReady]);

  const normalizedStorefrontPath = storefrontPath
    .trim()
    .replace(/^https?:\/\//, '')
    .replace(/\/$/, '');

  useEffect(() => {
    if (!enabled || !normalizedStorefrontPath) return;

    (window as any).fscSession = (data: any) => {
      console.log('[FastSpring] Session data:', data);
    };

    (window as any).fscBeforeRequests = () => {
      console.log('[FastSpring] Loading embedded checkout');
    };

    (window as any).fscAfterMarkup = () => {
      console.log('[FastSpring] Embedded checkout markup ready');
      markupReadyRef.current?.();
    };

    const existingScript = document.getElementById('fsc-api') as HTMLScriptElement | null;
    const existingStorefront = existingScript?.dataset.storefront ?? '';
    const existingBuilder = (window as any).fastspring?.builder;

    if (existingBuilder && existingStorefront === normalizedStorefrontPath) {
      scriptLoaded.current = true;
      setReady(true);
      return;
    }

    if (existingScript) {
      existingScript.remove();
    }

    document.getElementById('fsc-popup-frame')?.remove();

    const script = document.createElement('script');
    script.id = 'fsc-api';
    script.src = 'https://sbl.onfastspring.com/sbl/1.0.3/fastspring-builder.min.js';
    script.type = 'text/javascript';
    script.dataset.storefront = normalizedStorefrontPath;
    script.dataset.dataCallback = 'fscSession';
    script.dataset.beforeRequestsCallback = 'fscBeforeRequests';
    script.dataset.afterMarkupCallback = 'fscAfterMarkup';
    script.dataset.continuous = 'true';

    script.onload = () => {
      scriptLoaded.current = true;
      setReady(true);
      console.log('[FastSpring] SBL loaded');
    };

    script.onerror = () => {
      setReady(false);
      console.error('[FastSpring] Failed to load SBL');
    };

    document.head.appendChild(script);

    return () => {
      // Don't remove — SBL should stay loaded
    };
  }, [enabled, normalizedStorefrontPath]);

  const openCheckout = useCallback((productPath: string, userId: string, email: string) => {
    const builder = (window as any).fastspring?.builder;
    if (!builder) {
      console.error('[FastSpring] Builder not ready');
      return false;
    }

    const container = document.getElementById('fsc-embedded-checkout-container');
    if (!container) {
      console.error('[FastSpring] Embed container missing');
      return false;
    }

    container.innerHTML = '';
    document.getElementById('fsc-popup-frame')?.remove();

    if (typeof builder.reset === 'function') {
      builder.reset();
    } else if (typeof builder.clean === 'function') {
      builder.clean();
    }

    builder.push({
      reset: true,
      products: [{ path: productPath, quantity: 1 }],
      tags: { user_id: userId },
      contact: email ? { email } : undefined,
    });

    return true;
  }, []);

  return { ready, openCheckout };
}
