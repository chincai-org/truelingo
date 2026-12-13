# TrueLingo

## Product Requirements and Technical Rewrite Specification

**Project name:** TrueLingo  
**Version:** 2.0  
**Status:** Ready for implementation planning  
**Reference project:** TrueKana  
**Supported language packs:** Japanese, Russian

---

# 1. Project Vision

TrueLingo is a free, open-source, local-first language-learning platform designed to help users learn languages through structured lessons, active recall, spaced repetition, practice exercises, and reference materials.

It supports Japanese and Russian learners as first-class languages, and its architecture must remain capable of supporting additional languages without redesigning the shared learning engine.

Unlike the original TrueKana project, TrueLingo must not be limited to kanji or Japanese-specific learning methods.

The application should combine three major learning experiences:

1. **Learn:** Structured courses, lessons, explanations, and guided progression.
2. **Study:** Flashcards, exercises, active recall, and spaced repetition.
3. **Explore:** Dictionaries, grammar references, vocabulary, and language resources.

These experiences must work together rather than operate as independent applications.

For example, a user should be able to discover a vocabulary item in the dictionary, bookmark it, add it to a custom study collection, encounter it in a grammar lesson, and eventually review it through spaced repetition.

## 1.1 Core Requirements

- No mandatory authentication or registration.
- No TrueLingo-owned backend or database server.
- No mandatory account requirements.
- No advertisements or mandatory tracking.
- Static hosting through GitHub Pages.
- Complete offline functionality after the initial website download.
- Direct execution through `index.html`.
- Reliable local execution through localhost.
- Persistent user progress where browser storage supports it.
- JSON and ZIP learning-content imports.
- Portable user data backups.
- Japanese and Russian as first-class supported languages.
- Language-neutral core with isolated language modules.
- Extensible architecture for additional languages.
- No mandatory JavaScript UI framework.
- Optional cross-device synchronization.
- Support multiple cloud storage providers.
- No TrueLingo-owned backend required for synchronization.
- Encrypted synchronization of personal learning data.
- Offline changes must be queued and synchronized when connectivity
  and provider authorization are available.
- Users must retain complete control over whether synchronization
  is enabled.

## 1.2 Design Philosophy

TrueLingo should prioritize:

- Learning effectiveness.
- Simplicity.
- Extensibility.
- Performance.
- Offline functionality.
- User control over personal data.
- Maintainable application architecture.

Do not introduce features merely because other language-learning applications have them.

Every feature should have a clear learning purpose.

---

# 2. Reference Project and Migration

The original TrueKana repository is a Next.js and React application with Supabase integration.

The rewrite should preserve useful functionality and learning materials while removing its backend dependency.

## 2.1 Existing Learning Materials

Preserve all five original JLPT datasets.

Location:

`public/resource/jlpt/`

| Dataset   | Existing cards |
| --------- | -------------: |
| N5        |            218 |
| N4        |            390 |
| N3        |          1,251 |
| N2        |          1,291 |
| N1        |          2,171 |
| **Total** |      **5,321** |

The existing JSON files contain collection metadata and card objects with:

- `question`
- `answer`
- `meaning`

Preserve the original content and its meaning during migration.

New fields can be introduced through a migration process, but existing readings and meanings must not be silently discarded or changed.

Original metadata should also be retained where useful.

## 2.2 Existing Functionality to Preserve

### Card drilling

- Randomized questions.
- Sequential questions.
- Answer input.
- Romaji-to-hiragana conversion.
- Multiple accepted readings.
- Answer normalization.
- Answer reveal.
- Correct and incorrect feedback.
- Keyboard shortcuts.
- Review pile.
- Session progress.

### Study sets

- Create study sets.
- Rename study sets.
- Delete study sets.
- Add multiple decks.
- Remove decks.
- Study selected decks together.
- Customize study behavior.

### Review scheduling

Preserve both existing scheduling modes.

**SRS mode**

- Automatic review intervals.
- Correct-answer progression.
- Incorrect-answer handling.
- Due-card selection.

**Simple mode**

- Different behavior for correct and incorrect answers.
- Never return.
- Return in the next session.
- Return the next day.
- Return after a configurable delay.

Retain the existing sparse-progress principle: do not create progress records for learning items that have never been studied.

Progress should remain independent between different study sets.

### Existing UI

Use the original application as a visual reference.

Preserve useful styling, layout decisions, dark-mode behavior, and study interactions where appropriate.

Do not preserve Next.js-specific architecture merely for compatibility.

## 2.3 Remove Completely

Remove:

- Next.js runtime.
- React.
- Supabase authentication.
- Supabase database.
- Supabase client and server utilities.
- Google OAuth.
- API routes.
- Server-side user ownership logic.
- Database migrations.
- Server-side deck synchronization.

All application features should operate locally in the browser.

---

# 3. Technical Architecture

## 3.1 Technology Choices

Use a framework-free frontend.

| Technology                    | Responsibility                                |
| ----------------------------- | --------------------------------------------- |
| TypeScript                    | Application logic and type safety             |
| Native DOM APIs               | UI rendering and interactions                 |
| HTML5                         | Application structure                         |
| CSS                           | Styling and responsive layout                 |
| IndexedDB                     | Persistent application data                   |
| Service Worker                | Offline caching in hosted environments        |
| Web Audio API                 | Audio-related functionality where appropriate |
| Web Crypto API                | Client-side encryption and key derivation     |
| File API                      | Importing and exporting user content          |
| Compression library           | Reading ZIP content packs                     |
| Vite or equivalent build tool | Development and production builds             |

React, Vue, Svelte, and similar UI frameworks are not required.

A build tool is acceptable. It must not become a runtime dependency.

Prefer native browser functionality over unnecessary third-party libraries.

