import { useState, useEffect, useRef, useCallback } from 'react';
import { Play, Pause, Download, SkipBack, SkipForward, Maximize2, Volume2, VolumeX, Loader2 } from 'lucide-react';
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

type PreparedAsset =
  | { kind: 'image'; image: HTMLImageElement }
  | { kind: 'video'; video: HTMLVideoElement; duration: number };

export function VideoAdPlayer({ scenes, projectName, videoSize = '9:16' }: VideoAdPlayerProps) {
  const [currentScene, setCurrentScene] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [progress, setProgress] = useState(0);
  const [transitioning, setTransitioning] = useState(false);
  const [prevSceneIdx, setPrevSceneIdx] = useState<number | null>(null);
  const [fullscreen, setFullscreen] = useState(false);
  const [muted, setMuted] = useState(false);
  const [exporting, setExporting] = useState(false);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const progressRef = useRef(0);
  const containerRef = useRef<HTMLDivElement>(null);
  const voiceoverRef = useRef<HTMLAudioElement | null>(null);
  const sceneVideoRef = useRef<HTMLVideoElement | null>(null);
  const transitionTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const voiceoverUrl = scenes[0]?.voiceoverUrl || null;
  const totalDuration = scenes.reduce((sum, s) => sum + s.durationMs, 0);

  useEffect(() => {
    if (voiceoverUrl) {
      const audio = new Audio(voiceoverUrl);
      audio.preload = 'auto';
      audio.muted = muted;
      voiceoverRef.current = audio;
    }

    return () => {
      if (voiceoverRef.current) {
        voiceoverRef.current.pause();
        voiceoverRef.current = null;
      }
    };
  }, [voiceoverUrl]);

  useEffect(() => {
    if (voiceoverRef.current) {
      voiceoverRef.current.muted = muted;
    }
  }, [muted]);

  useEffect(() => {
    return () => {
      if (transitionTimeoutRef.current) clearTimeout(transitionTimeoutRef.current);
    };
  }, []);

  const getSceneAtProgress = useCallback((prog: number) => {
    const elapsed = (prog / 100) * totalDuration;
    let acc = 0;
    for (let i = 0; i < scenes.length; i++) {
      acc += scenes[i].durationMs;
      if (elapsed < acc) return i;
    }
    return scenes.length - 1;
  }, [scenes, totalDuration]);

  const getSceneStartMs = useCallback((sceneIdx: number) => {
    let acc = 0;
    for (let i = 0; i < sceneIdx; i++) acc += scenes[i].durationMs;
    return acc;
  }, [scenes]);

  const getSceneProgress = useCallback((sceneIdx: number, globalProg: number) => {
    const elapsed = (globalProg / 100) * totalDuration;
    const sceneStart = getSceneStartMs(sceneIdx);
    const sceneElapsed = elapsed - sceneStart;
    return Math.min(100, Math.max(0, (sceneElapsed / scenes[sceneIdx].durationMs) * 100));
  }, [scenes, totalDuration, getSceneStartMs]);

  const triggerTransition = useCallback((fromIdx: number) => {
    setPrevSceneIdx(fromIdx);
    setTransitioning(true);
    if (transitionTimeoutRef.current) clearTimeout(transitionTimeoutRef.current);
    transitionTimeoutRef.current = setTimeout(() => {
      setTransitioning(false);
      setPrevSceneIdx(null);
    }, 500);
  }, []);

  useEffect(() => {
    if (playing) {
      const interval = 50;
      timerRef.current = setInterval(() => {
        progressRef.current += (interval / totalDuration) * 100;
        if (progressRef.current >= 100) {
          progressRef.current = 100;
          setPlaying(false);
          if (voiceoverRef.current) voiceoverRef.current.pause();
          if (timerRef.current) clearInterval(timerRef.current);
        }
        setProgress(progressRef.current);
        const newScene = getSceneAtProgress(progressRef.current);
        setCurrentScene((prev) => {
          if (prev !== newScene) triggerTransition(prev);
          return newScene;
        });
      }, interval);
    } else {
      if (timerRef.current) clearInterval(timerRef.current);
      if (voiceoverRef.current && voiceoverRef.current.currentTime > 0) {
        voiceoverRef.current.pause();
      }
    }

    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, [playing, totalDuration, getSceneAtProgress, triggerTransition]);

  const syncVoiceoverToProgress = useCallback((prog: number) => {
    if (!voiceoverRef.current || !voiceoverUrl) return;
    const totalSec = totalDuration / 1000;
    const targetTime = (prog / 100) * totalSec;
    voiceoverRef.current.currentTime = targetTime;
  }, [totalDuration, voiceoverUrl]);

  useEffect(() => {
    const video = sceneVideoRef.current;
    const scene = scenes[currentScene];
    if (!video || !scene?.videoUrl) return;

    const sceneProgressRatio = getSceneProgress(currentScene, progress) / 100;
    const clipDuration = scene.videoDurationSeconds || scene.durationMs / 1000;
    const safeDuration = Number.isFinite(video.duration) && video.duration > 0 ? video.duration : clipDuration;
    const targetTime = Math.max(0, Math.min(safeDuration - 0.05, safeDuration * sceneProgressRatio));

    if (Number.isFinite(targetTime) && Math.abs(video.currentTime - targetTime) > 0.35) {
      try {
        video.currentTime = targetTime;
      } catch {
        // Ignore seek races during source swaps.
      }
    }

    if (playing) {
      video.play().catch(() => {});
    } else {
      video.pause();
    }
  }, [currentScene, progress, playing, scenes, getSceneProgress]);

  const togglePlay = () => {
    if (progress >= 100) {
      progressRef.current = 0;
      setProgress(0);
      setCurrentScene(0);
      if (voiceoverRef.current) voiceoverRef.current.currentTime = 0;
    }

    if (!playing && voiceoverRef.current) {
      syncVoiceoverToProgress(progressRef.current);
      voiceoverRef.current.play().catch(() => {});
    }

    setPlaying(!playing);
  };

  const jumpToScene = (idx: number) => {
    const elapsed = getSceneStartMs(idx);
    const newProg = (elapsed / totalDuration) * 100;
    progressRef.current = newProg;
    setProgress(newProg);
    setCurrentScene(idx);
    triggerTransition(currentScene);
    syncVoiceoverToProgress(newProg);
    if (playing && voiceoverRef.current) {
      voiceoverRef.current.play().catch(() => {});
    }
  };

  const handleProgressClick = (e: React.MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = (e.clientX - rect.left) / rect.width;
    const newProg = Math.max(0, Math.min(100, x * 100));
    progressRef.current = newProg;
    setProgress(newProg);
    setCurrentScene(getSceneAtProgress(newProg));
    syncVoiceoverToProgress(newProg);
    if (playing && voiceoverRef.current) {
      voiceoverRef.current.play().catch(() => {});
    }
  };

  const handleDownload = async () => {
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
      toast.error('Video export failed: canvas is not available in this browser.');
      return;
    }

    const drawRoundedRect = (
      context: CanvasRenderingContext2D,
      x: number,
      y: number,
      width: number,
      height: number,
      radius: number,
    ) => {
      const roundRect = (context as CanvasRenderingContext2D & {
        roundRect?: (x: number, y: number, w: number, h: number, radii?: number | number[]) => void;
      }).roundRect;

      context.beginPath();
      if (roundRect) {
        roundRect.call(context, x, y, width, height, radius);
      } else {
        const r = Math.min(radius, width / 2, height / 2);
        context.moveTo(x + r, y);
        context.lineTo(x + width - r, y);
        context.quadraticCurveTo(x + width, y, x + width, y + r);
        context.lineTo(x + width, y + height - r);
        context.quadraticCurveTo(x + width, y + height, x + width - r, y + height);
        context.lineTo(x + r, y + height);
        context.quadraticCurveTo(x, y + height, x, y + height - r);
        context.lineTo(x, y + r);
        context.quadraticCurveTo(x, y, x + r, y);
      }
      context.closePath();
    };

    const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

    const getSupportedMimeType = () => {
      if (typeof MediaRecorder === 'undefined') return '';
      const candidates = [
        'video/webm;codecs=vp9,opus',
        'video/webm;codecs=vp8,opus',
        'video/webm;codecs=vp9',
        'video/webm;codecs=vp8',
        'video/webm',
      ];
      return candidates.find((type) => MediaRecorder.isTypeSupported(type)) || '';
    };

    const sanitizeFilename = (value: string) =>
      value
        .trim()
        .replace(/[\\/:*?"<>|]/g, '-')
        .replace(/\s+/g, ' ')
        .slice(0, 80) || 'video-ad';

    const downloadBlob = (blob: Blob, filename: string) => {
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    };

    const objectUrls: string[] = [];
    const preparedVideos: HTMLVideoElement[] = [];

    const loadObjectUrl = async (url: string) => {
      const response = await fetch(url);
      if (!response.ok) {
        throw new Error(`Failed to load media: ${response.status}`);
      }
      const blob = await response.blob();
      const objectUrl = URL.createObjectURL(blob);
      objectUrls.push(objectUrl);
      return objectUrl;
    };

    const loadImageAsset = async (url: string): Promise<HTMLImageElement> => {
      const objectUrl = await loadObjectUrl(url);
      return new Promise((resolve, reject) => {
        const image = new Image();
        image.crossOrigin = 'anonymous';
        image.onload = () => resolve(image);
        image.onerror = () => reject(new Error(`Failed to load image: ${url}`));
        image.src = objectUrl;
      });
    };

    const loadVideoAsset = async (url: string): Promise<{ video: HTMLVideoElement; duration: number }> => {
      const objectUrl = await loadObjectUrl(url);
      return new Promise((resolve, reject) => {
        const video = document.createElement('video');
        video.crossOrigin = 'anonymous';
        video.preload = 'auto';
        video.playsInline = true;
        video.muted = true;
        video.src = objectUrl;

        const cleanup = () => {
          video.onloadeddata = null;
          video.onerror = null;
        };

        video.onloadeddata = () => {
          cleanup();
          preparedVideos.push(video);
          resolve({ video, duration: Number.isFinite(video.duration) && video.duration > 0 ? video.duration : 0 });
        };
        video.onerror = () => {
          cleanup();
          reject(new Error(`Failed to load video: ${url}`));
        };
      });
    };

    const seekVideo = async (video: HTMLVideoElement, time: number) => {
      const duration = Number.isFinite(video.duration) && video.duration > 0 ? video.duration : 0;
      const safeTime = duration > 0 ? Math.max(0, Math.min(duration - 0.05, time)) : Math.max(0, time);

      if (Math.abs(video.currentTime - safeTime) < 1 / 60) {
        return;
      }

      await new Promise<void>((resolve) => {
        const handleSeeked = () => {
          video.removeEventListener('seeked', handleSeeked);
          video.removeEventListener('error', handleError);
          resolve();
        };
        const handleError = () => {
          video.removeEventListener('seeked', handleSeeked);
          video.removeEventListener('error', handleError);
          resolve();
        };

        video.addEventListener('seeked', handleSeeked, { once: true });
        video.addEventListener('error', handleError, { once: true });

        try {
          video.currentTime = safeTime;
        } catch {
          handleError();
        }
      });
    };

    const getImageMotion = (sceneIndex: number, progressRatio: number) => {
      const patterns = [
        { fromX: -0.025, toX: 0.02, fromY: -0.03, toY: 0.015, fromScale: 1.06, toScale: 1.16 },
        { fromX: 0.03, toX: -0.015, fromY: -0.015, toY: 0.02, fromScale: 1.08, toScale: 1.18 },
        { fromX: -0.015, toX: 0.03, fromY: 0.02, toY: -0.02, fromScale: 1.07, toScale: 1.14 },
        { fromX: 0.02, toX: -0.025, fromY: 0.025, toY: -0.01, fromScale: 1.05, toScale: 1.17 },
      ];
      const pattern = patterns[sceneIndex % patterns.length];
      return {
        x: pattern.fromX + (pattern.toX - pattern.fromX) * progressRatio,
        y: pattern.fromY + (pattern.toY - pattern.fromY) * progressRatio,
        scale: pattern.fromScale + (pattern.toScale - pattern.fromScale) * progressRatio,
      };
    };

    const drawCover = (
      source: CanvasImageSource,
      sourceWidth: number,
      sourceHeight: number,
      scale = 1,
      offsetXRatio = 0,
      offsetYRatio = 0,
    ) => {
      const coverScale = Math.max(w / sourceWidth, h / sourceHeight) * scale;
      const drawWidth = sourceWidth * coverScale;
      const drawHeight = sourceHeight * coverScale;
      const drawX = (w - drawWidth) / 2 + offsetXRatio * w;
      const drawY = (h - drawHeight) / 2 + offsetYRatio * h;
      ctx.drawImage(source, drawX, drawY, drawWidth, drawHeight);
    };

    const drawAssetFrame = async (asset: PreparedAsset, sceneIndex: number, progressRatio: number, sceneDurationMs: number) => {
      if (asset.kind === 'video') {
        const targetTime = (sceneDurationMs / 1000) > 0
          ? progressRatio * (asset.duration || sceneDurationMs / 1000)
          : 0;
        await seekVideo(asset.video, targetTime);
        drawCover(asset.video, asset.video.videoWidth || w, asset.video.videoHeight || h, 1.01);
        return;
      }

      const motion = getImageMotion(sceneIndex, progressRatio);
      drawCover(asset.image, asset.image.naturalWidth || w, asset.image.naturalHeight || h, motion.scale, motion.x, motion.y);
    };

    const drawOverlay = (scene: VideoScene) => {
      const vignette = ctx.createLinearGradient(0, 0, 0, h);
      vignette.addColorStop(0, 'rgba(0,0,0,0.04)');
      vignette.addColorStop(0.6, 'rgba(0,0,0,0.1)');
      vignette.addColorStop(1, 'rgba(0,0,0,0.42)');
      ctx.fillStyle = vignette;
      ctx.fillRect(0, 0, w, h);

      if (scene.textOverlay) {
        const fontSize = Math.round(w * 0.04);
        ctx.font = `700 ${fontSize}px sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        const text = scene.textOverlay;
        const textY = h * 0.84;
        const metrics = ctx.measureText(text);
        const padding = fontSize * 0.55;
        ctx.fillStyle = 'rgba(0,0,0,0.62)';
        drawRoundedRect(
          ctx,
          w / 2 - metrics.width / 2 - padding,
          textY - fontSize / 2 - padding / 2,
          metrics.width + padding * 2,
          fontSize + padding,
          18,
        );
        ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.fillText(text, w / 2, textY);
      }

      if (scene.narration) {
        const fontSize = Math.round(w * 0.027);
        ctx.font = `500 italic ${fontSize}px sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        const text = scene.narration;
        const textY = h * 0.92;
        const metrics = ctx.measureText(text);
        const padding = fontSize * 0.45;
        ctx.fillStyle = 'rgba(0,0,0,0.5)';
        drawRoundedRect(
          ctx,
          w / 2 - metrics.width / 2 - padding,
          textY - fontSize / 2 - padding / 2,
          metrics.width + padding * 2,
          fontSize + padding,
          14,
        );
        ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,0.95)';
        ctx.fillText(text, w / 2, textY);
      }
    };

    try {
      const fallbackImages = await Promise.all(scenes.map((scene) => loadImageAsset(scene.url)));
      const videoAssets = await Promise.all(
        scenes.map(async (scene) => {
          if (!scene.videoUrl) return null;
          try {
            return await loadVideoAsset(scene.videoUrl);
          } catch (error) {
            console.warn('Falling back to image export for scene video:', error);
            return null;
          }
        }),
      );

      const assets: PreparedAsset[] = scenes.map((scene, index) => {
        const preparedVideo = videoAssets[index];
        if (scene.videoUrl && preparedVideo) {
          return { kind: 'video', video: preparedVideo.video, duration: preparedVideo.duration || (scene.videoDurationSeconds || scene.durationMs / 1000) };
        }
        return { kind: 'image', image: fallbackImages[index] };
      });

      const renderFrames = async () => {
        for (let i = 0; i < scenes.length; i++) {
          const scene = scenes[i];
          const asset = assets[i];
          const duration = scene.durationMs;
          const fps = 30;
          const frames = Math.max(1, Math.round((duration / 1000) * fps));
          const transitionFrames = i > 0 ? Math.min(18, Math.floor(frames * 0.22)) : 0;

          for (let f = 0; f < frames; f++) {
            ctx.clearRect(0, 0, w, h);

            if (transitionFrames > 0 && f < transitionFrames) {
              const previousAsset = assets[i - 1];
              const previousScene = scenes[i - 1];
              const alpha = f / transitionFrames;
              const previousProgress = Math.min(1, Math.max(0, (frames - transitionFrames + f) / frames));

              ctx.globalAlpha = 1 - alpha;
              await drawAssetFrame(previousAsset, i - 1, previousProgress, previousScene.durationMs);
              ctx.globalAlpha = alpha;
            } else {
              ctx.globalAlpha = 1;
            }

            const currentProgress = Math.min(1, Math.max(0, f / Math.max(frames - 1, 1)));
            await drawAssetFrame(asset, i, currentProgress, duration);
            ctx.globalAlpha = 1;
            drawOverlay(scene);

            await wait(1000 / fps);
          }
        }
      };

      const exportVideo = async (includeAudio: boolean) => {
        if (typeof MediaRecorder === 'undefined') {
          throw new Error('MediaRecorder is not supported in this browser.');
        }

        const stream = canvas.captureStream(30);
        const cleanup: Array<() => void> = [];

        try {
          if (includeAudio && voiceoverUrl) {
            const audioResp = await fetch(voiceoverUrl);
            if (!audioResp.ok) {
              throw new Error(`Failed to load audio track: ${audioResp.status}`);
            }

            const audioBuffer = await audioResp.arrayBuffer();
            const audioCtx = new AudioContext();
            const decoded = await audioCtx.decodeAudioData(audioBuffer.slice(0));
            const source = audioCtx.createBufferSource();
            source.buffer = decoded;
            const gain = audioCtx.createGain();
            gain.gain.value = muted ? 0 : 1;
            const destination = audioCtx.createMediaStreamDestination();
            source.connect(gain);
            gain.connect(destination);
            source.start(0);

            destination.stream.getAudioTracks().forEach((track) => stream.addTrack(track));

            cleanup.push(() => {
              try {
                source.stop();
              } catch {
                // no-op
              }
              destination.stream.getTracks().forEach((track) => track.stop());
              void audioCtx.close();
            });
          }

          const mimeType = getSupportedMimeType();
          const recorder = mimeType
            ? new MediaRecorder(stream, { mimeType, videoBitsPerSecond: 6_000_000 })
            : new MediaRecorder(stream, { videoBitsPerSecond: 6_000_000 });

          const chunks: Blob[] = [];
          const blobPromise = new Promise<Blob>((resolve, reject) => {
            recorder.ondataavailable = (event) => {
              if (event.data.size > 0) chunks.push(event.data);
            };
            recorder.onerror = (event) => {
              const recorderError = (event as Event & { error?: DOMException }).error;
              reject(recorderError ?? new Error('Video recording failed.'));
            };
            recorder.onstop = () => {
              if (!chunks.length) {
                reject(new Error('The browser did not produce a video file.'));
                return;
              }
              resolve(new Blob(chunks, { type: mimeType || 'video/webm' }));
            };
          });

          recorder.start(250);
          await renderFrames();
          await wait(300);
          if (recorder.state !== 'inactive') {
            recorder.stop();
          }

          return await blobPromise;
        } finally {
          cleanup.forEach((fn) => fn());
          stream.getTracks().forEach((track) => track.stop());
        }
      };

      let blob: Blob;
      let exportedWithoutAudio = false;

      try {
        blob = await exportVideo(Boolean(voiceoverUrl));
      } catch (primaryError) {
        console.warn('Primary export failed, retrying without audio:', primaryError);
        blob = await exportVideo(false);
        exportedWithoutAudio = true;
      }

      downloadBlob(blob, `${sanitizeFilename(projectName)}.webm`);
      if (exportedWithoutAudio) {
        toast.warning('Video exported without audio because the browser blocked audio mixing. Motion fallback was kept for any unanimated scenes.');
      } else {
        toast.success('Video exported successfully with motion fallback for any unanimated scenes.');
      }
    } catch (err) {
      console.error('Video export failed:', err);
      toast.error('Final video export failed. Please try again.');
    } finally {
      preparedVideos.forEach((video) => {
        video.pause();
        video.removeAttribute('src');
        video.load();
      });
      objectUrls.forEach((url) => URL.revokeObjectURL(url));
      setExporting(false);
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
  const hasVideo = !!scene.videoUrl;
  const prevScene = currentScene > 0 ? scenes[currentScene - 1] : null;
  const aspectClass = videoSize === '16:9' ? 'aspect-video' : videoSize === '3:4' ? 'aspect-[3/4]' : videoSize === '1:1' ? 'aspect-square' : 'aspect-[9/16]';
  const maxWidthClass = videoSize === '16:9' ? 'max-w-4xl' : videoSize === '3:4' ? 'max-w-md' : videoSize === '1:1' ? 'max-w-lg' : 'max-w-sm';

  const elapsedMs = (progress / 100) * totalDuration;
  const elapsedSec = Math.floor(elapsedMs / 1000);
  const totalSec = Math.floor(totalDuration / 1000);
  const formatTime = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;

  return (
    <div ref={containerRef} className={`flex flex-col items-center gap-4 w-full ${maxWidthClass} mx-auto`}>
      <div className={`relative w-full ${aspectClass} rounded-2xl overflow-hidden bg-black shadow-2xl border border-border group cursor-pointer`} onClick={togglePlay}>
        {transitioning && prevSceneIdx !== null && scenes[prevSceneIdx] && (
          scenes[prevSceneIdx].videoUrl ? (
            <video
              src={scenes[prevSceneIdx].videoUrl}
              className="absolute inset-0 w-full h-full object-cover z-[1]"
              muted
              playsInline
              style={{ animation: 'fadeOut 0.5s ease-out forwards' }}
            />
          ) : (
            <img src={scenes[prevSceneIdx].url} alt="" className="absolute inset-0 w-full h-full object-cover z-[1]" style={{ animation: 'fadeOut 0.5s ease-out forwards' }} />
          )
        )}

        {hasVideo ? (
          <video
            key={`video-${currentScene}`}
            ref={sceneVideoRef}
            src={scene.videoUrl}
            className="absolute inset-0 w-full h-full object-cover"
            autoPlay={playing}
            muted
            playsInline
            loop={false}
            style={{ opacity: transitioning ? 0 : 1, transition: 'opacity 0.4s ease-in' }}
            onCanPlay={(e) => {
              if (transitioning) {
                (e.target as HTMLVideoElement).style.opacity = '1';
              }
            }}
          />
        ) : (
          <img
            src={scene.url}
            alt={`Scene ${currentScene + 1}`}
            className="absolute inset-0 w-full h-full object-cover"
            style={{
              opacity: transitioning ? 0 : 1,
              transition: 'opacity 0.4s ease-in',
              transform: playing ? `scale(${1 + (getSceneProgress(currentScene, progress) / 100) * 0.08})` : undefined,
            }}
          />
        )}

        {scene.textOverlay && (
          <div className="absolute bottom-16 left-0 right-0 flex justify-center px-4 z-10">
            <div className="bg-black/60 backdrop-blur-sm px-4 py-2 rounded-lg max-w-[80%]">
              <p className="text-white text-sm sm:text-base font-semibold text-center">{scene.textOverlay}</p>
            </div>
          </div>
        )}

        {scene.narration && playing && (
          <div className="absolute bottom-24 left-0 right-0 flex justify-center px-4 z-10">
            <div className="bg-black/50 backdrop-blur-sm px-3 py-1.5 rounded-md max-w-[90%]">
              <p className="text-white/90 text-xs sm:text-sm text-center italic">🎙️ {scene.narration}</p>
            </div>
          </div>
        )}

        {voiceoverUrl && playing && !muted && (
          <div className="absolute top-3 right-12 z-10">
            <div className="flex items-center gap-1 bg-black/50 backdrop-blur-sm px-2 py-1 rounded-md">
              <Volume2 className="w-3 h-3 text-white animate-pulse" />
              <span className="text-[10px] text-white font-mono">🎙️</span>
            </div>
          </div>
        )}

        {!playing && (
          <div className="absolute inset-0 flex items-center justify-center bg-black/20 z-20">
            <div className="w-16 h-16 rounded-full bg-white/90 flex items-center justify-center shadow-lg">
              <Play className="w-7 h-7 text-black ml-1" fill="black" />
            </div>
          </div>
        )}

        <div className="absolute top-3 left-3 flex items-center gap-1 z-10">
          <div className="bg-black/50 backdrop-blur-sm text-white text-[10px] font-mono px-2 py-1 rounded-md">
            Scene {currentScene + 1}/{scenes.length}
          </div>
          {hasVideo && (
            <div className="bg-green-500/80 backdrop-blur-sm text-white text-[10px] font-mono px-2 py-1 rounded-md">
              🎬 Video
            </div>
          )}
        </div>
      </div>

      <div className="w-full space-y-2">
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
            {voiceoverUrl && (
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

      <div className="w-full flex gap-1 overflow-x-auto pb-2">
        {scenes.map((s, idx) => (
          <button
            key={idx}
            onClick={() => { jumpToScene(idx); setPlaying(false); }}
            className={`shrink-0 rounded-lg overflow-hidden border-2 transition-all relative ${currentScene === idx ? 'border-primary ring-2 ring-primary/30' : 'border-transparent opacity-60 hover:opacity-100'}`}
            style={{ width: 64, height: videoSize === '16:9' ? 36 : videoSize === '1:1' ? 64 : 80 }}
          >
            <img src={s.url} alt={`Scene ${idx + 1}`} className="w-full h-full object-cover" />
            {s.videoUrl && (
              <div className="absolute bottom-0.5 right-0.5 w-3 h-3 bg-green-500 rounded-full flex items-center justify-center">
                <span className="text-[6px] text-white">▶</span>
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
