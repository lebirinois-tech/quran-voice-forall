# Hifz presentation
- Mushaf headers show the full surah name on the right and the memorization microphone on the physical left; omit compact audio detection there to keep the title readable.
- Reader memorization uses one top microphone entry into VerseSelectionActions for passage practice, range setup and review; omit bottom memorization shortcuts to avoid duplicate menus.
- Reader passage memorization embeds the existing Hifz engine with a compact end toolbar; explicitly kept ranges/audio share one IndexedDB-backed marker and replay store across Pages and Verses, without changing native microphone behavior.
- RecordingEffectsPlayer applies local post-recording effects and exports true MP3 copies with the bundled encoder; its optional keep callback receives the processed MP3, while embedded memorization keeps it without a second download. Preserve originals and never touch microphone capture or scores.
- HifzMushafPage uses bundled official Medina rows and measured font fitting; never reflow Quran words to fit a screen.
- Spoken detection uses a separate spelling index, preserves ambiguous choices, and navigates using the result's own surah, verse and page.
- Hifz Mushaf pages keep a book-like aspect ratio and centre short lines (pages 1–2, surah endings) so words stay grouped for visual memorization.
- HifzMushafPage refits the font after every render and on font loads, because revealed words and thematic bands widen lines and overflowed the frame on TV.
