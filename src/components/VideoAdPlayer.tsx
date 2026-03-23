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

/**
 * Gapless video player: uses two stacked <video> elements for seamless crossfade
 * transitions. Pre-buffers the next clip and switches via opacity to eliminate
 * black frames. Download captures exactly what is played.
 */
export function VideoAdPlayer({ scenes, projectName, videoSize = '9:16' }: VideoAdPlayerProps) {
  const [playing, setPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [fullscreen, setFullscreen] = useState(false);
  const [muted, setMuted] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [activeClipIdx, setActiveClipIdx] = useState(0);
  const [ready, setReady] = useState(false);

  const containerRef = useRef<HTMLDivElement>(null);
  const videoARef = useRef<HTMLVideoElement>(null);
  const videoBRef = useRef<HTMLVideoElement>(null);
  const activeSlot = useRef<'A' | 'B'>('A');
  const rafRef = useRef<number | null>(null);

  const blobUrls = useRef<string[]>([]);
  const sceneDurations = useRef<number[]>([]);
  const sceneOffsets = useRef<number[]>([]);
  const switchingRef = useRef(false);

  const getActiveVideo = () => activeSlot.current === 'A' ? videoARef.current : videoBRef.current;
  const getStandbyVideo = () => activeSlot.current === 'A' ? videoBRef.current : videoARef.current;

  // Preload all scenes
  useEffect(() => {
    let cancelled = false;
    const urls: string[] = [];

    const preload = async () => {
      const durations: number[] = [];
      const offsets: number[] = [];
      let totalOffset = 0;

      for (const scene of scenes) {
        const src = scene.videoUrl || scene.url;
        if (!src) { durations.push(2); offsets.push(totalOffset); totalOffset += 2; urls.push(''); continue; }

        try {
          const resp = await fetch(src);
          const blob = await resp.blob();
          const objectUrl = URL.createObjectURL(blob);
          urls.push(objectUrl);

          const probeDur = await new Promise<number>((resolve) => {
            const probe = document.createElement('video');
            probe.preload = 'metadata';
            probe.src = objectUrl;
            probe.onloadedmetadata = () => {
              const d = Number.isFinite(probe.duration) ? probe.duration : scene.durationMs / 1000;
              probe.src = '';
              resolve(d);
            };
            probe.onerror = () => resolve(scene.durationMs / 1000);
          });

          const effectiveDur = probeDur / PLAYBACK_RATE;
          durations.push(effectiveDur);
          offsets.push(totalOffset);
          totalOffset += effectiveDur;
        } catch {
          urls.push('');
          const fallback = scene.durationMs / 1000 / PLAYBACK_RATE;
          durations.push(fallback);
          offsets.push(totalOffset);
          totalOffset += fallback;
        }
      }

      if (cancelled) { urls.forEach(u => u && URL.revokeObjectURL(u)); return; }

      blobUrls.current = urls;
      sceneDurations.current = durations;
      sceneOffsets.current = offsets;
      setDuration(totalOffset);
      setReady(true);

      // Load first clip into slot A
      const vidA = videoARef.current;
      if (vidA && urls[0]) {
        vidA.src = urls[0];
        vidA.playbackRate = PLAYBACK_RATE;
        vidA.load();
      }

      // Pre-buffer second clip into slot B
      const vidB = videoBRef.current;
      if (vidB && urls[1]) {
        vidB.src = urls[1];
        vidB.playbackRate = PLAYBACK_RATE;
        vidB.load();
      }
    };

    preload();
    return () => {
      cancelled = true;
      blobUrls.current.forEach(u => u && URL.revokeObjectURL(u));
      blobUrls.current = [];
    };
  }, [scenes]);

  // Fullscreen listener
  useEffect(() => {
    const onChange = () => setFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onChange);
    return () => document.removeEventListener('fullscreenchange', onChange);
  }, []);

  // Pre-buffer next clip when activeClipIdx changes
  useEffect(() => {
    const nextIdx = activeClipIdx + 1;
    if (nextIdx >= scenes.length) return;
    const standby = getStandbyVideo();
    if (!standby || !blobUrls.current[nextIdx]) return;

    standby.src = blobUrls.current[nextIdx];
    standby.playbackRate = PLAYBACK_RATE;
    standby.muted = muted;
    standby.load();
  }, [activeClipIdx, scenes.length, muted]);

  // Progress ticker + near-end detection for gapless switch
  const tick = useCallback(() => {
    if (!playing) return;
    const video = getActiveVideo();
    if (!video) return;

    const offset = sceneOffsets.current[activeClipIdx] || 0;
    const mediaTime = Number.isFinite(video.currentTime) ? video.currentTime : 0;
    const wallTime = mediaTime / PLAYBACK_RATE;
    const globalTime = offset + wallTime;
    setCurrentTime(Math.min(globalTime, duration));

    // Detect near-end: switch 100ms before clip ends for gapless transition
    const clipDurMedia = Number.isFinite(video.duration) ? video.duration : Infinity;
    const remaining = clipDurMedia - video.currentTime;
    if (remaining < 0.15 && remaining > 0 && !switchingRef.current) {
      switchToNextClip();
    }

    rafRef.current = requestAnimationFrame(tick);
  }, [activeClipIdx, duration, playing]);

  useEffect(() => {
    if (!playing) return;
    rafRef.current = requestAnimationFrame(tick);
    return () => { if (rafRef.current) cancelAnimationFrame(rafRef.current); };
  }, [playing, tick]);

  const switchToNextClip = useCallback(async () => {
    const nextIdx = activeClipIdx + 1;
    if (nextIdx >= scenes.length || switchingRef.current) {
      if (nextIdx >= scenes.length) {
        setCurrentTime(duration);
        setPlaying(false);
        const active = getActiveVideo();
        if (active) active.pause();
      }
      return;
    }

    switchingRef.current = true;
    const standby = getStandbyVideo();
    const active = getActiveVideo();

    if (standby && blobUrls.current[nextIdx]) {
      // Ensure standby is ready
      if (standby.readyState < 3) {
        standby.src = blobUrls.current[nextIdx];
        standby.playbackRate = PLAYBACK_RATE;
        standby.muted = muted;
        standby.load();
        await new Promise<void>(r => { standby.oncanplay = () => r(); setTimeout(r, 500); });
      }

      standby.currentTime = 0;
      standby.playbackRate = PLAYBACK_RATE;
      standby.muted = muted;

      // Start standby, crossfade via z-index/opacity
      if (playing) await standby.play().catch(() => undefined);

      // Swap slots
      activeSlot.current = activeSlot.current === 'A' ? 'B' : 'A';
      setActiveClipIdx(nextIdx);

      // Stop old active after a tiny overlap
      setTimeout(() => {
        if (active) active.pause();
        switchingRef.current = false;
      }, 50);
    } else {
      switchingRef.current = false;
    }
  }, [activeClipIdx, scenes.length, duration, muted, playing]);

  // Fallback: onEnded handler in case near-end detection misses
  const handleEnded = useCallback(() => {
    if (!switchingRef.current) switchToNextClip();
  }, [switchToNextClip]);

  const togglePlay = async () => {
    if (!ready || !scenes.length) return;
    const video = getActiveVideo();
    if (!video) return;

    // Reset if at end
    if (currentTime >= duration - 0.1) {
      setActiveClipIdx(0);
      setCurrentTime(0);
      activeSlot.current = 'A';
      const vidA = videoARef.current;
      if (vidA && blobUrls.current[0]) {
        vidA.src = blobUrls.current[0];
        vidA.playbackRate = PLAYBACK_RATE;
        vidA.load();
      }
      switchingRef.current = false;
    }

    if (playing) {
      video.pause();
      setPlaying(false);
      return;
    }

    video.muted = muted;
    video.playbackRate = PLAYBACK_RATE;
    setPlaying(true);
    await video.play().catch(() => undefined);
  };

  useEffect(() => {
    if (videoARef.current) videoARef.current.muted = muted;
    if (videoBRef.current) videoBRef.current.muted = muted;
  }, [muted]);

  const handleProgressClick = async (e: React.MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    const targetSec = ratio * duration;

    let clipIdx = 0;
    for (let i = 0; i < sceneOffsets.current.length; i++) {
      const clipEnd = (sceneOffsets.current[i] || 0) + (sceneDurations.current[i] || 0);
      if (targetSec < clipEnd) { clipIdx = i; break; }
      if (i === sceneOffsets.current.length - 1) clipIdx = i;
    }

    const offset = sceneOffsets.current[clipIdx] || 0;
    const wallIntoClip = targetSec - offset;
    const mediaTime = wallIntoClip * PLAYBACK_RATE;

    setCurrentTime(targetSec);
    setActiveClipIdx(clipIdx);
    activeSlot.current = 'A';
    switchingRef.current = false;

    const video = videoARef.current;
    if (!video) return;

    if (blobUrls.current[clipIdx]) {
      video.src = blobUrls.current[clipIdx];
      video.playbackRate = PLAYBACK_RATE;
      video.load();
      await new Promise<void>(resolve => { video.onloadeddata = () => resolve(); setTimeout(resolve, 1000); });
    }

    try { video.currentTime = mediaTime; } catch { /* no-op */ }
    video.muted = muted;

    if (playing) {
      await video.play().catch(() => undefined);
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

  /* ── Download: sequential canvas capture with stable audio ─────── */
  const handleDownload = async () => {
    if (!scenes.length || !ready || exporting) return;
    setExporting(true);

    const sanitize = (v: string) => v.trim().replace(/[\\/:*?"<>|]/g, '-').replace(/\s+/g, ' ').slice(0, 80) || 'video-ad';

    let exportVideo: HTMLVideoElement | null = null;
    let canvas: HTMLCanvasElement | null = null;
    let canvasStream: MediaStream | null = null;
    let combinedStream: MediaStream | null = null;
    let audioContext: AudioContext | null = null;
    let audioDestination: MediaStreamAudioDestinationNode | null = null;
    let activeAudioSource: MediaStreamAudioSourceNode | null = null;
    let activeCapturedStream: MediaStream | null = null;

    try {
      exportVideo = document.createElement('video');
      exportVideo.playsInline = true;
      exportVideo.crossOrigin = 'anonymous';
      exportVideo.preload = 'auto';
      exportVideo.muted = true;

      canvas = document.createElement('canvas');
      const aspectMap: Record<string, [number, number]> = {
        '9:16': [1080, 1920], '3:4': [1080, 1440], '16:9': [1920, 1080],
        '1:1': [1080, 1080], '4:5': [1080, 1350],
      };
      const [w, h] = aspectMap[videoSize] || [1080, 1920];
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('Canvas context unavailable');

      const drawCover = (source: CanvasImageSource, sw: number, sh: number) => {
        ctx.fillStyle = '#000';
        ctx.fillRect(0, 0, w, h);
        const scale = Math.max(w / sw, h / sh) * 1.01;
        const dw = sw * scale;
        const dh = sh * scale;
        ctx.drawImage(source, (w - dw) / 2, (h - dh) / 2, dw, dh);
      };

      drawCover(canvas, w, h);
      canvasStream = canvas.captureStream(30);

      const AudioContextCtor = (window as any).AudioContext || (window as any).webkitAudioContext;
      if (AudioContextCtor) {
        audioContext = new AudioContextCtor();
        await audioContext.resume().catch(() => undefined);
        audioDestination = audioContext.createMediaStreamDestination();
      }

      combinedStream = new MediaStream([
        ...canvasStream.getVideoTracks(),
        ...(audioDestination ? audioDestination.stream.getAudioTracks() : []),
      ]);

      const getMimeType = () => {
        const candidates = ['video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm'];
        return candidates.find((type) => MediaRecorder.isTypeSupported(type)) || '';
      };
      const mimeType = getMimeType();
      const chunks: Blob[] = [];

      const disconnectActiveAudio = () => {
        if (activeAudioSource) {
          activeAudioSource.disconnect();
          activeAudioSource = null;
        }
        if (activeCapturedStream) {
          activeCapturedStream.getTracks().forEach((track) => track.stop());
          activeCapturedStream = null;
        }
      };

      const waitFrame = () => new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));

      const renderSceneForExport = async (sceneIdx: number): Promise<void> => {
        const url = blobUrls.current[sceneIdx];
        if (!url || !exportVideo) return;

        disconnectActiveAudio();

        exportVideo.src = url;
        exportVideo.playbackRate = PLAYBACK_RATE;
        exportVideo.currentTime = 0;
        exportVideo.load();

        await new Promise<void>((resolve, reject) => {
          if (!exportVideo) return reject(new Error('Video element unavailable'));
          exportVideo.onloadeddata = () => resolve();
          exportVideo.onerror = () => reject(new Error('Scene load failed'));
          setTimeout(resolve, 3000);
        });

        await exportVideo.play().catch(() => undefined);

        if (audioContext && audioDestination && (exportVideo as any).captureStream) {
          try {
            activeCapturedStream = (exportVideo as any).captureStream();
            const audioTracks = activeCapturedStream.getAudioTracks();
            if (audioTracks.length > 0) {
              const sceneAudioStream = new MediaStream(audioTracks);
              activeAudioSource = audioContext.createMediaStreamSource(sceneAudioStream);
              activeAudioSource.connect(audioDestination);
            }
          } catch (audioError) {
            console.warn('Audio capture failed for export scene', sceneIdx, audioError);
          }
        }

        const videoDuration = Number.isFinite(exportVideo.duration)
          ? exportVideo.duration
          : sceneDurations.current[sceneIdx] * PLAYBACK_RATE;
        const effectiveDuration = videoDuration / PLAYBACK_RATE;
        const startTime = performance.now();

        while (performance.now() - startTime < effectiveDuration * 1000) {
          if (exportVideo.videoWidth && exportVideo.videoHeight) {
            drawCover(exportVideo, exportVideo.videoWidth, exportVideo.videoHeight);
          }
          await waitFrame();
        }

        exportVideo.pause();
        disconnectActiveAudio();
      };

      const recorder = mimeType
        ? new MediaRecorder(combinedStream, { mimeType, videoBitsPerSecond: 8_000_000 })
        : new MediaRecorder(combinedStream, { videoBitsPerSecond: 8_000_000 });

      const blobPromise = new Promise<Blob>((resolve, reject) => {
        recorder.ondataavailable = (e) => {
          if (e.data.size > 0) chunks.push(e.data);
        };
        recorder.onerror = (event) => {
          const recorderError = (event as Event & { error?: DOMException }).error;
          reject(recorderError || new Error('Recording failed'));
        };
        recorder.onstop = () => {
          if (!chunks.length) return reject(new Error('No data recorded'));
          resolve(new Blob(chunks, { type: mimeType || 'video/webm' }));
        };
      });

      recorder.start(250);

      for (let i = 0; i < scenes.length; i++) {
        await renderSceneForExport(i);
      }

      await new Promise((resolve) => setTimeout(resolve, 400));
      if (recorder.state !== 'inactive') recorder.stop();

      const blob = await blobPromise;
      const downloadUrl = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = downloadUrl;
      link.download = `${sanitize(projectName)}.webm`;
      link.click();
      setTimeout(() => URL.revokeObjectURL(downloadUrl), 2000);

      toast.success('Video downloaded successfully');
    } catch (error) {
      console.error('Export failed:', error);
      toast.error('Download failed. Please try again.');
    } finally {
      if (activeAudioSource) activeAudioSource.disconnect();
      if (activeCapturedStream) activeCapturedStream.getTracks().forEach((track) => track.stop());
      if (combinedStream) combinedStream.getTracks().forEach((track) => track.stop());
      if (canvasStream) canvasStream.getTracks().forEach((track) => track.stop());
      if (audioDestination) audioDestination.stream.getTracks().forEach((track) => track.stop());
      if (audioContext) await audioContext.close().catch(() => undefined);
      if (exportVideo) {
        exportVideo.pause();
        exportVideo.removeAttribute('src');
        exportVideo.load();
      }
      setExporting(false);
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

  // Determine which slot is visually on top
  const aOnTop = activeSlot.current === 'A';

  return (
    <div ref={containerRef} className={`flex flex-col items-center gap-4 w-full ${maxWidthClass} mx-auto`}>
      <div
        className={`relative w-full ${aspectClass} rounded-2xl overflow-hidden bg-black shadow-2xl border border-border cursor-pointer`}
        onClick={() => void togglePlay()}
        onContextMenu={(e) => e.preventDefault()}
      >
        {/* Two stacked video elements for gapless crossfade */}
        <video
          ref={videoARef}
          className="absolute inset-0 w-full h-full object-cover transition-opacity duration-100"
          style={{ zIndex: aOnTop ? 2 : 1, opacity: aOnTop ? 1 : 0 }}
          playsInline
          preload="auto"
          onEnded={() => void handleEnded()}
          controlsList="nodownload noremoteplayback"
          disablePictureInPicture
        />
        <video
          ref={videoBRef}
          className="absolute inset-0 w-full h-full object-cover transition-opacity duration-100"
          style={{ zIndex: aOnTop ? 1 : 2, opacity: aOnTop ? 0 : 1 }}
          playsInline
          preload="auto"
          onEnded={() => void handleEnded()}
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
              {exporting ? 'Exporting...' : 'Download'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