## 3.2 Architecture Principles

Separate the application into these major systems:

1. Application core.
2. Language modules.
3. Content management.
4. Learning and exercise engine.
5. Scheduling engine.
6. Persistence layer.
7. Import/export system.
8. Optional synchronization system.
9. UI and presentation.

The core application must not depend on Japanese-specific or Russian-specific logic.

For example, the study engine should not assume that every learning item contains kanji, hiragana, Cyrillic, or language-specific readings.

Instead, language-specific modules should provide the behavior needed by the learning engine.

## 3.3 Proposed Source Structure

```text
truelingo/
│
├── index.html
│
├── public/
│   ├── data/
│   │   ├── manifest.json
│   │   └── languages/
│   │       ├── japanese/
│   │       │   ├── kana/
│   │       │   ├── kanji/
│   │       │   ├── vocabulary/
│   │       │   ├── grammar/
│   │       │   ├── sentences/
│   │       │   └── jlpt/
│   │       └── russian/
│   │           ├── alphabet/
│   │           ├── numbers/
│   │           └── vocabulary/
│   │
│   ├── media/
│   │   ├── audio/
│   │   └── images/
│   │
│   └── icons/
│
├── src/
│   │
│   ├── core/
│   │   ├── application.ts
│   │   ├── router.ts
│   │   ├── events.ts
│   │   ├── configuration.ts
│   │   └── registry.ts
│   │
│   ├── engine/
│   │   ├── learning/
│   │   ├── exercises/
│   │   ├── scheduler/
│   │   ├── answer-checker/
│   │   ├── session/
│   │   └── statistics/
│   │
│   ├── languages/
│   │   ├── language-interface.ts
│   │   ├── japanese/
│   │   │   ├── index.ts
│   │   │   ├── kana/
│   │   │   ├── kanji/
│   │   │   ├── romaji/
│   │   │   ├── normalization/
│   │   │   ├── conjugation/
│   │   │   └── pronunciation/
│   │   └── russian/
│   │       ├── index.ts
│   │       ├── normalization/
│   │       ├── speech/
│   │       └── search/
│   │
│   ├── content/
│   │   ├── loader.ts
│   │   ├── registry.ts
│   │   ├── validator.ts
│   │   ├── resolver.ts
│   │   └── models/
│   │
│   ├── storage/
│   │   ├── database.ts
│   │   ├── schema.ts
│   │   ├── repositories/
│   │   └── migrations/
│   │
│   ├── import-export/
│   │   ├── json-importer.ts
│   │   ├── zip-importer.ts
│   │   ├── backup.ts
│   │   └── validation.ts
│   │
│   ├── sync/
│   │   ├── engine.ts
│   │   ├── queue.ts
│   │   ├── encryption.ts
│   │   ├── authentication.ts
│   │   └── providers/
│   │       ├── google-drive.ts
│   │       ├── dropbox.ts
│   │       └── webdav.ts
│   │
│   ├── features/
│   │   ├── dashboard/
│   │   ├── courses/
│   │   ├── library/
│   │   ├── study/
│   │   ├── study-sets/
│   │   ├── dictionary/
│   │   ├── progress/
│   │   └── settings/
│   │
│   ├── ui/
│   │   ├── components/
│   │   ├── dialogs/
│   │   ├── layouts/
│   │   └── notifications/
│   │
│   └── main.ts
│
├── scripts/
│   ├── validate-content.ts
│   ├── migrate-truekana.ts
│   └── build-standalone.ts
│
├── tests/
│
├── .github/
│   └── workflows/
│       └── deploy.yml
│
├── package.json
├── tsconfig.json
└── README.md
```

This is a proposed organization, not a requirement to create every directory immediately.

Avoid unnecessary abstraction. Add modules when their functionality is implemented.

---

# 4. Execution Environments

TrueLingo must support three execution environments using the same application source code.

## 4.1 Standalone Mode

<badge-placeholder />

The standalone distribution must work by opening:

`index.html`

through `file://`.

No web server should be required.

### Requirements

- No network connection.
- Application code bundled into classic JavaScript.
- Built-in content bundled into the application.
- Assets referenced through local relative paths.
- No runtime ES module imports.
- No fetching local JSON files.
- No external API requirements.
- No environment-variable configuration.
- Local learning and manual backup/restore remain available when cloud synchronization is unavailable.

A build tool should produce a standalone distribution that does not require the browser to resolve JavaScript modules through `file://`.

One implementation approach is to compile TypeScript and bundle the application into an IIFE or equivalent classic-script bundle.

Built-in learning datasets must be embedded or registered through bundled classic scripts rather than loaded with `fetch()`.

### Storage behavior

Use IndexedDB when available.

Because browser storage behavior under `file://` is inconsistent, provide:

- Storage capability detection.
- A storage availability indicator.
- Best-effort automatic persistence.
- JSON backup and restoration.
- Graceful behavior when persistent storage is unavailable.

Do not claim that all browsers guarantee reliable standalone persistence.

Standalone mode must remain usable even when automatic persistence is unavailable.

## 4.2 Localhost Mode

Localhost is the preferred environment for users who need reliable storage.

It should serve the static application through HTTP.

Requirements:

- IndexedDB.
- ES modules where appropriate.
- Full learning functionality.
- Custom JSON imports.
- ZIP content packs.
- Service worker.
- Offline caching.
- Persistent progress.
- Local media assets.
- Optional cloud synchronization where provider authorization works.

Developer commands:

```bash
npm install
npm run dev
```

Production build:

```bash
npm run build
npm run preview
```

A static server can also be used independently of the development tooling.

## 4.3 GitHub Pages Mode

The hosted application must be entirely static.

Requirements:

