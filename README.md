# TrueLingo

TrueLingo is a free, framework-free, local-first language-learning platform.
Japanese and Russian are available now; the language-neutral core can support more.

For developers: TrueLingo builds as a static site with no account, backend, or mandatory remote service. Web builds use IndexedDB when available, a memory fallback otherwise, and a Service Worker for HTTP offline caching. The standalone `file://` build bundles its JavaScript and content, uses relative assets, and does not use a Service Worker; it uses IndexedDB when supported or session-only memory storage otherwise. Runtime, storage, and offline diagnostics are available in Settings.

This repository implements **Phases 0–11**: the repository audit, application
foundation, storage, content system, the JLPT deck migration (Japanese answer
checking, study sets, drilling UI, and scheduling), the offline runtime, the
generalized exercise/session engine, JSON/ZIP content imports,
Japanese learning categories, courses, dashboards, local statistics, advanced
kanji/media/reading/pronunciation aids, theme and responsive polish, audio
lifecycle fixes, and optional encrypted synchronization over WebDAV, Google
Drive, and Dropbox. Only publishing the `v0.2.0` release remains; the tag is
created locally and publication is left to the repository owner.

## Status

Implemented:

- Strict TypeScript project.
- Vite development and production builds.
- Shared framework-free bootstrap for web and standalone runtimes.
- Native hash router with parameters, query strings, and a 404 view.
- Application shell, navigation, loading state, and fatal-error state.
- Runtime configuration and storage initialization with memory fallback.
- Storage abstraction with IndexedDB and in-memory adapters.
- Versioned database schema (version 2), migrations, and twelve stores.
- Versioned JSON backup export, validation, merge, and replacement.
- Optional encrypted synchronization over WebDAV, Google Drive, and Dropbox:
  passphrase-derived AES-GCM payloads, PKCE OAuth for Dropbox and Google
  Identity Services for Drive, append-only delta segments, offline queue
  retention, conflicts that never overwrite silently, and deterministic
  review-history replay. See
  [`docs/SYNC.md`](docs/SYNC.md).
- Content manifest, validated collection/item models, registry, and async loader.
- Category-specific schemas for kana, kanji, vocabulary, grammar, conjugation,
  counters, sentences, reading, and custom items.
- Built-in content: full hiragana and katakana charts, katakana loanwords,
  small-tsu vocabulary, days of the week, numbers and counters, core grammar,
  conjugation, foundation sentences, reading passages, 20 Foundation Kanji, and
  the five migrated JLPT decks (5,321 cards).
- Russian curriculum: all 33 Cyrillic letters, numbers 0–1000, 526 core words,
  45 grammar points, 120 sentences, and 12 reading passages.
- CEFR-graded Russian vocabulary from A1 to C2 (5,364 words in six decks). A1–B2
  use SMARTool's CEFR-labelled lexicon; C1–C2 are frequency-banded from
  OpenRussian and the Leipzig Corpora Collection, excluding core-deck and basic
  corpus words. See [`docs/CONTENT-SOURCES.md`](docs/CONTENT-SOURCES.md).
- Seven Russian courses hold 65 lessons; 6,139 Russian items across 12
  collections bring the built-in total to 12,148 items in 29 collections.
- Foundation Kanji reference data sourced from KANJIDIC2 (readings, meanings,
  stroke counts, radicals, and known components) with KanjiVG stroke-order
  diagrams and per-item attribution.
- Item detail pages with category-specific reference fields, media, related
  items, and metadata.
- Canvas writing practice with an optional stroke-order guide. Practice is
  self-assessed; TrueLingo does not grade handwriting.
- Shared audio player with replay and 0.5×–1.5× speed controls. Media resolves
  built-in files and imported IndexedDB blobs, so imported audio works offline.
  Object URLs are created per resolved asset, and audio waits for play before
  requesting media data.
