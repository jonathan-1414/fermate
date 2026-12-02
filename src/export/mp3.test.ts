import { describe, expect, it } from 'vitest';
import { encodeMp3, limitingGain, toInt16 } from './mp3';

const RATE = 44100;
const tone = (seconds: number, volume = 0.5) =>
  Float32Array.from({ length: seconds * RATE }, (_, i) => volume * Math.sin((2 * Math.PI * 440 * i) / RATE));

describe('MP3', () => {
  it('stereo, 256 kbit/s, 44.1 kHz: about 32 kB per second', async () => {
    const bytes = await encodeMp3(tone(3), tone(3), RATE);
    // Frame header: MPEG 1 layer III; 256 kbit/s (13) at 44.1 kHz (0); not mono (3).
    expect(bytes[0]).toBe(0xff);
    expect(bytes[1] & 0xfe).toBe(0xfa);
    expect(bytes[2] >> 4).toBe(13);
    expect((bytes[2] >> 2) & 3).toBe(0);
    expect(bytes[3] >> 6).not.toBe(3);
    expect(bytes.length).toBeGreaterThan(3 * 32000 * 0.97);
    expect(bytes.length).toBeLessThan(3 * 32000 * 1.06);
  });

  it('reports how far the conversion has got, up to done', async () => {
    const reported: number[] = [];
    await encodeMp3(tone(6), tone(6), RATE, (f) => reported.push(f));
    expect(reported.length).toBeGreaterThan(1);
    expect(reported).toEqual([...reported].sort((a, b) => a - b));
    expect(reported.at(-1)).toBe(1);
  });

  it('too loud: the whole piece gets quieter; otherwise it stays as it is', () => {
    expect(limitingGain(Float32Array.of(0.2, -0.5), Float32Array.of(0.1))).toBe(1);
    expect(limitingGain(Float32Array.of(0.2), Float32Array.of(-1.96))).toBeCloseTo(0.5);
  });

  it('converts to 16 bit, the last part may be shorter', () => {
    expect([...toInt16(Float32Array.of(0, 1, -1, 2), 0, 4)]).toEqual([0, 32767, -32767, 32767]);
    expect([...toInt16(Float32Array.of(0, 1, -1), 2, 4, 0.5)]).toEqual([-16383]);
  });
});