- No backend server.
- No server-side application logic.
- No mandatory authentication or account system.
- No API endpoints.
- No runtime external database.
- Correct GitHub repository subpath handling.
- Client-side navigation.
- IndexedDB persistence.
- Service worker caching.
- Full offline access after initial download and cache completion.
- Optional cloud synchronization where provider authorization works.

Use hash-based routing to avoid GitHub Pages route-rewrite limitations.

Support both:

```text
https://username.github.io/
```

and:

```text
https://username.github.io/repository-name/
```

The deployment configuration must handle the correct base path automatically or through build configuration.

## 4.4 Shared Application Core

The three execution environments must not have three independent implementations.

Use the same:

- Learning engine.
- Content models.
- Scheduler.
- UI logic.
- Language modules.
- Import/export system.

Only the runtime bootstrap, asset loading strategy, and storage capabilities may differ.

---

# 5. Offline-First Architecture

Offline support is mandatory.

After the initial download of the GitHub Pages application, all bundled learning functionality must be available without internet access.

## 5.1 Service Worker

For HTTP and HTTPS environments, implement a service worker.

It should cache:

- Application HTML.
- JavaScript bundles.
- CSS.
- Icons.
- Built-in learning datasets.
- Built-in audio.
- Built-in images.
- Other required static resources.

Use versioned caches.

Updates must not accidentally delete user progress or leave the application in an incompatible state.

## 5.2 Standalone Mode

Standalone mode does not rely on a service worker.

All bundled resources must be directly available from the distribution folder.

## 5.3 Imported Content

Imported JSON and ZIP resources must be stored locally.

Imported images and audio should remain accessible offline.

Prefer storing imported media blobs and associated metadata in IndexedDB.

Do not require an external URL to access an imported learning resource.

---

# 6. Language Architecture

TrueLingo must be language-neutral at its core, but it must not force every language to use identical learning rules. The shared learning system must not assume a particular writing system, transliteration scheme, pronunciation system, grammar model, or answer-validation rule.

## 6.1 Language Modules

The shared core handles language-independent functionality:

- Learning sessions.
- Exercises and assessment infrastructure.
- Spaced repetition.
- Progress tracking and statistics.
- Study sets.
- Content import and export.
- Persistence.
- Synchronization.

Language modules handle language-specific behavior:

- Language metadata.
- Supported writing systems and character handling.
- Text normalization.
- Answer-checking rules.
- Input conversion.
- Transliteration, where applicable.
- Pronunciation handling.
- Vocabulary behavior.
- Grammar functionality.
- Conjugation, declension, and other language-specific word rules.
- Language-specific exercise types.

The core learning engine should consume these capabilities without knowing their implementation details. A language module must not implement its own storage, scheduling, or session engine.

## 6.2 Japanese Language Module

Japanese is a fully supported language module.

Its responsibilities include:

- Hiragana.
- Katakana.
- Kanji.
- Romaji conversion.
- Kana normalization.
- Japanese vocabulary.
- Japanese grammar.
- Particles.
- Verb conjugation.
- Adjective conjugation.
- Furigana.
- Numbers and counters.
- Japanese pronunciation.
- Reading comprehension.

## 6.3 Russian Language Module

Russian is the second fully supported language module. It is not a variant of Japanese and must not reuse Japanese-specific rules.

Its responsibilities include:

- Cyrillic uppercase and lowercase letters.
- The 33-letter Russian alphabet and pronunciation.
- Russian vocabulary and grammar.
- Noun gender and grammatical cases.
- Declension.
- Verb conjugation and grammatical aspect.
- Adjectives and sentence construction.
- Reading comprehension.
- Display-only stress marks that are stripped before speech and answer comparison.

The first Russian pack includes:

- The 33-letter Cyrillic alphabet.
- Numbers from 0 through 1000, including the compound forms from 21 to 29.
- 526 high-frequency words with stress-marked display forms and English meanings.
- CEFR-graded vocabulary decks for A1, A2, B1, B2, C1, and C2, totalling 5,364
  words. A1–B2 labels come from SMARTool; C1–C2 are selected by corpus frequency
  beyond the B2 core and documented as such.
- 45 grammar points covering gender, plurals, pronouns, tense, aspect, all six
  cases, prepositions, time, dates, comparison, and complex sentences.
- 120 everyday sentences with translations and fill-in-the-blank practice.
- 12 short reading passages with comprehension questions.
- Seven structured courses with 65 lessons covering the alphabet, everyday
  vocabulary, grammar, cases, conversation, and reading.

The header language selector and first-run chooser select one active learning language. Learn, Library, Dictionary, Study, and Progress views show content for that language only. Language selection persists locally; existing progress remains stored and is not migrated or deleted when switching.

The bundled offline eSpeak NG voice is used without a Russian dictionary asset; pronunciation remains an unscored aid.

## 6.4 Future Languages

The architecture should support additional language modules.

For example:

- English.
- Korean.
- Chinese.
- Spanish.
- French.
- German.

Do not implement incomplete language packs merely to demonstrate extensibility.

Additional languages must be implementable without redesigning the shared learning engine or adding language-specific assumptions to shared code.

---

# 7. Learning Content System

Content must be separate from UI and exercise logic.

Adding a new dataset should not require modifying the study engine.

## 7.1 Main Learning Categories

### Japanese writing systems

**Hiragana**

- Character chart.
- Basic characters.
- Dakuten.
- Handakuten.
- Combination characters.
- Small っ.
- Character recognition.
- Romaji conversion.
- Writing practice.
- Stroke order.

**Katakana**

- Character chart.
- Basic characters.
- Dakuten.
- Handakuten.
- Combination characters.
- Foreign-word recognition.
- Character recognition.
- Writing practice.
- Stroke order.

### Kanji