- Local dictionary search across installed content with Japanese script folding,
  category filters, and links into item detail pages. The index is cached and
  rebuilt only after content changes. Results with a reading offer on-device
  pronunciation; playback errors appear in a dismissible notice.
- Library collection pages show the same on-device pronunciation button for
  every listed item whose language supplies speakable text. The button is
  omitted when no reading is available, so kanji without a reading is never
  spoken as raw characters.
- Imported text-like media is gzip-compressed when that saves at least 10%.
  Already-compressed audio, video, and image formats keep their original bytes.
- Manifest-driven catalog plus on-demand collection loading for web builds;
  routes load only the collections they display, and standalone content stays
  bundled.
- Command-line content validation.
- Japanese language module with kana folding, romaji input, answer checking,
  verb and adjective conjugation, number/counter readings, and furigana parsing.
- Study sets with collection membership and review settings ported from the
  original implementation.
- Reusable exercise engine with typed, flashcard, multiple-choice, matching,
  fill-in-the-blank, cloze, translation, sentence-ordering, listening, dictation,
  audio and reading comprehension, writing, and recognition exercises.
- Ruby-rendered furigana for sentences and reading passages, with a show/hide
  control and local lookup for selected text on reading cards.
- Shadowing panel with reference playback, offline speech synthesis, and local
  MediaRecorder capture for manual comparison. Recordings are not scored,
  uploaded, or persisted.
- Bundled eSpeak NG voice for pronunciation without a system voice. The engine
  speaks the kana reading supplied by the content; device speech synthesis is
  the fallback when the offline engine cannot run.
- Pitch-accent references from imported vocabulary rendered as a labelled
  high/low contour; no accent data is generated.
- Study sessions with romaji-to-kana input, auto-submit, answer reveal, and
  review-pile tracking, plus a pure session manager for pause/resume, summaries,
  and missed-item retry.
- SRS and fixed-review scheduling ported from the original SQL, including retry delays and deferred next-session reviews.
- Five built-in courses with twenty declarative lessons that reference shared
  learning item IDs, lesson practice through the shared exercise engine, and
  idempotent course completion stored separately from SRS progress.
- Language-scoped dashboards with daily kanji/word highlights, Japanese JLPT decks, continue-learning, due reviews, daily activity, recent study sets, course progression, and recommendations.
- Light and dark themes with a header toggle, system-preference default, and
  persisted choice. Theme selection is applied before the application styles
  render, so a saved dark theme does not flash light on reload.
- A progress view with total reviews, accuracy, streaks, daily activity,
  collection/category/JLPT progress, due reviews, and weak areas calculated
  from local records.
- Versioned Service Worker with shell, content, and media caching.
- Offline cache readiness verification and update notification.
- JSON collection import with preview, conflict policies, atomic installation,
  and per-collection enable, disable, remove, and export.
- ZIP content-pack import and export with media storage, licensing metadata,
  path-traversal protection, CRC checks, and decompression limits.
- Standalone classic-script (IIFE) build for `file://`.
- GitHub Pages deployment workflow.
- Biome formatting and linting.
- Vitest unit tests and Playwright browser tests.

Not implemented yet:

- Dedicated pause, summary, and retry controls in the study session view.
- Bundled pronunciation recordings for vocabulary and sentences (the app uses
  the offline eSpeak NG engine instead) and a built-in pitch-accent dataset.
- Browser heap profiling and browser file-IO measurements for large imported
  packs. The current performance evidence comes from the Vitest Node
  environment.

Open limitations:

- Pronunciation is spoken by an offline eSpeak NG engine built with
  WebAssembly, so kana, vocabulary, and sentences all have audio without a
  system voice and without any network call. The voice is deliberately robotic
  and is a spelling aid, not a model recording. The engine covers the languages
  whose dictionaries are generated into `public/synth/` (`en`, `ja`, and `ru`
  by default, extend with `SYNTH_LANGUAGES`). The Russian voice dictionary is
  about 4.7 MB, so the offline install is larger than a Japanese-only build. The standalone build opened over
  `file://` cannot fetch the engine assets, so it falls back to
  `speechSynthesis` and the voices installed on the device. On Linux, Chromium
  and Firefox usually need Speech Dispatcher plus a local voice engine before
  `speechSynthesis` returns any voices; the app detects that case and shows an
  actionable message instead of silently failing.
