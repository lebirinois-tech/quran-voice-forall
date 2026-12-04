# Hifz data and recording
- Hifz page words come from official bundled rows and keep page endpoints in saved plans, so split verses cannot expand a page review.
- Compatible Hifz recordings retain a 1.5-second tail and flush before stop; do not introduce concurrent Android capture or score sessions without recognized words.- Hifz best attempt (score + recording) per passage lives in IndexedDB via hifzBest; replaced only by a higher score, so learners can replay their best recitation offline.

- In the APK on Android 13+, Hifz recording uses one native AudioRecord capture piped to SpeechRecognizer (EXTRA_AUDIO_SOURCE) and returned as WAV; Android allows one microphone consumer, so never add a parallel web recorder there.
- Native Hifz recording with shared capture always requests on-device (PREFER_OFFLINE) recognition: Android's online recognizer ignores EXTRA_AUDIO_SOURCE, which blanked word tracking while recording.
- After the shared stream is dropped, the native plugin keeps its own capture as a background recording (start option `background`); if Android then hears nothing for ~7 s, the capture is released, because tracking wins over recording.
- When the shared native capture gets no words (on-device Arabic model missing, error 3/5/10/12/13 or ~9 s of silence), drop the shared stream and keep tracking with Android's own microphone; tracking wins over recording.
- Shared-capture Hifz recording on Android 13+ uses createOnDeviceSpeechRecognizer when available (default fallback otherwise) and requests the Arabic model download once on error 12/13: some phones' default voice service ignores EXTRA_AUDIO_SOURCE, which blanked tracking while recording.
