# Architecture
- The installed PWA permits any screen orientation in its manifest; keep rotation under device control rather than locking the reader to portrait.
- Verse mode uses one fixed toolbar with native safe-area clearance and extra touch-tablet clearance; reserve matching reading space instead of adding floating status rows, to keep navigation visible without covering verses.
- Tafsir translation requires verified account JWTs via paidAiUser; tafsir-tts returns 410 for all generation requests, including older APKs, to prevent metered speech usage.
- Startup validates saved reciters through getSafeReciter rather than a separate allowlist; streaming and downloads share getReciterAudioUrl, Pages/Verses preserves voices within the same qiraat, and reciter changes clear the old paused source to prevent wrong-reciter playback.
- Full-surah reciters use exact verified recording catalogs and one offline blob per surah; without verified ayah timings, playback starts at verse 1 and precise verse stops, repetition and highlighting are unavailable.
- All iPhone install entry points use the shared PwaInstallContext dialog with localized native-browser steps; iOS exposes no programmatic home-screen installation prompt.
- Quran search derives word suggestions and complete-word occurrences from the bundled corpus through the shared quranSearch module; each result carries its own surah, verse and page so navigation never substitutes the first occurrence.
- Updates compare native installations only to the GitHub `latest` APK release version marker (legacy asset timestamp fallback), never to the web deployment; the singleton PWA registrar applies updates and the global monitor checks launch/foreground/online/5-minute intervals without reinstalling native bundles.
- APK updates open the release link with @capacitor/browser automatically once per detected build (notice action retries); Android TV boxes only completed downloads this way, while tap-only or WebView navigation failed.

- All Tafsir readers use the shared useTafsirSpeech hook with device voices only; wait for available voices and prefer a known male Arabic voice, without claiming pronunciation quality on untested devices.

- Verse-mode thematic tafsir resolves a contiguous same-theme run within one surah from the shared local index and displays every member's bundled text and tafsir; this avoids merging unrelated passages or presenting a single-verse analysis as a paragraph commentary.

- Les trois Mushafs pages utilisent les polices Unicode KFGQPC embarquées correspondant à Hafs, Warsh et Qaloun afin de préserver la géométrie Médine hors ligne.
- Le Mushaf Hafs utilise les coupures Médine officielles mot par mot des 604 pages ; le navigateur ne doit jamais recalculer ces coupures.
- Le coloriage thématique ne peut modifier les coupures de lignes : chaque suite de mots d'un même thème porte un aplat pastel continu et seuls les passages documentés sont colorés.
- Hafs, Warsh et Qaloun partagent le même index local de 6 236 références thématiques dérivé de QSAC CC BY 4.0 et la même palette propre à l’application, car le thème dépend du verset et non de sa graphie.
- Hafs (police KFGQPC) : U+06DF est remplacé par U+0652 à l'affichage, car le glyphe 06DF de cette police est un gros disque noir pleine largeur ; le 0652 de cette police est le petit zéro rond correct.
- The first-run reading mode is Pages Hafs, with a persistent Pages/Verses switch available inside the reader, so thematic Mushaf pages are immediately discoverable.
- Hafs Arabic text must come from the bundled Quran.com Uthmani corpus, shared with the packed Medina words; never overwrite it with Al Quran Cloud text or stale unversioned caches, because their tanween encoding displays false meem marks in our fonts.
- Surah opening rows are derived separately from official word rows; expand a single header slot when necessary instead of moving or dropping Quran words, so consistent openings preserve text integrity.
- The Android APK workflow runs on every push to main (plus manual dispatch) with cancel-in-progress concurrency, so each publish refreshes the latest release without manual requests.
- APK signing uses the committed stable keystore `signing/quran-acces.keystore` (alias `quran`), injected into the generated `android/app/build.gradle` by the workflow; never revert to per-runner debug keys, or Android rejects updates with a package conflict.

- Recitation stop locations and cross-surah passage progression use the shared recitationSession module; the audio hook owns the session and active surah while reader navigation follows it, so endpoints and repetition counters survive surah changes.

- Quran recitation reuses one attached HTMLAudioElement per hook lifetime; cancellable source loads and owned blob URLs prevent stale playback, while speed is applied at metadata/canplay or manual changes without enforcement timers.
- Both reader modes open the shared RecitationMenu from the top; navigation, scope, reciter, speed, repetition and offline downloads stay in that panel to avoid duplicate playback settings.
- Per-verse reciters stored in one named archive ZIP use archiveZipName in the shared URL resolver; this keeps streaming and offline downloads on the same verified files.
- Touch range selection is owned by SurahReader with explicit surah/verse endpoints; page remounts and companion pages share it so navigation cannot discard the first tap, and audio uses the existing recitation session.
- Hifz page selection resolves bundled corpus ranges and scrolls to the first pending page; this preserves exact page membership and cross-surah session progress.
- Hifz control uses the standard Web SpeechRecognition wherever it exists; simultaneous MediaRecorder capture runs only off Android, since Android's single-consumer mic let recording silence recognition; the native HifzSpeech bridge is only a fallback on Android when it is absent, such as TV boxes, since forcing it on phones broke recitation. Only 'not-allowed' ends a web session; other errors restart via onend.
- Hifz audio recording is a persisted user toggle (on by default except Android, where it is opt-in with a warning), so Keep/Delete playback stays reachable without silencing Android recognition by default.
