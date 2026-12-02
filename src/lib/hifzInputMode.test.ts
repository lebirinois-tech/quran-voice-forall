import { expect, it } from 'vitest';
import { isAppleTouchDevice } from './appleDevice';
import { hifzInputMode, shouldReleaseRecordingForTracking } from './hifzInputMode';

it('choisit la diction clavier sur iPhone et la reconnaissance vocale ailleurs', () => {
  expect(hifzInputMode({ speechRecognition: false, capacitorAndroid: false, appleTouch: true })).toBe('dictation');
  expect(hifzInputMode({ speechRecognition: true, capacitorAndroid: false, appleTouch: false })).toBe('speech');
  expect(hifzInputMode({ speechRecognition: true, capacitorAndroid: true, appleTouch: false })).toBe('native');
  expect(hifzInputMode({ speechRecognition: false, capacitorAndroid: false, appleTouch: false })).toBe('none');
});

it('reconnaît un iPhone et un iPad récent sans confondre un ordinateur', () => {
  expect(isAppleTouchDevice('Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15', 5)).toBe(true);
  expect(isAppleTouchDevice('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15', 5)).toBe(true);
  expect(isAppleTouchDevice('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36', 0)).toBe(false);
  expect(isAppleTouchDevice('Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36', 5)).toBe(false);
});

it('libère le micro de l’enregistrement sur le navigateur Android quand aucun mot n’arrive', () => {
  expect(shouldReleaseRecordingForTracking({ capacitorAndroid: false, androidBrowser: true, recordAudio: true, heard: false })).toBe(true);
  expect(shouldReleaseRecordingForTracking({ capacitorAndroid: false, androidBrowser: true, recordAudio: true, heard: true })).toBe(false);
  expect(shouldReleaseRecordingForTracking({ capacitorAndroid: true, androidBrowser: true, recordAudio: true, heard: false })).toBe(false);
  expect(shouldReleaseRecordingForTracking({ capacitorAndroid: false, androidBrowser: true, recordAudio: false, heard: false })).toBe(false);
  expect(shouldReleaseRecordingForTracking({ capacitorAndroid: false, androidBrowser: false, recordAudio: true, heard: false })).toBe(false);
});
