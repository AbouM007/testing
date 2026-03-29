import { FFmpeg } from "@ffmpeg/ffmpeg";
import { fetchFile, toBlobURL } from "@ffmpeg/util";

const FFMPEG_CORE_VERSION = "0.12.9";
const FFMPEG_BASE_URL = `https://unpkg.com/@ffmpeg/core@${FFMPEG_CORE_VERSION}/dist/umd`;

export interface MergeSceneInput {
  url: string;
  targetDurationSeconds?: number;
  audioOverlayUrl?: string; // For B-roll: replace video audio with this voiceover
}

let ffmpegInstance: FFmpeg | null = null;
let ffmpegLoadPromise: Promise<FFmpeg> | null = null;

async function getFFmpeg(): Promise<FFmpeg> {
  if (ffmpegInstance?.loaded) return ffmpegInstance;
  if (ffmpegLoadPromise) return ffmpegLoadPromise;

  ffmpegLoadPromise = (async () => {
    const ffmpeg = new FFmpeg();

    const [coreURL, wasmURL] = await Promise.all([
      toBlobURL(`${FFMPEG_BASE_URL}/ffmpeg-core.js`, "text/javascript"),
      toBlobURL(`${FFMPEG_BASE_URL}/ffmpeg-core.wasm`, "application/wasm"),
    ]);

    await ffmpeg.load({ coreURL, wasmURL });
    ffmpegInstance = ffmpeg;
    return ffmpeg;
  })();

  try {
    return await ffmpegLoadPromise;
  } finally {
    ffmpegLoadPromise = null;
  }
}

async function probeDuration(ffmpeg: FFmpeg, inputName: string, outputName: string): Promise<number> {
  const exitCode = await ffmpeg.ffprobe([
    "-v",
    "error",
    "-show_entries",
    "format=duration",
    "-of",
    "default=noprint_wrappers=1:nokey=1",
    inputName,
    "-o",
    outputName,
  ]);

  if (exitCode !== 0) return 0;

  const raw = await ffmpeg.readFile(outputName, "utf8");
  const text = typeof raw === "string" ? raw : new TextDecoder().decode(raw as Uint8Array);
  return Number.parseFloat(text.trim()) || 0;
}

export async function mergeSceneVideos(scenes: MergeSceneInput[]): Promise<string> {
  const usableScenes = scenes.filter((scene) => scene.url);
  if (usableScenes.length === 0) throw new Error("No scene videos available");
  if (usableScenes.length === 1) return usableScenes[0].url;

  const ffmpeg = await getFFmpeg();
  const normalizedFiles: string[] = [];

  for (let index = 0; index < usableScenes.length; index += 1) {
    const scene = usableScenes[index];
    const inputName = `scene-input-${index}.mp4`;
    const probeName = `scene-duration-${index}.txt`;
    const normalizedName = `scene-normalized-${index}.mp4`;
    const audioInputName = `scene-audio-${index}.mp3`;

    await ffmpeg.writeFile(inputName, await fetchFile(scene.url));

    // If B-roll has a voiceover audio overlay, download it
    const hasAudioOverlay = !!scene.audioOverlayUrl;
    if (hasAudioOverlay) {
      await ffmpeg.writeFile(audioInputName, await fetchFile(scene.audioOverlayUrl!));
    }

    const actualDuration = await probeDuration(ffmpeg, inputName, probeName);
    const targetDuration = Math.max(scene.targetDurationSeconds || 0, actualDuration || 0);
    const padDuration = Math.max(0, targetDuration - actualDuration);

    const args: string[] = [
      "-i",
      inputName,
      // Add audio input for B-roll overlay
      ...(hasAudioOverlay ? ["-i", audioInputName] : []),
      ...(padDuration > 0.05
        ? ["-vf", `tpad=stop_mode=clone:stop_duration=${padDuration.toFixed(3)}`]
        : []),
      "-map",
      "0:v:0",
      // For B-roll with audio overlay: use the voiceover audio instead of original
      ...(hasAudioOverlay
        ? ["-map", "1:a:0"]
        : ["-map", "0:a?"]),
      "-c:v",
      "libx264",
      "-preset",
      "ultrafast",
      "-pix_fmt",
      "yuv420p",
      "-c:a",
      "aac",
      // Ensure audio matches video duration (shorter audio = pad with silence)
      ...(hasAudioOverlay ? ["-shortest"] : []),
      "-movflags",
      "+faststart",
      normalizedName,
    ];

    const normalizeExit = await ffmpeg.exec(args, 120000);
    if (normalizeExit !== 0) throw new Error(`Failed to normalize scene ${index + 1}`);

    normalizedFiles.push(normalizedName);
  }

  const concatListName = "scene-concat.txt";
  const outputName = "merged-video.mp4";
  const concatList = normalizedFiles.map((fileName) => `file '${fileName}'`).join("\n");

  await ffmpeg.writeFile(concatListName, concatList);

  const concatExit = await ffmpeg.exec([
    "-f",
    "concat",
    "-safe",
    "0",
    "-i",
    concatListName,
    "-c",
    "copy",
    outputName,
  ], 120000);

  if (concatExit !== 0) throw new Error("Failed to merge video scenes");

  const mergedData = await ffmpeg.readFile(outputName);
  if (typeof mergedData === "string") {
    throw new Error("Merged video output is invalid");
  }

  const outputBuffer = mergedData.buffer.slice(
    mergedData.byteOffset,
    mergedData.byteOffset + mergedData.byteLength,
  ) as ArrayBuffer;

  return URL.createObjectURL(new Blob([outputBuffer], { type: "video/mp4" }));
}

/**
 * Speed up a video by a given factor (e.g. 1.1 = 10% faster).
 * Returns a blob URL of the sped-up video.
 */
export async function speedUpVideo(videoUrl: string, factor = 1.1): Promise<string> {
  const ffmpeg = await getFFmpeg();
  const inputName = "speedup_input.mp4";
  const outputName = "speedup_output.mp4";

  const videoData = await fetchFile(videoUrl);
  await ffmpeg.writeFile(inputName, videoData);

  const pts = (1 / factor).toFixed(4);
  const atempo = factor.toFixed(4);

  const exitCode = await ffmpeg.exec([
    "-i", inputName,
    "-filter:v", `setpts=${pts}*PTS`,
    "-filter:a", `atempo=${atempo}`,
    "-y", outputName,
  ]);

  if (exitCode !== 0) throw new Error("Failed to speed up video");

  const outputData = await ffmpeg.readFile(outputName);
  if (typeof outputData === "string") throw new Error("Speed-up output is invalid");

  const buf = outputData.buffer.slice(
    outputData.byteOffset,
    outputData.byteOffset + outputData.byteLength,
  ) as ArrayBuffer;

  // Cleanup
  await ffmpeg.deleteFile(inputName).catch(() => {});
  await ffmpeg.deleteFile(outputName).catch(() => {});

  return URL.createObjectURL(new Blob([buf], { type: "video/mp4" }));
}