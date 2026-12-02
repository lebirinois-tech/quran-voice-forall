# Hifz data and recording
- Hifz page words come from official bundled rows and keep page endpoints in saved plans, so split verses cannot expand a page review.
- Compatible Hifz recordings retain a 1.5-second tail and flush before stop; do not introduce concurrent Android capture or score sessions without recognized words.- Hifz best attempt (score + recording) per passage lives in IndexedDB via hifzBest; replaced only by a higher score, so learners can replay their best recitation offline.

- In the APK on Android 13+, Hifz recording uses one native AudioRecord capture piped to SpeechRecognizer (EXTRA_AUDIO_SOURCE) and returned as WAV; Android allows one microphone consumer, so never add a parallel web recorder there.
