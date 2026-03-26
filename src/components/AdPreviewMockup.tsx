import { Heart, MessageCircle, Send, Bookmark, MoreHorizontal, User, X, ChevronUp } from 'lucide-react';
import { AdImageSize } from '@/types/project';
import { AnimatePresence, motion } from 'framer-motion';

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

function BlurredImageArea({ imageSize }: { imageSize: string }) {
  return (
    <>
      <div className="absolute inset-0 bg-gradient-to-br from-primary/20 via-muted/40 to-primary/10" />
      <div className="absolute top-1/4 left-1/4 w-1/2 h-1/3 rounded-2xl bg-primary/15 blur-2xl" />
      <div className="absolute bottom-1/4 right-[16%] w-1/3 h-1/4 rounded-full bg-primary/10 blur-xl" />
      <div className="absolute top-1/3 right-1/4 w-1/4 h-1/4 rounded-full bg-muted-foreground/5 blur-lg" />
      <div className="absolute inset-0 flex items-center justify-center">
        <div className="bg-background/70 backdrop-blur-sm rounded-xl px-4 py-2.5 border border-border/50 text-center">
          <p className="text-xs font-bold text-foreground">{imageSize}</p>
          <p className="text-[10px] text-muted-foreground mt-0.5">Ad Preview</p>
        </div>
      </div>
    </>
  );
}

function FeedMockup({ imageSize, productName, ratio }: { imageSize: AdImageSize; productName: string; ratio: { w: number; h: number } }) {
  return (
    <div className="w-full max-w-sm mx-auto">
      <div className="bg-card rounded-2xl border border-border shadow-lg overflow-hidden">
        {/* Header */}
        <div className="flex items-center gap-3 px-4 py-3">
          <div className="w-8 h-8 rounded-full bg-gradient-to-br from-primary to-primary/60 flex items-center justify-center">
            <User className="w-4 h-4 text-primary-foreground" />
          </div>
          <div className="flex-1 min-w-0">
            <p className="text-sm font-semibold text-foreground truncate">{productName}</p>
            <p className="text-[10px] text-muted-foreground">Sponsored</p>
          </div>
          <MoreHorizontal className="w-5 h-5 text-muted-foreground" />
        </div>

        {/* Image */}
        <div
          className="relative w-full bg-muted/50 overflow-hidden transition-all duration-500 ease-out"
          style={{ aspectRatio: `${ratio.w} / ${ratio.h}` }}
        >
          <BlurredImageArea imageSize={imageSize} />
        </div>

        {/* Actions */}
        <div className="px-4 py-2.5 flex items-center gap-4">
          <Heart className="w-5 h-5 text-muted-foreground" />
          <MessageCircle className="w-5 h-5 text-muted-foreground" />
          <Send className="w-5 h-5 text-muted-foreground" />
          <div className="flex-1" />
          <Bookmark className="w-5 h-5 text-muted-foreground" />
        </div>

        {/* Caption */}
        <div className="px-4 pb-3 space-y-1">
          <p className="text-xs font-semibold text-foreground">1,234 likes</p>
          <p className="text-xs text-muted-foreground">
            <span className="font-semibold text-foreground">{productName}</span>{' '}
            Your ad creative will appear here ✨
          </p>
        </div>
      </div>
    </div>
  );
}

function StoryMockup({ productName }: { productName: string }) {
  return (
    <div className="w-full max-w-[260px] mx-auto">
      {/* Phone-like story frame */}
      <div className="relative rounded-[2rem] border-[3px] border-border bg-card shadow-2xl overflow-hidden" style={{ aspectRatio: '9 / 16' }}>
        {/* Story progress bars */}
        <div className="absolute top-3 left-3 right-3 z-10 flex gap-1">
          <div className="flex-1 h-0.5 rounded-full bg-primary/60" />
          <div className="flex-1 h-0.5 rounded-full bg-muted-foreground/20" />
          <div className="flex-1 h-0.5 rounded-full bg-muted-foreground/20" />
        </div>

        {/* Story header */}
        <div className="absolute top-6 left-3 right-3 z-10 flex items-center gap-2">
          <div className="w-7 h-7 rounded-full bg-gradient-to-br from-primary to-primary/60 flex items-center justify-center ring-2 ring-primary/30">
            <User className="w-3.5 h-3.5 text-primary-foreground" />
          </div>
          <div className="flex-1 min-w-0">
            <p className="text-xs font-semibold text-foreground truncate">{productName}</p>
            <p className="text-[9px] text-muted-foreground">Sponsored · 2h</p>
          </div>
          <X className="w-4 h-4 text-muted-foreground" />
        </div>

        {/* Full blurred content */}
        <div className="absolute inset-0 bg-muted/50">
          <BlurredImageArea imageSize="9:16" />
        </div>

        {/* Bottom CTA area */}
        <div className="absolute bottom-0 left-0 right-0 z-10 p-4 bg-gradient-to-t from-background/80 to-transparent">
          <div className="flex items-center justify-center gap-1.5 mb-3">
            <ChevronUp className="w-4 h-4 text-muted-foreground animate-bounce" />
          </div>
          <div className="w-full py-2 rounded-full bg-muted/50 backdrop-blur-sm border border-border/50 text-center">
            <p className="text-[10px] font-medium text-muted-foreground">Send message</p>
          </div>
        </div>
      </div>
    </div>
  );
}

export function AdPreviewMockup({ imageSize, productName }: AdPreviewMockupProps) {
  const ratio = ASPECT_RATIOS[imageSize] || ASPECT_RATIOS['1:1'];
  const isStory = imageSize === '9:16';
  const name = productName || 'Your Brand';

  return (
    <div className="w-full select-none">
      <AnimatePresence mode="wait">
        <motion.div
          key={imageSize}
          initial={{ opacity: 0, scale: 0.95 }}
          animate={{ opacity: 1, scale: 1 }}
          exit={{ opacity: 0, scale: 0.95 }}
          transition={{ duration: 0.3 }}
        >
          {isStory ? (
            <StoryMockup productName={name} />
          ) : (
            <FeedMockup imageSize={imageSize} productName={name} ratio={ratio} />
          )}
        </motion.div>
      </AnimatePresence>
    </div>
  );
}
