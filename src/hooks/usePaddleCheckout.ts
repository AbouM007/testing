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

    // Check if already loaded
    if (window.Paddle) {
      window.Paddle.Environment.set(environment);
      window.Paddle.Initialize({ token: clientToken });
      initializedRef.current = true;
      setReady(true);
      return;
    }

    const script = document.createElement('script');
    script.src = 'https://cdn.paddle.com/paddle/v2/paddle.js';
    script.async = true;
    script.onload = () => {
      if (window.Paddle) {
        window.Paddle.Environment.set(environment);
        window.Paddle.Initialize({ token: clientToken });
        initializedRef.current = true;
        setReady(true);
      }
    };
    script.onerror = () => {
      console.error('Failed to load Paddle.js');
    };
    document.head.appendChild(script);

    return () => {
      // Don't remove script on cleanup - Paddle doesn't support re-init well
    };
  }, [enabled, clientToken, environment]);

  const openCheckout = useCallback(
    (paddlePriceId: string, userEmail: string, userId: string) => {
      if (!window.Paddle) {
        toast.error('Payment system is loading, please try again');
        return;
      }

      window.Paddle.Checkout.open({
        items: [{ priceId: paddlePriceId, quantity: 1 }],
        customer: { email: userEmail },
        customData: { user_id: userId },
        settings: {
          theme: 'light',
          successUrl: window.location.origin + '/dashboard?payment=success',
        },
      });
    },
    []
  );

  return { ready, openCheckout };
}
