import { useEffect, useState } from 'react';
import type { PricingPlan } from './types';

interface CarouselDotsProps {
  plans: PricingPlan[];
  scrollRef: React.RefObject<HTMLDivElement | null>;
  onActiveChange?: (i: number) => void;
}

export function CarouselDots({ plans, scrollRef, onActiveChange }: CarouselDotsProps) {
  const [active, setActive] = useState(0);

  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const onScroll = () => {
      const children = Array.from(el.children) as HTMLElement[];
      const center = el.scrollLeft + el.offsetWidth / 2;
      let closest = 0, minDist = Infinity;
      children.forEach((child, idx) => {
        const d = Math.abs(child.offsetLeft + child.offsetWidth / 2 - center);
        if (d < minDist) { minDist = d; closest = idx; }
      });
      setActive(closest);
      onActiveChange?.(closest);
    };
    el.addEventListener('scroll', onScroll, { passive: true });
    return () => el.removeEventListener('scroll', onScroll);
  }, [scrollRef, plans.length, onActiveChange]);

  if (!plans.length) return null;

  return (
    <div className="md:hidden flex justify-center gap-2.5 mt-6">
      {plans.map((plan, i) => {
        const isPopular = plan.is_popular;
        const isActiveDot = i === active;
        return (
          <button
            key={i}
            aria-label={`Plan ${i + 1}`}
            onClick={() => {
              const el = scrollRef.current;
              if (!el) return;
              const card = el.children[i] as HTMLElement;
              el.scrollTo({ left: card.offsetLeft - (el.offsetWidth - card.offsetWidth) / 2, behavior: 'smooth' });
            }}
            className={`rounded-full transition-all duration-300 ${
              isActiveDot
                ? `w-8 h-2.5 bg-primary shadow-sm shadow-primary/40 ${isPopular ? 'h-3' : ''}`
                : `${isPopular ? 'w-3 h-3' : 'w-2.5 h-2.5'} bg-muted-foreground/25 hover:bg-muted-foreground/40 ${isPopular ? 'ring-1 ring-primary/30' : ''}`
            }`}
          />
        );
      })}
    </div>
  );
}
