export type HifzInputMode = 'speech' | 'native' | 'dictation' | 'none';

/**
 * Which engine feeds the memorization follow-along on this device.
 * The APK keeps its own Android speech service; a browser with the standard engine uses it;
 * iPhone / iPad Safari, which exposes no engine at all, falls back to keyboard dictation.
 */
export function hifzInputMode(o: {
  speechRecognition: boolean;
  capacitorAndroid: boolean;
  appleTouch: boolean;
}): HifzInputMode {
  if (o.capacitorAndroid) return 'native';
  if (o.speechRecognition) return 'speech';
  if (o.appleTouch) return 'dictation';
  return 'none';
}

/**
 * Android grants the microphone to one consumer at a time. In the browser (never in the APK,
 * where one native capture feeds both), a recorder that silences recognition must be dropped
 * so the words can be followed again.
 */
export function shouldReleaseRecordingForTracking(o: {
  capacitorAndroid: boolean;
  androidBrowser: boolean;
  recordAudio: boolean;
  heard: boolean;
}): boolean {
  return o.androidBrowser && !o.capacitorAndroid && o.recordAudio && !o.heard;
}