- Pronunciation speaks the kana reading supplied by the content, not the kanji
  itself: eSpeak NG has no morphological analyser, so a raw kanji string is read
  as "Chinese letter" or skipped. Built-in content always supplies readings.
  Imported items that contain kanji but supply no reading show no speech aid
  rather than speaking the characters incorrectly.
- Pitch-accent notation supplied by imported vocabulary is parsed and shown as
  an accessible high/low contour. No built-in pitch-accent dataset is bundled,
  and the app never generates one.
- Writing practice is a freehand tracing surface. It does not grade stroke order
  or handwriting accuracy.
- MediaRecorder and speech synthesis are capability-checked; unsupported
  browsers show a visible message instead of simulating pronunciation.
- Performance is measured in the Vitest Node environment: a generated
  5,000-item pack installed in 59.9 ms and restored in 65.2 ms, all built-in
  content used 8.6 MB of heap, and the full Japanese dictionary index used
  15.3 MB and built in 63.1 ms. Browser heap and file-IO profiling remain open.
- Backup merge and export read stores before writing. Two tabs importing or
  exporting at the same moment can race; a single-tab workflow is verified.
- Synchronization is optional and manual by default. An opt-in preference
  synchronizes about 30 seconds after a local study change while the tab is
  open, with a two-minute maximum wait, and flushes when the tab is hidden or
  closed; it never runs in the background. OAuth tokens live in tab memory, so a
  reload requires reconnecting. Google Drive needs a user-supplied public client
  ID and the application origin registered as an authorized JavaScript origin;
  it connects through Google Identity Services, so its token lasts about an
  hour. Dropbox needs a public client ID and a registered redirect URI. The
  client ID and last chosen provider are remembered in local storage; tokens and
  the passphrase are not. Their adapters are covered by mocked transports, not a
  live provider account.
  Deletion tombstones expire after six months, so a device offline longer than
  that can resurrect a deleted record.
- Audio is not lazily loaded. Playback is stopped on navigation, but the app
  does not defer media requests until a user starts a clip.
- The Service Worker waiting-worker and apply-update flow is implemented but has
  no automated browser test. A missing-media 404 path is handled in code but is
  also not covered by a browser test.
- The database schema version 2 upgrade is unit-tested; it has not yet been
  exercised on a real browser database created by version 1.

See `docs/PHASE0_AUDIT.md` for the reference-project audit and its remaining
limitations.

## Requirements

- Node.js 22 or newer.
- npm.

## Commands

```bash
npm install

# Development server
npm run dev

# Type checking, linting, formatting, and tests
npm run typecheck
npm run lint
npm run format:check
npm test

# Validate the built-in content manifest and collections
npm run validate:content

# Production web build (dist/)
npm run build

# Standalone file:// build (standalone/)
npm run build:standalone

# Both builds
npm run build:all

# Preview the production web build
npm run preview

# Browser tests (builds both targets first)
npm run test:e2e
```

Formatting is handled by Biome:

```bash
npm run format
npm run check
```

## Execution modes

### Localhost

```bash
npm run dev
```

`npm run dev` first regenerates the bundled offline voice assets in
`public/synth/`, because they are generated and not committed. Vite caches its
public file list at startup, so restart the server after changing
`SYNTH_LANGUAGES` or rerunning `npm run build:synth`.

The development server uses native ES modules. The Service Worker is disabled in
development because Vite does not generate `dist/sw.js` there.

To test offline behavior, use a production build:

```bash
npm run build
npm run preview
```

### GitHub Pages

The build uses a relative base by default:

```bash
npm run build
```

