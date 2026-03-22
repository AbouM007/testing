import { useState, useEffect, useRef, useCallback } from 'react';
import { Play, Pause, Download, SkipBack, SkipForward, Maximize2, Volume2, VolumeX, Loader2 } from 'lucide-react';

interface VideoScene {
  url: string;
  audioUrl?: string;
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

export function VideoAdPlayer({ scenes, projectName, videoSize = '9:16' }: VideoAdPlayerProps) {
  const [currentScene, setCurrentScene] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [progress, setProgress] = useState(0);
  const [transitioning, setTransitioning] = useState(false);
  const [fullscreen, setFullscreen] = useState(false);
  const [muted, setMuted] = useState(false);
  const [exporting, setExporting] = useState(false);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const progressRef = useRef(0);
  const containerRef = useRef<HTMLDivElement>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const audioCache = useRef<Map<string, HTMLAudioElement>>(new Map());

  const hasAudio = scenes.some(s => s.audioUrl);
  const totalDuration = scenes.reduce((sum, s) => sum + s.durationMs, 0);

  // Preload all audio files
  useEffect(() => {
    scenes.forEach(s => {
      if (s.audioUrl && !audioCache.current.has(s.audioUrl)) {
        const audio = new Audio(s.audioUrl);
        audio.preload = 'auto';
        audioCache.current.set(s.audioUrl, audio);
      }
    });
  }, [scenes]);

  const stopCurrentAudio = useCallback(() => {
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
      audioRef.current = null;
    }
  }, []);

  const playSceneAudio = useCallback((sceneIdx: number) => {
    stopCurrentAudio();
    const scene = scenes[sceneIdx];
    if (!scene?.audioUrl || muted) return;

    const cached = audioCache.current.get(scene.audioUrl);
    if (cached) {
      cached.currentTime = 0;
      cached.play().catch(() => {});
      audioRef.current = cached;
    }
  }, [scenes, muted, stopCurrentAudio]);

  const getSceneAtProgress = useCallback((prog: number) => {
    const elapsed = (prog / 100) * totalDuration;
    let acc = 0;
    for (let i = 0; i < scenes.length; i++) {
      acc += scenes[i].durationMs;
      if (elapsed < acc) return i;
    }
    return scenes.length - 1;
  }, [scenes, totalDuration]);

  const getSceneProgress = useCallback((sceneIdx: number, globalProg: number) => {
    const elapsed = (globalProg / 100) * totalDuration;
    let acc = 0;
    for (let i = 0; i < sceneIdx; i++) acc += scenes[i].durationMs;
    const sceneElapsed = elapsed - acc;
    return Math.min(100, Math.max(0, (sceneElapsed / scenes[sceneIdx].durationMs) * 100));
  }, [scenes, totalDuration]);

  useEffect(() => {
    if (playing) {
      const interval = 50;
      timerRef.current = setInterval(() => {
        progressRef.current += (interval / totalDuration) * 100;
        if (progressRef.current >= 100) {
          progressRef.current = 100;
          setPlaying(false);
          stopCurrentAudio();
          if (timerRef.current) clearInterval(timerRef.current);
        }
        setProgress(progressRef.current);
        const newScene = getSceneAtProgress(progressRef.current);
        setCurrentScene(prev => {
          if (prev !== newScene) {
            setTransitioning(true);
            setTimeout(() => setTransitioning(false), 600);
            playSceneAudio(newScene);
          }
          return newScene;
        });
      }, interval);
    } else {
      if (timerRef.current) clearInterval(timerRef.current);
      stopCurrentAudio();
    }
    return () => { if (timerRef.current) clearInterval(timerRef.current); };
  }, [playing, totalDuration, getSceneAtProgress, playSceneAudio, stopCurrentAudio]);

  // Mute/unmute current audio
  useEffect(() => {
    if (audioRef.current) {
      audioRef.current.muted = muted;
    }
  }, [muted]);

  const togglePlay = () => {
    if (progress >= 100) {
      progressRef.current = 0;
      setProgress(0);
      setCurrentScene(0);
    }
    if (!playing) {
      // Start audio for current scene
      playSceneAudio(currentScene);
    }
    setPlaying(!playing);
  };

  const jumpToScene = (idx: number) => {
    let elapsed = 0;
    for (let i = 0; i < idx; i++) elapsed += scenes[i].durationMs;
    const newProg = (elapsed / totalDuration) * 100;
    progressRef.current = newProg;
    setProgress(newProg);
    setCurrentScene(idx);
    setTransitioning(true);
    setTimeout(() => setTransitioning(false), 600);
    if (playing) playSceneAudio(idx);
  };

