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
  const voiceoverRef = useRef<HTMLAudioElement | null>(null);
  const rafRef = useRef<number | null>(null);

  const voiceoverUrl = scenes[0]?.voiceoverUrl || null;

  // Build clip timing map
  const clipTimings = useRef<{ startMs: number; endMs: number; durationMs: number }[]>([]);
  useEffect(() => {
    let acc = 0;
    clipTimings.current = scenes.map((s) => {
      const start = acc;
      const dur = s.durationMs;
      acc += dur;
      return { startMs: start, endMs: acc, durationMs: dur };
    });
    setDuration(acc / 1000);
  }, [scenes]);

  const totalDurationMs = clipTimings.current.reduce((a, c) => Math.max(a, c.endMs), 0) || scenes.reduce((a, s) => a + s.durationMs, 0);

  // Sync muted state and playback rate to video elements
  useEffect(() => {
    videoRefs.current.forEach((v) => { if (v) { v.muted = muted; v.playbackRate = PLAYBACK_RATE; } });
  }, [muted]);

  // Pre-buffer next clip to eliminate black frames between scenes
  useEffect(() => {
    const nextIdx = activeClipIdx + 1;
    if (nextIdx < scenes.length) {
      const nextVideo = videoRefs.current[nextIdx];
      if (nextVideo) {
        nextVideo.currentTime = 0;
        nextVideo.preload = 'auto';
        // Force the browser to buffer by loading
        nextVideo.load();
      }
    }
  }, [activeClipIdx, scenes.length]);

  // Find which clip should be active at a given time in ms
  const getClipAtTime = useCallback((timeMs: number) => {
    for (let i = 0; i < clipTimings.current.length; i++) {
      if (timeMs < clipTimings.current[i].endMs) return i;
    }
    return clipTimings.current.length - 1;
  }, []);

  // Playback loop — drives clock from the active clip's real playback position
  const tick = useCallback(() => {
    if (!playing) return;

    const timing = clipTimings.current[activeClipIdx];
    const clipVideo = videoRefs.current[activeClipIdx];
    const clipSec = clipVideo && Number.isFinite(clipVideo.currentTime) ? clipVideo.currentTime : 0;
    const globalMs = timing ? timing.startMs + clipSec * 1000 : currentTime * 1000;
    const clampedMs = Math.min(globalMs, totalDurationMs);
    setCurrentTime(clampedMs / 1000);

    // Pre-start next clip slightly before current one ends (crossfade overlap) to avoid black frames
    const OVERLAP_MS = 150;
    if (timing && clampedMs >= timing.endMs - OVERLAP_MS && activeClipIdx < scenes.length - 1) {
      const nextIdx = activeClipIdx + 1;
      const nextVideo = videoRefs.current[nextIdx];
      if (nextVideo && nextVideo.paused) {
        nextVideo.currentTime = 0;
        nextVideo.muted = muted;
        nextVideo.playbackRate = PLAYBACK_RATE;
        nextVideo.play().catch(() => {});
      }
      // Switch active index once we've actually passed the boundary
      if (clampedMs >= timing.endMs - 20) {
        setActiveClipIdx(nextIdx);
        if (clipVideo) clipVideo.pause();
      }
    }

    // Ensure active clip is playing at correct rate
    if (clipVideo && clipVideo.paused && playing) {
      clipVideo.muted = muted;
      clipVideo.playbackRate = PLAYBACK_RATE;
      clipVideo.play().catch(() => {});
    }

    // Pause clips that are neither active nor the pre-buffered next
    videoRefs.current.forEach((v, i) => {
      if (v && i !== activeClipIdx && i !== activeClipIdx + 1 && !v.paused) v.pause();
    });

    if (clampedMs >= totalDurationMs - 50) {
      setPlaying(false);
      videoRefs.current.forEach((v) => v?.pause());
      return;
    }

    if (playing) {
      rafRef.current = requestAnimationFrame(tick);
    }
  }, [playing, currentTime, totalDurationMs, activeClipIdx, muted, scenes.length]);

  useEffect(() => {
    if (playing) {
      rafRef.current = requestAnimationFrame(tick);
    }
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
  }, [playing, tick]);

  const togglePlay = () => {
    if (currentTime * 1000 >= totalDurationMs - 50) {
      // Reset to start
      setCurrentTime(0);
      setActiveClipIdx(0);
      videoRefs.current.forEach((v) => { if (v) { try { v.currentTime = 0; } catch {} } });
    }

    if (!playing) {
      const clipVideo = videoRefs.current[activeClipIdx];
      if (clipVideo) { clipVideo.muted = muted; clipVideo.playbackRate = PLAYBACK_RATE; clipVideo.play().catch(() => {}); }
      setPlaying(true);
    } else {
      videoRefs.current.forEach((v) => v?.pause());
      setPlaying(false);
    }
  };

  const handleProgressClick = (e: React.MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    const newTimeMs = ratio * totalDurationMs;
    const newTimeSec = newTimeMs / 1000;
    setCurrentTime(newTimeSec);

    const clipIdx = getClipAtTime(newTimeMs);
    setActiveClipIdx(clipIdx);
    const timing = clipTimings.current[clipIdx];
    const clipVideo = videoRefs.current[clipIdx];
    if (clipVideo && timing) {
      const clipElapsed = (newTimeMs - timing.startMs) / 1000;
      try { clipVideo.currentTime = Math.max(0, clipElapsed); } catch {}
    }
  };

  const toggleFullscreen = () => {
    if (!containerRef.current) return;
    if (!document.fullscreenElement) {
      containerRef.current.requestFullscreen();
      setFullscreen(true);
    } else {
      document.exitFullscreen();
      setFullscreen(false);
    }
  };

  /* ── Export / Download ──────────────────────────────────────────── */

  const handleDownload = async () => {
    setExporting(true);

    const canvas = document.createElement('canvas');
    const aspectMap: Record<string, [number, number]> = {
      '9:16': [1080, 1920], '3:4': [1080, 1440], '16:9': [1920, 1080],
      '1:1': [1080, 1080], '4:5': [1080, 1350],
    };
    const [w, h] = aspectMap[videoSize] || [1080, 1920];
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) { setExporting(false); toast.error('Canvas not available.'); return; }

    const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
    const objectUrls: string[] = [];
    const preparedVideos: HTMLVideoElement[] = [];

    const sanitizeFilename = (v: string) =>
      v.trim().replace(/[\\/:*?"<>|]/g, '-').replace(/\s+/g, ' ').slice(0, 80) || 'video-ad';

    const downloadBlob = (blob: Blob, filename: string) => {
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a'); a.href = url; a.download = filename; a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    };

    const loadVideoEl = (url: string): Promise<HTMLVideoElement> =>
      new Promise(async (resolve, reject) => {
        const resp = await fetch(url);
        if (!resp.ok) return reject(new Error(`Failed: ${resp.status}`));
        const blob = await resp.blob();
        const objUrl = URL.createObjectURL(blob);
        objectUrls.push(objUrl);
        const vid = document.createElement('video');
        vid.crossOrigin = 'anonymous'; vid.preload = 'auto'; vid.playsInline = true; vid.muted = true; vid.src = objUrl;
        vid.onloadeddata = () => { preparedVideos.push(vid); resolve(vid); };
        vid.onerror = () => reject(new Error('Video load failed'));
      });

    const loadImageEl = (url: string): Promise<HTMLImageElement> =>
      new Promise(async (resolve, reject) => {
        const resp = await fetch(url);
        if (!resp.ok) return reject(new Error(`Failed: ${resp.status}`));
        const blob = await resp.blob();
        const objUrl = URL.createObjectURL(blob);
        objectUrls.push(objUrl);
        const img = new Image(); img.crossOrigin = 'anonymous';
        img.onload = () => resolve(img); img.onerror = () => reject(new Error('Image load failed'));
        img.src = objUrl;
      });

    const seekVid = (vid: HTMLVideoElement, time: number) =>
      new Promise<void>((resolve) => {
        const safe = Math.max(0, Math.min((vid.duration || 999) - 0.05, time));
        if (Math.abs(vid.currentTime - safe) < 0.02) return resolve();
        vid.addEventListener('seeked', () => resolve(), { once: true });
        vid.addEventListener('error', () => resolve(), { once: true });
        try { vid.currentTime = safe; } catch { resolve(); }
      });

    const drawCover = (src: CanvasImageSource, sw: number, sh: number) => {
      const scale = Math.max(w / sw, h / sh) * 1.01;
      const dw = sw * scale, dh = sh * scale;
      ctx.drawImage(src, (w - dw) / 2, (h - dh) / 2, dw, dh);
    };

    try {
      // Load all assets
      const assets = await Promise.all(scenes.map(async (s) => {
        if (s.videoUrl) {
          try { const vid = await loadVideoEl(s.videoUrl); return { kind: 'video' as const, vid }; }
          catch { /* fall through */ }
        }
        const img = await loadImageEl(s.url);
        return { kind: 'image' as const, img };
      }));

      const fps = 30;

      const renderFrames = async () => {
        for (let i = 0; i < scenes.length; i++) {
          const scene = scenes[i];
          const asset = assets[i];
          const frames = Math.max(1, Math.round((scene.durationMs / 1000) * fps));

          for (let f = 0; f < frames; f++) {
            ctx.fillStyle = '#000'; ctx.fillRect(0, 0, w, h);
            const ratio = f / Math.max(frames - 1, 1);

            if (asset.kind === 'video') {
              const dur = asset.vid.duration || scene.durationMs / 1000;
              await seekVid(asset.vid, ratio * dur);
              drawCover(asset.vid, asset.vid.videoWidth || w, asset.vid.videoHeight || h);
            } else {
              const scale = 1.06 + ratio * 0.1;
              const cs = Math.max(w / asset.img.naturalWidth, h / asset.img.naturalHeight) * scale;
              const dw = asset.img.naturalWidth * cs, dh = asset.img.naturalHeight * cs;
              ctx.drawImage(asset.img, (w - dw) / 2, (h - dh) / 2, dw, dh);
            }

            await wait(1000 / fps);
          }
        }
      };

      const getMimeType = () => {
        if (typeof MediaRecorder === 'undefined') return '';
        const candidates = [
          'video/mp4;codecs=avc1',
          'video/mp4',
          'video/webm;codecs=vp9,opus',
          'video/webm;codecs=vp8,opus',
          'video/webm',
        ];
        return candidates.find((t) => MediaRecorder.isTypeSupported(t)) || '';
      };

      const exportVideo = async (withAudio: boolean) => {
        const stream = canvas.captureStream(fps);
        const cleanup: (() => void)[] = [];

        try {
          if (withAudio && voiceoverUrl) {
            const audioResp = await fetch(voiceoverUrl);
            if (audioResp.ok) {
              const buf = await audioResp.arrayBuffer();
              const audioCtx = new AudioContext();
              const decoded = await audioCtx.decodeAudioData(buf.slice(0));
              const src = audioCtx.createBufferSource(); src.buffer = decoded;
              const gain = audioCtx.createGain(); gain.gain.value = 1;
              const dest = audioCtx.createMediaStreamDestination();
              src.connect(gain); gain.connect(dest); src.start(0);
              dest.stream.getAudioTracks().forEach((t) => stream.addTrack(t));
              cleanup.push(() => { try { src.stop(); } catch {} dest.stream.getTracks().forEach((t) => t.stop()); void audioCtx.close(); });
            }
          }

          const mimeType = getMimeType();
          const isMp4 = mimeType.startsWith('video/mp4');
          const recorder = mimeType
            ? new MediaRecorder(stream, { mimeType, videoBitsPerSecond: 6_000_000 })
            : new MediaRecorder(stream, { videoBitsPerSecond: 6_000_000 });

          const chunks: Blob[] = [];
          const blobPromise = new Promise<Blob>((resolve, reject) => {
            recorder.ondataavailable = (e) => { if (e.data.size > 0) chunks.push(e.data); };
            recorder.onerror = () => reject(new Error('Recording failed'));
            recorder.onstop = () => {
              if (!chunks.length) return reject(new Error('No data'));
              resolve(new Blob(chunks, { type: mimeType || 'video/webm' }));
            };
          });

          recorder.start(250);
          await renderFrames();
          await wait(300);
          if (recorder.state !== 'inactive') recorder.stop();
          const blob = await blobPromise;
          return { blob, ext: isMp4 ? 'mp4' : 'webm' };
        } finally {
          cleanup.forEach((fn) => fn());
          stream.getTracks().forEach((t) => t.stop());
        }
      };

      let result: { blob: Blob; ext: string };
      try {
        result = await exportVideo(Boolean(voiceoverUrl));
      } catch {
        result = await exportVideo(false);
      }

      downloadBlob(result.blob, `${sanitizeFilename(projectName)}.${result.ext}`);
      toast.success(`Video exported as .${result.ext}`);
    } catch (err) {
      console.error('Export failed:', err);
      toast.error('Video export failed. Please try again.');
    } finally {
      preparedVideos.forEach((v) => { v.pause(); v.removeAttribute('src'); v.load(); });
      objectUrls.forEach((u) => URL.revokeObjectURL(u));
      setExporting(false);
    }
  };

  /* ── Render ────────────────────────────────────────────────────── */

  const aspectClass = videoSize === '16:9' ? 'aspect-video' : videoSize === '3:4' ? 'aspect-[3/4]' : videoSize === '1:1' ? 'aspect-square' : 'aspect-[9/16]';
  const maxWidthClass = videoSize === '16:9' ? 'max-w-4xl' : videoSize === '3:4' ? 'max-w-md' : videoSize === '1:1' ? 'max-w-lg' : 'max-w-sm';
  const progressPct = duration > 0 ? (currentTime / duration) * 100 : 0;
  const formatTime = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s) % 60).padStart(2, '0')}`;

  return (
    <div ref={containerRef} className={`flex flex-col items-center gap-4 w-full ${maxWidthClass} mx-auto`}>
      {/* Video viewport — stacked clips, only active one visible */}
      <div
        className={`relative w-full ${aspectClass} rounded-2xl overflow-hidden bg-black shadow-2xl border border-border cursor-pointer`}
        onClick={togglePlay}
      >
        {scenes.map((s, idx) => (
          s.videoUrl ? (
            <video
              key={`clip-${idx}`}
              ref={(el) => {
                videoRefs.current[idx] = el;
                if (el) { el.playbackRate = PLAYBACK_RATE; }
              }}
              src={s.videoUrl}
              className="absolute inset-0 w-full h-full object-cover"
              style={{ opacity: idx === activeClipIdx || idx === activeClipIdx + 1 ? 1 : 0, zIndex: idx === activeClipIdx ? 3 : idx === activeClipIdx + 1 ? 2 : 1 }}
              muted={muted}
              playsInline
              preload="auto"
            />
          ) : (
            <img
              key={`img-${idx}`}
              src={s.url}
              alt=""
              className="absolute inset-0 w-full h-full object-cover transition-opacity duration-300"
              style={{ opacity: idx === activeClipIdx ? 1 : 0, zIndex: idx === activeClipIdx ? 2 : 1 }}
            />
          )
        ))}

        {/* Play button overlay */}
        {!playing && (
          <div className="absolute inset-0 flex items-center justify-center bg-black/20 z-20">
            <div className="w-16 h-16 rounded-full bg-white/90 flex items-center justify-center shadow-lg">
              <Play className="w-7 h-7 text-foreground ml-1" fill="currentColor" />
            </div>
          </div>
        )}
      </div>

      {/* Controls */}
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
              onClick={togglePlay}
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
            <button onClick={toggleFullscreen} className="p-2 rounded-lg hover:bg-muted transition-colors text-muted-foreground">
              <Maximize2 className="w-4 h-4" />
            </button>
            <button
              onClick={handleDownload}
              disabled={exporting}
              className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-primary text-primary-foreground text-xs font-medium hover:bg-primary/90 transition-colors disabled:opacity-50"
            >
              {exporting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Download className="w-3.5 h-3.5" />}
              {exporting ? 'Exporting...' : 'Download MP4'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
