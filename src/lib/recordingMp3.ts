import { Mp3Encoder } from '@breezystack/lamejs';

type PcmAudio = Pick<AudioBuffer, 'numberOfChannels' | 'length' | 'sampleRate' | 'getChannelData'>;

/** Encode actual MP3 frames, including the encoder's final buffered samples. */
export async function encodeRecordingMp3(audio: PcmAudio): Promise<Blob> {
  const channels = Math.min(2, audio.numberOfChannels);
  const encoder = new Mp3Encoder(channels, audio.sampleRate, 128);
  const pcm = Array.from({ length: channels }, (_, channel) => audio.getChannelData(channel));
  const chunks: ArrayBuffer[] = [];
  const append = (bytes: Uint8Array) => {
    if (bytes.length) chunks.push(new Uint8Array(bytes).buffer);
  };
  const samples = (data: Float32Array, start: number, end: number) => Int16Array.from(data.subarray(start, end), value => {
    const clamped = Math.max(-1, Math.min(1, value));
    return Math.round(clamped * (clamped < 0 ? 32768 : 32767));
  });
  for (let offset = 0; offset < audio.length; offset += 1152) {
    const end = Math.min(audio.length, offset + 1152);
    append(encoder.encodeBuffer(samples(pcm[0], offset, end), channels === 2 ? samples(pcm[1], offset, end) : undefined));
    // Let the reading screen remain responsive during longer local conversions.
    if (offset % (1152 * 64) === 0) await new Promise(resolve => setTimeout(resolve, 0));
  }
  append(encoder.flush());
  return new Blob(chunks, { type: 'audio/mpeg' });
}

/** Post-recording only; never acquire or change the microphone. */
export async function recordingToMp3(blob: Blob): Promise<Blob> {
  if (blob.type === 'audio/mpeg' || blob.type === 'audio/mp3') return blob;
  const decoder = new AudioContext();
  let audio: AudioBuffer;
  try { audio = await decoder.decodeAudioData(await blob.arrayBuffer()); }
  finally { await decoder.close(); }
  return encodeRecordingMp3(audio);
}

export function recordingMp3Filename(filename: string, effect = 'none'): string {
  return `${filename.replace(/\.[^.]+$/, '')}${effect === 'none' ? '' : `-${effect}`}.mp3`;
}