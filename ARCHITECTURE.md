# ARCHITECTURE.md

# TrueLingo — Technical Architecture

**Version:** 1.0  
**Architecture status:** Proposed  
**Application type:** Static, client-side language-learning application  
**Primary language:** Japanese  
**Future direction:** Multilingual support

---

# 1. Architecture Overview

TrueLingo is a frontend-only application with no backend.

The application uses TypeScript, native browser APIs, IndexedDB, and static assets.

It must operate in three environments:

1. Standalone `file://`.
2. Localhost HTTP.
3. GitHub Pages HTTPS.

All three environments use the same application logic.

Only the runtime bootstrap, asset loading strategy, storage capabilities, and availability of optional cloud synchronization differ.

## 1.1 High-Level Architecture

```text
                     TrueLingo
                         |
                Application Bootstrap
                         |
          +--------------+--------------+
          |              |              |
       Standalone     Localhost      GitHub Pages
       file://          HTTP             HTTPS
          |              |              |
          +--------------+--------------+
                         |
                   Application Core
                         |
      +------------------+------------------+
      |                  |                  |
   Learning            Content           Language
    Engine             System            Modules
      |                  |                  |
      +------------------+------------------+
                         |
                 Persistence Layer
                         |
                +--------+--------+
                |                 |
             IndexedDB        Memory Store
                |
          Local User Data
```

## 1.2 Architectural Layers

The application is divided into these layers:

| Layer            | Responsibility                                 |
| ---------------- | ---------------------------------------------- |
| Bootstrap        | Select and initialize the runtime              |
| UI               | Display pages, components, and interactions    |
| Application core | Coordinate application features                |
| Learning engine  | Handle sessions and exercises                  |
| Language modules | Implement language-specific behavior           |
| Content system   | Load and validate learning material            |
| Scheduler        | Calculate review dates                         |
| Persistence      | Save and retrieve local data                   |
| Synchronization  | Optional encrypted transfer between devices    |
| Import/export    | Manage external learning materials and backups |
| Offline manager  | Handle HTTP-hosted offline caching             |

Avoid circular dependencies between layers.

---

# 2. Runtime Architecture

Runtime compatibility is a major architectural requirement.

## 2.1 Standalone Runtime

Standalone mode is launched through:

```text
file:///.../truelingo/index.html
```

It must not require an HTTP server.

### Constraints

Local file access has browser restrictions.

Therefore, standalone mode must not rely on:

- Dynamic ES module imports.
- `fetch()` for local JSON.
- Service Workers.
- External CDN resources.
- Server-side routing.
- Absolute resource paths.

### Build strategy

Produce a classic-script bundle.

Suggested implementation:

```text
standalone/
│
├── index.html
├── assets/
│   ├── app.js
│   └── styles.css
│
├── media/
│   ├── audio/
│   └── images/
│
└── README.txt
```

The JavaScript bundle should contain:

- Application logic.
- UI modules.
- Language modules.
- Built-in learning datasets.
- Application configuration.
- Required static content metadata.

Use a bundler to compile the TypeScript modules into a classic browser script.

An IIFE or equivalent classic-script bundle is suitable.

Disable code splitting for the standalone output.

The entry page should use relative paths:

```html
<link rel="stylesheet" href="./assets/styles.css">
<script src="./assets/app.js"></script>
```

Do not use `type="module"` for the standalone entry point.

### Standalone content loading

Built-in content must be registered by the bundle.

Example:

```typescript
registerBuiltinCollection({
  id: "ja-jlpt-n5",
  languageId: "ja",
  category: "kanji",
  items: jlptN5Items,
});
```

The standalone application must not attempt to fetch the original JSON dataset from disk.

### Standalone storage

Use a storage capability check.

Preferred order:

1. IndexedDB, if usable.
2. In-memory storage if IndexedDB is unavailable.

The application must distinguish persistent and non-persistent storage.

Do not claim that in-memory data survives a browser restart.

Expose the storage status to the settings interface.

Standalone mode must remain usable even if persistent storage is unavailable.

## 2.2 Localhost Runtime

Localhost uses the same application code through a local HTTP server.

Suggested URL:

```text
http://localhost:5173/
```

Features:

- Native ES modules.
- IndexedDB.
- Service Worker.
- Full content loading.
- JSON imports.
- ZIP imports.
- Offline caching.
- Local media.
- Persistent progress.

Use the same storage interface as GitHub Pages.

## 2.3 GitHub Pages Runtime

GitHub Pages provides static hosting.

The application must not depend on:

- Server-side rendering.
- API routes.
- Dynamic server functions.
- Backend authentication.
- Database connections.

Use a hash-based router.

Example routes:

```text
/#/
/#/learn
/#/study
/#/library
/#/dictionary
/#/progress
/#/settings
```

Hash routing prevents the need for custom server-side route rewriting.

### Base path

