import { readFileSync } from 'node:fs';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { HifzCorpus } from '@/lib/hifzPlan';

const speech = vi.hoisted(() => {
  const state = { current: null as null | { onresult?: (event: unknown) => void } };
  class Recognition {
    onresult?: (event: unknown) => void;
    constructor() { state.current = this; }
    start() {} stop() {} abort() {}
  }
  Object.defineProperty(window, 'SpeechRecognition', { configurable: true, value: Recognition });
  return state;
});
const plan = vi.hoisted(() => ({ entries: [], ready: true, save: vi.fn(() => true), review: vi.fn(() => true) }));
vi.mock('@/contexts/HifzPlanContext', () => ({ useHifzPlan: () => plan }));
vi.mock('@capacitor/core', () => ({ Capacitor: { getPlatform: () => 'web' } }));
vi.mock('@/lib/hifzNativeSpeech', () => ({ startNativeHifzSpeech: vi.fn(), nativeSharedRecordingAvailable: vi.fn(async () => false), finishNativeHifzRecording: vi.fn(async () => null) }));
vi.mock('@/lib/hifzBest', () => ({ getHifzBest: vi.fn(async () => undefined), putHifzBest: vi.fn(async () => undefined), deleteHifzBestAudio: vi.fn(async () => undefined), isBetterAttempt: () => false }));
vi.mock('@/lib/hifzKept', () => ({ saveHifzKept: vi.fn(async () => undefined) }));
vi.mock('@/components/HifzMushafPage', () => ({ HifzMushafPage: () => null }));
vi.mock('@/components/HifzPlanDashboard', () => ({ HifzPlanDashboard: () => null }));
vi.mock('@/components/RecitationDetector', () => ({ RecitationDetector: () => null }));
vi.mock('@/lib/recordingMp3', () => ({ recordingToMp3: vi.fn(async () => new Blob(['mp3'], { type: 'audio/mpeg' })), recordingMp3Filename: () => 'recitation.mp3' }));
vi.mock('@/lib/hifzPlan', async importOriginal => {
  const actual = await importOriginal<typeof import('@/lib/hifzPlan')>();
  return { ...actual, loadHifzCorpus: async () => JSON.parse(readFileSync('public/data/quran-hafs-fr.json', 'utf8')) };
});
vi.mock('@/hooks/useHafsMedinaWordLines', () => ({ loadMedinaPages: async () => JSON.parse(readFileSync('public/data/hafs-medina-word-lines.json', 'utf8')) }));
import HifzControl from './HifzControl';
import { saveHifzKept } from '@/lib/hifzKept';

class FakeRecorder {
  static isTypeSupported() { return true; }
  state = 'inactive';
  ondataavailable?: (e: { data: Blob }) => void;
  onstop?: () => void;
  start() { this.state = 'recording'; }
  requestData() { this.ondataavailable?.({ data: new Blob(['voix'], { type: 'audio/webm' }) }); }
  stop() { this.state = 'inactive'; this.onstop?.(); }
}

beforeEach(() => {
  vi.clearAllMocks();
  localStorage.setItem('hifz-record-audio', '1');
  Object.defineProperty(navigator, 'userAgent', { configurable: true, value: 'Mozilla/5.0 (Windows NT 10.0) Chrome/120' });
  Object.defineProperty(navigator, 'mediaDevices', { configurable: true, value: { getUserMedia: vi.fn(async () => ({ getTracks: () => [] })) } });
  vi.stubGlobal('MediaRecorder', FakeRecorder);
  URL.createObjectURL = vi.fn(() => 'blob:recitation');
  URL.revokeObjectURL = vi.fn();
  HTMLElement.prototype.scrollIntoView = vi.fn();
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); vi.useRealTimers(); });

it('à la fin de la plage récitée, le menu écouter / conserver / supprimer s’ouvre tout seul', async () => {
  render(<MemoryRouter initialEntries={['/hifz?surah=2&page=2']}><HifzControl /></MemoryRouter>);
  const start = screen.getByRole('button', { name: 'Commencer' });
  await waitFor(() => expect(start).toBeEnabled());
  fireEvent.click(start);
  await screen.findByRole('button', { name: 'Terminer' });
  await waitFor(() => expect(navigator.mediaDevices.getUserMedia).toHaveBeenCalled());
  const corpus = JSON.parse(readFileSync('public/data/quran-hafs-fr.json', 'utf8')) as HifzCorpus;
  const transcript = corpus['2'].arabic.filter(v => v.numberInSurah <= 5).map(v => v.text).join(' ');
  act(() => speech.current?.onresult?.({ resultIndex: 0, results: [Object.assign([{ transcript }], { isFinal: true })] }));
  const menu = await screen.findByRole('dialog', {}, { timeout: 4000 });
  expect(menu).toHaveTextContent('Fin de la récitation');
  expect(menu.querySelector('audio')).not.toBeNull();
  expect(screen.getByRole('button', { name: 'Conserver MP3' })).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Supprimer' }));
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
});

it('la plage sélectionnée dans le Mushaf démarre seule et conserve son MP3 avec ses références exactes', async () => {
  localStorage.setItem('hifz-record-audio', '0');
  const onClose = vi.fn();
  const ranges = [{ surah: 2, from: 142, to: 145 }];
  render(<MemoryRouter initialEntries={['/surah/2?page=22']}><HifzControl embedded={{ ranges, label: '2:142 — 2:145', view: 'pages', onClose }} /></MemoryRouter>);
  await screen.findByRole('button', { name: 'Terminer' }, { timeout: 4000 });
  await waitFor(() => expect(navigator.mediaDevices.getUserMedia).toHaveBeenCalledTimes(1));
  const corpus = JSON.parse(readFileSync('public/data/quran-hafs-fr.json', 'utf8')) as HifzCorpus;
  const transcript = corpus['2'].arabic.filter(v => v.numberInSurah >= 142 && v.numberInSurah <= 145).map(v => v.text).join(' ');
  act(() => speech.current?.onresult?.({ resultIndex: 0, results: [Object.assign([{ transcript }], { isFinal: true })] }));
  const keep = await screen.findByRole('button', { name: 'Conserver' });
  await waitFor(() => expect(keep).toBeEnabled(), { timeout: 4000 });
  expect(screen.getByRole('button', { name: 'Écouter l’enregistrement' })).toBeEnabled();
  expect(screen.getByRole('button', { name: 'Recommencer' })).toBeEnabled();
  fireEvent.click(keep);
  await waitFor(() => expect(saveHifzKept).toHaveBeenCalledWith(expect.objectContaining({
    ranges, score: 90, audio: expect.objectContaining({ type: 'audio/mpeg' }),
  })));
  expect(onClose).toHaveBeenCalledTimes(1);
  expect(localStorage.getItem('hifz-record-audio')).toBe('0');
});

it('fermer une plage sans mots reconnus ne conserve aucun faux résultat', async () => {
  const onClose = vi.fn();
  render(<MemoryRouter><HifzControl embedded={{ ranges: [{ surah: 2, from: 142, to: 145 }], label: '2:142 — 2:145', view: 'verses', onClose }} /></MemoryRouter>);
  fireEvent.click(await screen.findByRole('button', { name: 'Terminer' }, { timeout: 4000 }));
  expect(screen.getByRole('button', { name: 'Conserver' })).toBeDisabled();
  fireEvent.click(screen.getByRole('button', { name: 'Effacer et fermer' }));
  expect(saveHifzKept).not.toHaveBeenCalled();
  expect(onClose).toHaveBeenCalledTimes(1);
});