- JLPT N5–N1.
- Recognition.
- On'yomi.
- Kun'yomi.
- Meanings.
- Radicals.
- Components.
- Stroke counts.
- Stroke order.
- Example vocabulary.
- Example sentences.
- Kanji compounds.

### Vocabulary

- Word recognition.
- Kanji representation.
- Hiragana and katakana readings.
- English meanings.
- Parts of speech.
- Example sentences.
- Related vocabulary.
- JLPT classification.
- Optional frequency information.

### Grammar

- Grammar patterns.
- Explanations.
- Particles.
- Sentence structures.
- Formal and informal forms.
- Example sentences.
- Grammar comparisons.
- Fill-in-the-blank exercises.
- Sentence correction.
- Sentence construction.

### Conjugation

- Godan verbs.
- Ichidan verbs.
- Irregular verbs.
- I-adjectives.
- Na-adjectives.
- Present and past.
- Positive and negative.
- Polite and casual.
- Te-form.
- Potential form.
- Passive form.
- Causative form.
- Conditional forms.
- Volitional forms.

### Numbers and counters

- Japanese numbers.
- Dates.
- Time.
- Days of the week.
- Months.
- Age.
- People counters.
- Object counters.
- Irregular counter readings.

### Sentences and reading

- Sentence recognition.
- Furigana.
- Translation.
- Vocabulary explanations.
- Grammar explanations.
- Reading comprehension.
- Sentence completion.
- Word ordering.
- JLPT-oriented reading.

### Listening and pronunciation

- Audio playback.
- Listening comprehension.
- Dictation.
- Audio-based vocabulary.
- Audio-based sentences.
- Pronunciation practice.
- Pitch-accent references.
- Shadowing.

Audio and pronunciation materials must be locally available when they are part of an installed content collection.

Do not depend on live third-party speech generation.

### Russian

Russian categories must not reuse Japanese writing-system or conjugation models.

- Cyrillic alphabet: uppercase, lowercase, letter recognition, and pronunciation.
- Vocabulary: high-frequency words, stress-marked display forms, and meanings.
- Grammar: noun gender, grammatical cases, declension, verb conjugation, grammatical aspect, adjectives, and sentence construction.
- Numbers.
- Reading comprehension.

---

# 8. Content Models

Use a generalized content model with category-specific schemas.

Do not force kanji, vocabulary, sentences, and grammar to have identical properties.

## 8.1 Common Metadata

Every content item should support:

- Stable ID.
- Language ID.
- Content type.
- Collection ID.
- Tags.
- Learning level.
- Optional difficulty.
- Optional source attribution.
- Optional related-item references.

## 8.2 Example Kanji Item

```json
{
  "id": "ja-kanji-n5-0001",
  "type": "kanji",
  "language": "ja",
  "character": "駅",
  "readings": {
    "onyomi": [],
    "kunyomi": ["えき"]
  },
  "meanings": ["station"],
  "strokeCount": 14,
  "level": "N5"
}
```

## 8.3 Example Vocabulary Item

```json
{
  "id": "ja-vocab-n5-0001",
  "type": "vocabulary",
  "language": "ja",
  "word": "学生",
  "reading": "がくせい",
  "meanings": ["student"],
  "partOfSpeech": ["noun"],
  "level": "N5"
}
```

## 8.4 Example Grammar Item

```json
{
  "id": "ja-grammar-001",
  "type": "grammar",
  "language": "ja",
  "pattern": "N は N です",
  "meaning": "A is B",
  "level": "N5",
  "examples": [
    {
      "text": "私は学生です。",
      "reading": "わたしはがくせいです。",
      "translation": "I am a student."
    }
  ]
}
```

These are examples of the proposed format, not existing records from the original repository.

## 8.5 Content Manifest

All built-in collections should be discoverable through a manifest.

The application must not hardcode all available JLPT collections or categories into the UI.

New collections should be registered through content metadata.

---

# 9. Custom Content Import System

Both individual JSON files and complete ZIP content packs are mandatory.

The import system should be one unified feature with two supported input formats.

## 9.1 JSON Import

Users can import an individual JSON learning dataset.

Support:

1. Native TrueLingo JSON format.
2. ZIP content packs that contain native collections.

The legacy TrueKana deck format is not supported. Users who need to keep an
older deck must convert it to a native TrueLingo collection before import.

Do not discard existing card information during conversion.

### JSON import workflow

1. User selects a JSON file.
2. Application parses the file.
3. Application validates the structure.
4. Application identifies its language and category.
5. User reviews the collection information.
6. Application previews item counts and validation warnings.
7. User confirms the import.
8. Data is stored locally.
9. The imported collection becomes available in the content library.

Users should receive useful error messages rather than generic import failures.

## 9.2 ZIP Content Packs

A ZIP pack can contain an entire collection or multiple related collections.

It may include:

- JSON content.
- Audio recordings.
- Images.
- Additional learning resources.
- Attribution information.
- Content metadata.

Proposed structure:

```text
my-language-pack.zip
│
├── pack.json
│
├── content/
│   ├── vocabulary.json
│   ├── grammar.json
│   └── sentences.json
│
├── media/
│   ├── audio/
│   │   ├── word-001.mp3
│   │   └── sentence-001.mp3
│   │
│   └── images/
│       └── example-001.png
│
└── LICENSE.txt
```

### Pack manifest

The `pack.json` file describes the package.

Example:

```json
{
  "format": "truelingo-content-pack",
  "formatVersion": 1,
  "id": "example.japanese.beginner",
  "name": "Japanese Beginner Pack",
  "description": "Beginner Japanese vocabulary and sentences",
  "language": {
    "id": "ja",
    "name": "Japanese"
  },
  "requiredLanguageModule": "japanese",
  "content": [
    {
      "id": "beginner-vocabulary",
      "type": "vocabulary",
      "path": "content/vocabulary.json"
    },
    {
      "id": "beginner-sentences",
      "type": "sentence",
      "path": "content/sentences.json"
    }
  ],
  "assets": [
    {
      "path": "media/audio/word-001.mp3",
      "type": "audio"
    }
  ],
  "license": "CC-BY-4.0"
}
```

The example license and content are illustrative.

Actual packs must declare their real licensing and attribution requirements.

### ZIP import workflow

1. User selects a ZIP file.
2. Application reads the archive locally.
3. Application validates its manifest.
4. Application checks content references.
5. Application validates JSON structures.
6. Application checks media references.
7. Application displays pack metadata.
8. Application previews collections and item counts.
9. User confirms installation.
10. Application stores content and assets locally.
11. Collections become available in the library.

### ZIP security

- Reject path traversal.
- Reject malformed archives.
- Reject unsupported content formats.
- Validate media references.
- Limit unreasonable file and archive sizes.
- Never execute scripts included in imported packs.
- Never evaluate imported JavaScript.
- Never allow a pack to overwrite application code.

Content packs must be declarative data, not executable plugins.

A future developer-created language module may add language behavior through trusted application code, but normal imported content packs must not be allowed to execute arbitrary code.

## 9.3 Import Conflict Handling

When a collection with the same ID already exists, offer:

- Skip.
- Replace.
- Import as a separate copy with a new ID.

Do not silently overwrite existing content or user progress.

Allow users to inspect the changes before replacing a collection.

## 9.4 Exporting Custom Content

Allow users to export their custom collections.

Prefer supporting both:

- Individual JSON export.
- ZIP content pack export.

This enables sharing collections with other learners without requiring accounts or a central server.

---

# 10. Learning Engine

The learning engine must remain independent of content categories.

## 10.1 Exercise Types

Implement a reusable exercise system supporting:

| Exercise          | Purpose                      |
| ----------------- | ---------------------------- |
| Flashcard         | Recognition and recall       |
| Typed answer      | Produce an answer            |
| Multiple choice   | Identify correct answers     |
| Matching          | Associate related items      |
| Fill in the blank | Complete missing information |
| Cloze             | Complete a sentence          |
| Translation       | Translate between languages  |
| Sentence ordering | Construct sentences          |
| Listening         | Understand audio             |
| Dictation         | Transcribe audio             |
| Writing           | Practise writing             |
| Recognition       | Identify characters or words |

Exercise availability depends on the learning item's capabilities.

For example, a listening exercise requires audio material.

## 10.2 Answer Checking

Implement a reusable answer-checking interface.

It must support:

- Exact matching.
- Case handling.
- Whitespace normalization.
- Alternate answers.
- Multiple valid answers.
- Language-specific normalization.
- Category-specific rules.

Japanese-specific handling belongs in the Japanese language module.

Russian-specific handling belongs in the Russian language module.

Do not globally equate different characters or words merely because their normalized strings appear similar.

## 10.3 Study Sessions

A study session should support:

- New items.
- Due reviews.
- Random selection.
- Sequential selection.
- Session limits.
- Keyboard shortcuts.
- Hints.
- Answer reveal.
- Pause and resume.
- Session summaries.
- Retry missed items.

All categories should reuse the same session infrastructure.

---

# 11. Spaced Repetition

Preserve the two existing review modes.

Keep scheduling logic independent of storage and UI.

Initially implement:

### SRS

- Review interval.
- Repetition count.
- Ease or scheduling factor.
- Last review.
- Next due date.
- Lapses.

### Simple review behavior

- Never return.
- Next session.
- Next day.
- Fixed delay in minutes.

Later, investigate more advanced algorithms such as FSRS.

Do not make a new scheduling algorithm mandatory for the first migration.

Any future scheduling upgrade must include tests and a migration strategy for existing review records.

### Synchronization Compatibility

Review history must support cross-device synchronization.

Each review event must contain:

- Globally unique event ID.
- Stable device ID.
- Study set ID.
- Learning item ID.
- Review result or rating.
- Review timestamp.
- Scheduling algorithm identifier.
- Scheduling algorithm version.

Review events must be immutable once recorded, and review history must never be discarded during synchronization.

Repeated synchronization must not create duplicate review events.

When two devices review the same learning item independently, both review events must be preserved.

Progress must not be overwritten using a simplistic last-write-wins strategy.

The application must define a deterministic strategy for reconciling concurrent review events, such as deterministic event replay or explicit conflict resolution.

Changes to synchronization must not silently alter the existing spaced-repetition algorithm.

---

# 12. Local Persistence

IndexedDB is the preferred persistence mechanism.

Use Dexie.js only if its benefits justify an additional dependency; native IndexedDB is also acceptable.

## 12.1 Database Collections

Recommended stores:

```text
database/
│
├── studySets
├── progress
├── reviewHistory
├── settings
├── bookmarks
├── notes
├── customItems
├── installedPacks
├── customCollections
└── mediaAssets
```

### Progress fields

- Study set ID.
- Item ID.
- Status.
- Due date.
- Interval.
- Ease factor.
- Repetitions.
- Lapses.
- Last reviewed.

Keep progress sparse.

## 12.2 Backup and Restoration

Users must be able to export their personal application data as a versioned JSON backup.

Include:

- Schema version.
- Application data version.
- Export timestamp.
- Study sets.
- Study progress.
- Review history.
- Settings.
- Bookmarks.
- Notes.
- Custom content metadata.

Do not include entire built-in datasets unnecessarily.

Support:

- Merge import.
- Full replacement.
- Validation.
- Duplicate detection.
- Error reporting.

Make backup and restoration accessible from settings.