The production build must account for repository subpaths.

Example:

```text
https://username.github.io/truelingo/
```

All asset paths must work under the repository subpath.

Do not hardcode root-relative paths that break repository deployments.

---

# 3. Build System

## 3.1 Recommended Build Tool

Use Vite for:

- Development server.
- TypeScript processing.
- Web production builds.
- Asset management.

Use an appropriate bundling configuration for standalone output.

Vite is not a runtime UI framework.

## 3.2 Build Targets

There are two principal outputs.

### Web

```text
dist/
├── index.html
├── assets/
├── data/
├── media/
├── manifest.webmanifest
└── sw.js
```

Used by localhost and GitHub Pages.

### Standalone

```text
standalone/
├── index.html
├── assets/
│   ├── app.js
│   └── styles.css
└── media/
```

Used through `file://`.

Both builds must share the same TypeScript application logic.

A standalone build should not be considered complete until it has been opened directly in a real browser.

## 3.3 Suggested Build Commands

```bash
npm run dev
npm run build
npm run build:standalone
npm run preview
npm run test
npm run typecheck
npm run lint
```

The exact implementation may change as long as these capabilities remain available.

---

# 4. Application Core

The core coordinates application features without implementing language-specific behavior.

## 4.1 Responsibilities

- Application initialization.
- Runtime configuration.
- Navigation.
- Event coordination.
- Content registration.
- Language registration.
- Study-session management.
- User preferences.
- Storage initialization.

## 4.2 Bootstrap Flow

```text
Application starts
       |
       v
Determine runtime
       |
       v
Load configuration
       |
       v
Initialize storage
       |
       v
Register language modules
       |
       v
Register built-in content
       |
       v
Load installed content
       |
       v
Restore application state
       |
       v
Initialize UI
```

Initialization failures should be handled gracefully.

For example, if IndexedDB fails, the application should report the problem and use the supported fallback rather than simply refusing to start.

## 4.3 Router

Use a lightweight native hash router.

Do not introduce a routing library without a demonstrated need.

It should support:

- Navigation.
- Parameters.
- Query parameters.
- Not-found handling.
- Route guards for application state where necessary.

There must be no authentication guards.

---

# 5. Language Module Architecture

Language modules implement behavior that differs between languages.

They must not become independent applications.

## 5.1 Language Module Responsibilities

The shared core owns language-independent functionality:

- Learning sessions.
- Exercises and assessment infrastructure.
- Spaced repetition.
- Progress tracking and statistics.
- Study sets.
- Content import and export.
- Persistence.
- Synchronization.

Language modules own language-specific functionality:

- Language identification.
- Writing systems and character handling.
- Input normalization.
- Answer checking.
- Input conversion.
- Transliteration where applicable.
- Pronunciation support.
- Language-specific content validation.
- Language-specific exercise implementations.
- Grammar, conjugation, declension, number, and counter rules.
- Furigana parsing and display support.

A language module should not directly manage global application storage, scheduling, or session state.

The core must not assume that all languages use Kanji, Kana, Romaji, Cyrillic, transliteration, or the same grammar and answer-normalization rules. Japanese and Russian are separate modules; neither defines the behavior of the other.

## 5.2 Interface

A conceptual interface:

```typescript
export interface LanguageModule {
  id: string;
  name: string;
  nativeName: string;

  capabilities: LanguageCapabilities;

  normalizeInput(input: string): string;

  checkAnswer?(
    input: string,
    acceptedAnswers: string[],
    context?: AnswerContext,
  ): AnswerResult;

  getDisplayReading?(item: LearningItem): string | undefined;

  validateItem(item: unknown): ValidationResult;

  conjugateVerb?(verb: string, form: string): string | undefined;

  conjugateAdjective?(
    adjective: string,
    wordClass: string,
    form: string,
  ): string | undefined;

  readNumber?(value: number): string | undefined;

  readCounter?(value: number, counter: string): string | undefined;

  parseFurigana?(
    text: string,
  ): readonly { readonly text: string; readonly reading?: string }[];

  /**
   * Optional canonical form for local reference search. It folds script, width,
   * and case without changing meaning.
   */
  foldForSearch?(text: string): string;
}
```

`LanguageCapabilities` should describe supported behavior without requiring all languages to implement identical features.

For example:

```typescript
export interface LanguageCapabilities {
  writingSystems?: string[];
  inputConversion?: boolean;
  answerChecking?: boolean;
  conjugation?: boolean;
  numberReading?: boolean;
  furigana?: boolean;
  supportsPitchAccent?: boolean;
  supportsPronunciation: boolean;
  supportedExerciseTypes: ExerciseType[];
}
```

This interface is illustrative. Adjust the exact properties when implementing real modules.

## 5.3 Japanese Module

Suggested structure:

