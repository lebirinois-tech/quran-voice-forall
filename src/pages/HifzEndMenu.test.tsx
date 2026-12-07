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
