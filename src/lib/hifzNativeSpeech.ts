import { registerPlugin, type PluginListenerHandle } from '@capacitor/core';

interface SpeechEvent { text?: string; final?: boolean; error?: number }
export interface HifzSpeechBridge {
  available(): Promise<{ available: boolean; sharedRecording?: boolean }>;
  start(options?: { record?: boolean; preferOffline?: boolean; background?: boolean; onDevice?: boolean }): Promise<void>;
  finishRecording?(): Promise<{ data?: string; mime?: string }>;
  stop(): Promise<void>;
  addListener(event: 'result', callback: (event: SpeechEvent) => void): Promise<PluginListenerHandle>;
}
const bridge = registerPlugin<HifzSpeechBridge>('HifzSpeech');
// Set only when the default recognizer heard words through the shared stream after the on-device one failed
// (tablets): such devices start with it directly. Phones succeed on-device and never set it.
const SHARED_DEFAULT_KEY = 'hifz-shared-default-recognizer';
const readSharedDefault = () => { try { return localStorage.getItem(SHARED_DEFAULT_KEY) === '1'; } catch { return false; } };
const writeSharedDefault = (on: boolean) => { try { if (on) localStorage.setItem(SHARED_DEFAULT_KEY, '1'); else localStorage.removeItem(SHARED_DEFAULT_KEY); } catch { /* ignore */ } };

export async function startNativeHifzSpeech(
  onText: (text: string) => void,
  onError: (message: string) => void,
  native: HifzSpeechBridge = bridge,
  options: { record?: boolean; onRecordingDropped?: () => void; silenceMs?: number; backgroundMs?: number } = {},
): Promise<() => Promise<void>> {
  if (!(await native.available()).available) {
    throw new Error('Le service de reconnaissance vocale Android est absent sur cette console. Activez ou installez un service vocal compatible avec l’arabe.');
  }
  let stopped = false;
  let committed = '';
  let emptySessions = 0;
  let transientErrors = 0;
  // Online recognition first (works on every phone); offline only when the network is gone.
  const isOffline = () => typeof navigator !== 'undefined' && navigator.onLine === false;
  const startOptions = { record: !!options.record, preferOffline: !!options.record || isOffline(), background: false, onDevice: !readSharedDefault() };
  // Recording shares one capture that only on-device recognition accepts, so it stays offline.
  let timer: ReturnType<typeof setTimeout> | undefined;
  let listener: PluginListenerHandle | undefined;
  let heard = false;
  let silenceTimer: ReturnType<typeof setTimeout> | undefined;
  let backgroundTimer: ReturnType<typeof setTimeout> | undefined;
  // The shared capture needs the on-device Arabic model; when it is missing or stays silent,
  // keep the word tracking alive with Android's own microphone (recording keeps what was captured).
  // Second shared-stream attempt (as on 3 December, when the tablet worked): Android's default recognizer
  // fed by the same capture. Reached only when the on-device recognizer failed or stayed silent.
  const trySharedDefault = () => {
    if (!startOptions.record || heard || stopped || !startOptions.onDevice) return false;
    clearTimeout(silenceTimer);
    startOptions.onDevice = false;
    emptySessions = 0; transientErrors = 0;
    restart();
    silenceTimer = setTimeout(() => { dropRecording(); }, options.silenceMs ?? 9000);
    return true;
  };
  const dropRecording = () => {
    if (!startOptions.record || heard || stopped) return false;
    clearTimeout(silenceTimer);
    if (!startOptions.onDevice) writeSharedDefault(false);
    startOptions.record = false;
    startOptions.preferOffline = isOffline();
    // Keep recording in the background with our own capture; if Android then hears nothing, tracking wins.
    startOptions.background = true;
    backgroundTimer = setTimeout(() => {
      if (heard || stopped) return;
      startOptions.background = false;
      restart();
    }, options.backgroundMs ?? 7000);
    emptySessions = 0; transientErrors = 0;
    options.onRecordingDropped?.();
    restart();
    return true;
  };
  const stop = async () => {
    stopped = true;
    clearTimeout(timer); clearTimeout(silenceTimer); clearTimeout(backgroundTimer);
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
      if (startOptions.record && !heard && [3, 5, 10, 12, 13].includes(event.error) && (trySharedDefault() || dropRecording())) return;
      // Background capture running and the recognizer goes silent or busy: release it, tracking wins.
      if (startOptions.background && [3, 5, 6, 7, 8].includes(event.error)) {
        clearTimeout(backgroundTimer); startOptions.background = false; emptySessions = 0; restart(); return;
      }
      if ((event.error === 6 || event.error === 7) && ++emptySessions < 3) { restart(); return; }
      if ((event.error === 6 || event.error === 7) && (trySharedDefault() || dropRecording())) return;
      // Offline language pack missing: retry online when the network allows it.
      if ((event.error === 12 || event.error === 13) && startOptions.preferOffline && !isOffline()) { startOptions.preferOffline = false; restart(); return; }
      if (event.error === 12 || event.error === 13) {
        fail('La reconnaissance arabe hors ligne n’est pas installée sur ce téléphone. Connectez-vous une fois à Internet, puis dans Paramètres Android › Google › Reconnaissance vocale (ou « Langues hors ligne »), téléchargez l’arabe.');
        return;
      }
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
    if (text && !heard && startOptions.record && !startOptions.onDevice) writeSharedDefault(true);
    if (text) { heard = true; clearTimeout(silenceTimer); emptySessions = 0; transientErrors = 0; onText([committed, text].filter(Boolean).join(' ')); }
    if (event.final) {
      committed = [committed, text].filter(Boolean).join(' ');
      restart();
    }
  });
  try { await native.start(startOptions); }
  catch (error) { await stop(); throw error; }
  if (startOptions.record) silenceTimer = setTimeout(() => { if (!trySharedDefault()) dropRecording(); }, options.silenceMs ?? 9000);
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