```text
languages/
└── japanese/
    ├── index.ts
    ├── kana.ts
    ├── romaji.ts
    ├── conjugation.ts
    ├── numbers.ts
    └── furigana.ts
```

The implemented module exposes conjugation, number/counter reading, furigana
parsing, and local-search folding through optional capability methods. Core
study, scheduling, and content code calls those methods rather than embedding
Japanese rules.

Keep Japanese-specific rules out of the core.

Language modules are added only when their product behavior is in scope. The initial supported modules are Japanese and Russian; language-specific rules stay inside their respective modules, while application services and shared content systems remain language-neutral.

## 5.4 Russian Module

Suggested structure:

```text
languages/
└── russian/
    ├── index.ts
    ├── text.ts
    └── speech.ts
```

The Russian module implements Cyrillic normalization, answer checking, stress-mark stripping, display readings, and search folding. It reports only the capabilities it provides:

- Cyrillic writing system.
- Direct Cyrillic input, with no transliteration input conversion.
- Answer checking.

It does not implement romaji conversion, kana, kanji, furigana, counters, or Japanese conjugation. Those capabilities remain absent rather than stubbed, which keeps optional language features genuinely optional.

Russian stress marks are display-only metadata. They are removed before speech synthesis and answer comparison, and `ё` and `е` are folded for comparison. Different words must still remain different after normalization.

The Russian content collections and courses are registered through the same content, exercise, scheduling, and progress infrastructure as Japanese.

---

# 6. Content Architecture

The application should distinguish between content packs, collections, and individual learning items.

## 6.1 Terminology

| Term          | Definition                                           |
| ------------- | ---------------------------------------------------- |
| Language      | Language being learned                               |
| Content pack  | Installable package containing learning materials    |
| Collection    | A registered group of related learning items         |
| Learning item | Individual piece of learning content                 |
| Course        | Structured learning curriculum                       |
| Lesson        | One section inside a course                          |
| Study set     | User-created selection of collections or items       |
| Exercise      | A specific method of practising an item              |
| Study session | One active learning activity                         |
| Progress      | A user's review state for an item within a study set |

Do not use `deck` as the primary application concept.

The original JLPT decks should become content collections.

## 6.2 Content Manifest

The built-in application contains a manifest.

Example:

```json
{
  "version": 1,
  "collections": [
    {
      "id": "ja-jlpt-n5-kanji",
      "languageId": "ja",
      "category": "kanji",
      "name": "JLPT N5 Kanji",
      "contentPath": "data/languages/japanese/jlpt/n5.json"
    },
    {
      "id": "ja-hiragana-basic",
      "languageId": "ja",
      "category": "kana",
      "name": "Basic Hiragana",
      "contentPath": "data/languages/japanese/kana/basic.json"
    }
  ]
}
```

The manifest is the authoritative registry for built-in collections.

The web build validates the manifest at startup and derives an item-free
catalog (names, categories, counts, attribution, and JLPT level) from it. Cards,
navigation, and settings read the catalog; routes call `ensure(collectionId)` or
`ensureLanguage(languageId)` before rendering item-level views. This keeps the
JLPT decks out of the initial download until a route actually needs them.
Standalone builds use the same loader with inlined modules.

The UI should discover available collections rather than hardcoding category-specific lists.

## 6.3 Learning Item Model

Use a common envelope and category-specific payload.

Conceptually:

```typescript
export interface LearningItem {
  id: string;
  languageId: string;
  type: string;
  collectionId: string;
  tags: string[];
  level?: string;

  data: unknown;
}
```

The actual TypeScript implementation should use discriminated unions instead of leaving all item data untyped.

A collection has exactly one category. Every item's `type` must match its collection's category; a collection that mixes item types is invalid. This keeps collection filters and category-specific views unambiguous.

Examples of item types:

```typescript
type ItemType =
  | "kana"
  | "kanji"
  | "vocabulary"
  | "grammar"
  | "conjugation"
  | "counter"
  | "sentence"
  | "reading"
  | "custom";
```

Do not assume this list is exhaustive.

New categories should be addable without changing unrelated parts of the application.

Furigana is stored as plain text using `{base|reading}` or the trailing-kanji
form `漢字[reading]`. The Japanese language module parses it, and the UI renders
ruby nodes with text content. Imported furigana is never inserted as HTML.

Items may declare `media` references for images, audio, or video. A reference
is a safe relative path plus optional metadata. Built-in media resolves against
`document.baseURI`; imported media is stored as a blob in the `mediaAssets`
store and resolved through an object URL. Text-like blobs are gzip-compressed
when that saves at least 10%, and compressed audio, video, and image formats
keep their bytes. Object URLs are created and decompressed only when a view
resolves a specific asset, so the whole media store is never materialized.
The media resolver caches stored assets but exposes `invalidate()` so imports
and removals are visible without a reload. Views that create object URLs must
rely on the shared resolver rather than constructing blob URLs themselves.

