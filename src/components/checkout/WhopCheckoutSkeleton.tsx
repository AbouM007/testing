import { Skeleton } from '@/components/ui/skeleton';
import { Lock } from 'lucide-react';

export function WhopCheckoutSkeleton() {
  return (
    <div className="space-y-5 p-6">
      {/* Payment method label */}
      <div>
        <Skeleton className="h-3.5 w-32 rounded mb-3" />
        <div className="rounded-xl border border-border p-4 space-y-4">
          {/* Radio + "Card" label */}
          <div className="flex items-center gap-2">
            <Skeleton className="h-4 w-4 rounded-full" />
            <Skeleton className="h-4 w-12 rounded" />
          </div>
          {/* Card number */}
          <div>
            <Skeleton className="h-3 w-28 rounded mb-2" />
            <Skeleton className="h-11 rounded-lg" />
          </div>
          {/* Expiry + CVC row */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Skeleton className="h-3 w-14 rounded mb-2" />
              <Skeleton className="h-11 rounded-lg" />
            </div>
            <div>
              <Skeleton className="h-3 w-10 rounded mb-2" />
              <Skeleton className="h-11 rounded-lg" />
            </div>
          </div>
        </div>
      </div>

      {/* Price summary */}
      <div className="flex justify-between items-center pt-1">
        <Skeleton className="h-4 w-24 rounded" />
        <Skeleton className="h-4 w-20 rounded" />
      </div>

      {/* Submit button */}
      <Skeleton className="h-12 w-full rounded-xl bg-primary/15" />

      {/* Trust badge */}
      <div className="flex items-center justify-center gap-1.5 pt-1">
        <Lock className="w-3 h-3 text-muted-foreground/40" />
        <Skeleton className="h-3 w-36 rounded" />
      </div>
    </div>
  );
}
