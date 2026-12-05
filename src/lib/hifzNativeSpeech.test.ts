import { afterEach, describe, expect, it, vi } from 'vitest';
import { startNativeHifzSpeech, type HifzSpeechBridge } from './hifzNativeSpeech';

function fakeBridge() {
  let emit: (event: { text?: string; final?: boolean; error?: number }) => void = () => undefined;
  const remove = vi.fn(async () => undefined);
  const bridge: HifzSpeechBridge = {
    available: vi.fn(async () => ({ available: true })),
    start: vi.fn(async () => undefined), stop: vi.fn(async () => undefined),
    addListener: vi.fn(async (_, callback) => { emit = callback; return { remove }; }),
  };
  return { bridge, remove, emit: (event: Parameters<typeof emit>[0]) => emit(event) };
}
afterEach(() => { vi.useRealTimers(); localStorage.clear(); });
describe('Reconnaissance vocale Android', () => {
  it('ne tente pas la WebView ni le micro si le service Android est absent', async () => {
    const { bridge } = fakeBridge();
    vi.mocked(bridge.available).mockResolvedValue({ available: false });
    await expect(startNativeHifzSpeech(vi.fn(), vi.fn(), bridge)).rejects.toThrow('service de reconnaissance vocale');
    expect(bridge.start).not.toHaveBeenCalled();
  });
  it('remplace les résultats provisoires sans répéter les mots et conserve les phrases finales', async () => {
    vi.useFakeTimers();
    const f = fakeBridge(), onText = vi.fn();
    const stop = await startNativeHifzSpeech(onText, vi.fn(), f.bridge);
    f.emit({ text: 'بسم' });
    f.emit({ text: 'بسم الله' });
    f.emit({ text: 'بسم الله', final: true });
    await vi.advanceTimersByTimeAsync(400);
    f.emit({ text: 'الرحمن الرحيم', final: true });
    expect(onText.mock.calls.map(c => c[0])).toEqual(['بسم', 'بسم الله', 'بسم الله', 'بسم الله الرحمن الرحيم']);
    expect(f.bridge.start).toHaveBeenCalledTimes(2);
    await stop();
  });
  it('relance la reconnaissance après une erreur passagère au lieu de s’arrêter', async () => {
    vi.useFakeTimers();
    const f = fakeBridge(), onError = vi.fn();
    const stop = await startNativeHifzSpeech(vi.fn(), onError, f.bridge);
    f.emit({ error: 5 });
    await vi.advanceTimersByTimeAsync(400);
    expect(onError).not.toHaveBeenCalled();
    expect(f.bridge.start).toHaveBeenCalledTimes(2);
    await stop();
  });
  it('arrête les relances et libère les écouteurs lors de Terminer', async () => {
    vi.useFakeTimers();
    const f = fakeBridge(), onText = vi.fn();
    const stop = await startNativeHifzSpeech(onText, vi.fn(), f.bridge);
    f.emit({ text: 'بسم الله', final: true });
    await stop();
    await vi.advanceTimersByTimeAsync(1000);
    f.emit({ text: 'résultat tardif' });
    expect(f.bridge.start).toHaveBeenCalledTimes(1);
    expect(onText).toHaveBeenCalledTimes(1);
    expect(f.remove).toHaveBeenCalledTimes(1);
  });
  it('signale le refus du microphone sans boucle de relance', async () => {
    const f = fakeBridge(), onError = vi.fn();
    await startNativeHifzSpeech(vi.fn(), onError, f.bridge);
    f.emit({ error: 9 });
    expect(onError).toHaveBeenCalledWith('Autorisez le microphone dans les réglages Android de l’application.');
    expect(f.remove).toHaveBeenCalledTimes(1);
  });
  it('signale un micro silencieux après trois essais plutôt que rester bloqué', async () => {
    vi.useFakeTimers();
    const f = fakeBridge(), onError = vi.fn();
    await startNativeHifzSpeech(vi.fn(), onError, f.bridge);
    for (let i = 0; i < 3; i++) { f.emit({ error: 6 }); await vi.advanceTimersByTimeAsync(400); }
    expect(f.bridge.start).toHaveBeenCalledTimes(3);
    expect(onError).toHaveBeenCalledWith(expect.stringContaining('Aucune voix détectée'));
  });
  it('garde le suivi des mots si la reconnaissance arabe locale manque pendant l’enregistrement', async () => {
    vi.useFakeTimers();
    const f = fakeBridge(), onError = vi.fn(), onRecordingDropped = vi.fn();
    await startNativeHifzSpeech(vi.fn(), onError, f.bridge, { record: true, onRecordingDropped });
    expect(f.bridge.start).toHaveBeenLastCalledWith(expect.objectContaining({ record: true, preferOffline: true }));
    f.emit({ error: 13 });
    await vi.advanceTimersByTimeAsync(400);
    // Second attempt first (tablets): default recognizer, same shared recording.
    expect(f.bridge.start).toHaveBeenLastCalledWith(expect.objectContaining({ record: true, onDevice: false }));
    expect(onRecordingDropped).not.toHaveBeenCalled();
    f.emit({ error: 13 });
    await vi.advanceTimersByTimeAsync(400);
    expect(onRecordingDropped).toHaveBeenCalledTimes(1);
    expect(onError).not.toHaveBeenCalled();
    expect(f.bridge.start).toHaveBeenLastCalledWith(expect.objectContaining({ record: false }));
  });
  it('libère le micro partagé si aucun mot n’arrive pendant l’enregistrement', async () => {
    vi.useFakeTimers();
    const f = fakeBridge(), onRecordingDropped = vi.fn();
    await startNativeHifzSpeech(vi.fn(), vi.fn(), f.bridge, { record: true, onRecordingDropped, silenceMs: 1000 });
    await vi.advanceTimersByTimeAsync(1400);
    expect(f.bridge.start).toHaveBeenLastCalledWith(expect.objectContaining({ record: true, onDevice: false }));
    await vi.advanceTimersByTimeAsync(1400);
    expect(onRecordingDropped).toHaveBeenCalledTimes(1);
    expect(f.bridge.start).toHaveBeenLastCalledWith(expect.objectContaining({ record: false }));
  });
  it('conserve l’enregistrement partagé dès que des mots sont reconnus', async () => {
    vi.useFakeTimers();
    const f = fakeBridge(), onRecordingDropped = vi.fn();
    await startNativeHifzSpeech(vi.fn(), vi.fn(), f.bridge, { record: true, onRecordingDropped, silenceMs: 1000 });
    f.emit({ text: 'بسم الله' });
    await vi.advanceTimersByTimeAsync(2000);
    f.emit({ error: 13 });
    expect(onRecordingDropped).not.toHaveBeenCalled();
  });
  it('garde l’enregistrement en arrière-plan quand le suivi passe au micro Android, puis le libère si rien n’est entendu', async () => {
    vi.useFakeTimers();
    const f = fakeBridge();
    const stop = await startNativeHifzSpeech(vi.fn(), vi.fn(), f.bridge, { record: true, silenceMs: 1000, backgroundMs: 2000 });
    await vi.advanceTimersByTimeAsync(2400);
    expect(vi.mocked(f.bridge.start).mock.calls.at(-1)?.[0]).toMatchObject({ record: false, background: true });
    await vi.advanceTimersByTimeAsync(2400);
    expect(vi.mocked(f.bridge.start).mock.calls.at(-1)?.[0]).toMatchObject({ record: false, background: false });
    await stop();
  });
  it('continue l’enregistrement en arrière-plan quand les mots sont reconnus', async () => {
    vi.useFakeTimers();
    const f = fakeBridge();
    const stop = await startNativeHifzSpeech(vi.fn(), vi.fn(), f.bridge, { record: true, silenceMs: 1000, backgroundMs: 2000 });
    await vi.advanceTimersByTimeAsync(2400);
    f.emit({ text: 'بسم الله' });
    await vi.advanceTimersByTimeAsync(2400);
    expect(vi.mocked(f.bridge.start).mock.calls.at(-1)?.[0]).toMatchObject({ background: true });
    await stop();
  });
  it('commence par la reconnaissance intégrée au téléphone avec l’enregistrement partagé', async () => {
    const f = fakeBridge();
    await startNativeHifzSpeech(vi.fn(), vi.fn(), f.bridge, { record: true });
    expect(f.bridge.start).toHaveBeenCalledWith(expect.objectContaining({ record: true, onDevice: true }));
  });
  it('retient la seconde tentative quand elle entend des mots, et y renonce si elle échoue ensuite', async () => {
    vi.useFakeTimers();
    let f = fakeBridge();
    let stop = await startNativeHifzSpeech(vi.fn(), vi.fn(), f.bridge, { record: true, silenceMs: 1000 });
    f.emit({ error: 13 });
    await vi.advanceTimersByTimeAsync(400);
    f.emit({ text: 'بسم الله' });
    await stop();
    f = fakeBridge();
    stop = await startNativeHifzSpeech(vi.fn(), vi.fn(), f.bridge, { record: true, silenceMs: 1000 });
    expect(f.bridge.start).toHaveBeenLastCalledWith(expect.objectContaining({ record: true, onDevice: false }));
    await vi.advanceTimersByTimeAsync(1400);
    expect(f.bridge.start).toHaveBeenLastCalledWith(expect.objectContaining({ record: false }));
    await stop();
    f = fakeBridge();
    await startNativeHifzSpeech(vi.fn(), vi.fn(), f.bridge, { record: true });
    expect(f.bridge.start).toHaveBeenLastCalledWith(expect.objectContaining({ onDevice: true }));
  });
});