This works at both:

```text
https://username.github.io/
https://username.github.io/repository-name/
```

This repository deploys to GitHub Pages: <https://chincai-org.github.io/truelingo/> runs from the `/truelingo/` subpath.

The workflow in `.github/workflows/deploy.yml` checks, tests, builds, and deploys `dist/` when `main` is pushed. A new clone must first open **Settings → Pages → Build and deployment** and set the source to **GitHub Actions**; a push alone does not enable Pages. After pushing, check the workflow run under **Actions** and open the Pages URL shown by its deploy job.

### Standalone `file://`

```bash
npm run build:standalone
```

Open `standalone/index.html` directly in a browser. The build:

- Is a classic IIFE script, not an ES module.
- Bundles built-in content.
- Uses relative asset paths.
- Does not fetch local JSON.
- Does not use a Service Worker.
- Uses IndexedDB when the browser supports it on `file://`; otherwise falls
  back to in-memory storage and shows a persistence warning.

## Local persistence and backups

TrueLingo initializes storage before rendering the application shell:

1. Open IndexedDB.
2. Perform a small write/delete probe to confirm it is writable.
3. Fall back to in-memory storage when IndexedDB is unavailable, blocked,
   incompatible, or fails the probe.

The Settings page reports which adapter is active, whether data survives a
reload, and the storage detail. In-memory mode is session-only, and the UI warns
that data must be exported before closing the page. IndexedDB data can still be
evicted by browser storage management, so backups remain the portable copy.

Settings also provides JSON backup export and import:

- Backup format: `truelingo-backup`, schema version 1.
- Includes study sets, progress, review history, settings, bookmarks, notes,
  course progress, installed-pack metadata, and custom-content metadata.
- Excludes built-in datasets and media blobs; content packs are exported
  separately.
- Maximum backup size: 10 MB.
- Merge keeps existing records with the same ID or progress key (study set and
  item).
- Replace clears personal-data stores first and requires explicit confirmation.
- Validation runs before any write, so an invalid backup cannot partially
  overwrite local data.
- Export refuses backups that exceed the import limit or contain values JSON
  would silently change.

Backups are local files. TrueLingo has no account and no TrueLingo-owned backend. Optional encrypted synchronization can upload personal data to the user's own WebDAV server, Google Drive app data, or Dropbox as append-only encrypted segments; see [`docs/SYNC.md`](docs/SYNC.md). Synchronization is never required for local learning, backups, or imports.

## Content system

Built-in collections are discovered through
`src/content/builtin/manifest.ts`. The manifest declares collection metadata,
a content path, and an optional item count. The loader validates the manifest,
loads each collection, validates it against the manifest entry, and registers
only valid collections. A broken collection is reported without blocking the
rest of the application.

- Web builds load collection modules as separate chunks, which the Service
  Worker precaches.
- The standalone build inlines dynamic imports into the classic IIFE script.
- A collection has exactly one category, and every item's type must match it.
  Item payloads are validated per category: kana, kanji, vocabulary, grammar,
  conjugation, counter, sentence, reading, and custom.
- Media references must be safe relative paths and can be checked against a
  known media set.
- `npm run validate:content` runs the same loader and validation outside the
  browser.

The five JLPT word lists live in `src/content/builtin/jlpt/` and are turned
into collections at runtime. Every entry keeps its original meaning and all
alternate readings; item IDs use the original `n5_0001` format.

The Japanese expansion collections are authored for TrueLingo; they are not
part of the migrated JLPT decks. They cover the full kana charts, katakana
loanwords, small-tsu vocabulary, days of the week, numbers and counters,
particles and grammar patterns, verb and adjective conjugation, foundation
sentences, short reading passages with comprehension questions, and 20
Foundation Kanji.
Furigana uses `{base|reading}` or the trailing-kanji form `漢字[reading]`;
malformed annotations are shown literally. The Foundation Kanji readings,
meanings, stroke counts, and radicals are derived from KANJIDIC2, and the
stroke-order SVGs come from KanjiVG. See `THIRD_PARTY_NOTICES.md` for sources
and licenses.