## 12.3 Origin Separation

Progress from these environments may be separate:

- Standalone `file://`.
- Localhost.
- GitHub Pages.

Do not assume their browser storage is shared.

Users must be able to move their personal data through export and import.

Cloud synchronization is optional and must not be required for local learning.

### Cross-Device Synchronization Readiness

The local storage architecture must support optional cross-device synchronization.

Introduce:

- Stable device identifiers.
- Globally unique review-event identifiers.
- Synchronization metadata.
- Pending synchronization records.
- Last successful synchronization timestamps.
- Remote revision tracking.
- Provider connection metadata.

Local persistence must remain the primary source of truth during normal
application operation.

Cloud synchronization must not be required for local learning.

Offline changes must remain safely stored until synchronization succeeds.

---

# 13. Cross-Device Synchronization

Cross-device synchronization is optional.

TrueLingo remains local-first: learning, progress, imports, and backups must work
without a cloud provider, an account, or network access.

Synchronization must not require a TrueLingo-owned backend or a mandatory
account system.

## 13.1 Supported Providers

The architecture must support:

- Google Drive.
- Dropbox.
- WebDAV-compatible storage servers.

Additional providers must be implementable without changing the learning engine,
the local storage model, or the synchronization engine.

## 13.2 Architecture Expectations

- A provider-independent synchronization engine coordinates synchronization.
- Provider-specific API and authentication logic lives in provider adapters.
- User data is encrypted on the client before it is uploaded.
- Unencrypted learning data must never be uploaded through synchronization.
- Offline changes are queued and synchronized when connectivity and provider
  authorization are available.
- Synchronization is idempotent, including repeated attempts after interruption.
- Concurrent changes are handled without silently discarding valid user data.
- Duplicate review events are prevented.
- Incremental synchronization is used where practical.
- Local data is preserved when synchronization fails or a provider is
  disconnected.

Synchronization must not change the existing spaced-repetition scheduling
behavior. It transfers review data; it does not replace the scheduler.

## 13.3 Synchronizable Data

Synchronizable personal data includes:

- Study sets.
- Learning progress.
- Review history.
- Bookmarks.
- Notes.
- Settings.
- Course progress.
- Custom learning materials and associated metadata.

Built-in application datasets must not be uploaded unnecessarily.

Large custom media assets should only be synchronized when supported and
selected by the user.

## 13.4 User-Facing Behavior

- Synchronization is disabled by default.
- Users must explicitly authorize a provider.
- Manual synchronization must be supported.
- Optional synchronization may occur while the application is open.
- Synchronization status, last successful synchronization, and actionable
  errors must be visible.
- Users must be able to disconnect a provider without losing local data.
- Users must be told that the encryption passphrase cannot be recovered by
  TrueLingo or the storage provider.

## 13.5 Runtime Compatibility

Cloud synchronization may be supported in HTTP and HTTPS environments,
including localhost and GitHub Pages, when the provider's authorization flow
works in that environment.

Direct `file://` standalone mode must retain local learning, import, export, and
manual backup functionality. Cloud synchronization must not be assumed to work
under `file://`, because OAuth redirects and cross-origin access may be
restricted.

The application must not assume that synchronization runs in the background or
continues after the application is closed.

## 13.6 Conflict and Failure Handling

Synchronization must handle:

- Concurrent review events.
- Duplicate review events.
- Conflicting study-set modifications.
- Conflicting notes and settings.
- Interrupted uploads and downloads.
- Invalid or partially written remote data.

When automatic conflict resolution is unsafe, local data must be preserved and
the user must be asked to resolve the conflict.

---

# 14. User Interface

The interface should feel like a complete language-learning environment rather than a collection of quiz pages.

## 14.1 Main Navigation

Recommended navigation:

```text
Dashboard
Learn
Study
Library
Dictionary
Progress
Settings
```

The active language should be clearly indicated.

## 14.2 Dashboard

Show:

- Continue learning.
- Due reviews.
- New learning recommendations.
- Daily learning activity.
- Current study streak.
- Recent courses.
- Recent study sets.
- Progress by category.

Do not make statistics unnecessarily complicated.

## 14.3 Learn

Provide structured courses and lessons.

A course can contain:

- Sections.
- Lessons.
- Explanations.
- Examples.
- Exercises.
- Completion status.

Users should be able to learn progressively without being forced to follow a fixed sequence.

## 14.4 Study

Provide:

- Flashcard sessions.
- Review sessions.
- Custom study sets.
- Exercise selection.
- Session configuration.

## 14.5 Library

Allow browsing and filtering by:

- Language.
- Category.
- Level.
- Topic.
- Collection.
- Tags.

## 14.6 Dictionary

Provide searchable reference materials.

For Japanese:

- Kanji search.
- Vocabulary search.
- Reading search.
- Meaning search.
- Grammar reference.
- Related words.
- Example sentences.

Search should operate locally.

Do not make a remote dictionary API mandatory.

## 14.7 Progress

Display:

- Total reviewed items.
- New items.
- Review history.
- Accuracy.
- Study streaks.
- Due cards.
- Category progress.
- JLPT progress.
- Weak areas.

## 14.8 Settings

Include:

- Theme.
- Language.
- Daily targets.
- Study preferences.
- SRS settings.
- Exercise preferences.
- Furigana.
- Audio behavior.
- Keyboard shortcuts.
- Data backup and restoration.
- Content pack management.
- Storage information.

---

# 15. Performance and Accessibility

TrueLingo should remain responsive with thousands of learning items and multiple installed content packs.

Requirements:

- Avoid rendering entire datasets unnecessarily.
- Use lazy loading where appropriate.
- Avoid unnecessary DOM updates.
- Cache frequently accessed content.
- Keep search responsive.
- Load audio on demand where possible.
- Avoid blocking the main thread with expensive import operations.
- Provide loading and error states.
- Support keyboard navigation.
- Support accessible labels.
- Maintain sufficient color contrast.
- Respect reduced-motion preferences.
- Support small and large screens.

Do not optimize prematurely at the expense of maintainability.

---

# 16. Privacy and Licensing

The initial application must not require external services. Cross-device synchronization is optional and must never be required for learning.

All user progress remains local unless explicitly exported or synchronized by the user.

Do not:

- Upload progress automatically.
- Collect personal information unnecessarily.
- Introduce mandatory tracking.
- Include hardcoded client secrets.
- Use a TrueLingo-hosted database.
- Make essential learning dependent on an external API.

Every imported or bundled external dataset must document:

- Original source.
- License.
- Attribution.
- Version.
- Modification history.

Do not redistribute copyrighted learning materials without permission.

### Cross-Device Synchronization

- No automatic synchronization without explicit authorization.
- No TrueLingo-owned backend.
- Personal data must be encrypted on the client before upload; unencrypted learning data must never be uploaded.
- Use authenticated encryption and derive keys from a user-controlled secret or passphrase.
- Never store or transmit the encryption passphrase or plaintext keys.
- Provider credentials and authentication tokens must not be stored or logged in plaintext.
- Use secure provider authentication, including OAuth Authorization Code with PKCE where supported and appropriate.
- Request only the permissions necessary for synchronization.
- Require HTTPS for provider communication; WebDAV servers must provide TLS and appropriate access control.
- Handle authentication expiry and provider disconnection without deleting local data.
- Users retain control of their local data.
- Disconnecting a provider must not delete local learning progress.
- Cloud synchronization must remain optional.

Encryption protects data stored in the cloud from the provider and from other users of that storage. It does not protect data on a compromised device, data after decryption in the application, or data exposed by a malicious browser extension.

---

# 17. Development and Deployment

## 17.1 Development Commands

Provide straightforward commands:

```bash
npm install

npm run dev

npm run build

npm run build:standalone
```

The project should also provide a way to preview the production web build locally.

## 17.2 Build Outputs

Produce two principal distributions.

**Web distribution**

```text
dist/
├── index.html
├── assets/
├── data/
├── media/
├── manifest.webmanifest
└── sw.js
```

This output is used for GitHub Pages and localhost hosting.

**Standalone distribution**

```text
standalone/
├── index.html
├── assets/
│   ├── app.js
│   └── styles.css
├── media/
└── README.txt
```

Built-in datasets should be bundled into the standalone application.

The standalone distribution must not rely on fetching JSON through `file://`.

Validate that the standalone output actually works when opened directly in supported browsers.

## 17.3 GitHub Actions

Create a deployment workflow that:

1. Installs dependencies.
2. Validates content.
3. Runs tests.
4. Builds the static website.
5. Uploads the production build.
6. Deploys to GitHub Pages.

No backend configuration or secret environment variables should be required.

---

# 18. Testing

Test the application at several levels.

## 18.1 Learning Engine

- Flashcard behavior.
- Correct and incorrect answers.
- Alternate readings.
- Romaji conversion.
- Cyrillic case and stress-mark normalization.
- Normalization.
- Language-specific answer validation.
- Exercise selection.
- Session progression.

## 18.2 Scheduling

- New items.
- Correct answers.
- Incorrect answers.
- Review intervals.
- Due-card selection.
- Deferred next-session reviews.
- Independent progress between study sets.

## 18.3 Importing

- Valid JSON files.
- Invalid JSON.
- Valid ZIP packs.
- Missing ZIP manifest.
- Missing media.
- Duplicate collections.
- Unsupported versions.
- Malformed archives.
- Path traversal attempts.
- Large archives.
- Import conflict resolution.

## 18.4 Persistence

- Progress survives reloads in HTTP environments.
- Settings persist.
- Study sets persist.
- Backups restore successfully.
- Invalid backups are rejected safely.
- Database migrations preserve user data.
- Standalone storage capability is detected correctly.

## 18.5 Deployment

- GitHub Pages deployment.
- Repository subpath.
- Direct refresh.
- Offline reload.
- Standalone `index.html`.
- Localhost.
- Missing assets.
- Service worker update.

## 18.6 Synchronization

- Offline changes are queued and retained.
- Repeated synchronization does not duplicate review events.
- Concurrent changes are merged safely or surfaced as conflicts.
- Interrupted transfers recover without data loss.
- Expired authentication and provider disconnection preserve local data.
- Encrypted payloads round-trip, reject the wrong key, and reject tampering.
- Manual synchronization works without background execution.
- `file://` keeps local learning and manual backup/restore.

---

# 19. Development Roadmap

Implement in this order.

## Phase 1 — Project Foundation

- Create framework-free application.
- Configure TypeScript and build tooling.
- Establish core architecture.
- Implement navigation.
- Establish content models.
- Build standalone output.
- Build web output.
- Verify all three execution environments.

**Milestone:** A working static application without mandatory authentication.

## Phase 2 — TrueKana Migration

- Migrate all five JLPT datasets.
- Preserve all 5,321 cards.
- Preserve card meanings and accepted readings.
- Port romaji conversion.
- Port answer-checking behavior.
- Port study sets.
- Port review scheduling.
- Implement local persistence.

**Milestone:** All original TrueKana learning functionality works locally.

## Phase 3 — Generalized Learning Engine

- Generic content loader.
- Exercise engine.
- Session manager.
- Answer-checking interfaces.
- Scheduling interfaces.
- Language-neutral module interface.
- Separate language modules.
- Review history.
- Progress statistics.

**Milestone:** The core can support different languages and learning categories without duplicated study implementations.

