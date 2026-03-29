import { useState, useRef, useEffect, useCallback } from 'react';
import { Play, Pause, Download, Maximize2, Volume2, VolumeX, Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { mergeSceneVideos, speedUpVideo } from '@/lib/video-merge';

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

export function VideoAdPlayer({ scenes, projectName, videoSize = '9:16', serverMergedVideoUrl }: VideoAdPlayerProps) {
  // Collect all playable scene URLs (in order)
  const sceneUrls = scenes
    .map((s) => s.videoUrl || s.rawVideoUrl || s.url)
    .filter(Boolean) as string[];

  // If we have a valid server-merged URL AND only 1 scene URL, use it directly
  // Otherwise use playlist mode for multi-scene
  const usePlaylist = !serverMergedVideoUrl && sceneUrls.length > 1;
  const singleUrl = serverMergedVideoUrl || sceneUrls[0] || '';

  const [playing, setPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [fullscreen, setFullscreen] = useState(false);
  const [muted, setMuted] = useState(false);
  const [ready, setReady] = useState(false);
  const [downloading, setDownloading] = useState(false);

  // Playlist state
  const [currentSceneIdx, setCurrentSceneIdx] = useState(0);
  const sceneDurations = useRef<number[]>([]);

  const containerRef = useRef<HTMLDivElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);

  const currentUrl = usePlaylist ? sceneUrls[currentSceneIdx] || '' : singleUrl;

  // Load video source
  useEffect(() => {
    if (!videoRef.current || !currentUrl) return;
    const video = videoRef.current;
    setReady(false);

    const onLoaded = () => {
      const dur = video.duration || 0;
      video.playbackRate = 1.1;
      if (usePlaylist) {
        sceneDurations.current[currentSceneIdx] = dur;
        const total = sceneDurations.current.reduce((s, d) => s + (d || 0), 0);
        setDuration(total);
      } else {
        setDuration(dur);
      }
      setReady(true);
    };

    video.src = currentUrl;
    video.muted = muted;
    video.load();
    video.addEventListener('loadedmetadata', onLoaded);
    return () => video.removeEventListener('loadedmetadata', onLoaded);
  }, [currentUrl, currentSceneIdx]);

  // Time updates + scene transitions
  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;

    const onTimeUpdate = () => {
      if (usePlaylist) {
        // Cumulative time = sum of previous scene durations + current scene time
        const prev = sceneDurations.current
          .slice(0, currentSceneIdx)
          .reduce((s, d) => s + (d || 0), 0);
        setCurrentTime(prev + video.currentTime);
      } else {
        setCurrentTime(video.currentTime);
      }
    };

    const onEnded = () => {
      if (usePlaylist && currentSceneIdx < sceneUrls.length - 1) {
        // Move to next scene
        setCurrentSceneIdx((i) => i + 1);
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
  }, [usePlaylist, currentSceneIdx, sceneUrls.length]);

  // Auto-play when transitioning to next scene
  useEffect(() => {
    if (usePlaylist && currentSceneIdx > 0 && playing && videoRef.current) {
      videoRef.current.play().catch(() => undefined);
    }
  }, [currentSceneIdx]);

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
    if (!video) return;

    if (playing) {
      video.pause();
      setPlaying(false);
    } else {
      if (video.ended) {
        if (usePlaylist) {
          setCurrentSceneIdx(0);
          setCurrentTime(0);
          // Will auto-play after scene change effect
          setPlaying(true);
          return;
        }
        video.currentTime = 0;
        setCurrentTime(0);
      }
      video.muted = muted;
      await video.play().catch(() => undefined);
      setPlaying(true);
    }
  }, [playing, muted, usePlaylist]);

  const handleProgressClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!duration || !videoRef.current) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    const targetTime = ratio * duration;

    if (usePlaylist) {
      // Find which scene this falls in
      let cumulative = 0;
      for (let i = 0; i < sceneUrls.length; i++) {
        const sceneDur = sceneDurations.current[i] || 0;
        if (targetTime <= cumulative + sceneDur || i === sceneUrls.length - 1) {
          if (i !== currentSceneIdx) {
            setCurrentSceneIdx(i);
          }
          const seekInScene = Math.max(0, targetTime - cumulative);
          // Seek after scene loads
          setTimeout(() => {
            if (videoRef.current) videoRef.current.currentTime = seekInScene;
          }, 100);
          setCurrentTime(targetTime);
          break;
        }
        cumulative += sceneDur;
      }
    } else {
      videoRef.current.currentTime = targetTime;
      setCurrentTime(targetTime);
    }
  };

  const toggleFullscreen = async () => {
    if (!stageRef.current) return;
    if (!document.fullscreenElement) {
      await stageRef.current.requestFullscreen().catch(() => undefined);
    } else {
      await document.exitFullscreen().catch(() => undefined);
    }
  };

  const handleDownload = async () => {
    if (downloading) return;
    const safeName = projectName.trim().replace(/[\\/:*?"<>|]/g, '-').replace(/\s+/g, ' ').slice(0, 80) || 'video-ad';

    // Single video: speed up then download
    if (!usePlaylist && singleUrl) {
      setDownloading(true);
      toast.info('Speeding up video for download…');
      try {
        const spedUrl = await speedUpVideo(singleUrl, 1.1);
        const link = document.createElement('a');
        link.href = spedUrl;
        link.download = `${safeName}.mp4`;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        toast.success('Download started');
        setTimeout(() => URL.revokeObjectURL(spedUrl), 60000);
      } catch (err) {
        console.error('Speed-up failed, downloading original:', err);
        const link = document.createElement('a');
        link.href = singleUrl;
        link.download = `${safeName}.mp4`;
        link.target = '_blank';
        link.rel = 'noopener noreferrer';
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        toast.success('Download started (original speed)');
      } finally {
        setDownloading(false);
      }
      return;
    }

    // Multi-scene: merge then speed up
    setDownloading(true);
    toast.info('Merging & speeding up scenes for download…');
    try {
      const mergedUrl = await mergeSceneVideos(sceneUrls.map((url) => ({ url })));
      const spedUrl = await speedUpVideo(mergedUrl, 1.1);
      URL.revokeObjectURL(mergedUrl);
      const link = document.createElement('a');
      link.href = spedUrl;
      link.download = `${safeName}.mp4`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      toast.success('Download started');
      setTimeout(() => URL.revokeObjectURL(spedUrl), 60000);
    } catch (err) {
      console.error('Merge/speed-up for download failed:', err);
      toast.error('Failed to process video. Downloading first scene instead.');
      const link = document.createElement('a');
      link.href = sceneUrls[0];
      link.download = `${projectName || 'video'}-scene-1.mp4`;
      link.target = '_blank';
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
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

  if (!currentUrl) {
    return (
      <div className={`flex items-center justify-center ${maxWidthClass} mx-auto`}>
        <div className="flex flex-col items-center gap-3 py-10 text-muted-foreground">
          <Loader2 className="w-8 h-8 animate-spin" />
          <p className="text-sm">Generating video…</p>
        </div>
      </div>
    );
  }

  return (
    <div ref={containerRef} className={`flex flex-col items-center gap-4 w-full ${maxWidthClass} mx-auto`}>
      <div
        ref={stageRef}
        className={`relative w-full ${aspectClass} overflow-hidden bg-black cursor-pointer ${
          fullscreen
            ? 'fixed inset-0 z-50 flex items-center justify-center rounded-none border-0 w-screen h-screen max-w-none aspect-auto shadow-none'
            : 'rounded-2xl shadow-2xl border border-border'
        }`}
        onClick={() => void togglePlay()}
        onContextMenu={(e) => e.preventDefault()}
      >
        <video
          ref={videoRef}
          className={`absolute inset-0 w-full h-full ${fullscreen ? 'object-contain' : 'object-contain'}`}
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
              className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-primary text-primary-foreground text-xs font-medium hover:bg-primary/90 transition-colors disabled:opacity-60"
            >
              {downloading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Download className="w-3.5 h-3.5" />}
              {downloading ? 'Merging…' : 'Download'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
