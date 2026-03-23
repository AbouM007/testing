import { useState, useRef, useEffect } from 'react';
import { Play, Pause, Download, Maximize2, Volume2, VolumeX, Loader2 } from 'lucide-react';
import { toast } from 'sonner';

interface VideoScene {
  url: string;
  videoUrl?: string;
  videoDurationSeconds?: number;
  voiceoverUrl?: string;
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
}

/**
 * Simple video player — plays the final lip-synced video from storage.
 * If lip-sync hasn't been applied yet, plays the raw video muted
 * with a separate voiceover audio track as fallback.
 */
export function VideoAdPlayer({ scenes, projectName, videoSize = '9:16' }: VideoAdPlayerProps) {
  const [playing, setPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [fullscreen, setFullscreen] = useState(false);
  const [muted, setMuted] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [ready, setReady] = useState(false);

  const containerRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const voiceoverRef = useRef<HTMLAudioElement>(null);

  // Use the first scene with a videoUrl
  const activeScene = scenes.find(s => s.videoUrl) || scenes[0];
  const videoSrc = activeScene?.videoUrl || activeScene?.url || '';
  const voiceoverUrl = activeScene?.voiceoverUrl || null;

  // Detect if video URL contains "raw" — meaning lip-sync hasn't been applied
  // In that case, we mute the video and play the voiceover audio separately
  const isRawVideo = videoSrc.includes('-raw.mp4') || videoSrc.includes('-raw.');
  const needsVoiceoverFallback = isRawVideo && !!voiceoverUrl;

  useEffect(() => {
    const video = videoRef.current;
    if (!video || !videoSrc) return;

    const onLoaded = () => {
      setDuration(video.duration);
      setReady(true);
    };
    const onTimeUpdate = () => setCurrentTime(video.currentTime);
    const onEnded = () => {
      setPlaying(false);
      if (voiceoverRef.current) voiceoverRef.current.pause();
    };

    video.addEventListener('loadedmetadata', onLoaded);
    video.addEventListener('timeupdate', onTimeUpdate);
    video.addEventListener('ended', onEnded);

    return () => {
      video.removeEventListener('loadedmetadata', onLoaded);
      video.removeEventListener('timeupdate', onTimeUpdate);
      video.removeEventListener('ended', onEnded);
    };
  }, [videoSrc]);

  useEffect(() => {
    const onChange = () => setFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onChange);
    return () => document.removeEventListener('fullscreenchange', onChange);
  }, []);

  const togglePlay = async () => {
    const video = videoRef.current;
    if (!video || !videoSrc) return;
    const vo = voiceoverRef.current;

    if (playing) {
      video.pause();
      if (vo) vo.pause();
      setPlaying(false);
    } else {
      if (video.ended) {
        video.currentTime = 0;
        if (vo) vo.currentTime = 0;
      }

      // If raw video (no lip-sync), always mute video and use voiceover
      if (needsVoiceoverFallback) {
        video.muted = true;
      } else {
        video.muted = muted;
      }

      await video.play().catch(() => undefined);

      // Play voiceover audio if using fallback mode
      if (needsVoiceoverFallback && vo) {
        vo.muted = muted;
        vo.currentTime = video.currentTime;
        await vo.play().catch(() => undefined);
      }

      setPlaying(true);
    }
  };

  // Sync muted state
  useEffect(() => {
    const video = videoRef.current;
    const vo = voiceoverRef.current;

    if (needsVoiceoverFallback) {
      // Raw video always muted, control voiceover volume instead
      if (video) video.muted = true;
      if (vo) vo.muted = muted;
    } else {
      // Lip-synced video — control video audio directly
      if (video) video.muted = muted;
    }
  }, [muted, needsVoiceoverFallback]);

  const handleProgressClick = (e: React.MouseEvent<HTMLDivElement>) => {
    const video = videoRef.current;
    if (!video || !duration) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    const targetTime = ratio * duration;
    video.currentTime = targetTime;

    // Sync voiceover if in fallback mode
    if (needsVoiceoverFallback && voiceoverRef.current) {
      voiceoverRef.current.currentTime = targetTime;
    }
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
    if (!videoSrc || downloading) return;
    setDownloading(true);
    try {
      toast.info('Downloading video...');
      const resp = await fetch(videoSrc);
      if (!resp.ok) throw new Error('Failed to fetch video');
      const blob = await resp.blob();
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      const safeName = projectName.trim().replace(/[\\/:*?"<>|]/g, '-').replace(/\s+/g, ' ').slice(0, 80) || 'video-ad';
      link.download = `${safeName}.mp4`;
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 2000);
      toast.success('Video downloaded');
    } catch {
      toast.error('Download failed');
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
  const progressPct = duration > 0 ? (currentTime / duration) * 100 : 0;
  const formatTime = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s) % 60).padStart(2, '0')}`;

  if (!videoSrc) {
    return (
      <div className={`flex items-center justify-center ${maxWidthClass} mx-auto`}>
        <p className="text-muted-foreground text-sm">No video available yet.</p>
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
          muted={needsVoiceoverFallback ? true : muted}
          controlsList="nodownload noremoteplayback"
          disablePictureInPicture
        />

        {/* Hidden voiceover audio — used as fallback when lip-sync hasn't been applied */}
        {needsVoiceoverFallback && voiceoverUrl && (
          <audio
            ref={voiceoverRef}
            src={voiceoverUrl}
            preload="auto"
          />
        )}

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
        <div
          className="relative w-full h-1.5 bg-secondary rounded-full cursor-pointer"
          onClick={handleProgressClick}
        >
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
              {formatTime(currentTime)} / {formatTime(duration)}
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
