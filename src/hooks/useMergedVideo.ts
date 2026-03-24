import { useEffect, useState } from "react";
import { mergeSceneVideos } from "@/lib/video-merge";

interface MergeableScene {
  url: string;
  videoUrl?: string;
  rawVideoUrl?: string;
  videoDurationSeconds?: number;
  durationMs: number;
  pendingAudioOverlay?: string;
}

export function useMergedVideo(scenes: MergeableScene[]) {
  const [mergedVideoUrl, setMergedVideoUrl] = useState<string | null>(null);
  const [isMerging, setIsMerging] = useState(false);

  useEffect(() => {
    const sourceScenes = scenes
      .map((scene) => ({
        url: scene.videoUrl || scene.rawVideoUrl || scene.url,
        targetDurationSeconds: scene.videoDurationSeconds || scene.durationMs / 1000,
        audioOverlayUrl: scene.pendingAudioOverlay || undefined,
      }))
      .filter((scene) => scene.url);

    if (sourceScenes.length <= 1) {
      setMergedVideoUrl(null);
      setIsMerging(false);
      return;
    }

    let cancelled = false;
    let localUrl: string | null = null;

    setIsMerging(true);
    setMergedVideoUrl(null);

    void mergeSceneVideos(sourceScenes)
      .then((url) => {
        if (cancelled) {
          if (url.startsWith("blob:")) URL.revokeObjectURL(url);
          return;
        }
        localUrl = url;
        setMergedVideoUrl(url);
      })
      .catch((error) => {
        console.error("Merged video creation failed:", error);
        if (!cancelled) setMergedVideoUrl(null);
      })
      .finally(() => {
        if (!cancelled) setIsMerging(false);
      });

    return () => {
      cancelled = true;
      if (localUrl?.startsWith("blob:")) URL.revokeObjectURL(localUrl);
    };
  }, [scenes]);

  return { mergedVideoUrl, isMerging };
}