## 6.4 Stable IDs

Every learning item must have a stable, globally distinguishable ID.

Recommended convention:

```text
ja:jltp-n5:kanji:0001
ja:hiragana:basic:ka
ja:vocabulary:n5:0001
```

For migrated legacy cards that have no IDs:

- Generate deterministic IDs based on source collection and original card position.
- Preserve IDs once generated.
- Never regenerate them on every application startup.
- Preserve the mapping across future content migrations.

This is important because progress records reference learning item IDs.

---

# 7. Course Architecture

Courses are separate from content collections.

A course describes a structured sequence of lessons.

Example:

```typescript
export interface Course {
  id: string;
  languageId: string;
  title: string;
  description: string;
  level?: string;
  sections: CourseSection[];
}

export interface CourseSection {
  id: string;
  title: string;
  description?: string;
  lessons: CourseLesson[];
}

export interface CourseLesson {
  id: string;
  title: string;
  summary: string;
  explanation: string;
  itemIds: string[];
  exerciseType?: ExerciseType;
}
```

A lesson may contain:

- Explanations.
- Vocabulary references.
- Grammar references.
- Example sentences.
- Exercises.
- Completion requirements.

Course progress is separate from SRS review progress. It is stored as a
`courseProgress` record keyed by course ID:

```typescript
export interface CourseProgressRecord {
  id: string; // course ID
  courseId: string;
  completedLessons: { lessonId: string; completedAt: string }[];
  updatedAt: string;
}
```

Completing a lesson does not automatically mean that every vocabulary item has been mastered.

Course content references existing learning items rather than duplicating them.

Learn routes load the active language and then validate that language's built-in
courses against the loaded content registry, warning when a referenced item is
missing or belongs to another language.

## 7.1 Statistics

Statistics are pure calculations over local records:

- `progress` for seen items and due reviews.
- `reviewHistory` for total reviews, accuracy, activity, and weak areas.
- The loaded content registry for totals and collection/category/JLPT grouping;
  the progress route loads the active language before calculating.

`src/progress/statistics.ts` does not write data and does not invent values. It
excludes progress records whose item is no longer installed from due counts and
seen totals, and it injects the current time so streak calculations are
testable.

---

# 8. Learning and Exercise Engine

The learning engine must not be tied to any particular content category.

## 8.1 Learning Item Flow

```text
Content collection
       |
       v
Learning item
       |
       v
Exercise selection
       |
       v
Prompt generation
       |
       v
User response
       |
       v
Language-specific answer checking
       |
       v
Exercise result
       |
       v
Progress update
       |
       v
Scheduling engine
```

## 8.2 Exercise Types

Initial supported types:

- Flashcard.
- Typed answer.
- Multiple choice.
- Matching.
- Fill in the blank.
- Cloze.
- Translation.
- Sentence ordering.
- Listening.
- Dictation.
- Reading comprehension.
- Writing.
- Recognition.

Not all types must be supported by every language or item.

## 8.3 Exercise Definition

An exercise definition should provide:

- Exercise type.
- Prompt.
- Answer requirements.
- Optional hints.
- Optional feedback.
- Supported interactions.

The UI renders an exercise using its type.

The exercise engine owns its evaluation behavior.

## 8.4 Answer Result

An answer checker should return a structured result.

For example:

```typescript
export interface AnswerResult {
  correct: boolean;
  normalizedAnswer?: string;
  expectedAnswers?: string[];
  feedback?: string;
}
```

Do not make the answer checker responsible for updating SRS progress.

Answer evaluation and scheduling are separate operations.

---

# 9. Study Set and Progress Model

Study sets retain the useful behavior of the original implementation.

## 9.1 Study Set

A study set contains:

- ID.
- Name.
- Collection IDs.
- Optional item restrictions.
- Study settings.
- Creation date.
- Modification date.

The same learning item can be studied in multiple study sets.

Its progress must be independent in each set.

## 9.2 Progress

Recommended structure:

```typescript
export interface ProgressRecord {
  id: string;
  studySetId: string;
  itemId: string;

  status: "correct" | "incorrect";

  dueAt: string | null;
  intervalDays: number;
  easeFactor: number;

  repetitions: number;
  lapses: number;

  deferredNextSession: boolean;

  lastReviewedAt: string | null;
}
```

Store persisted timestamps as ISO 8601 UTC strings. Scheduling functions accept
Unix milliseconds for their injected clock and convert only at the storage
boundary.

Do not use Infinity as a persisted date.

Use an explicit representation for items that should not return.

Do not generate progress records for unseen items.

Progress is sparse.

## 9.3 Study Session

A study session manages:

- New items.
- Due reviews.
- Current queue.
- Session settings.
- Current position.
- Session results.
- Missed items.

A study session should not be confused with long-term review progress.

## 9.4 Review History

Review history is an append-oriented record of individual review events.

