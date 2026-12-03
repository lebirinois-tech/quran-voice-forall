import { registerPlugin, type PluginListenerHandle } from '@capacitor/core';

interface SpeechEvent { text?: string; final?: boolean; error?: number }
export interface HifzSpeechBridge {
  available(): Promise<{ available: boolean; sharedRecording?: boolean }>;
  start(options?: { record?: boolean; preferOffline?: boolean }): Promise<void>;
  finishRecording?(): Promise<{ data?: string; mime?: string }>;
  stop(): Promise<void>;
  addListener(event: 'result', callback: (event: SpeechEvent) => void): Promise<PluginListenerHandle>;
}
const bridge = registerPlugin<HifzSpeechBridge>('HifzSpeech');

export async function startNativeHifzSpeech(
  onText: (text: string) => void,
  onError: (message: string) => void,
  native: HifzSpeechBridge = bridge,
  options: { record?: boolean } = {},
): Promise<() => Promise<void>> {
  if (!(await native.available()).available) {
    throw new Error('Le service de reconnaissance vocale Android est absent sur cette console. Activez ou installez un service vocal compatible avec l’arabe.');
  }
  let stopped = false;
  let committed = '';
  let emptySessions = 0;
  let transientErrors = 0;
  // Online recognition first (works on every phone); offline only when the network is gone.
  const startOptions = { ...options, preferOffline: !!options.record || (typeof navigator !== 'undefined' && navigator.onLine === false) };
  // Recording shares one capture that only on-device recognition accepts, so it stays offline.
  let timer: ReturnType<typeof setTimeout> | undefined;
  let listener: PluginListenerHandle | undefined;
  const stop = async () => {
    stopped = true;
    clearTimeout(timer);
    await listener?.remove();
    await native.stop();
  };
  const fail = (message: string) => {
    void stop().catch(() => undefined);
    onError(message);
  };
  const restart = () => {
    clearTimeout(timer);
    timer = setTimeout(() => {
      if (!stopped) void native.start(startOptions).catch(() => fail('Impossible d’accéder au microphone. Vérifiez son autorisation et son branchement.'));
    }, 400);
  };
  listener = await native.addListener('result', event => {
    if (stopped) return;
    if (event.error !== undefined) {
      if ((event.error === 6 || event.error === 7) && ++emptySessions < 3) { restart(); return; }
      // Offline language pack missing: retry online.
      if ((event.error === 12 || event.error === 13) && startOptions.preferOffline && !options.record) { startOptions.preferOffline = false; restart(); return; }
      // Busy/client/network/server hiccups are transient on phones: retry a few times.
      if ([1, 2, 4, 5, 8, 11].includes(event.error) && ++transientErrors < 4) {
        if ((event.error === 1 || event.error === 2) && !startOptions.preferOffline) startOptions.preferOffline = true;
        restart(); return;
      }
      fail(event.error === 9 ? 'Autorisez le microphone dans les réglages Android de l’application.'
        : event.error === 6 || event.error === 7 ? 'Aucune voix détectée. Vérifiez que le microphone est branché et utilisable par les applications.'
        : `La reconnaissance vocale Android s’est arrêtée (code ${event.error}). Vérifiez le microphone, le service vocal et la connexion Internet.`);
      return;
    }
    const text = event.text?.trim() ?? '';
    if (text) { emptySessions = 0; transientErrors = 0; onText([committed, text].filter(Boolean).join(' ')); }
    if (event.final) {
      committed = [committed, text].filter(Boolean).join(' ');
      restart();
    }
  });
  try { await native.start(startOptions); }
  catch (error) { await stop(); throw error; }
  return stop;
}

/** Whether this Android can share one microphone capture between recording and recognition (Android 13+). */
export async function nativeSharedRecordingAvailable(native: HifzSpeechBridge = bridge): Promise<boolean> {
  try { const r = await native.available(); return !!r.available && !!r.sharedRecording; } catch { return false; }
}

/** Stops the shared capture and returns the recitation as a WAV blob, if any was recorded. */
export async function finishNativeHifzRecording(native: HifzSpeechBridge = bridge): Promise<Blob | null> {
  if (!native.finishRecording) return null;
  const { data, mime } = await native.finishRecording();
  if (!data) return null;
  const bytes = Uint8Array.from(atob(data), c => c.charCodeAt(0));
  return new Blob([bytes], { type: mime ?? 'audio/wav' });
}
