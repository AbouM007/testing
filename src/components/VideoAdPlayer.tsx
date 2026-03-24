import { useState, useRef, useEffect, useCallback } from 'react';
import { Play, Pause, Download, Maximize2, Volume2, VolumeX, Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { useMergedVideo } from '@/hooks/useMergedVideo';
import { mergeSceneVideos } from '@/lib/video-merge';

interface VideoScene {
  url: string;
  videoUrl?: string;
  rawVideoUrl?: string;
  lipSyncStatus?: string;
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
 * Multi-scene video player — plays scenes sequentially for seamless playback.
 * Uses two <video> elements to preload the next scene while current plays.
 */
export function VideoAdPlayer({ scenes, projectName, videoSize = '9:16' }: VideoAdPlayerProps) {
  const validScenes = scenes.filter(s => s.videoUrl || s.rawVideoUrl || s.url);
  const isSingleScene = validScenes.length <= 1;
  const { mergedVideoUrl, isMerging } = useMergedVideo(validScenes);
  const usesMergedVideo = Boolean(mergedVideoUrl);

  const [playing, setPlaying] = useState(false);
  const [currentSceneIdx, setCurrentSceneIdx] = useState(0);
  const [currentTime, setCurrentTime] = useState(0);
  const [totalDuration, setTotalDuration] = useState(0);
  const [sceneDurations, setSceneDurations] = useState<number[]>([]);
  const [fullscreen, setFullscreen] = useState(false);
  const [muted, setMuted] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [ready, setReady] = useState(false);

  const containerRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const nextVideoRef = useRef<HTMLVideoElement>(null);
  const sceneStartTimeRef = useRef(0);
  const pendingDownloadRef = useRef(false);

  const activeScene = validScenes[currentSceneIdx] || validScenes[0];
  const sceneVideoSrc = activeScene?.videoUrl || activeScene?.rawVideoUrl || activeScene?.url || '';
  const videoSrc = mergedVideoUrl || sceneVideoSrc;

  // Build a stable key from all video URLs to detect when scenes become available
  const scenesKey = validScenes.map(s => s.videoUrl || s.rawVideoUrl || s.url || '').join('|');

  // Preload all scene durations
  useEffect(() => {
    if (usesMergedVideo) return;
    if (validScenes.length === 0) return;
    let cancelled = false;
    const durations: number[] = new Array(validScenes.length).fill(0);
    let loaded = 0;

    validScenes.forEach((scene, i) => {
      const src = scene.videoUrl || scene.rawVideoUrl || scene.url || '';
      if (!src) { loaded++; return; }
      const v = document.createElement('video');
      v.preload = 'metadata';
      v.src = src;
      v.onloadedmetadata = () => {
        if (cancelled) return;
        durations[i] = v.duration;
        loaded++;
        if (loaded === validScenes.length) {
          setSceneDurations([...durations]);
          setTotalDuration(durations.reduce((a, b) => a + b, 0));
          setReady(true);
        }
      };
      v.onerror = () => {
        loaded++;
        if (loaded === validScenes.length && !cancelled) {
          setSceneDurations([...durations]);
          setTotalDuration(durations.reduce((a, b) => a + b, 0));
          setReady(true);
        }
      };
    });

    return () => { cancelled = true; };
  }, [scenesKey]);

  useEffect(() => {
    if (!usesMergedVideo || !videoRef.current || !videoSrc) return;

    const video = videoRef.current;
    setReady(false);
    setCurrentSceneIdx(0);
    setCurrentTime(0);
    setSceneDurations([]);

    const onLoadedMetadata = () => {
      setTotalDuration(video.duration || validScenes.reduce((sum, scene) => sum + ((scene.videoDurationSeconds || scene.durationMs / 1000) || 0), 0));
      setReady(true);
    };

    video.src = videoSrc;
    video.muted = muted;
    video.load();
    video.addEventListener('loadedmetadata', onLoadedMetadata);

    if (playing) {
      video.play().catch(() => undefined);
    }

    return () => {
      video.removeEventListener('loadedmetadata', onLoadedMetadata);
    };
  }, [usesMergedVideo, videoSrc, muted, playing, validScenes]);

  // Compute scene start time offset
  useEffect(() => {
    if (usesMergedVideo) return;
    let offset = 0;
    for (let i = 0; i < currentSceneIdx; i++) {
      offset += sceneDurations[i] || 0;
    }
    sceneStartTimeRef.current = offset;
  }, [currentSceneIdx, sceneDurations]);

  // Preload next scene
  useEffect(() => {
    if (isSingleScene || usesMergedVideo) return;
    const nextIdx = currentSceneIdx + 1;
    if (nextIdx < validScenes.length && nextVideoRef.current) {
      const nextSrc = validScenes[nextIdx]?.videoUrl || '';
      if (nextSrc && nextVideoRef.current.src !== nextSrc) {
        nextVideoRef.current.src = nextSrc;
        nextVideoRef.current.preload = 'auto';
      }
    }
  }, [currentSceneIdx, validScenes, isSingleScene]);

  // Time update handler
  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;

    const onTimeUpdate = () => {
      setCurrentTime(usesMergedVideo ? video.currentTime : sceneStartTimeRef.current + video.currentTime);
    };

    const onEnded = () => {
      if (usesMergedVideo) {
        setPlaying(false);
        setCurrentTime(totalDuration || video.currentTime || 0);
        return;
      }
      // If there's a next scene, switch to it
      const nextIdx = currentSceneIdx + 1;
      if (nextIdx < validScenes.length) {
        setCurrentSceneIdx(nextIdx);
      } else {
        // All scenes done
        setPlaying(false);
        setCurrentSceneIdx(0);
        setCurrentTime(0);
      }
    };

    video.addEventListener('timeupdate', onTimeUpdate);
    video.addEventListener('ended', onEnded);
    return () => {
      video.removeEventListener('timeupdate', onTimeUpdate);
      video.removeEventListener('ended', onEnded);
    };
  }, [currentSceneIdx, validScenes.length, usesMergedVideo, totalDuration]);

  // When scene index changes and we're playing, auto-play the new scene
  useEffect(() => {
    if (usesMergedVideo) return;
    const video = videoRef.current;
    if (!video || !videoSrc) return;

    video.src = videoSrc;
    video.muted = muted;
    video.load();

    if (playing) {
      video.play().catch(() => undefined);
    }
  }, [currentSceneIdx, videoSrc, usesMergedVideo]);

  // Sync muted
  useEffect(() => {
    if (videoRef.current) videoRef.current.muted = muted;
  }, [muted]);

  useEffect(() => {
    const onChange = () => setFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onChange);
    return () => document.removeEventListener('fullscreenchange', onChange);
  }, []);
  // Auto-download when background merge finishes and user requested it
  useEffect(() => {
    if (mergedVideoUrl && pendingDownloadRef.current) {
      pendingDownloadRef.current = false;
      void handleDownload();
    }
  }, [mergedVideoUrl]);

  const togglePlay = useCallback(async () => {
    const video = videoRef.current;
    if (!video || !videoSrc) return;

    if (playing) {
      video.pause();
      setPlaying(false);
    } else {
      if (usesMergedVideo && video.ended) {
        video.currentTime = 0;
        setCurrentTime(0);
      }

      // If we finished all scenes, restart from beginning
      if (!usesMergedVideo && video.ended && currentSceneIdx >= validScenes.length - 1) {
        setCurrentSceneIdx(0);
        setCurrentTime(0);
        // The useEffect for currentSceneIdx will handle loading + playing
        setPlaying(true);
        return;
      }

      video.muted = muted;
      await video.play().catch(() => undefined);
      setPlaying(true);
    }
  }, [playing, videoSrc, muted, currentSceneIdx, validScenes.length, usesMergedVideo]);

  const handleProgressClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (usesMergedVideo && videoRef.current && totalDuration) {
      const rect = e.currentTarget.getBoundingClientRect();
      const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
      const targetTime = ratio * totalDuration;
      videoRef.current.currentTime = targetTime;
      setCurrentTime(targetTime);
      return;
    }

    if (!totalDuration || sceneDurations.length === 0) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    const targetTime = ratio * totalDuration;

    // Find which scene this time falls in
    let accumulated = 0;
    for (let i = 0; i < sceneDurations.length; i++) {
      if (targetTime <= accumulated + sceneDurations[i]) {
        const sceneTime = targetTime - accumulated;
        if (i !== currentSceneIdx) {
          setCurrentSceneIdx(i);
          // Wait for scene to load, then seek
          setTimeout(() => {
            if (videoRef.current) {
              videoRef.current.currentTime = sceneTime;
            }
          }, 100);
        } else if (videoRef.current) {
          videoRef.current.currentTime = sceneTime;
        }
        setCurrentTime(targetTime);
        return;
      }
      accumulated += sceneDurations[i];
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
    setDownloading(true);
    const safeName = projectName.trim().replace(/[\\/:*?"<>|]/g, '-').replace(/\s+/g, ' ').slice(0, 80) || 'video-ad';

    try {
      const downloadFile = async (url: string, filename: string) => {
        // Use a proxy approach: fetch with no-cors won't work, so try fetch first,
        // and fall back to opening the URL directly
        try {
          const resp = await fetch(url, { mode: 'cors' });
          if (resp.ok) {
            const blob = await resp.blob();
            const blobUrl = URL.createObjectURL(blob);
            const link = document.createElement('a');
            link.href = blobUrl;
            link.download = filename;
            document.body.appendChild(link);
            link.click();
            document.body.removeChild(link);
            setTimeout(() => URL.revokeObjectURL(blobUrl), 3000);
            return;
          }
        } catch {
          // CORS blocked — fall through
        }
        // Fallback: open in new tab for manual save
        const link = document.createElement('a');
        link.href = url;
        link.download = filename;
        link.target = '_blank';
        link.rel = 'noopener noreferrer';
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
      };

      if (mergedVideoUrl) {
        toast.info('Downloading video...');
        await downloadFile(mergedVideoUrl, `${safeName}.mp4`);
        toast.success('Video downloaded');
      } else if (isSingleScene) {
        toast.info('Downloading video...');
        await downloadFile(videoSrc, `${safeName}.mp4`);
        toast.success('Video downloaded');
      } else if (isMerging) {
        // Background merge is running — wait for it to finish
        toast.info('Video is being merged, download will start automatically...');
        pendingDownloadRef.current = true;
      } else {
        // Merge failed or hasn't started — trigger it now
        toast.info('Preparing video for download...');
        const mergedUrl = await mergeSceneVideos(validScenes.map((scene) => ({
          url: scene.videoUrl || scene.rawVideoUrl || scene.url,
          targetDurationSeconds: scene.videoDurationSeconds || scene.durationMs / 1000,
        })));
        await downloadFile(mergedUrl, `${safeName}.mp4`);
        if (mergedUrl.startsWith('blob:')) setTimeout(() => URL.revokeObjectURL(mergedUrl), 3000);
        toast.success('Video downloaded');
      }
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
          muted={muted}
          controlsList="nodownload noremoteplayback"
          disablePictureInPicture
        />

        {/* Hidden preload element for next scene */}
        {!isSingleScene && !usesMergedVideo && (
          <video
            ref={nextVideoRef}
            className="hidden"
            preload="auto"
            muted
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
          {/* Scene markers */}
          {!isSingleScene && !usesMergedVideo && sceneDurations.map((_, i) => {
            if (i === 0) return null;
            let offset = 0;
            for (let j = 0; j < i; j++) offset += sceneDurations[j] || 0;
            const pct = totalDuration > 0 ? (offset / totalDuration) * 100 : 0;
            return (
              <div
                key={i}
                className="absolute top-0 bottom-0 w-0.5 bg-muted-foreground/40"
                style={{ left: `${pct}%` }}
              />
            );
          })}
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
              {downloading ? 'Downloading...' : isMerging ? 'Preparing...' : 'Download'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
