/**
 * Turns computed sound into an MP3 file (stereo, 256 kbit/s). The converter (lamejs) is
 * loaded only when audio is chosen in "Speichern und teilen".
 */
// lamejs stores left and right separately, so each side gets only half of it: 128 was
// audibly worse than playing (30.11.2026).
const BITRATE = 256; // kbit/s
/** Samples per channel in one MP3 frame. */
const FRAME = 1152;
/** After this many frames the page gets a moment to react (the converter blocks it). */
const FRAMES_PER_TURN = 100;
/** Louder than this would distort: several instruments together can get too loud. */
const PEAK_LIMIT = 0.98;

/** Lets the page react. (Not setTimeout: browsers slow that down a lot in hidden tabs.) */
function nextTurn(): Promise<void> {
  return new Promise((resolve) => {
    const { port1, port2 } = new MessageChannel();
    port1.onmessage = () => {
      port1.close();
      resolve();
    };
    port2.postMessage(null);
  });
}

/** How much quieter the piece must get so that nothing distorts (1 = leave as it is). */
export function limitingGain(...channels: Float32Array[]): number {
  let peak = 0;
  for (const channel of channels) for (const value of channel) peak = Math.max(peak, Math.abs(value));
  return peak > PEAK_LIMIT ? PEAK_LIMIT / peak : 1;
}

/** Part of a channel as 16-bit numbers, as the converter expects them. */
export function toInt16(channel: Float32Array, from: number, to: number, gain = 1): Int16Array {
  const result = new Int16Array(Math.max(0, Math.min(to, channel.length) - from));
  for (let i = 0; i < result.length; i++) {
    result[i] = Math.round(Math.max(-1, Math.min(1, channel[from + i] * gain)) * 32767);
  }
  return result;
}

/** `progress` gets how much of the conversion is done (0 to 1). */
export async function encodeMp3(
  left: Float32Array,
  right: Float32Array,
  sampleRate: number,
  progress: (fraction: number) => void = () => {},
): Promise<Uint8Array> {
  const { Mp3Encoder } = await import('@breezystack/lamejs'); // loaded only when needed
  const encoder = new Mp3Encoder(2, sampleRate, BITRATE);
  const gain = limitingGain(left, right);
  const chunks: Uint8Array[] = [];
  for (let from = 0, frame = 1; from < left.length; from += FRAME, frame++) {
    // (Copied: the converter may reuse its own memory.)
    chunks.push(new Uint8Array(encoder.encodeBuffer(toInt16(left, from, from + FRAME, gain), toInt16(right, from, from + FRAME, gain))));
    if (frame % FRAMES_PER_TURN === 0) {
      progress(from / left.length);
      await nextTurn();
    }
  }
  progress(1);
  chunks.push(new Uint8Array(encoder.flush()));
  const bytes = new Uint8Array(chunks.reduce((n, c) => n + c.length, 0));
  let at = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, at);
    at += chunk.length;
  }
  return bytes;
}
