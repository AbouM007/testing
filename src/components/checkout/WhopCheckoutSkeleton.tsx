import { Skeleton } from '@/components/ui/skeleton';

export function WhopCheckoutSkeleton() {
  return (
    <div className="space-y-4 p-6 animate-pulse">
      <div>
        <Skeleton className="h-3 w-16 rounded mb-2" />
        <Skeleton className="h-10 rounded-lg" />
      </div>
      <div>
        <Skeleton className="h-3 w-24 rounded mb-2" />
        <Skeleton className="h-10 rounded-lg" />
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div>
          <Skeleton className="h-3 w-12 rounded mb-2" />
          <Skeleton className="h-10 rounded-lg" />
        </div>
        <div>
          <Skeleton className="h-3 w-8 rounded mb-2" />
          <Skeleton className="h-10 rounded-lg" />
        </div>
      </div>
      <Skeleton className="h-12 rounded-xl mt-4 bg-primary/20" />
      <div className="flex justify-center gap-6 pt-2">
        <Skeleton className="h-3 w-16 rounded" />
        <Skeleton className="h-3 w-20 rounded" />
      </div>
    </div>
  );
}
