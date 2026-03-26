import { useState, useCallback, useEffect } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { CheckCircle2, ImagePlus, X, Loader2 } from 'lucide-react';
import { useLanguage } from '@/contexts/LanguageContext';
import { useIsMobile } from '@/hooks/use-mobile';

interface ProductReviewDialogProps {
  open: boolean;
  loading?: boolean;
  onClose: () => void;
  onApprove: (data: {
    productName: string;
    productDescription: string;
    selectedImageUrls: string[];
    uploadedFiles: File[];
  }) => void;
  productName: string;
  productDescription: string;
  allImageUrls: string[];
  bestImageBase64?: string;
  fetchError?: string;
}

// Show only the top product images (first ~8 are usually the main gallery)
const MAX_VISIBLE_IMAGES = 8;

export function ProductReviewDialog({
  open,
  loading = false,
  onClose,
  onApprove,
  productName: initialName,
  productDescription: initialDesc,
  allImageUrls,
  bestImageBase64,
  fetchError,
}: ProductReviewDialogProps) {
  const { lang } = useLanguage();
  const isMobile = useIsMobile();
  const [name, setName] = useState(initialName);
  const [description, setDescription] = useState(initialDesc);
  const [selectedUrls, setSelectedUrls] = useState<Set<string>>(new Set());
  const [uploadedFiles, setUploadedFiles] = useState<File[]>([]);
  const [uploadPreviews, setUploadPreviews] = useState<string[]>([]);
  const [failedUrls, setFailedUrls] = useState<Set<string>>(new Set());

  useEffect(() => {
    if (initialName) setName(initialName);
  }, [initialName]);

  useEffect(() => {
    if (initialDesc) setDescription(initialDesc);
  }, [initialDesc]);

  // Auto-select first image when URLs arrive
  useEffect(() => {
    if (allImageUrls.length > 0 && selectedUrls.size === 0) {
      setSelectedUrls(new Set([allImageUrls[0]]));
    }
  }, [allImageUrls]);

  // Reset state when dialog closes
  useEffect(() => {
    if (!open) {
      setSelectedUrls(new Set());
      setUploadedFiles([]);
      setUploadPreviews([]);
      setFailedUrls(new Set());
    }
  }, [open]);

  const toggleImage = (url: string) => {
    setSelectedUrls(prev => {
      const next = new Set(prev);
      if (next.has(url)) next.delete(url);
      else next.add(url);
      return next;
    });
  };

  const handleUpload = useCallback(() => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'image/*';
    input.multiple = true;
    input.onchange = (e) => {
      const files = Array.from((e.target as HTMLInputElement).files || []);
      if (files.length === 0) return;
      setUploadedFiles(prev => [...prev, ...files]);
      const previews = files.map(f => URL.createObjectURL(f));
      setUploadPreviews(prev => [...prev, ...previews]);
    };
    input.click();
  }, []);

  const removeUpload = (index: number) => {
    setUploadedFiles(prev => prev.filter((_, i) => i !== index));
    setUploadPreviews(prev => {
      URL.revokeObjectURL(prev[index]);
      return prev.filter((_, i) => i !== index);
    });
  };

  const handleApprove = () => {
    if (totalSelected === 0) return;
    onApprove({
      productName: name,
      productDescription: description,
      selectedImageUrls: Array.from(selectedUrls),
      uploadedFiles,
    });
  };

  const totalSelected = selectedUrls.size + uploadedFiles.length;
  // Only show the top product images, filter out broken ones
  const visibleUrls = allImageUrls
    .filter(u => !failedUrls.has(u))
    .slice(0, MAX_VISIBLE_IMAGES);

  return (
    <Dialog open={open} onOpenChange={(v) => { if (!v) onClose(); }}>
      <DialogContent className="max-w-2xl max-h-[90vh] flex flex-col overflow-hidden p-0">
        <DialogHeader className="p-5 pb-0 shrink-0">
          <DialogTitle className="text-lg font-bold text-foreground flex items-center gap-2">
            {loading ? (
              <Loader2 className="w-5 h-5 text-primary animate-spin" />
            ) : (
              <CheckCircle2 className="w-5 h-5 text-primary" />
            )}
            {loading
              ? (lang === 'ar' ? 'جارٍ استخراج بيانات المنتج...' : 'Extracting product data...')
              : (lang === 'ar' ? 'مراجعة بيانات المنتج' : 'Review Product Data')}
          </DialogTitle>
          <p className="text-xs text-muted-foreground mt-1">
            {loading
              ? (lang === 'ar' ? 'يرجى الانتظار، نقوم بتحليل الرابط' : 'Please wait while we analyze the link')
              : (lang === 'ar' ? 'تحقق من المعلومات واختر الصور المناسبة' : 'Verify the info and select the correct images for your product')}
          </p>
        </DialogHeader>

        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {/* Loading state */}
          {loading && (
            <div className="flex flex-col items-center justify-center py-12 gap-4">
              <div className="relative">
                <div className="w-16 h-16 rounded-2xl bg-primary/10 flex items-center justify-center">
                  <Loader2 className="w-8 h-8 text-primary animate-spin" />
                </div>
              </div>
              <div className="text-center space-y-1">
                <p className="text-sm font-medium text-foreground">
                  {lang === 'ar' ? 'نستخرج المنتج من الرابط...' : 'Extracting product from link...'}
                </p>
                <p className="text-xs text-muted-foreground">
                  {lang === 'ar' ? 'الصور والنصوص ستظهر هنا قريبًا' : 'Images and text will appear here shortly'}
                </p>
              </div>
            </div>
          )}

          {/* Error state */}
          {!loading && fetchError && (
            <div className="p-4 rounded-lg bg-destructive/10 border border-destructive/20 text-sm text-destructive">
              {fetchError}
            </div>
          )}

          {/* Content - only show when not loading */}
          {!loading && (
            <>
              {/* Action buttons — desktop only (mobile uses sticky bottom) */}
              {!isMobile && (
                <div className="flex items-center gap-2">
                  <button
                    onClick={handleApprove}
                    disabled={!name.trim() || totalSelected === 0}
                    className="flex-1 flex items-center justify-center gap-1.5 px-5 py-3 rounded-lg bg-primary text-primary-foreground text-sm font-semibold hover:bg-primary/90 disabled:opacity-50 transition-all"
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    {lang === 'ar' ? 'موافقة والمتابعة' : 'Approve & Continue'}
                  </button>
                  <button
                    type="button"
                    onClick={handleUpload}
                    className="flex items-center gap-1.5 px-4 py-3 rounded-lg border border-dashed border-border hover:border-primary/50 text-muted-foreground hover:text-foreground transition-colors text-sm"
                  >
                    <ImagePlus className="w-4 h-4" />
                    {lang === 'ar' ? 'رفع صور' : 'Upload'}
                  </button>
                  <button
                    onClick={onClose}
                    className="px-4 py-3 rounded-lg bg-secondary border border-border text-foreground text-sm font-medium hover:bg-muted transition-all"
                  >
                    {lang === 'ar' ? 'إلغاء' : 'Cancel'}
                  </button>
                </div>
              )}

              {/* Product text fields */}
              <div className="space-y-3">
                <div className="space-y-1.5">
                  <label className="text-sm font-medium text-foreground">
                    {lang === 'ar' ? 'اسم المنتج' : 'Product Name'}
                  </label>
                  <input
                    value={name}
                    onChange={e => setName(e.target.value)}
                    placeholder={lang === 'ar' ? 'أدخل اسم المنتج' : 'Enter product name'}
                    className="w-full px-3 py-2.5 rounded-lg bg-secondary border border-border text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/50 text-sm"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-sm font-medium text-foreground">
                    {lang === 'ar' ? 'وصف المنتج' : 'Product Description'}
                  </label>
                  <textarea
                    value={description}
                    onChange={e => setDescription(e.target.value)}
                    placeholder={lang === 'ar' ? 'أدخل وصف المنتج' : 'Enter product description'}
                    rows={3}
                    className="w-full px-3 py-2.5 rounded-lg bg-secondary border border-border text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/50 text-sm resize-none"
                  />
                </div>
              </div>

              {/* Image selection — limited to main product images */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <label className="text-sm font-medium text-foreground flex items-center gap-1.5">
                    <ImagePlus className="w-4 h-4" />
                    {lang === 'ar' ? 'اختر صور المنتج' : 'Select Product Images'}
                  </label>
                  <span className="text-xs text-muted-foreground">
                    {totalSelected} {lang === 'ar' ? 'محدد' : 'selected'}
                  </span>
                </div>

                {visibleUrls.length === 0 && uploadPreviews.length === 0 && (
                  <p className="text-xs text-muted-foreground py-4 text-center">
                    {lang === 'ar' ? 'لم يتم العثور على صور، يمكنك رفع صورك' : 'No images found. You can upload your own above.'}
                  </p>
                )}

                <div className="grid grid-cols-3 sm:grid-cols-4 gap-2">
                  {/* Uploaded images first */}
                  {uploadPreviews.map((preview, i) => (
                    <div key={`upload-${i}`} className="relative aspect-square rounded-lg overflow-hidden border-2 border-primary ring-2 ring-primary/30">
                      <img src={preview} alt={`Upload ${i + 1}`} className="w-full h-full object-cover" />
                      <button
                        onClick={() => removeUpload(i)}
                        className="absolute top-1 end-1 p-1 rounded-full bg-background/80 backdrop-blur-sm border border-border hover:bg-destructive hover:text-destructive-foreground transition-colors"
                      >
                        <X className="w-3 h-3" />
                      </button>
                      <div className="absolute bottom-1 start-1 px-1.5 py-0.5 rounded bg-primary/90 text-primary-foreground text-[9px] font-medium">
                        {lang === 'ar' ? 'مرفوع' : 'Uploaded'}
                      </div>
                    </div>
                  ))}

                  {/* Fetched product images */}
                  {visibleUrls.map((url, i) => {
                    const isSelected = selectedUrls.has(url);
                    return (
                      <button
                        key={url}
                        type="button"
                        onClick={() => toggleImage(url)}
                        className={`relative aspect-square rounded-lg overflow-hidden border-2 transition-all group ${
                          isSelected
                            ? 'border-primary ring-2 ring-primary/30 scale-[0.97]'
                            : 'border-border hover:border-muted-foreground/40'
                        }`}
                      >
                        <img
                          src={url}
                          alt={`Product ${i + 1}`}
                          className="w-full h-full object-cover"
                          loading="lazy"
                          onError={() => setFailedUrls(prev => new Set(prev).add(url))}
                        />
                        {isSelected && (
                          <div className="absolute inset-0 bg-primary/20 flex items-center justify-center">
                            <CheckCircle2 className="w-6 h-6 text-primary drop-shadow-md" />
                          </div>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            </>
          )}
        </div>

        {/* Sticky bottom bar — mobile only */}
        {!loading && isMobile && (
          <div className="shrink-0 border-t border-border bg-background p-3 flex items-center gap-2">
            <button
              onClick={handleApprove}
              disabled={!name.trim() || totalSelected === 0}
              className="flex-1 flex items-center justify-center gap-1.5 px-4 py-3.5 rounded-xl bg-primary text-primary-foreground text-sm font-bold hover:bg-primary/90 disabled:opacity-50 transition-all shadow-lg shadow-primary/20"
            >
              <CheckCircle2 className="w-4 h-4" />
              {lang === 'ar' ? 'موافقة والمتابعة' : 'Approve & Continue'}
            </button>
            <button
              type="button"
              onClick={handleUpload}
              className="flex items-center gap-1.5 px-4 py-3.5 rounded-xl border-2 border-dashed border-primary/40 text-primary hover:border-primary hover:bg-primary/5 transition-colors text-sm font-medium"
            >
              <ImagePlus className="w-4 h-4" />
              {lang === 'ar' ? 'رفع' : 'Upload'}
            </button>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
