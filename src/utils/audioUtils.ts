/**
 * Pure audio processing helpers for ToolBasta (100% client-side).
 */

/**
 * Smooth RMS envelope noise gate to attenuate quiet background hiss/hum
 * without introducing hard zero-crossing crackle on soft speech tails.
 */
export function applyNoiseGate(
  samples: Float32Array,
  threshold: number,
  sampleRate: number,
  floorGain = 0.12
): Float32Array {
  const out = new Float32Array(samples.length);
  const attackCoeff = Math.exp(-1 / Math.max(1, sampleRate * 0.005)); // ~5 ms attack
  const releaseCoeff = Math.exp(-1 / Math.max(1, sampleRate * 0.06)); // ~60 ms release
  const envCoeff = Math.exp(-1 / Math.max(1, sampleRate * 0.01)); // ~10 ms RMS window

  let env = 0;
  let gain = floorGain;
  const openThreshold = Math.max(0.001, threshold);
  const closeThreshold = openThreshold * 0.65;

  for (let i = 0; i < samples.length; i++) {
    const abs = Math.abs(samples[i]);
    env = env * envCoeff + abs * (1 - envCoeff);
    const targetGain = env >= openThreshold ? 1 : env <= closeThreshold ? floorGain : floorGain + ((env - closeThreshold) / (openThreshold - closeThreshold)) * (1 - floorGain);
    const coeff = targetGain > gain ? attackCoeff : releaseCoeff;
    gain = gain * coeff + targetGain * (1 - coeff);
    out[i] = samples[i] * gain;
  }

  return out;
}

/**
 * Apply linear gain with a soft-knee tanh limiter above 0.85 so boosted audio
 * sounds fuller and avoids harsh digital clipping.
 */
export function applySoftGain(samples: Float32Array, gain: number): Float32Array {
  const out = new Float32Array(samples.length);
  const knee = 0.85;
  const headroom = 1 - knee;

  for (let i = 0; i < samples.length; i++) {
    const v = samples[i] * gain;
    const abs = Math.abs(v);
    if (abs <= knee) {
      out[i] = v;
    } else {
      const sign = v < 0 ? -1 : 1;
      const compressed = knee + headroom * Math.tanh((abs - knee) / headroom);
      out[i] = sign * Math.min(0.999, compressed);
    }
  }

  return out;
}

/**
 * Pick the best MediaRecorder audio MIME type supported by the current browser
 * (handles Safari's audio/mp4 as well as Chrome/Firefox audio/webm).
 */
export function pickSupportedAudioMimeType(): { mimeType: string; ext: string } {
  if (typeof MediaRecorder === 'undefined' || typeof MediaRecorder.isTypeSupported !== 'function') {
    return { mimeType: '', ext: 'webm' };
  }
  const candidates: Array<{ mimeType: string; ext: string }> = [
    { mimeType: 'audio/webm;codecs=opus', ext: 'webm' },
    { mimeType: 'audio/webm', ext: 'webm' },
    { mimeType: 'audio/mp4;codecs=mp4a.40.2', ext: 'm4a' },
    { mimeType: 'audio/mp4', ext: 'm4a' },
    { mimeType: 'audio/ogg;codecs=opus', ext: 'ogg' },
  ];
  for (const c of candidates) {
    try {
      if (MediaRecorder.isTypeSupported(c.mimeType)) return c;
    } catch {
      // skip unsupported mime probes
    }
  }
  return { mimeType: '', ext: 'webm' };
}

/**
 * Resample an AudioBuffer to a target sampleRate using OfflineAudioContext.
 */
export async function resampleAudioBuffer(
  buffer: AudioBuffer,
  targetSampleRate: number,
  targetChannels: number
): Promise<AudioBuffer> {
  if (buffer.sampleRate === targetSampleRate && buffer.numberOfChannels === targetChannels) {
    return buffer;
  }
  const targetLength = Math.max(1, Math.ceil(buffer.duration * targetSampleRate));
  const offline = new OfflineAudioContext(targetChannels, targetLength, targetSampleRate);
  const src = offline.createBufferSource();
  src.buffer = buffer;
  src.connect(offline.destination);
  src.start(0);
  return offline.startRendering();
}
