import { readFileSync } from 'node:fs';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { HifzCorpus } from '@/lib/hifzPlan';

const speech = vi.hoisted(() => {
  const state = { current: null as null | { onresult?: (event: unknown) => void; onaudiostart?: () => void } };
  class Recognition {
    onresult?: (event: unknown) => void;
    onaudiostart?: () => void;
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
  localStorage.clear();
  localStorage.setItem('hifz-record-audio', '1');
  Object.defineProperty(navigator, 'userAgent', { configurable: true, value: 'Mozilla/5.0 (Linux; Android 14) Chrome/120 Mobile' });
  Object.defineProperty(navigator, 'mediaDevices', { configurable: true, value: { getUserMedia } });
  vi.stubGlobal('MediaRecorder', class { static isTypeSupported() { return true; } });
  HTMLElement.prototype.scrollIntoView = vi.fn();
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

it('navigateur Android : sans signal d’écoute, l’enregistrement démarre aux premiers mots suivis', async () => {
  getUserMedia.mockResolvedValue({ getTracks: () => [] });
  render(<MemoryRouter initialEntries={['/hifz?surah=2&page=2']}><HifzControl /></MemoryRouter>);
  const start = screen.getByRole('button', { name: 'Commencer' });
  await waitFor(() => expect(start).toBeEnabled());
  fireEvent.click(start);
  await screen.findByRole('button', { name: 'Terminer' });
  expect(getUserMedia).not.toHaveBeenCalled();
  const result = Object.assign([{ transcript: 'الم' }], { isFinal: false });
  act(() => speech.current?.onresult?.({ resultIndex: 0, results: [result] }));
  await waitFor(() => expect(getUserMedia).toHaveBeenCalledTimes(1));
});


const openPage = async () => {
  getUserMedia.mockResolvedValue({ getTracks: () => [] });
  render(<MemoryRouter initialEntries={['/hifz?surah=2&page=2']}><HifzControl /></MemoryRouter>);
  const start = screen.getByRole('button', { name: 'Commencer' });
  await waitFor(() => expect(start).toBeEnabled());
  fireEvent.click(start);
  await screen.findByRole('button', { name: 'Terminer' });
};
const say = () => act(() => speech.current?.onresult?.({ resultIndex: 0, results: [Object.assign([{ transcript: 'الم' }], { isFinal: false })] }));

it('navigateur Android : l’enregistrement démarre dès que le micro écoute, avant le premier mot, et une seule fois', async () => {
  await openPage();
  expect(getUserMedia).not.toHaveBeenCalled();
  act(() => speech.current?.onaudiostart?.());
  expect(getUserMedia).toHaveBeenCalledTimes(1);
  act(() => speech.current?.onaudiostart?.());
  say();
  expect(getUserMedia).toHaveBeenCalledTimes(1);
});

it('navigateur Android : un téléphone où l’enregistrement anticipé a bloqué le suivi garde l’ancien ordre', async () => {
  localStorage.setItem('hifz-early-recorder-blocked', '1');
  await openPage();
  act(() => speech.current?.onaudiostart?.());
  expect(getUserMedia).not.toHaveBeenCalled();
  say();
  await waitFor(() => expect(getUserMedia).toHaveBeenCalledTimes(1));
});
