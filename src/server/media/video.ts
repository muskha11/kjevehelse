import { spawn } from "node:child_process";

/**
 * ffmpeg/ffprobe wrappers. Arguments are passed as an array (never through a shell) and every
 * process has a hard timeout.
 */

export type ProbeResult = { width: number; height: number; durationSec: number; hasAudio: boolean };

export const VIDEO_HEIGHTS = [720, 1080] as const;

function run(
  cmd: string,
  args: string[],
  timeoutMs: number,
): Promise<{ stdout: string; stderr: string }> {
  return new Promise((resolve, reject) => {
    const child = spawn(cmd, args, { stdio: ["ignore", "pipe", "pipe"] });
    let stdout = "";
    let stderr = "";
    child.stdout.on("data", (d: Buffer) => (stdout += d.toString()));
    child.stderr.on("data", (d: Buffer) => {
      stderr = (stderr + d.toString()).slice(-4000); // keep the tail for error messages
    });
    const timer = setTimeout(() => child.kill("SIGKILL"), timeoutMs);
    child.on("error", (err) => {
      clearTimeout(timer);
      reject(err);
    });
    child.on("close", (code, signal) => {
      clearTimeout(timer);
      if (code === 0) resolve({ stdout, stderr });
      else
        reject(
          new Error(
            `${cmd} exited with ${signal ?? code}: ${stderr.trim().split("\n").at(-1) ?? ""}`,
          ),
        );
    });
  });
}

const ffprobePath = (ffmpeg: string) => ffmpeg.replace(/ffmpeg(\.exe)?$/, "ffprobe$1");

export async function probe(ffmpeg: string, file: string): Promise<ProbeResult> {
  const { stdout } = await run(
    ffprobePath(ffmpeg),
    ["-v", "error", "-print_format", "json", "-show_streams", "-show_format", file],
    60_000,
  );
  const data = JSON.parse(stdout) as {
    streams?: {
      codec_type?: string;
      width?: number;
      height?: number;
      tags?: { rotate?: string };
      side_data_list?: { rotation?: number }[];
    }[];
    format?: { duration?: string };
  };
  const video = data.streams?.find((s) => s.codec_type === "video");
  if (!video?.width || !video.height) throw new Error("No video stream");
  const rotation = Math.abs(Number(video.tags?.rotate ?? video.side_data_list?.[0]?.rotation ?? 0));
  const sideways = rotation === 90 || rotation === 270;
  return {
    width: sideways ? video.height : video.width,
    height: sideways ? video.width : video.height,
    durationSec: Number(data.format?.duration ?? 0),
    hasAudio: Boolean(data.streams?.some((s) => s.codec_type === "audio")),
  };
}

/** Output heights: the standard ladder up to the source, or the source itself when it is smaller. */
export function targetHeights(sourceHeight: number): number[] {
  const heights: number[] = VIDEO_HEIGHTS.filter((h) => h <= sourceHeight);
  if (heights.length === 0) heights.push(sourceHeight - (sourceHeight % 2));
  return heights;
}

export function transcodeArgs(
  input: string,
  output: string,
  height: number,
  hasAudio: boolean,
): string[] {
  return [
    "-hide_banner",
    "-nostdin",
    "-y",
    "-i",
    input,
    "-map",
    "0:v:0",
    ...(hasAudio ? ["-map", "0:a:0", "-c:a", "aac", "-b:a", "128k", "-ac", "2"] : ["-an"]),
    "-c:v",
    "libx264",
    "-preset",
    "veryfast",
    "-crf",
    "23",
    "-profile:v",
    "high",
    "-pix_fmt",
    "yuv420p",
    "-vf",
    `scale=-2:${height}`,
    // Strip all metadata (location, device) and non-AV streams.
    "-map_metadata",
    "-1",
    "-map_chapters",
    "-1",
    "-sn",
    "-dn",
    "-movflags",
    "+faststart",
    output,
  ];
}

export async function transcode(
  ffmpeg: string,
  input: string,
  output: string,
  height: number,
  hasAudio: boolean,
) {
  await run(ffmpeg, transcodeArgs(input, output, height, hasAudio), 60 * 60_000);
}

export async function extractPoster(
  ffmpeg: string,
  input: string,
  output: string,
  durationSec: number,
) {
  const at = Math.min(1, durationSec / 2).toFixed(2);
  await run(
    ffmpeg,
    [
      "-hide_banner",
      "-nostdin",
      "-y",
      "-ss",
      at,
      "-i",
      input,
      "-frames:v",
      "1",
      "-map_metadata",
      "-1",
      output,
    ],
    120_000,
  );
}