## Content import and export

The Library page imports personal collections and content packs. All parsing
and validation finishes before the first storage write.

### JSON

A native collection file is a versioned envelope:

```json
{
  "format": "truelingo-collection",
  "formatVersion": 1,
  "collection": {
    "id": "personal-vocabulary",
    "languageId": "ja",
    "category": "vocabulary",
    "name": "Personal vocabulary",
    "version": "1.0.0",
    "items": []
  }
}
```

A bare collection object with an `items` array is also accepted. The legacy
deck shape (`uniqueId`, `name`, `cards`) is not supported; convert it to a
TrueLingo collection before importing. Single JSON files cannot reference
media; use a ZIP pack for media.

### ZIP

A pack is a ZIP archive whose root contains `pack.json`:

```json
{
  "format": "truelingo-content-pack",
  "formatVersion": 1,
  "id": "example-pack",
  "name": "Example pack",
  "version": "1.0.0",
  "license": "CC-BY-4.0",
  "content": [
    {
      "id": "example-words",
      "type": "vocabulary",
      "path": "content/words.json"
    }
  ],
  "assets": [
    { "path": "media/cat.png", "type": "image", "mimeType": "image/png" }
  ]
}
```

- `license` is required. `author`, `attribution`, `description`, and a pack
  `language` are optional.
- Every declared collection and asset must exist in the archive.
- Collection IDs, item IDs, and paths must be safe and unique.
- Media paths must use recognised audio, image, or video extensions unless the
  asset type is `other`.
- The importer rejects path traversal, duplicate entries, encrypted entries,
  unsupported compression methods, CRC mismatches, malformed archives, and
  archives or entries above the size limits.
- Imported files are stored as blobs. The application never executes imported
  JavaScript or inserts imported HTML; all imported text is rendered with
  `textContent`.
- Exported packs use stored (uncompressed) ZIP entries so no ZIP dependency is
  needed at runtime.

### Conflict handling and removal

The preview dialog displays pack metadata, collection counts, and conflicts.
Conflict policies are:

- **Skip** — keep installed content, import only new collections.
- **Replace** — overwrite imported collections with the same ID. Built-in
  collections cannot be replaced.
- **Copy** — install alongside existing content with rewritten collection and
  item IDs.

Installation writes installed packs, collections, items, and media in one
storage transaction. The content registry changes only after the write succeeds.
Removing a pack or collection keeps dependent study sets and progress, then warns
that the study sets reference missing content. Imported collections can be
disabled without deleting them; disabled collections stay stored and are not
registered at startup.

Individual collections export as JSON. Packs export as ZIP with their licensing
and media files. Application backups remain separate and exclude media blobs.

## Learn and progress

Courses are built-in, declarative sequences of lessons. A lesson references
existing learning item IDs and reuses the shared exercise engine; it never
duplicates content.

- Lesson practice does not write SRS progress.
- Completing a lesson writes a `courseProgress` record keyed by course ID.
- Completion is idempotent, and course progression never counts as item mastery.
- Lesson pages offer previous/next navigation and keep the card on screen if a
  completion save fails, with a retry control.

The dashboard and Progress page calculate every number from local study sets,
progress records, review history, and course progress. No statistics are
synthetic. Stale progress for items that are no longer installed is excluded
from due and seen totals.

## Study

Study sets are local, named selections of content collections.

- A set stores its collection IDs and a complete scheduling settings object.
- Progress is sparse and scoped per study set. The same card in two sets has
  independent progress.
- Sessions show up to ten cards at a time across all selected collections, then
  prefetch another batch while excluding the current batch.
- Typed romaji is converted to kana as you type. A trailing `n` or `m` stays
  pending until the syllable can complete, so typing `ni` produces `に`; answer
  checking uses the finalized conversion. Matching answers auto-submit when the
  setting is enabled; Enter reveals the answer instead.
