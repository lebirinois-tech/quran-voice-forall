import { expect, it, vi } from 'vitest';
import { encodeRecordingMp3, recordingMp3Filename, recordingToMp3 } from './recordingMp3';

const bytesOf = (blob: Blob) => new Promise<ArrayBuffer>(resolve => {
  const reader = new FileReader(); reader.onload = () => resolve(reader.result as ArrayBuffer); reader.readAsArrayBuffer(blob);
});

it('produces actual MP3 frame headers from mono speech samples, not a renamed WAV', async () => {
  const data = Float32Array.from({ length: 16001 }, (_, i) => Math.sin(i * 2 * Math.PI * 440 / 16000) * 0.3);
  const mp3 = await encodeRecordingMp3({ numberOfChannels: 1, sampleRate: 16000, length: data.length, getChannelData: () => data });
  const bytes = new Uint8Array(await bytesOf(mp3));
  expect(mp3.type).toBe('audio/mpeg');
  expect(bytes.length).toBeGreaterThan(1000);
  expect(bytes[0]).toBe(0xff);
  expect(bytes[1] & 0xe0).toBe(0xe0);
});

it('encodes stereo audio and flushes a final partial block', async () => {
  const getChannelData = vi.fn(() => new Float32Array(1200).fill(0.2));
  const mp3 = await encodeRecordingMp3({ numberOfChannels: 2, sampleRate: 44100, length: 1200, getChannelData });
  expect(getChannelData).toHaveBeenCalledWith(0);
  expect(getChannelData).toHaveBeenCalledWith(1);
  expect(mp3.size).toBeGreaterThan(0);
  const bytes = new Uint8Array(await bytesOf(mp3));
  expect(bytes[3] >> 6).not.toBe(3); // MPEG channel-mode bits: not mono.
});

it('keeps an existing MP3 without lossy re-encoding', async () => {
  const mp3 = new Blob(['existing mp3'], { type: 'audio/mpeg' });
  expect(await recordingToMp3(mp3)).toBe(mp3);
});

it('exports both original and effected recordings with an MP3 extension', () => {
  expect(recordingMp3Filename('recitation.webm')).toBe('recitation.mp3');
  expect(recordingMp3Filename('recitation.wav', 'mosque')).toBe('recitation-mosque.mp3');
});