/**
 * Safe HTML5 video loading and seeking helpers so frame extraction and GIF
 * conversion never hang on WebM Infinity durations or frame-0 seeks.
 */

export async function waitForVideoReady(video: HTMLVideoElement, timeoutMs = 15000): Promise<number> {
  await new Promise<void>((resolve, reject) => {
    if (video.readyState >= 2 && video.videoWidth > 0) {
      resolve();
      return;
    }
    const timer = window.setTimeout(() => {
      cleanup();
      reject(new Error('Timed out loading this video. Try a shorter MP4 or WEBM clip.'));
    }, timeoutMs);
    const onReady = () => {
      if (video.videoWidth > 0) {
        cleanup();
        resolve();
      }
    };
    const onError = () => {
      cleanup();
      reject(new Error('This video format cannot be decoded by your browser. Try MP4 (H.264) or WEBM.'));
    };
    const cleanup = () => {
      window.clearTimeout(timer);
      video.removeEventListener('loadeddata', onReady);
      video.removeEventListener('canplay', onReady);
      video.removeEventListener('error', onError);
    };
    video.addEventListener('loadeddata', onReady);
    video.addEventListener('canplay', onReady);
    video.addEventListener('error', onError);
    video.load();
  });

  // Handle WebM clips whose initial duration is Infinity
  let duration = video.duration;
  if (!Number.isFinite(duration) || duration <= 0) {
    duration = await new Promise<number>((resolve) => {
      const timer = window.setTimeout(() => {
        cleanup();
        resolve(Number.isFinite(video.duration) && video.duration > 0 ? video.duration : 0);
      }, 4000);
      const onDur = () => {
        if (Number.isFinite(video.duration) && video.duration > 0) {
          cleanup();
          resolve(video.duration);
        }
      };
      const cleanup = () => {
        window.clearTimeout(timer);
        video.removeEventListener('durationchange', onDur);
        video.removeEventListener('timeupdate', onDur);
      };
      video.addEventListener('durationchange', onDur);
      video.addEventListener('timeupdate', onDur);
      try {
        video.currentTime = 1e7;
      } catch {
        cleanup();
        resolve(0);
      }
    });
    if (duration > 0) {
      await safeSeekVideo(video, 0, 3000);
    }
  }

  return duration;
}

export async function safeSeekVideo(video: HTMLVideoElement, targetSec: number, timeoutMs = 4000): Promise<void> {
  const clamped = Number.isFinite(video.duration) && video.duration > 0
    ? Math.max(0, Math.min(Math.max(0, video.duration - 0.02), targetSec))
    : Math.max(0, targetSec);

  // If already within ~15ms of target and frame data is ready, skip waiting for seeked
  if (video.readyState >= 2 && Math.abs(video.currentTime - clamped) < 0.015) {
    return;
  }

  await new Promise<void>((resolve) => {
    const timer = window.setTimeout(() => {
      cleanup();
      resolve();
    }, timeoutMs);
    const onSeeked = () => {
      cleanup();
      resolve();
    };
    const cleanup = () => {
      window.clearTimeout(timer);
      video.removeEventListener('seeked', onSeeked);
      video.removeEventListener('error', onSeeked);
    };
    video.addEventListener('seeked', onSeeked);
    video.addEventListener('error', onSeeked);
    try {
      video.currentTime = clamped;
    } catch {
      cleanup();
      resolve();
    }
  });
}
