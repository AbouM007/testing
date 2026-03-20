import { useEffect, useRef, useState, useCallback } from 'react';
import { toast } from 'sonner';

declare global {
  interface Window {
    Paddle?: any;
  }
}

interface UsePaddleCheckoutOptions {
  clientToken: string;
  environment: 'sandbox' | 'production';
  enabled: boolean;
}

export function usePaddleCheckout({ clientToken, environment, enabled }: UsePaddleCheckoutOptions) {
  const [ready, setReady] = useState(false);
  const initializedRef = useRef(false);

  useEffect(() => {
    if (!enabled || !clientToken || initializedRef.current) return;

    const initializePaddle = () => {
      if (!window.Paddle) return;

      window.Paddle.Environment.set(environment);
      window.Paddle.Initialize({
        token: clientToken,
        checkout: {
          settings: {
            displayMode: 'overlay',
            theme: 'light',
            locale: 'en',
          },
        },
        eventCallback: (event: any) => {
          console.log('[Paddle event]', event);
          if (event?.name === 'checkout.completed') {
            window.fbq?.('track', 'Purchase', { currency: 'USD' });
            (window as any).ttq?.track('CompletePayment', { currency: 'USD' });
          }
        },
      });

      initializedRef.current = true;
      setReady(true);
      console.log('[Paddle] initialized', {
        environment,
        tokenPrefix: clientToken.slice(0, 8),
      });
    };

    if (window.Paddle) {
      initializePaddle();
      return;
    }

    const script = document.createElement('script');
    script.src = 'https://cdn.paddle.com/paddle/v2/paddle.js';
    script.async = true;
    script.onload = () => {
      initializePaddle();
    };
    script.onerror = () => {
      console.error('[Paddle] Failed to load Paddle.js');
    };
    document.head.appendChild(script);

    return () => {
      // Don't remove script on cleanup - Paddle doesn't support re-init well
    };
  }, [enabled, clientToken, environment]);

  const openCheckout = useCallback(
    (paddlePriceId: string, userEmail: string, _userId: string) => {
      if (!window.Paddle) {
        toast.error('Payment system is loading, please try again');
        return;
      }

      try {
        console.log('[Paddle] opening checkout', {
          paddlePriceId,
          userEmail,
        });

        window.Paddle.Checkout.open({
          items: [{ priceId: paddlePriceId, quantity: 1 }],
          customer: { email: userEmail },
          settings: {
            displayMode: 'overlay',
            theme: 'light',
            successUrl: window.location.origin + '/dashboard?payment=success',
          },
        });
      } catch (error) {
        console.error('[Paddle] Checkout.open failed', error);
        toast.error('Failed to open Paddle checkout');
      }
    },
    []
  );

  return { ready, openCheckout };
}
