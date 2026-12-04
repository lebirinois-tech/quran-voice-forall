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
vi.mock('@capacitor/core', () => ({ Capacitor: { getPlatform: () => 'android' } }));
vi.mock('@/lib/hifzNativeSpeech', () => ({ startNativeHifzSpeech: vi.fn(), nativeSharedRecordingAvailable: vi.fn(async () => false), finishNativeHifzRecording: vi.fn(async () => null) }));
vi.mock('@/components/HifzMushafPage', () => ({ HifzMushafPage: () => null }));
vi.mock('@/components/HifzPlanDashboard', () => ({ HifzPlanDashboard: () => null }));
vi.mock('@/components/RecitationDetector', () => ({ RecitationDetector: () => null }));
vi.mock('@/lib/hifzPlan', async importOriginal => {
  const actual = await importOriginal<typeof import('@/lib/hifzPlan')>();
  return { ...actual, loadHifzCorpus: async () => JSON.parse(readFileSync('public/data/quran-hafs-fr.json', 'utf8')) };
});
vi.mock('@/hooks/useHafsMedinaWordLines', () => ({ loadMedinaPages: async () => JSON.parse(readFileSync('public/data/hafs-medina-word-lines.json', 'utf8')) }));
import HifzControl from './HifzControl';

const getUserMedia = vi.fn();
beforeEach(() => {
  vi.clearAllMocks();
  localStorage.setItem('hifz-record-audio', '0');
  Object.defineProperty(navigator, 'mediaDevices', { configurable: true, value: { getUserMedia } });
  vi.stubGlobal('MediaRecorder', class { static isTypeSupported() { return true; } });
  HTMLElement.prototype.scrollIntoView = vi.fn();
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

it('Android uses recognition alone and saves the first 100% result with its review history', async () => {
  render(<MemoryRouter initialEntries={['/hifz?surah=2&page=2']}><HifzControl /></MemoryRouter>);
  const start = screen.getByRole('button', { name: 'Commencer' });
  await waitFor(() => expect(start).toBeEnabled());
  fireEvent.click(start);
  const corpus = JSON.parse(readFileSync('public/data/quran-hafs-fr.json', 'utf8')) as HifzCorpus;
  const transcript = corpus['2'].arabic.filter(v => v.numberInSurah <= 5).map(v => v.text).join(' ');
  const result = Object.assign([{ transcript }], { isFinal: true });
  await screen.findByRole('button', { name: 'Terminer' });
  act(() => speech.current?.onresult?.({ resultIndex: 0, results: [result] }));
  fireEvent.click(await screen.findByRole('button', { name: 'Enregistrer la révision' }));
  expect(getUserMedia).not.toHaveBeenCalled();
  expect(plan.save).toHaveBeenCalledWith(expect.objectContaining({
    ranges: [{ surah: 2, from: 1, to: 5 }], status: 'memorized', history: [expect.objectContaining({ score: 100, grade: 5 })],
  }));
});

it('a session with no recognized words cannot save a false zero-percent review', async () => {
  render(<MemoryRouter initialEntries={['/hifz?surah=2&page=2']}><HifzControl /></MemoryRouter>);
  const start = screen.getByRole('button', { name: 'Commencer' });
  await waitFor(() => expect(start).toBeEnabled());
  fireEvent.click(start);
  fireEvent.click(await screen.findByRole('button', { name: 'Terminer' }));
  expect(plan.save).not.toHaveBeenCalled();
  expect(plan.review).not.toHaveBeenCalled();
  expect(screen.queryByRole('button', { name: 'Enregistrer la révision' })).toBeNull();
});