It should allow statistics to be calculated independently of the current progress state.

At minimum:

- Item ID.
- Study set ID.
- Result.
- Review timestamp.
- Stable event ID.
- Stable device ID.
- Scheduling algorithm and version.
- Scheduling information needed for meaningful historical analysis.

Review events are immutable and append-oriented. Synchronization must not create duplicate events, discard events, or rewrite history during replay.

Avoid duplicating entire learning item objects in review history.

---

# 10. Scheduling Architecture

Scheduling must be implemented as a standalone TypeScript module.

It must not access IndexedDB directly.

It receives:

- Existing progress.
- User scheduling settings.
- Review result.
- Current timestamp.

It returns:

- Updated progress.
- Next review date or never-return state.
- Scheduling metadata.

## 10.1 Initial Algorithms

Port the existing scheduling behavior.

Preserve:

- Existing SRS intervals.
- Retry delay.
- Ease factor adjustment.
- Repetition count.
- Lapse count.
- Simple review mode.
- Fixed delays.
- Deferred next-session behavior.

Do not silently replace the existing algorithm with FSRS or another algorithm.

An advanced scheduler can be added later as an optional strategy.

## 10.2 Testability

The scheduler must accept an injected clock or explicit current timestamp.

Do not call `Date.now()` throughout scheduling logic.

This makes scheduling tests deterministic.

---

# 11. Storage Architecture

## 11.1 Storage Interface

Define a storage abstraction.

Conceptual interface:

```typescript
export interface StorageAdapter {
  readonly mode: "indexeddb" | "memory";

  initialize(): Promise<void>;

  get<T>(store: string, key: IDBValidKey): Promise<T | undefined>;

  put<T>(store: string, value: T): Promise<void>;

  delete(store: string, key: IDBValidKey): Promise<void>;

  getAll<T>(store: string): Promise<T[]>;

  transaction<T>(stores: string[], operation: () => Promise<T>): Promise<T>;
}
```

This is a conceptual API.

Refine the exact design when implementing the persistence layer.

Avoid exposing unnecessary raw database operations throughout the rest of the application.

## 11.2 Storage Implementations

### IndexedDB

Used by:

- Localhost.
- GitHub Pages.
- Standalone where supported.

### Memory storage

Used as a standalone fallback when persistent storage is unavailable.

It is not a replacement for persistent storage.

### Storage initialization

The application must detect:

- Whether IndexedDB exists.
- Whether it can be opened.
- Whether migrations succeed.
- Whether transactions work.

Do not assume that checking for the existence of `indexedDB` guarantees successful persistence.

## 11.3 Database Stores

Recommended stores:

```text
truelingo
│
├── studySets
├── progress
├── reviewHistory
├── settings
├── bookmarks
├── notes
├── courseProgress
├── installedPacks
├── customCollections
├── customItems
└── mediaAssets
```

Add indexes for frequently queried fields.

Examples:

- `studySetId`.
- `itemId`.
- `dueAt`.
- `collectionId`.
- `languageId`.
- `packId`.

Avoid storing the same large media object multiple times unnecessarily.

## 11.4 Database Versioning

Use incremental schema migrations.

Every database schema change must preserve compatible existing user data.

Never reset IndexedDB automatically when an upgrade fails.

Provide a useful recovery message and recommend exporting data when appropriate.

---

# 12. Import and Export Architecture

The import system should be separate from the learning engine.

## 12.1 Import Pipeline

```text
User selects file
       |
       v
Identify format
       |
       +------------------+
       |                  |
      JSON               ZIP
       |                  |
       v                  v
    Parse JSON         Extract manifest
       |                  |
       v                  v
    Validate           Validate paths
       |                  |
       |                  v
       |               Parse content
       |                  |
       +---------+--------+
                 |
                 v
          Validate schemas
                 |
                 v
          Check references
                 |
                 v
           Preview import
                 |
                 v
          Resolve conflicts
                 |
                 v
        Commit transaction
                 |
                 v
          Update registry
```

The imported content must be fully validated before it becomes available to the application.

## 12.2 Import Formats

### JSON

Supports standalone datasets.

The current format is a `truelingo-collection` envelope with
`formatVersion: 1` and a `collection` object. A bare collection object is also
accepted. The legacy deck shape (`uniqueId`, `name`, `cards`) is rejected and
must be converted to a native collection first.

Single JSON files cannot reference external media. Media belongs to a ZIP pack.

### ZIP

Supports complete content packs containing:

- `pack.json`.
- Collections.
- Learning items.
- Audio.
- Images.
- Licensing information.

`pack.json` uses `truelingo-content-pack` version 1. It declares the pack ID,
name, version, required license, optional attribution, collection files, and
asset files. Every declared file must exist, and declared collection IDs and
categories must match the parsed collection files.

The reader supports stored and deflated entries, validates the central directory
and local headers, checks CRCs, rejects encrypted and multi-disk archives, and
enforces limits before writing anything:

