import { useState, useRef, useEffect, useCallback, useMemo } from 'react';
import { useMergedVideo } from '@/hooks/useMergedVideo';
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
 * Sequential scene player — plays scenes back-to-back seamlessly.
 * Falls back to server-merged URL if available.
 */
export function VideoAdPlayer({ scenes, projectName, videoSize = '9:16', serverMergedVideoUrl }: VideoAdPlayerProps) {
  const validScenes = useMemo(
    () => scenes.filter(s => s.videoUrl || s.rawVideoUrl || s.url),
    [scenes]
  );

  const sceneUrls = useMemo(
    () => validScenes.map(s => s.videoUrl || s.rawVideoUrl || s.url || ''),
    [validScenes]
  );

  // Client-side merge for download when server merge isn't available
  const { mergedVideoUrl: clientMergedUrl } = useMergedVideo(validScenes.length > 1 ? validScenes : []);

  // If server merged URL exists and there's only 1 scene, use it directly
  const useSingleSource = !!serverMergedVideoUrl && validScenes.length <= 1;
  const singleVideoSrc = useSingleSource
    ? serverMergedVideoUrl
    : validScenes.length === 1
      ? sceneUrls[0]
      : '';

  const [playing, setPlaying] = useState(false);
  const [currentSceneIndex, setCurrentSceneIndex] = useState(0);
  const [currentTime, setCurrentTime] = useState(0);
  const [sceneDurations, setSceneDurations] = useState<number[]>([]);
  const [fullscreen, setFullscreen] = useState(false);
  const [muted, setMuted] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [ready, setReady] = useState(false);

  const containerRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const isMultiScene = sceneUrls.length > 1 && !useSingleSource;

  // Preload all scene durations for multi-scene mode
  useEffect(() => {
    if (!isMultiScene) return;
    let cancelled = false;

    const loadDurations = async () => {
      const durations: number[] = [];
      for (const url of sceneUrls) {
        const dur = await new Promise<number>((resolve) => {
          const v = document.createElement('video');
          v.preload = 'metadata';
          v.onloadedmetadata = () => resolve(v.duration || 0);
          v.onerror = () => resolve(0);
          v.src = url;
        });
        if (cancelled) return;
        durations.push(dur);
      }
      if (!cancelled) {
        setSceneDurations(durations);
        setReady(true);
      }
    };

    loadDurations();
    return () => { cancelled = true; };
  }, [isMultiScene, sceneUrls]);

  const totalDuration = useMemo(() => {
    if (!isMultiScene) return 0; // handled by video element's own duration
    return sceneDurations.reduce((sum, d) => sum + d, 0);
  }, [isMultiScene, sceneDurations]);

  const sceneStartTimes = useMemo(() => {
    const starts: number[] = [0];
    for (let i = 1; i < sceneDurations.length; i++) {
      starts.push(starts[i - 1] + sceneDurations[i - 1]);
    }
    return starts;
  }, [sceneDurations]);

  // Single source mode setup
  const [singleDuration, setSingleDuration] = useState(0);

  useEffect(() => {
    if (isMultiScene || !videoRef.current) return;
    const src = singleVideoSrc || sceneUrls[0] || '';
    if (!src) return;

    const video = videoRef.current;
    setReady(false);
    setCurrentTime(0);

    const onLoaded = () => {
      setSingleDuration(video.duration || 0);
      setReady(true);
    };

    video.src = src;
    video.muted = muted;
    video.load();
    video.addEventListener('loadedmetadata', onLoaded);
    return () => video.removeEventListener('loadedmetadata', onLoaded);
  }, [isMultiScene, singleVideoSrc, sceneUrls]);

  // Multi-scene: load current scene into video element
  useEffect(() => {
    if (!isMultiScene || !videoRef.current || sceneUrls.length === 0) return;
    const video = videoRef.current;
    const url = sceneUrls[currentSceneIndex];
    if (!url || video.src === url) return;

    video.src = url;
    video.muted = muted;
    video.load();

    if (playing) {
      video.play().catch(() => undefined);
    }
  }, [isMultiScene, currentSceneIndex, sceneUrls]);

  // Time tracking
  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;

    const onTimeUpdate = () => {
      if (isMultiScene) {
        const offset = sceneStartTimes[currentSceneIndex] || 0;
        setCurrentTime(offset + video.currentTime);
      } else {
        setCurrentTime(video.currentTime);
      }
    };

    const onEnded = () => {
      if (isMultiScene && currentSceneIndex < sceneUrls.length - 1) {
        // Move to next scene
        setCurrentSceneIndex(prev => prev + 1);
      } else {
        setPlaying(false);
      }
    };

    video.addEventListener('timeupdate', onTimeUpdate);
    video.addEventListener('ended', onEnded);
    return () => {
      video.removeEventListener('timeupdate', onTimeUpdate);
      video.removeEventListener('ended', onEnded);
    };
  }, [isMultiScene, currentSceneIndex, sceneUrls.length, sceneStartTimes]);

  useEffect(() => {
    if (videoRef.current) videoRef.current.muted = muted;
  }, [muted]);

  useEffect(() => {
    const onChange = () => setFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onChange);
    return () => document.removeEventListener('fullscreenchange', onChange);
  }, []);

  const effectiveDuration = isMultiScene ? totalDuration : singleDuration;

  const togglePlay = useCallback(async () => {
    const video = videoRef.current;
    if (!video) return;

    if (playing) {
      video.pause();
      setPlaying(false);
    } else {
      // If at the end, restart
      if (isMultiScene && currentSceneIndex >= sceneUrls.length - 1 && video.ended) {
        setCurrentSceneIndex(0);
        setCurrentTime(0);
        // Wait for scene load
        setTimeout(async () => {
          const v = videoRef.current;
          if (v) {
            v.currentTime = 0;
            v.muted = muted;
            await v.play().catch(() => undefined);
            setPlaying(true);
          }
        }, 100);
        return;
      }
      if (!isMultiScene && video.ended) {
        video.currentTime = 0;
        setCurrentTime(0);
      }
      video.muted = muted;
      await video.play().catch(() => undefined);
      setPlaying(true);
    }
  }, [playing, muted, isMultiScene, currentSceneIndex, sceneUrls.length]);

  const handleProgressClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!effectiveDuration) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    const targetTime = ratio * effectiveDuration;

    if (isMultiScene) {
      // Find which scene this time falls in
      let sceneIdx = 0;
      for (let i = 0; i < sceneStartTimes.length; i++) {
        if (targetTime >= sceneStartTimes[i]) sceneIdx = i;
      }
      const sceneLocalTime = targetTime - sceneStartTimes[sceneIdx];
      setCurrentSceneIndex(sceneIdx);
      setCurrentTime(targetTime);
      setTimeout(() => {
        if (videoRef.current) {
          videoRef.current.currentTime = sceneLocalTime;
        }
      }, 50);
    } else {
      if (videoRef.current) {
        videoRef.current.currentTime = targetTime;
        setCurrentTime(targetTime);
      }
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
    if (downloading) return;
    // Prefer client-side ffmpeg merge (properly re-encoded), then server merge, then first scene
    const downloadUrl = clientMergedUrl || serverMergedVideoUrl || sceneUrls[0];
    if (!downloadUrl) return;

    setDownloading(true);
    const safeName = projectName.trim().replace(/[\\/:*?"<>|]/g, '-').replace(/\s+/g, ' ').slice(0, 80) || 'video-ad';

    try {
      toast.info('Downloading video...');
      try {
        const resp = await fetch(downloadUrl, { mode: 'cors' });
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
      link.href = downloadUrl;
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
  const progressPct = effectiveDuration > 0 ? (currentTime / effectiveDuration) * 100 : 0;
  const formatTime = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s) % 60).padStart(2, '0')}`;

  if (sceneUrls.length === 0) {
    return (
      <div className={`flex items-center justify-center ${maxWidthClass} mx-auto`}>
        <div className="flex flex-col items-center gap-3 py-10 text-muted-foreground">
          <Loader2 className="w-8 h-8 animate-spin" />
          <p className="text-sm">Generating video scenes…</p>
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
              {formatTime(currentTime)} / {formatTime(effectiveDuration)}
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
