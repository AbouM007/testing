import { Heart, MessageCircle, Send, Bookmark, MoreHorizontal, User } from 'lucide-react';
import { AdImageSize } from '@/types/project';

interface AdPreviewMockupProps {
  imageSize: AdImageSize;
  productName?: string;
}

const ASPECT_RATIOS: Record<AdImageSize, { w: number; h: number }> = {
  '1:1': { w: 1, h: 1 },
  '3:4': { w: 3, h: 4 },
  '4:5': { w: 4, h: 5 },
  '9:16': { w: 9, h: 16 },
};

export function AdPreviewMockup({ imageSize, productName }: AdPreviewMockupProps) {
  const ratio = ASPECT_RATIOS[imageSize] || ASPECT_RATIOS['1:1'];
  const isStory = imageSize === '9:16';

  return (
    <div className="w-full max-w-sm mx-auto select-none">
      {/* Post card */}
      <div className="bg-card rounded-2xl border border-border shadow-lg overflow-hidden">
        {/* Header */}
        <div className="flex items-center gap-3 px-4 py-3">
          <div className="w-8 h-8 rounded-full bg-gradient-to-br from-primary to-primary/60 flex items-center justify-center">
            <User className="w-4 h-4 text-primary-foreground" />
          </div>
          <div className="flex-1 min-w-0">
            <p className="text-sm font-semibold text-foreground truncate">
              {productName || 'Your Brand'}
            </p>
            <p className="text-[10px] text-muted-foreground">Sponsored</p>
          </div>
          <MoreHorizontal className="w-5 h-5 text-muted-foreground" />
        </div>

        {/* Image area */}
        <div
          className="relative w-full bg-muted/50 overflow-hidden transition-all duration-500 ease-out"
          style={{ aspectRatio: `${ratio.w} / ${ratio.h}`, maxHeight: isStory ? 480 : undefined }}
        >
          {/* Blurred placeholder pattern */}
          <div className="absolute inset-0">
            <div className="absolute inset-0 bg-gradient-to-br from-primary/20 via-muted/40 to-primary/10" />
            <div className="absolute top-1/4 left-1/4 w-1/2 h-1/3 rounded-2xl bg-primary/15 blur-2xl" />
            <div className="absolute bottom-1/4 right-1/6 w-1/3 h-1/4 rounded-full bg-primary/10 blur-xl" />
            <div className="absolute top-1/3 right-1/4 w-1/4 h-1/4 rounded-full bg-muted-foreground/5 blur-lg" />
          </div>
          {/* Size label */}
          <div className="absolute inset-0 flex items-center justify-center">
            <div className="bg-background/70 backdrop-blur-sm rounded-xl px-4 py-2.5 border border-border/50 text-center">
              <p className="text-xs font-bold text-foreground">{imageSize}</p>
              <p className="text-[10px] text-muted-foreground mt-0.5">Ad Preview</p>
            </div>
          </div>
        </div>

        {/* Actions */}
        <div className="px-4 py-2.5 flex items-center gap-4">
          <Heart className="w-5 h-5 text-muted-foreground" />
          <MessageCircle className="w-5 h-5 text-muted-foreground" />
          <Send className="w-5 h-5 text-muted-foreground" />
          <div className="flex-1" />
          <Bookmark className="w-5 h-5 text-muted-foreground" />
        </div>

        {/* Likes & caption */}
        <div className="px-4 pb-3 space-y-1">
          <p className="text-xs font-semibold text-foreground">1,234 likes</p>
          <p className="text-xs text-muted-foreground">
            <span className="font-semibold text-foreground">{productName || 'Your Brand'}</span>{' '}
            Your ad creative will appear here ✨
          </p>
        </div>
      </div>
    </div>
  );
}