- 50 MB archive.
- 4,096 entries.
- 25 MB per entry.
- 100 MB total uncompressed content.

Decompression is streamed and aborted once an entry exceeds its limit, so a
declared size cannot hide a decompression bomb. Exported packs use stored
entries, so the runtime needs no compression dependency.

## 12.3 Content Pack Processing

Treat ZIP files and their contents as untrusted.

The ZIP importer must not extract arbitrary filesystem paths.

Do not execute imported JavaScript.

Do not permit HTML from a content pack to become application UI code.

Use the browser's Blob and File APIs for content assets.

## 12.4 Backup System

Application backup and content-pack export serve different purposes.

**Application backup**

Contains personal data:

- Study sets.
- Progress.
- Settings.
- Bookmarks.
- Notes.
- Course progress.
- Custom content metadata.
- Review history.

**Content-pack export**

Contains distributable learning materials:

- Collections.
- Items.
- Media.
- Metadata.
- Attribution.
- Licensing.

Keep these formats separate.

---

# 13. Synchronization Architecture

Synchronization is optional and provider-independent.

It must not change the local-first behavior of the application. Learning, progress, imports, and backups work without a provider, a network connection, or an account.

## 13.1 Layer Boundaries

```text
Features and Settings
          |
          v
  Synchronization Engine  <---->  Encryption Layer
          |                              |
          v                              v
   Storage / Repositories          Provider Adapter
                                         |
                                         v
                                    Provider API
```

The synchronization engine coordinates work and never calls a provider API directly.

Provider API and authentication logic live only in provider adapters.

The engine reads and writes through repository or storage interfaces, not raw IndexedDB calls.

## 13.2 Synchronization Engine

Responsibilities:

- Coordinate synchronization runs.
- Track local and remote synchronization state.
- Determine what changed since the last successful synchronization.
- Manage the offline synchronization queue.
- Coordinate conflict resolution.
- Preserve data integrity across retries and interruptions.
- Report status and errors without blocking learning.

Synchronization must be idempotent. Running it again after a partial upload, a lost response, or a repeated manual request must not duplicate data.

## 13.3 Provider Adapters

Required adapters:

- Google Drive.
- Dropbox.
- WebDAV.

A conceptual adapter interface:

```typescript
export interface SyncProviderAdapter {
  readonly id: string;

  connect(): Promise<void>;
  disconnect(): Promise<void>;

  getRemoteRevision(path: string): Promise<string | undefined>;

  download(path: string): Promise<Uint8Array | undefined>;

  upload(
    path: string,
    data: Uint8Array,
    expectedRevision?: string,
  ): Promise<string>;
}
```

The exact interface may change. The boundary must not.

Each adapter owns:

- Provider endpoint details.
- Provider-specific request and response formats.
- Provider authentication and token refresh.
- Provider error mapping.

The synchronization engine must contain no Google Drive, Dropbox, or WebDAV API logic.

## 13.4 Encryption Layer

Encryption happens in the client before upload.

- Use authenticated encryption.
- Derive keys from a user-controlled secret or passphrase.
- Keep plaintext keys and passphrases out of provider requests, URLs, logs, and error messages.
- Encrypt before the provider adapter receives the payload, so provider-specific code never sees plaintext learning data.
- Treat remote ciphertext as untrusted input and validate it after decryption.

Encryption protects cloud-stored data from the provider and other storage users. It does not protect a compromised device or data after decryption in the application.

## 13.5 Data Integrity

Synchronization relies on:

- Globally unique review event IDs.
- Stable device IDs.
- Event timestamps.
- Monotonic local synchronization metadata.
- Remote revision or version metadata.
- Idempotent upload and merge operations.

Rules:

- Review events are immutable.
- Repeated synchronization must not create duplicate review events.
- Review history must never be discarded during merging or replay.
- Concurrent reviews from different devices must both be preserved.
- Progress must not be reconciled with a simplistic last-write-wins rule.
- Conflict resolution must be deterministic, or it must stop and ask the user.

## 13.6 Authentication

Authentication is provider-specific.

- Use OAuth Authorization Code with PKCE where the provider supports and the runtime permits it.
- Do not embed provider client secrets in the application source.
- Keep authentication tokens in memory or in the most restricted browser storage available.
- Never log plaintext tokens, encryption keys, passphrases, or sensitive learning data.
- Handle token expiry, revoked access, and provider disconnection with a visible recovery path.
- Keep local data when authentication fails.

WebDAV authentication depends on the server. Require HTTPS and document that the quality of WebDAV security depends on the server configuration.

## 13.7 Runtime Limitations

