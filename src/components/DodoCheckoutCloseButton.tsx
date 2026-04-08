import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import { DodoPayments } from 'dodopayments-checkout';

export function DodoCheckoutCloseButton() {
  const [isOpen, setIsOpen] = useState(false);
  const [isMounted, setIsMounted] = useState(false);

  useEffect(() => {
    setIsMounted(true);

    const syncOpenState = () => {
      setIsOpen(DodoPayments.Checkout.isOpen());
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && DodoPayments.Checkout.isOpen()) {
        DodoPayments.Checkout.close();
        syncOpenState();
      }
    };

    syncOpenState();
    const intervalId = window.setInterval(syncOpenState, 250);
    window.addEventListener('keydown', handleKeyDown);

    return () => {
      window.clearInterval(intervalId);
      window.removeEventListener('keydown', handleKeyDown);
      setIsMounted(false);
    };
  }, []);

  const handleClose = () => {
    DodoPayments.Checkout.close();
    setIsOpen(false);
  };

  if (!isMounted || !isOpen) return null;

  return createPortal(
    <button
      type="button"
      onClick={handleClose}
      className="fixed right-4 top-4 z-[2147483647] inline-flex items-center gap-2 rounded-full border border-border bg-background/95 px-4 py-2 text-sm font-semibold text-foreground shadow-lg backdrop-blur-sm transition-opacity hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
      style={{ pointerEvents: 'auto' }}
      aria-label="Close checkout overlay"
    >
      <X className="h-4 w-4" />
      <span>Close checkout</span>
    </button>,
    document.body,
  );
}
