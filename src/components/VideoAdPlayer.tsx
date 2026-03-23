import { useState, useEffect, useRef, useCallback } from 'react';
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

const PLAYBACK_RATE = 1.2;
const EXPORT_FPS = 30;

interface ClipTiming {
  startMs: number;
  endMs: number;
  durationMs: number;
}

type PreparedAsset =
  | { kind: 'video'; vid: HTMLVideoElement; audioBuffer: AudioBuffer | null; durationSeconds: number }
  | { kind: 'image'; img: HTMLImageElement; durationSeconds: number };

export function VideoAdPlayer({ scenes, projectName, videoSize = '9:16' }: VideoAdPlayerProps) {
  const [playing, setPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [fullscreen, setFullscreen] = useState(false);
  const [muted, setMuted] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [activeClipIdx, setActiveClipIdx] = useState(0);

  const containerRef = useRef<HTMLDivElement>(null);
  const videoRefs = useRef<(HTMLVideoElement | null)[]>([]);
  const rafRef = useRef<number | null>(null);
  const clipTimings = useRef<ClipTiming[]>([]);

  useEffect(() => {
    let acc = 0;
    clipTimings.current = scenes.map((scene) => {
      const effectiveDurationMs = scene.durationMs / PLAYBACK_RATE;
      const startMs = acc;
      acc += effectiveDurationMs;
      return {
        startMs,
        endMs: acc,
        durationMs: effectiveDurationMs,
      };
    });
    setDuration(acc / 1000);
  }, [scenes]);

  const totalDurationMs = clipTimings.current[clipTimings.current.length - 1]?.endMs ?? 0;

  useEffect(() => {
    videoRefs.current.forEach((video) => {
      if (!video) return;
      video.muted = muted;
      video.playbackRate = PLAYBACK_RATE;
      video.preload = 'auto';
    });
  }, [muted]);

  useEffect(() => {
    const onFullscreenChange = () => setFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onFullscreenChange);
    return () => document.removeEventListener('fullscreenchange', onFullscreenChange);
  }, []);

  const pauseAllClips = useCallback((exceptIdx?: number) => {
    videoRefs.current.forEach((video, idx) => {
      if (!video || idx === exceptIdx) return;
      video.pause();
    });
  }, []);

  const startClip = useCallback(async (clipIdx: number, mediaTimeSec = 0) => {
    const video = videoRefs.current[clipIdx];
    if (!video) return;

    pauseAllClips(clipIdx);

    try {
      video.currentTime = Math.max(0, mediaTimeSec);
    } catch {
      // no-op
    }

    video.muted = muted;
    video.playbackRate = PLAYBACK_RATE;
    await video.play().catch(() => undefined);
  }, [muted, pauseAllClips]);

  const getClipAtTime = useCallback((timeMs: number) => {
    for (let i = 0; i < clipTimings.current.length; i += 1) {
      if (timeMs < clipTimings.current[i].endMs) return i;
    }
    return Math.max(clipTimings.current.length - 1, 0);
  }, []);

  const tick = useCallback(() => {
    if (!playing) return;

    const timing = clipTimings.current[activeClipIdx];
    const activeVideo = videoRefs.current[activeClipIdx];

    if (!timing || !activeVideo) {
      setPlaying(false);
      return;
    }

    const mediaElapsedMs = Number.isFinite(activeVideo.currentTime) ? activeVideo.currentTime * 1000 : 0;
    const wallClockElapsedMs = mediaElapsedMs / PLAYBACK_RATE;
    const globalMs = Math.min(timing.startMs + wallClockElapsedMs, totalDurationMs);

    setCurrentTime(globalMs / 1000);

    if (globalMs >= totalDurationMs - 25) {
      setCurrentTime(duration);
      setPlaying(false);
      pauseAllClips();
      return;
    }

    rafRef.current = requestAnimationFrame(tick);
  }, [activeClipIdx, duration, pauseAllClips, playing, totalDurationMs]);

  useEffect(() => {
    if (!playing) return undefined;
    rafRef.current = requestAnimationFrame(tick);
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
  }, [playing, tick]);

  const togglePlay = async () => {
    if (!scenes.length) return;

    if (currentTime >= duration - 0.05) {
      setCurrentTime(0);
      setActiveClipIdx(0);
      videoRefs.current.forEach((video) => {
        if (!video) return;
        try {
          video.currentTime = 0;
        } catch {
          // no-op
        }
      });
    }

    if (playing) {
      pauseAllClips();
      setPlaying(false);
      return;
    }

    setPlaying(true);
    await startClip(activeClipIdx, videoRefs.current[activeClipIdx]?.currentTime || 0);
  };

  const handleProgressClick = async (e: React.MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    const targetMs = ratio * totalDurationMs;
    const targetSec = targetMs / 1000;
    const clipIdx = getClipAtTime(targetMs);
    const timing = clipTimings.current[clipIdx];
    const video = videoRefs.current[clipIdx];

    setCurrentTime(targetSec);
    setActiveClipIdx(clipIdx);

    pauseAllClips();

    if (video && timing) {
      const wallClockIntoClipSec = Math.max(0, (targetMs - timing.startMs) / 1000);
      const mediaTimeSec = wallClockIntoClipSec * PLAYBACK_RATE;
      try {
        video.currentTime = mediaTimeSec;
      } catch {
        // no-op
      }

      if (playing) {
        await startClip(clipIdx, mediaTimeSec);
      }
    }
  };

  const handleClipEnded = async (clipIdx: number) => {
    if (clipIdx !== activeClipIdx) return;

    const nextIdx = clipIdx + 1;
    if (nextIdx >= scenes.length) {
      setCurrentTime(duration);
      setPlaying(false);
      pauseAllClips();
      return;
    }

    setActiveClipIdx(nextIdx);
    if (playing) {
      await startClip(nextIdx, 0);
    }
  };

  const toggleFullscreen = async () => {
    if (!containerRef.current) return;

    if (!document.fullscreenElement) {
      await containerRef.current.requestFullscreen().catch(() => undefined);
      return;
    }

    await document.exitFullscreen().catch(() => undefined);
  };

  const handleDownload = async () => {
    if (!scenes.length) return;
    setExporting(true);

    const canvas = document.createElement('canvas');
    const aspectMap: Record<string, [number, number]> = {
      '9:16': [1080, 1920],
      '3:4': [1080, 1440],
      '16:9': [1920, 1080],
      '1:1': [1080, 1080],
      '4:5': [1080, 1350],
    };
    const [w, h] = aspectMap[videoSize] || [1080, 1920];
    canvas.width = w;
    canvas.height = h;

    const ctx = canvas.getContext('2d');
    if (!ctx) {
      setExporting(false);
      toast.error('Canvas not available.');
      return;
    }

    const objectUrls: string[] = [];
    const preparedVideos: HTMLVideoElement[] = [];
    const sanitizeFilename = (value: string) =>
      value.trim().replace(/[\\/:*?"<>|]/g, '-').replace(/\s+/g, ' ').slice(0, 80) || 'video-ad';

    const waitForAnimationFrame = () => new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));

    const drawCover = (source: CanvasImageSource, sw: number, sh: number) => {
      ctx.fillStyle = '#000';
      ctx.fillRect(0, 0, w, h);
      const scale = Math.max(w / sw, h / sh) * 1.01;
      const dw = sw * scale;
      const dh = sh * scale;
      ctx.drawImage(source, (w - dw) / 2, (h - dh) / 2, dw, dh);
    };

    const decodeContext = new AudioContext();

    const loadVideoAsset = async (url: string, fallbackDurationSeconds: number): Promise<PreparedAsset> => {
      const resp = await fetch(url);
      if (!resp.ok) throw new Error(`Failed to fetch video: ${resp.status}`);

      const blob = await resp.blob();
      const objectUrl = URL.createObjectURL(blob);
      objectUrls.push(objectUrl);

      const audioBuffer = await blob.arrayBuffer()
        .then((buffer) => decodeContext.decodeAudioData(buffer.slice(0)).catch(() => null))
        .catch(() => null);

      const vid = document.createElement('video');
      vid.crossOrigin = 'anonymous';
      vid.preload = 'auto';
      vid.playsInline = true;
      vid.muted = true;
      vid.src = objectUrl;

      await new Promise<void>((resolve, reject) => {
        vid.onloadeddata = () => resolve();
        vid.onerror = () => reject(new Error('Video load failed'));
      });

      preparedVideos.push(vid);

      return {
        kind: 'video',
        vid,
        audioBuffer,
        durationSeconds: vid.duration || fallbackDurationSeconds,
      };
    };

    const loadImageAsset = async (url: string, durationSeconds: number): Promise<PreparedAsset> => {
      const resp = await fetch(url);
      if (!resp.ok) throw new Error(`Failed to fetch image: ${resp.status}`);
      const blob = await resp.blob();
      const objectUrl = URL.createObjectURL(blob);
      objectUrls.push(objectUrl);

      const img = await new Promise<HTMLImageElement>((resolve, reject) => {
        const image = new Image();
        image.crossOrigin = 'anonymous';
        image.onload = () => resolve(image);
        image.onerror = () => reject(new Error('Image load failed'));
        image.src = objectUrl;
      });

      return {
        kind: 'image',
        img,
        durationSeconds,
      };
    };

    const getMimeType = () => {
      if (typeof MediaRecorder === 'undefined') return '';
      const candidates = [
        'video/mp4;codecs=avc1,mp4a.40.2',
        'video/mp4',
        'video/webm;codecs=vp9,opus',
        'video/webm;codecs=vp8,opus',
        'video/webm',
      ];
      return candidates.find((type) => MediaRecorder.isTypeSupported(type)) || '';
    };

    try {
      const assets = await Promise.all(scenes.map((scene) => {
        const sceneDurationSeconds = Math.max(scene.durationMs / 1000, 0.1);
        if (scene.videoUrl) {
          return loadVideoAsset(scene.videoUrl, sceneDurationSeconds);
        }
        return loadImageAsset(scene.url, sceneDurationSeconds);
      }));

      const stream = canvas.captureStream(EXPORT_FPS);
      const audioContext = new AudioContext();
      const destination = audioContext.createMediaStreamDestination();
      destination.stream.getAudioTracks().forEach((track) => stream.addTrack(track));

      const mimeType = getMimeType();
      const isMp4 = mimeType.startsWith('video/mp4');
      const recorder = mimeType
        ? new MediaRecorder(stream, { mimeType, videoBitsPerSecond: 8_000_000 })
        : new MediaRecorder(stream, { videoBitsPerSecond: 8_000_000 });

      const chunks: Blob[] = [];
      const blobPromise = new Promise<Blob>((resolve, reject) => {
        recorder.ondataavailable = (event) => {
          if (event.data.size > 0) chunks.push(event.data);
        };
        recorder.onerror = () => reject(new Error('Recording failed'));
        recorder.onstop = () => {
          if (!chunks.length) return reject(new Error('No data'));
          resolve(new Blob(chunks, { type: mimeType || 'video/webm' }));
        };
      });

      const drawImageFrame = (img: HTMLImageElement, ratio: number) => {
        const scale = 1.04 + ratio * 0.06;
        const baseScale = Math.max(w / img.naturalWidth, h / img.naturalHeight);
        const dw = img.naturalWidth * baseScale * scale;
        const dh = img.naturalHeight * baseScale * scale;
        drawCover(img, dw / scale, dh / scale);
      };

      const renderScene = async (asset: PreparedAsset) => {
        const effectiveDurationSeconds = asset.durationSeconds / PLAYBACK_RATE;
        const sceneStart = performance.now();

        let sourceNode: AudioBufferSourceNode | null = null;
        if (asset.kind === 'video' && asset.audioBuffer) {
          sourceNode = audioContext.createBufferSource();
          sourceNode.buffer = asset.audioBuffer;
          sourceNode.playbackRate.value = PLAYBACK_RATE;
          sourceNode.connect(destination);
          sourceNode.start();
        }

        if (asset.kind === 'video') {
          asset.vid.currentTime = 0;
          asset.vid.playbackRate = PLAYBACK_RATE;
          asset.vid.muted = true;
          await asset.vid.play().catch(() => undefined);
        }

        while (performance.now() - sceneStart < effectiveDurationSeconds * 1000) {
          const elapsedMs = performance.now() - sceneStart;
          const ratio = Math.min(elapsedMs / (effectiveDurationSeconds * 1000), 1);

          if (asset.kind === 'video') {
            drawCover(asset.vid, asset.vid.videoWidth || w, asset.vid.videoHeight || h);
          } else {
            drawImageFrame(asset.img, ratio);
          }

          await waitForAnimationFrame();
        }

        if (asset.kind === 'video') {
          asset.vid.pause();
          try {
            asset.vid.currentTime = 0;
          } catch {
            // no-op
          }
        }

        sourceNode?.stop();
      };

      await audioContext.resume();
      recorder.start(250);

      for (const asset of assets) {
        await renderScene(asset);
      }

      await new Promise((resolve) => setTimeout(resolve, 250));
      if (recorder.state !== 'inactive') recorder.stop();

      const blob = await blobPromise;
      const downloadUrl = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = downloadUrl;
      link.download = `${sanitizeFilename(projectName)}.${isMp4 ? 'mp4' : 'webm'}`;
      link.click();
      setTimeout(() => URL.revokeObjectURL(downloadUrl), 1000);

      toast.success(`Full video exported as .${isMp4 ? 'mp4' : 'webm'}`);

      await audioContext.close().catch(() => undefined);
      stream.getTracks().forEach((track) => track.stop());
    } catch (error) {
      console.error('Export failed:', error);
      toast.error('Full video export failed. Please try again.');
    } finally {
      await decodeContext.close().catch(() => undefined);
      preparedVideos.forEach((video) => {
        video.pause();
        video.removeAttribute('src');
        video.load();
      });
      objectUrls.forEach((url) => URL.revokeObjectURL(url));
      setExporting(false);
    }
  };

  const aspectClass = videoSize === '16:9'
    ? 'aspect-video'
    : videoSize === '3:4'
      ? 'aspect-[3/4]'
      : videoSize === '1:1'
        ? 'aspect-square'
        : 'aspect-[9/16]';
  const maxWidthClass = videoSize === '16:9'
    ? 'max-w-4xl'
    : videoSize === '3:4'
      ? 'max-w-md'
      : videoSize === '1:1'
        ? 'max-w-lg'
        : 'max-w-sm';
  const progressPct = duration > 0 ? (currentTime / duration) * 100 : 0;
  const formatTime = (seconds: number) => `${Math.floor(seconds / 60)}:${String(Math.floor(seconds) % 60).padStart(2, '0')}`;

  return (
    <div ref={containerRef} className={`flex flex-col items-center gap-4 w-full ${maxWidthClass} mx-auto`}>
      <div
        className={`relative w-full ${aspectClass} rounded-2xl overflow-hidden bg-black shadow-2xl border border-border cursor-pointer`}
        onClick={togglePlay}
      >
        {scenes.map((scene, idx) => (
          scene.videoUrl ? (
            <video
              key={`clip-${idx}`}
              ref={(el) => {
                videoRefs.current[idx] = el;
                if (el) {
                  el.playbackRate = PLAYBACK_RATE;
                  el.muted = muted;
                  el.preload = 'auto';
                }
              }}
              src={scene.videoUrl}
              className="absolute inset-0 w-full h-full object-cover transition-opacity duration-75"
              style={{ opacity: idx === activeClipIdx ? 1 : 0, zIndex: idx === activeClipIdx ? 2 : 1 }}
              muted={muted}
              playsInline
              preload="auto"
              onEnded={() => void handleClipEnded(idx)}
            />
          ) : (
            <img
              key={`img-${idx}`}
              src={scene.url}
              alt=""
              className="absolute inset-0 w-full h-full object-cover transition-opacity duration-75"
              style={{ opacity: idx === activeClipIdx ? 1 : 0, zIndex: idx === activeClipIdx ? 2 : 1 }}
            />
          )
        ))}

        {!playing && (
          <div className="absolute inset-0 flex items-center justify-center bg-black/20 z-20">
            <div className="w-16 h-16 rounded-full bg-white/90 flex items-center justify-center shadow-lg">
              <Play className="w-7 h-7 text-foreground ml-1" fill="currentColor" />
            </div>
          </div>
        )}
      </div>

      <div className="w-full space-y-2">
        <div
          className="relative w-full h-1.5 bg-secondary rounded-full cursor-pointer"
          onClick={(e) => void handleProgressClick(e)}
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
              disabled={exporting}
              className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-primary text-primary-foreground text-xs font-medium hover:bg-primary/90 transition-colors disabled:opacity-50"
            >
              {exporting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Download className="w-3.5 h-3.5" />}
              {exporting ? 'Exporting...' : 'Download full video'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