- Cloud synchronization requires a supported HTTP or HTTPS environment.
- Do not assume `file://` supports OAuth redirects or cross-origin provider requests.
- Do not assume the browser runs synchronization in the background or after the application closes.
- Manual synchronization must always remain available.
- Optional synchronization may run while the application is open.
- `file://` standalone mode keeps local learning, import, export, and manual backup/restore even when cloud synchronization is unavailable.

## 13.8 Storage Integration

Synchronization-ready storage metadata belongs in the persistence layer, not in the learning engine.

The data model should be able to record:

- Device identity.
- Review event identity.
- Pending local changes.
- Last successful synchronization time.
- Remote revisions.
- Provider connection state.
- Unresolved conflicts.

These records are synchronization metadata. They must not change scoring, scheduling, or the meaning of learning progress.

Introducing this metadata must not implement cloud synchronization by itself.

---

# 14. Offline Architecture

## 14.1 HTTP Environments

Use a Service Worker.

The Service Worker manages application caching.

Suggested cache categories:

```text
truelingo-shell-v1
truelingo-content-v1
truelingo-media-v1
```

The exact names should include an appropriate application version.

Cache the built-in content needed for the offline experience.

## 14.2 Initial Offline Setup

The application should communicate whether offline resources are ready.

Do not claim offline readiness merely because a Service Worker has been registered.

Verify that required resources are actually available in the cache.

A first-visit workflow should:

1. Load the application.
2. Register the Service Worker.
3. Cache required static assets.
4. Cache mandatory built-in content.
5. Verify successful caching.
6. Notify the user when offline mode is ready.

## 14.3 Updates

On application updates:

- Install new cache versions.
- Preserve IndexedDB.
- Avoid breaking installed content packs.
- Remove obsolete caches only when safe.
- Handle incompatible data schemas through migrations.

## 14.4 Standalone

No Service Worker.

All required built-in assets are shipped in the distribution.

---

# 15. UI Architecture

Use native DOM APIs.

The UI should be organized into features and reusable components.

Suggested structure:

```text
features/
│
├── dashboard/
├── learn/
├── study/
├── library/
├── dictionary/
├── progress/
├── study-sets/
├── import-export/
└── settings/
```

Reusable UI components:

```text
ui/
├── audio-player.ts
├── furigana.ts
├── shadowing.ts
├── writing-practice.ts
├── components/
├── dialogs/
├── layouts/
├── notifications/
└── utilities/
```

The audio player wraps a native `<audio>` element with replay and a session
playback-rate preference. The writing surface is a canvas with pointer events and
an optional guide image; it is self-assessed and does not claim handwriting
recognition. The shadowing panel speaks through `src/media/speech.ts` and
records locally with MediaRecorder for manual comparison. Both features check
capabilities and show visible fallbacks; recordings are never uploaded or
persisted.

Pronunciation resolves through an ordered chain: a content media reference when
the item provides one, then the offline eSpeak NG engine in
`src/media/synth/`, then `speechSynthesis`. The engine is WebAssembly with
per-language dictionaries fetched on demand from `public/synth/`, which
`npm run build:synth` generates and which is not committed. A `file://` page
cannot fetch those assets, so the standalone build reports the engine as
unavailable and uses the device voice instead. The chain is language-neutral;
only the voice name mapping in `src/media/synth/voices.ts` knows about BCP 47
variants.

Local reference search lives in `src/reference/search.ts`. It builds an index
from registered content, folds text through the active language module, ranks
exact and prefix matches ahead of substring matches, and applies category
filters. The index is cached per registry and language and rebuilds only when
the registry revision changes, so repeat dictionary visits avoid re-folding
every item. Dictionary results link to the shared item detail view.

Theme preference lives in `src/ui/theme.ts`. The saved choice (`light`, `dark`,
or `system`) is stored under `truelingo.theme`; `system` follows
`prefers-color-scheme`. A small inline script in each HTML shell applies a saved
dark theme before the stylesheet loads, and the app shell exposes an accessible
toggle. Theme selection is presentation only: it never changes content or
learning state, and storage failures fall back to the system preference.

Avoid having all application state in one global mutable object.

Use small modules with clear ownership.

Provide a consistent event strategy.

Prefer native DOM event listeners and explicit state updates.

Do not introduce a global state management library.

---

# 16. Application Navigation

Use hash-based navigation.

Initial routes:

```text
#/
#/learn
#/learn/course/:courseId
#/learn/course/:courseId/lesson/:lessonId
#/study
#/study/:studySetId
#/library
#/library/:collectionId
#/library/:collectionId/item/:itemId
#/dictionary
#/progress
#/settings
```

Routes should be extensible.

Avoid hardcoding route decisions into content-specific components.

There are no login or registration routes.

---

# 17. Suggested Repository Layout

