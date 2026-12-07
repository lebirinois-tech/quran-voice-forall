export const RECORDING_EFFECTS = {
  light: { delay: 0.12, feedback: 0.25, wet: 0.25 },
  room: { delay: 0.2, feedback: 0.4, wet: 0.4 },
  mosque: { delay: 0.35, feedback: 0.55, wet: 0.55 },
  karaoke: { delay: 0.28, feedback: 0.45, wet: 0.45 },
} as const;
export type RecordingEffect = 'none' | keyof typeof RECORDING_EFFECTS;

export function encodeRecordingWav(buffer: Pick<AudioBuffer, 'numberOfChannels' | 'length' | 'sampleRate' | 'getChannelData'>): Blob {
  const channels = buffer.numberOfChannels;
  const bytes = new ArrayBuffer(44 + buffer.length * channels * 2);
  const view = new DataView(bytes);
  const text = (offset: number, value: string) => [...value].forEach((c, i) => view.setUint8(offset + i, c.charCodeAt(0)));
  text(0, 'RIFF'); view.setUint32(4, bytes.byteLength - 8, true); text(8, 'WAVE');
  text(12, 'fmt '); view.setUint32(16, 16, true); view.setUint16(20, 1, true);
  view.setUint16(22, channels, true); view.setUint32(24, buffer.sampleRate, true);
  view.setUint32(28, buffer.sampleRate * channels * 2, true); view.setUint16(32, channels * 2, true);
  view.setUint16(34, 16, true); text(36, 'data'); view.setUint32(40, bytes.byteLength - 44, true);
  const data = Array.from({ length: channels }, (_, i) => buffer.getChannelData(i));
  for (let i = 0; i < buffer.length; i++) for (let c = 0; c < channels; c++) {
    const sample = Math.max(-1, Math.min(1, data[c][i]));
    view.setInt16(44 + (i * channels + c) * 2, Math.round(sample * (sample < 0 ? 32768 : 32767)), true);
  }
  return new Blob([bytes], { type: 'audio/wav' });
}

// Post-recording only: no microphone access or speech-recognition changes.
export async function applyRecordingEffect(blob: Blob, effect: RecordingEffect): Promise<Blob> {
  if (effect === 'none') return blob;
  const decoder = new AudioContext();
  let audio: AudioBuffer;
  try { audio = await decoder.decodeAudioData(await blob.arrayBuffer()); }
  finally { await decoder.close(); }
  const preset = RECORDING_EFFECTS[effect];
  const repeats = 8;
  const context = new OfflineAudioContext(audio.numberOfChannels,
    audio.length + Math.ceil(preset.delay * repeats * audio.sampleRate), audio.sampleRate);
  const source = context.createBufferSource(); source.buffer = audio;
  const dry = context.createGain(); dry.gain.value = 0.7;
  source.connect(dry); dry.connect(context.destination);
  // Finite echo taps keep the whole audible tail and prevent runaway feedback.
  for (let i = 1; i <= repeats; i++) {
    const delay = context.createDelay(4); delay.delayTime.value = preset.delay * i;
    const gain = context.createGain(); gain.gain.value = 0.7 * preset.wet * preset.feedback ** (i - 1);
    source.connect(delay); delay.connect(gain); gain.connect(context.destination);
  }
  source.start();
  return encodeRecordingWav(await context.startRendering());
}