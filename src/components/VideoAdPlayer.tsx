import { useState, useRef, useEffect, useCallback } from 'react';
import { Play, Pause, Download, Maximize2, Volume2, VolumeX, Loader2 } from 'lucide-react';
import { toast } from 'sonner';

interface VideoScene {
  url: string;
  videoUrl?: string;
  rawVideoUrl?: string;
  lipSyncStatus?: string;
  videoDurationSeconds?: number;
  voiceoverUrl?: string;
  sceneType?: string;
  timestamp: string;
  visual: string;
  textOverlay?: string;
  narration?: string;
  transition?: string;
  durationMs: number;
}

interface VideoAdPlayerProps {
  scenes: VideoScene[];
  projectName: string;
  videoSize?: string;
  serverMergedVideoUrl?: string | null;
}

/**
 * Single-video player — plays the final merged video only.
 * Falls back to single scene URL if only one scene exists.
 */
export function VideoAdPlayer({ scenes, projectName, videoSize = '9:16', serverMergedVideoUrl }: VideoAdPlayerProps) {
  const validScenes = scenes.filter(s => s.videoUrl || s.rawVideoUrl || s.url);
  const mergedVideoUrl = serverMergedVideoUrl || null;

  // Use merged video, or single scene video as fallback
  const videoSrc = mergedVideoUrl || (validScenes.length === 1 ? (validScenes[0]?.videoUrl || validScenes[0]?.rawVideoUrl || validScenes[0]?.url || '') : '');

  const [playing, setPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [totalDuration, setTotalDuration] = useState(0);
  const [fullscreen, setFullscreen] = useState(false);
  const [muted, setMuted] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [ready, setReady] = useState(false);

  const containerRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    if (!videoRef.current || !videoSrc) return;
    const video = videoRef.current;
    setReady(false);
    setCurrentTime(0);

    const onLoadedMetadata = () => {
      setTotalDuration(video.duration || 0);
      setReady(true);
    };

    video.src = videoSrc;
    video.muted = muted;
    video.load();
    video.addEventListener('loadedmetadata', onLoadedMetadata);

    return () => {
      video.removeEventListener('loadedmetadata', onLoadedMetadata);
    };
  }, [videoSrc]);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;

    const onTimeUpdate = () => setCurrentTime(video.currentTime);
    const onEnded = () => {
      setPlaying(false);
      setCurrentTime(totalDuration || video.currentTime || 0);
    };

    video.addEventListener('timeupdate', onTimeUpdate);
    video.addEventListener('ended', onEnded);
    return () => {
      video.removeEventListener('timeupdate', onTimeUpdate);
      video.removeEventListener('ended', onEnded);
    };
  }, [totalDuration]);

  useEffect(() => {
    if (videoRef.current) videoRef.current.muted = muted;
  }, [muted]);

  useEffect(() => {
    const onChange = () => setFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onChange);
    return () => document.removeEventListener('fullscreenchange', onChange);
  }, []);

  const togglePlay = useCallback(async () => {
    const video = videoRef.current;
    if (!video || !videoSrc) return;

    if (playing) {
      video.pause();
      setPlaying(false);
    } else {
      if (video.ended) {
        video.currentTime = 0;
        setCurrentTime(0);
      }
      video.muted = muted;
      await video.play().catch(() => undefined);
      setPlaying(true);
    }
  }, [playing, videoSrc, muted]);

  const handleProgressClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!videoRef.current || !totalDuration) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    const targetTime = ratio * totalDuration;
    videoRef.current.currentTime = targetTime;
    setCurrentTime(targetTime);
  };

  const toggleFullscreen = async () => {
    if (!containerRef.current) return;
    if (!document.fullscreenElement) {
      await containerRef.current.requestFullscreen().catch(() => undefined);
    } else {
      await document.exitFullscreen().catch(() => undefined);
    }
  };

  const handleDownload = async () => {
    if (downloading || !videoSrc) return;
    setDownloading(true);
    const safeName = projectName.trim().replace(/[\\/:*?"<>|]/g, '-').replace(/\s+/g, ' ').slice(0, 80) || 'video-ad';

    try {
      toast.info('Downloading video...');
      try {
        const resp = await fetch(videoSrc, { mode: 'cors' });
        if (resp.ok) {
          const blob = await resp.blob();
          const blobUrl = URL.createObjectURL(blob);
          const link = document.createElement('a');
          link.href = blobUrl;
          link.download = `${safeName}.mp4`;
          document.body.appendChild(link);
          link.click();
          document.body.removeChild(link);
          setTimeout(() => URL.revokeObjectURL(blobUrl), 3000);
          toast.success('Video downloaded');
          return;
        }
      } catch {
        // CORS blocked
      }
      const link = document.createElement('a');
      link.href = videoSrc;
      link.download = `${safeName}.mp4`;
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      toast.success('Video downloaded');
    } finally {
      setDownloading(false);
    }
  };

  const aspectClass = videoSize === '16:9' ? 'aspect-video'
    : videoSize === '3:4' ? 'aspect-[3/4]'
    : videoSize === '1:1' ? 'aspect-square'
    : 'aspect-[9/16]';
  const maxWidthClass = videoSize === '16:9' ? 'max-w-4xl'
    : videoSize === '3:4' ? 'max-w-md'
    : videoSize === '1:1' ? 'max-w-lg'
    : 'max-w-sm';
  const progressPct = totalDuration > 0 ? (currentTime / totalDuration) * 100 : 0;
  const formatTime = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s) % 60).padStart(2, '0')}`;

  if (!videoSrc) {
    return (
      <div className={`flex items-center justify-center ${maxWidthClass} mx-auto`}>
        <div className="flex flex-col items-center gap-3 py-10 text-muted-foreground">
          <Loader2 className="w-8 h-8 animate-spin" />
          <p className="text-sm">Merging video scenes…</p>
        </div>
      </div>
    );
  }

  return (
    <div ref={containerRef} className={`flex flex-col items-center gap-4 w-full ${maxWidthClass} mx-auto`}>
      <div
        className={`relative w-full ${aspectClass} rounded-2xl overflow-hidden bg-black shadow-2xl border border-border cursor-pointer`}
        onClick={() => void togglePlay()}
        onContextMenu={(e) => e.preventDefault()}
      >
        <video
          ref={videoRef}
          src={videoSrc}
          className="absolute inset-0 w-full h-full object-cover"
          playsInline
          preload="auto"
          muted={muted}
          controlsList="nodownload noremoteplayback"
          disablePictureInPicture
        />

        {!playing && (
          <div className="absolute inset-0 flex items-center justify-center bg-black/20 z-20">
            <div className="w-16 h-16 rounded-full bg-white/90 flex items-center justify-center shadow-lg">
              <Play className="w-7 h-7 text-foreground ml-1" fill="currentColor" />
            </div>
          </div>
        )}

        {!ready && (
          <div className="absolute inset-0 flex items-center justify-center bg-black z-30">
            <Loader2 className="w-8 h-8 animate-spin text-white" />
          </div>
        )}
      </div>

      <div className="w-full space-y-2">
        <div className="relative w-full h-1.5 bg-secondary rounded-full cursor-pointer" onClick={handleProgressClick}>
          <div
            className="absolute inset-y-0 left-0 bg-primary rounded-full transition-[width] duration-75"
            style={{ width: `${progressPct}%` }}
          />
        </div>

        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <button
              onClick={() => void togglePlay()}
              className="p-2.5 rounded-xl bg-primary text-primary-foreground hover:bg-primary/90 transition-colors"
            >
              {playing ? <Pause className="w-5 h-5" /> : <Play className="w-5 h-5 ml-0.5" />}
            </button>
            <span className="text-xs font-mono text-muted-foreground ml-2">
              {formatTime(currentTime)} / {formatTime(totalDuration)}
            </span>
          </div>

          <div className="flex items-center gap-1">
            <button onClick={() => setMuted(!muted)} className="p-2 rounded-lg hover:bg-muted transition-colors text-muted-foreground">
              {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
            </button>
            <button onClick={() => void toggleFullscreen()} className="p-2 rounded-lg hover:bg-muted transition-colors text-muted-foreground">
              <Maximize2 className="w-4 h-4" />
            </button>
            <button
              onClick={() => void handleDownload()}
              disabled={downloading}
              className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-primary text-primary-foreground text-xs font-medium hover:bg-primary/90 transition-colors disabled:opacity-50"
            >
              {downloading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Download className="w-3.5 h-3.5" />}
              {downloading ? 'Downloading...' : 'Download'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