```text
truelingo/
│
├── index.html
├── package.json
├── tsconfig.json
├── vite.config.ts
│
├── AGENTS.md
├── SPEC.md
├── ARCHITECTURE.md
├── PLAN.md
├── README.md
│
├── public/
│   ├── media/
│   └── icons/
│
├── src/
│   ├── entries/
│   │   ├── web.ts
│   │   └── standalone.ts
│   │
│   ├── core/
│   ├── engine/
│   ├── languages/
│   ├── content/
│   ├── storage/
│   ├── sync/
│   ├── import-export/
│   ├── offline/
│   ├── features/
│   ├── ui/
│   ├── styles/
│   └── types/
│
├── content/
│   └── languages/
│       ├── japanese/
│       └── russian/
│
├── scripts/
│
├── tests/
│
├── dist/
└── standalone/
```

The final source organization may be adjusted based on implementation needs.

Do not create empty placeholder modules for every future feature.

---

# 18. Security and Privacy

The application must not send user data externally unless the user explicitly enables synchronization and authorizes a provider.

Important rules:

- Imported data is untrusted.
- Do not execute imported content.
- Avoid injecting untrusted strings through `innerHTML`.
- Validate every import.
- Use stable IDs.
- Prevent path traversal.
- Avoid external dependency requirements at runtime.
- Do not bundle API keys or provider client secrets.
- Do not automatically upload backups or learning data.
- Do not collect personal information unnecessarily.
- Encrypt synchronization payloads on the client before upload.
- Use authenticated encryption and derive keys from a user-controlled secret.
- Never upload plaintext learning data, encryption keys, or passphrases.
- Never log tokens, keys, passphrases, or decrypted personal data.
- Use OAuth Authorization Code with PKCE where supported and appropriate.
- Require HTTPS for provider communication and document WebDAV server security expectations.
- Handle expired authentication and provider disconnection without deleting local data.

Encryption protects data stored in the cloud. It does not protect a compromised device, the running application after decryption, or a malicious browser extension. Do not claim otherwise.

External links in imported materials should be treated as references, not automatically downloaded resources.

Document third-party content licensing.

---

# 19. Testing Architecture

Keep business logic testable without a browser UI.

Recommended test areas:

| Module           | Tests                               |
| ---------------- | ----------------------------------- |
| Scheduler        | Deterministic interval calculations |
| Answer checker   | Exact and alternate answers         |
| Language module  | Language-specific normalization     |
| Content loader   | Valid and invalid content           |
| ZIP importer     | Validation and security             |
| JSON importer    | Schema validation                   |
| Storage          | Create, update, delete, reload      |
| Backup           | Export and restoration              |
| Synchronization  | Queue, idempotency, conflicts       |
| Encryption       | Round-trip, wrong key, tampering    |
| Provider adapter | Mocked auth, upload, and download   |
| Study engine     | Queue and session progression       |
| Offline          | Cache readiness and update behavior |
| Runtime          | Standalone, localhost, GitHub Pages |

For browser-specific behavior, perform real browser smoke tests.

Do not rely exclusively on unit tests for `file://` support or Service Worker behavior.

---

# 20. Architectural Decision Records

The following decisions are considered fixed unless the product specification is explicitly changed.

| ID      | Decision                         | Reason                                                                |
| ------- | -------------------------------- | --------------------------------------------------------------------- |
| ADR-001 | Framework-free frontend          | Avoid unnecessary UI framework                                        |
| ADR-002 | TypeScript                       | Maintainable application logic                                        |
| ADR-003 | Vite as build tooling            | Static build and local development                                    |
| ADR-004 | No TrueLingo backend             | GitHub Pages compatibility                                            |
| ADR-005 | No mandatory authentication      | Immediate access; provider OAuth is only for optional synchronization |
| ADR-006 | IndexedDB                        | Local persistent data                                                 |
| ADR-007 | Memory fallback                  | Standalone browser compatibility                                      |
| ADR-008 | Classic-script standalone bundle | Direct `file://` execution                                            |
| ADR-009 | Hash-based routing               | Static hosting compatibility                                          |
| ADR-010 | Service Worker                   | HTTP-hosted offline functionality                                     |
| ADR-011 | Language modules                 | Multilingual extensibility                                            |
| ADR-012 | Generic learning engine          | Reusable learning behavior                                            |
| ADR-013 | JSON and ZIP imports             | Flexible user-provided content                                        |
| ADR-014 | Separate application backups     | User data portability                                                 |
| ADR-015 | GPL-3.0-or-later license         | Bundled eSpeak NG is GPL-3.0                                          |
| ADR-016 | On-device eSpeak NG engine       | 100+ languages without audio files                                    |
| ADR-017 | Optional cross-device sync       | Multi-device use without a backend                                    |
| ADR-018 | Provider-independent sync engine | Add providers without core changes                                    |
| ADR-019 | Client-side encryption           | Provider cannot read learning data                                    |

Any proposed change to these decisions must include:

- Reason for the change.
- Benefits.
- Disadvantages.
- Migration impact.
- Compatibility impact.

Do not silently change these decisions during implementation.
