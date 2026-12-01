import { afterEach, expect, it, vi } from 'vitest';
import { finishHifzRecording } from './hifzRecording';
afterEach(() => vi.useRealTimers());
it('keeps recording for 1.5 seconds after finishing, then flushes before stopping', () => {
  vi.useFakeTimers();
  const calls: string[] = [];
  const recorder = { state: 'recording' as const, requestData: () => calls.push('flush'), stop: () => calls.push('stop') };
  finishHifzRecording(recorder, () => calls.push('done'));
  vi.advanceTimersByTime(1499);
  expect(calls).toEqual([]);
  vi.advanceTimersByTime(1);
  expect(calls).toEqual(['flush', 'stop', 'done']);
});
it('cleanup cancels the tail and releases the recorder exactly once', () => {
  vi.useFakeTimers();
  const stop = vi.fn();
  const close = finishHifzRecording({ state: 'recording', requestData: vi.fn(), stop }, vi.fn());
  close(); vi.advanceTimersByTime(1500); close();
  expect(stop).toHaveBeenCalledTimes(1);
});