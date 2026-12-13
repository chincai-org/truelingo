# Third-party notices

TrueLingo source code is licensed under the GNU General Public License,
version 3 or later. The full text is in `LICENSE`. The following third-party
data and media keep their own licenses.

## KanjiVG

- Files: `public/media/kanjivg/*.svg`
- Author: Ulrich Apel and KanjiVG contributors
- Source: https://kanjivg.tagaini.net/
- License: Creative Commons Attribution-ShareAlike 3.0 Unported
  (CC BY-SA 3.0), https://creativecommons.org/licenses/by-sa/3.0/
- Use: stroke-order diagrams for the built-in Foundation Kanji collection.
  The SVG copyright headers are preserved unchanged.

## KANJIDIC2

- Derived data: readings, meanings, stroke counts, and classical radicals in
  `src/content/builtin/kanji-foundation.ts` and the Foundation Kanji
  collection metadata.
- Author: Electronic Dictionary Research and Development Group (EDRDG)
- Source: https://www.edrdg.org/wiki/index.php/KANJIDIC_Project
- License: Creative Commons Attribution-ShareAlike 4.0 International
  (CC BY-SA 4.0), https://creativecommons.org/licenses/by-sa/4.0/
- Use: the derived kanji records are distributed under CC BY-SA 4.0. The
  KANJIDIC2 XML file itself is not included in this repository.

## eSpeak NG speech engine

- Files: generated into `public/synth/` by `npm run build:synth`, which copies
  `espeak-ng.wasm`, the packed dictionaries, and the license from the
  `@spelling-creator/spellophone` package. Generated files are not committed.
- Author: eSpeak NG contributors; WebAssembly build by Spelling Creator.
- Source: https://github.com/espeak-ng/espeak-ng and
  https://github.com/Spelling-Creator/spellophone
- License: GNU General Public License, version 3 or later
  (GPL-3.0-or-later). `public/synth/LICENSE-espeak-ng.txt` is generated beside
  the engine so the license ships with the binary.
- Use: on-device pronunciation for built-in and imported text. No network
  request is made while speaking, and no audio is stored outside the browser.
- Changes: only the dictionaries named by `SYNTH_LANGUAGES` are copied, and the
  data manifest is filtered to match. The engine binary is unmodified.

## Material Icons

- File: the speaker icon path in `src/features/dictionary/view.ts`.
- Author: Google LLC and Material Design contributors.
- Source: https://github.com/google/material-design-icons
- License: Apache License 2.0,
  https://www.apache.org/licenses/LICENSE-2.0
- Use: the pronunciation button in the local dictionary. The icon is inlined so
  the application needs no icon font or network request.

## TrueKana JLPT decks

- Files: `src/content/builtin/jlpt/*.json`
- Source: the original TrueKana repository
- License: no license file was included with the source archive. The repository
  owner confirmed that redistribution is permitted. The decks are migrated
  unchanged and are not covered by the GPL license.