## Phase 4 — Import and Export

- JSON import.
- Legacy format conversion.
- ZIP content packs.
- Media import.
- Content validation.
- Import preview.
- Conflict handling.
- User backups.
- Content export.

**Milestone:** Users can manage their learning materials independently.

## Phase 5 — Cross-Device Synchronization

- Synchronization foundations: stable device IDs, unique review-event IDs, and synchronization metadata.
- Provider-independent synchronization engine.
- Client-side encryption and key management.
- Provider authentication.
- Google Drive adapter.
- Dropbox adapter.
- WebDAV adapter.
- Offline synchronization queue.
- Incremental synchronization.
- Conflict resolution and duplicate-event prevention.
- Retry and failure handling.
- Synchronization testing.

**Milestone:** Users can optionally synchronize encrypted data between devices without a TrueLingo-owned backend.

## Phase 6 — Language Expansion

Japanese:

- Hiragana.
- Katakana.
- Vocabulary.
- Grammar.
- Conjugation.
- Numbers and counters.
- Sentence learning.

Russian:

- Cyrillic alphabet, uppercase and lowercase letters, and pronunciation.
- Vocabulary.
- Grammar.
- Noun gender and grammatical cases.
- Declension.
- Verb conjugation and aspect.
- Adjectives and sentence construction.
- Reading comprehension.

**Milestone:** TrueLingo provides comprehensive Japanese and Russian learning through separate language modules.

## Phase 7 — Advanced Learning

- Kanji radicals.
- Stroke order.
- Reading comprehension.
- Listening comprehension.
- Dictation.
- Pronunciation.
- Pitch accent.
- Advanced statistics.

**Milestone:** The Japanese language module provides a broad learning experience.

## Phase 8 — Offline and Polish

- Complete offline caching.
- PWA installation.
- Storage diagnostics.
- Accessibility.
- Responsive layouts.
- Performance testing.
- Deployment validation.

**Milestone:** A polished offline-capable application suitable for everyday use.

---

# 20. Final Acceptance Criteria

## Architecture

- [ ] No React or other mandatory UI framework.
- [ ] No Supabase.
- [ ] No TrueLingo-owned backend.
- [ ] No mandatory account or TrueLingo authentication.
- [ ] Language-neutral core.
- [ ] Separate language modules.
- [ ] Both Japanese and Russian use the shared learning infrastructure.
- [ ] Language-specific behavior is isolated from the shared learning engine.

## Runtime

- [ ] Opens through standalone `index.html`.
- [ ] Runs through localhost.
- [ ] Deploys through GitHub Pages.
- [ ] Uses the same application logic in every mode.
- [ ] Complete offline learning after initial download.
- [ ] `file://` usage retains local learning and manual backup/restore.

## Data

- [ ] All 5,321 original JLPT cards preserved.
- [ ] JSON import supported.
- [ ] ZIP content packs supported.
- [ ] Custom media supported.
- [ ] User data export supported.
- [ ] User data import supported.
- [ ] Import validation implemented.
- [ ] Duplicate handling implemented.

## Learning

- [ ] Structured lessons.
- [ ] Flashcards.
- [ ] Spaced repetition.
- [ ] Custom study sets.
- [ ] Exercise engine.
- [ ] Vocabulary.
- [ ] Grammar.
- [ ] Kana.
- [ ] Kanji.
- [ ] Conjugation.
- [ ] Reading.
- [ ] Listening.
- [ ] Russian Cyrillic alphabet.
- [ ] Russian vocabulary and grammar.

## Privacy

- [ ] No mandatory account.
- [ ] No automatic progress uploads.
- [ ] No required external APIs.
- [ ] User data remains local until the user explicitly exports or synchronizes it.
- [ ] Client-side encryption before any synchronization upload.

### Cross-Device Synchronization

- [ ] Provider-independent synchronization engine.
- [ ] Each supported provider can be connected independently.
- [ ] Google Drive integration.
- [ ] Dropbox integration.
- [ ] WebDAV integration.
- [ ] PC-to-phone synchronization.
- [ ] Phone-to-PC synchronization.
- [ ] Encrypted synchronization payloads.
- [ ] Offline changes are retained and can be synchronized later.
- [ ] Duplicate review events are prevented during repeated synchronization.
- [ ] Concurrent changes do not silently destroy valid user data.
- [ ] Conflicts are handled safely.
- [ ] Provider disconnection or authentication failure does not delete local data.
- [ ] Cloud synchronization is optional.
- [ ] Local learning works without a connected provider.
- [ ] The application does not depend on guaranteed background execution.

---

# 21. Important Instructions for the Implementing Developer

The implementation must prioritize correctness and maintainability over the number of features delivered.

Do not attempt to implement every learning category simultaneously.

The order of importance is:

1. Static application architecture.
2. Three runtime modes.
3. Existing TrueKana migration.
4. Local persistence.
5. Generalized learning engine.
6. JSON and ZIP importing.
7. Language expansion for Japanese and Russian.
8. Offline polish.
9. Optional cross-device synchronization.

Do not introduce unnecessary abstractions.

Do not create generic interfaces that cannot be justified by actual functionality.

Do not introduce executable JavaScript inside user-imported learning packs.

Do not silently discard or modify the original JLPT data.

Do not make essential application functionality depend on external services.

**Most important architectural principle:**

TrueLingo consists of a language-neutral application core, language-specific behavior modules, declarative learning content, and a reusable learning engine.

The core controls how users learn.

The language module controls language-specific behavior.

The content determines what users learn.

The exercise system determines how users practise.

The scheduler determines when they review.

These responsibilities must remain separate.

The final product should be a fast, extensible, offline-capable language-learning platform that users can run independently without accounts, servers, or subscriptions.
