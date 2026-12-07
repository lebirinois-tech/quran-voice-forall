import { expect, it } from 'vitest';
import { applyRecordingEffect, encodeRecordingWav } from './recordingEffects';

it('no effect returns the unchanged original recording', async () => {
  const original = new Blob(['original'], { type: 'audio/webm' });
  expect(await applyRecordingEffect(original, 'none')).toBe(original);
});

it('encodes all stereo samples, including the final word and effect tail, as PCM WAV', async () => {
  const wav = encodeRecordingWav({ numberOfChannels: 2, length: 3, sampleRate: 16000,
    getChannelData: c => new Float32Array(c === 0 ? [0, 1, -1] : [0.5, 0, 0.25]) });
  const bytes = await new Promise<ArrayBuffer>(resolve => {
    const reader = new FileReader(); reader.onload = () => resolve(reader.result as ArrayBuffer); reader.readAsArrayBuffer(wav);
  });
  const view = new DataView(bytes);
  expect(wav.type).toBe('audio/wav');
  expect(bytes.byteLength).toBe(56);
  expect(view.getUint16(22, true)).toBe(2);
  expect(view.getUint32(24, true)).toBe(16000);
  expect(view.getUint32(40, true)).toBe(12);
  expect(view.getInt16(52, true)).toBe(-32768);
  expect(view.getInt16(54, true)).toBe(8192);
});