  const handleProgressClick = (e: React.MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = (e.clientX - rect.left) / rect.width;
    const newProg = Math.max(0, Math.min(100, x * 100));
    progressRef.current = newProg;
    setProgress(newProg);
    const newScene = getSceneAtProgress(newProg);
    setCurrentScene(newScene);
    if (playing) playSceneAudio(newScene);
  };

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
    const ctx = canvas.getContext('2d')!;

    const loadImg = (url: string): Promise<HTMLImageElement> =>
      new Promise((res, rej) => {
        const img = new Image();
        img.crossOrigin = 'anonymous';
        img.onload = () => res(img);
        img.onerror = rej;
        img.src = url;
      });

    const loadAudioBuffer = async (url: string): Promise<AudioBuffer | null> => {
      try {
        const resp = await fetch(url);
        const buf = await resp.arrayBuffer();
        const audioCtx = new AudioContext();
        return await audioCtx.decodeAudioData(buf);
      } catch {
        return null;
      }
    };

    try {
      const images = await Promise.all(scenes.map(s => loadImg(s.url)));

      // Load audio buffers for mixing into export
      const audioBuffers: (AudioBuffer | null)[] = await Promise.all(
        scenes.map(s => s.audioUrl ? loadAudioBuffer(s.audioUrl) : Promise.resolve(null))
      );

      // Create an AudioContext for mixing
      const audioCtx = new AudioContext();
      const totalSec = totalDuration / 1000;
      const sampleRate = audioCtx.sampleRate;
      const offlineCtx = new OfflineAudioContext(1, Math.ceil(totalSec * sampleRate), sampleRate);

      // Schedule audio for each scene
      let sceneStartSec = 0;
      for (let i = 0; i < scenes.length; i++) {
        if (audioBuffers[i]) {
          const source = offlineCtx.createBufferSource();
          source.buffer = audioBuffers[i]!;
          source.connect(offlineCtx.destination);
          source.start(sceneStartSec);
        }
        sceneStartSec += scenes[i].durationMs / 1000;
      }

      // Render mixed audio
      let mixedAudioBuffer: AudioBuffer | null = null;
      try {
        mixedAudioBuffer = await offlineCtx.startRendering();
      } catch {
        console.warn("Audio mixing failed, exporting without audio");
      }

      // Create MediaRecorder with audio if available
      const stream = canvas.captureStream(30);

      if (mixedAudioBuffer) {
        const playbackCtx = new AudioContext();
        const source = playbackCtx.createBufferSource();
        source.buffer = mixedAudioBuffer;
        const dest = playbackCtx.createMediaStreamDestination();
        source.connect(dest);
        source.start();
        dest.stream.getAudioTracks().forEach(t => stream.addTrack(t));
      }

      const recorder = new MediaRecorder(stream, {
        mimeType: MediaRecorder.isTypeSupported('video/webm;codecs=vp9,opus')
          ? 'video/webm;codecs=vp9,opus'
          : MediaRecorder.isTypeSupported('video/webm;codecs=vp9')
            ? 'video/webm;codecs=vp9'
            : 'video/webm',
        videoBitsPerSecond: 5000000,
      });

      const chunks: Blob[] = [];
      recorder.ondataavailable = (e) => { if (e.data.size > 0) chunks.push(e.data); };

      recorder.onstop = () => {
        setExporting(false);
        const blob = new Blob(chunks, { type: 'video/webm' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `${projectName || 'video-ad'}.webm`;
        a.click();
        URL.revokeObjectURL(url);
      };

      recorder.start();

      for (let i = 0; i < scenes.length; i++) {
        const img = images[i];
        const duration = scenes[i].durationMs;
        const fps = 30;
        const frames = Math.round((duration / 1000) * fps);
        const transitionFrames = Math.min(15, Math.floor(frames * 0.2));

        for (let f = 0; f < frames; f++) {
          ctx.clearRect(0, 0, w, h);

          const scale = 1 + (f / frames) * 0.05;
          const dw = w * scale;
          const dh = h * scale;
          const dx = -(dw - w) / 2;
          const dy = -(dh - h) / 2;

          if (f < transitionFrames && i > 0) {
            const prevImg = images[i - 1];
            const alpha = f / transitionFrames;
            ctx.globalAlpha = 1 - alpha;
            const ps = 1 + 0.05;
            ctx.drawImage(prevImg, -(w * ps - w) / 2, -(h * ps - h) / 2, w * ps, h * ps);
            ctx.globalAlpha = alpha;
          } else {
            ctx.globalAlpha = 1;
          }

          ctx.drawImage(img, dx, dy, dw, dh);
          ctx.globalAlpha = 1;

          if (scenes[i].textOverlay) {
            const fontSize = Math.round(w * 0.04);
            ctx.font = `bold ${fontSize}px sans-serif`;
            ctx.textAlign = 'center';
            const text = scenes[i].textOverlay!;
            const textY = h * 0.85;
            const metrics = ctx.measureText(text);
            const padding = fontSize * 0.5;
            ctx.fillStyle = 'rgba(0,0,0,0.6)';
            ctx.roundRect(
              w / 2 - metrics.width / 2 - padding,
              textY - fontSize - padding / 2,
              metrics.width + padding * 2,
              fontSize + padding, 8
            );
            ctx.fill();
            ctx.fillStyle = '#ffffff';
            ctx.fillText(text, w / 2, textY);
          }

          // Narration subtitle in export
          if (scenes[i].narration) {
            const fontSize = Math.round(w * 0.03);
            ctx.font = `italic ${fontSize}px sans-serif`;
            ctx.textAlign = 'center';
            const text = scenes[i].narration!;
            const textY = h * 0.92;
            const metrics = ctx.measureText(text);
            const padding = fontSize * 0.4;
            ctx.fillStyle = 'rgba(0,0,0,0.5)';
            ctx.roundRect(
              w / 2 - metrics.width / 2 - padding,
              textY - fontSize - padding / 2,
              metrics.width + padding * 2,
              fontSize + padding, 6
            );
            ctx.fill();
            ctx.fillStyle = 'rgba(255,255,255,0.9)';
            ctx.fillText(text, w / 2, textY);
          }

          await new Promise(r => setTimeout(r, 1000 / fps));
        }
      }

      recorder.stop();
    } catch (err) {
      console.error('Video export failed:', err);
      setExporting(false);
      for (let i = 0; i < scenes.length; i++) {
        const a = document.createElement('a');
        a.href = scenes[i].url;
        a.download = `${projectName}-scene-${i + 1}.png`;
        a.target = '_blank';
        a.click();
      }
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

  const scene = scenes[currentScene];
  const prevScene = currentScene > 0 ? scenes[currentScene - 1] : null;
  const aspectClass = videoSize === '16:9' ? 'aspect-video' : videoSize === '3:4' ? 'aspect-[3/4]' : videoSize === '1:1' ? 'aspect-square' : 'aspect-[9/16]';
  const maxWidthClass = videoSize === '16:9' ? 'max-w-4xl' : videoSize === '3:4' ? 'max-w-md' : videoSize === '1:1' ? 'max-w-lg' : 'max-w-sm';

  const elapsedMs = (progress / 100) * totalDuration;
  const elapsedSec = Math.floor(elapsedMs / 1000);
  const totalSec = Math.floor(totalDuration / 1000);
  const formatTime = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;

  return (
    <div ref={containerRef} className={`flex flex-col items-center gap-4 w-full ${maxWidthClass} mx-auto`}>
      {/* Video viewport */}
      <div className={`relative w-full ${aspectClass} rounded-2xl overflow-hidden bg-black shadow-2xl border border-border group cursor-pointer`} onClick={togglePlay}>
        {transitioning && prevScene && (
          <img src={prevScene.url} alt="" className="absolute inset-0 w-full h-full object-cover" style={{ animation: 'fadeOut 0.6s ease-out forwards' }} />
        )}

        <img
          src={scene.url}
          alt={`Scene ${currentScene + 1}`}
          className="absolute inset-0 w-full h-full object-cover"
          style={{
            animation: transitioning ? 'fadeIn 0.6s ease-in forwards' : undefined,
            transform: playing ? `scale(${1 + (getSceneProgress(currentScene, progress) / 100) * 0.05})` : undefined,
            transition: 'transform 0.1s linear',
          }}
        />

        {/* Text overlay */}
        {scene.textOverlay && (
          <div className="absolute bottom-16 left-0 right-0 flex justify-center px-4 z-10">
            <div className="bg-black/60 backdrop-blur-sm px-4 py-2 rounded-lg max-w-[80%]">
              <p className="text-white text-sm sm:text-base font-semibold text-center">{scene.textOverlay}</p>
            </div>
          </div>
        )}

        {/* Narration subtitle */}
        {scene.narration && playing && (
          <div className="absolute bottom-24 left-0 right-0 flex justify-center px-4 z-10">
            <div className="bg-black/50 backdrop-blur-sm px-3 py-1.5 rounded-md max-w-[90%]">
              <p className="text-white/90 text-xs sm:text-sm text-center italic">🎙️ {scene.narration}</p>
            </div>
          </div>
        )}

        {/* Audio indicator */}
        {hasAudio && playing && !muted && scene.audioUrl && (
          <div className="absolute top-3 right-12 z-10">
            <div className="flex items-center gap-1 bg-black/50 backdrop-blur-sm px-2 py-1 rounded-md">
              <Volume2 className="w-3 h-3 text-white animate-pulse" />
              <span className="text-[10px] text-white font-mono">LIVE</span>
            </div>
          </div>
        )}

        {/* Play/Pause overlay */}
        {!playing && (
          <div className="absolute inset-0 flex items-center justify-center bg-black/20 z-20">
            <div className="w-16 h-16 rounded-full bg-white/90 flex items-center justify-center shadow-lg">
              <Play className="w-7 h-7 text-black ml-1" fill="black" />
            </div>
          </div>
        )}

        {/* Scene indicator */}
        <div className="absolute top-3 left-3 bg-black/50 backdrop-blur-sm text-white text-[10px] font-mono px-2 py-1 rounded-md z-10">
          Scene {currentScene + 1}/{scenes.length}
        </div>

        {/* Timestamp */}
        <div className="absolute top-3 right-3 bg-black/50 backdrop-blur-sm text-white text-[10px] font-mono px-2 py-1 rounded-md z-10">
          {scene.timestamp}
        </div>
      </div>

      {/* Controls */}
      <div className="w-full space-y-2">
        {/* Progress bar */}
        <div className="relative w-full h-1.5 bg-secondary rounded-full cursor-pointer group" onClick={handleProgressClick}>
          <div className="absolute inset-y-0 left-0 bg-primary rounded-full transition-[width] duration-100" style={{ width: `${progress}%` }} />
          {scenes.map((_, idx) => {
            let acc = 0;
            for (let i = 0; i < idx; i++) acc += scenes[i].durationMs;
            const pos = (acc / totalDuration) * 100;
            return idx > 0 ? (
              <div key={idx} className="absolute top-1/2 -translate-y-1/2 w-0.5 h-3 bg-muted-foreground/40 rounded-full" style={{ left: `${pos}%` }} />
            ) : null;
          })}
        </div>

        {/* Buttons */}
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <button onClick={() => jumpToScene(Math.max(0, currentScene - 1))} className="p-2 rounded-lg hover:bg-muted transition-colors text-foreground" disabled={currentScene === 0}>
              <SkipBack className="w-4 h-4" />
            </button>
            <button onClick={togglePlay} className="p-2.5 rounded-xl bg-primary text-primary-foreground hover:bg-primary/90 transition-colors">
              {playing ? <Pause className="w-5 h-5" /> : <Play className="w-5 h-5 ml-0.5" />}
            </button>
            <button onClick={() => jumpToScene(Math.min(scenes.length - 1, currentScene + 1))} className="p-2 rounded-lg hover:bg-muted transition-colors text-foreground" disabled={currentScene === scenes.length - 1}>
              <SkipForward className="w-4 h-4" />
            </button>
            <span className="text-xs font-mono text-muted-foreground ml-2">
              {formatTime(elapsedSec)} / {formatTime(totalSec)}
            </span>
          </div>

          <div className="flex items-center gap-1">
            {hasAudio && (
              <button onClick={() => setMuted(!muted)} className="p-2 rounded-lg hover:bg-muted transition-colors text-muted-foreground">
                {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
              </button>
            )}
            <button onClick={toggleFullscreen} className="p-2 rounded-lg hover:bg-muted transition-colors text-muted-foreground">
              <Maximize2 className="w-4 h-4" />
            </button>
            <button
              onClick={handleDownload}
              disabled={exporting}
              className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-primary text-primary-foreground text-xs font-medium hover:bg-primary/90 transition-colors disabled:opacity-50"
            >
              {exporting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Download className="w-3.5 h-3.5" />}
              {exporting ? 'Exporting...' : 'Download'}
            </button>
          </div>
        </div>
      </div>

      {/* Scene timeline strip */}
      <div className="w-full flex gap-1 overflow-x-auto pb-2">
        {scenes.map((s, idx) => (
          <button
            key={idx}
            onClick={() => { jumpToScene(idx); setPlaying(false); }}
            className={`shrink-0 rounded-lg overflow-hidden border-2 transition-all relative ${currentScene === idx ? 'border-primary ring-2 ring-primary/30' : 'border-transparent opacity-60 hover:opacity-100'}`}
            style={{ width: 64, height: videoSize === '16:9' ? 36 : videoSize === '1:1' ? 64 : 80 }}
          >
            <img src={s.url} alt={`Scene ${idx + 1}`} className="w-full h-full object-cover" />
            {s.audioUrl && (
              <div className="absolute bottom-0.5 right-0.5">
                <Volume2 className="w-2.5 h-2.5 text-white drop-shadow-lg" />
              </div>
            )}
          </button>
        ))}
      </div>

      <style>{`
        @keyframes fadeIn { from { opacity: 0; } to { opacity: 1; } }
        @keyframes fadeOut { from { opacity: 1; } to { opacity: 0; } }
      `}</style>
    </div>
  );
}