- The SRS intervals, ease adjustments, retry delays, fixed-review behaviors,
  and deferred next-session reviews are ported from the original SQL
  migrations.
- Imported delays, intervals, and ease factors are clamped to safe ranges so a
  malformed backup cannot break scheduling.
- Resetting a set removes its progress records; deleting a set also removes its
  review history. Both require confirmation.

Session behavior is configured per set: exercise type, simple SRS or fixed
behavior, random or sequential collection, auto-submission, definition display,
retry minutes, and correct/wrong delays. Unsupported exercise types fall back to
a typed answer instead of hiding the card.

## Project structure

```text
src/
├── core/          bootstrap, configuration, errors, router, status
├── content/       content types, registry, built-in collections
├── courses/       course types, built-in courses, validation, progression
├── entries/       web and standalone runtime entry points
├── features/      route views, including learn, dashboard, progress, and study
├── languages/     language modules and the Japanese implementation
├── offline/       Service Worker registration and cache status
├── progress/      statistics and streak calculations
├── storage/       adapters, schema, initialization, backup, errors
├── study/         study sets, queue, exercises, sessions, scheduling
├── styles/        shared CSS
├── types/         global build-time declarations
└── ui/            DOM helpers, page components, application shell

scripts/
├── build-standalone.mjs
├── sw-plugin.ts
├── test-server.mjs
└── validate-content.mjs

tests/             Vitest unit tests
e2e/               Playwright browser tests
public/            static assets copied into both builds
```
## Supported languages

Japanese and Russian are supported now; more languages may be added later. Choose a language during first run or from the header. Content views show material for the active language.

## Language module development

A language module implements `LanguageModule` from `src/languages/types.ts`.
The Japanese module lives in `src/languages/japanese/`; its public object is
exported from `src/languages/index.ts`.

- Implement `normalizeInput` and `checkAnswer` for the language's own answer
  rules. Never put language-specific normalization in the core or UI.
- Implement optional capabilities only when the language has them:
  `convertInput`, conjugation, number reading, furigana parsing, and search
  folding.
- Keep content assumptions out of the core. Not every language has kana, kanji,
  readings, or conjugation.
- Add unit tests for exact answers, alternates, whitespace, and every
  script-specific ambiguity. Japanese tests live under
  `tests/languages/japanese*.test.ts`.
- Register the module where the application selects its language, then run the
  content validator, TypeScript, and the browser suite.

## Contribution workflow

1. Read `AGENTS.md`, `SPEC.md`, `ARCHITECTURE.md`, and `PLAN.md`.
2. Inspect the existing module and tests before changing behavior.
3. Add or update a test that describes the intended behavior. For a bug, make
   the regression test fail against the old code first.
4. Keep Japanese-specific behavior in `src/languages/japanese/` and content
   metadata in declarative collections.
5. Run `npm run typecheck`, `npm run check`, `npm test`,
   `npm run validate:content`, and `npm run test:e2e`.
6. Update documentation when a public format, limitation, or workflow changes.
7. Do not commit generated builds, user backups, credentials, or third-party
   data whose license is unverified.

## License

TrueLingo source code is released under the GNU General Public License,
version 3 or later. See `LICENSE`.

Third-party data and media are covered by their own licenses. See
`THIRD_PARTY_NOTICES.md`. The original JLPT decks arrived without a license
file; the repository owner confirmed that redistribution is permitted.

## Architecture constraints

- No React, Vue, Svelte, Next.js, Supabase, Firebase, or backend.
- No authentication.
- No mandatory remote API.
- Native DOM APIs and browser storage.
- Shared application logic across all runtimes.
- Language-specific behavior must stay in language modules.
- Imported content is untrusted and must never execute.

See `AGENTS.md`, `SPEC.md`, `ARCHITECTURE.md`, and `PLAN.md` for the full
requirements.
