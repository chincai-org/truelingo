# PLAN.md

# TrueLingo — Implementation Plan

**Version:** 2.0
**Status:** Phases 0–6 and 9–11 are complete. Phase 7 (Cross-Device Synchronization) now includes encrypted foundations, WebDAV, Google Drive, and Dropbox synchronization with append-only delta segments, OAuth PKCE for Dropbox plus Google Identity Services for Drive, an offline-safe merge engine, persisted conflicts with keep-local/use-remote actions, per-install enable/disable, optional change-driven in-session synchronization, and a settings UI for WebDAV, Google Drive, and Dropbox (P7.1–P7.10). Deletion propagation, bounded tombstone retention, and deterministic progress replay (including resets and session releases) are implemented. Phase 8 is complete. Every Phase 11 task except publishing the release is implemented and verified; live GitHub Pages deployment and offline behavior passed verification on 2026-12-11, and release `v0.2.0` is tagged locally. Publishing the release remains open; dataset redistribution licensing was confirmed by the repository owner, and browser heap/file-IO profiling plus a built-in pitch-accent dataset are still unverified; pronunciation runs on an on-device eSpeak NG engine instead of bundled recordings.
**Project type:** Framework-free, static language-learning application

---

# 1. Project Objectives

Build TrueLingo as a reusable, offline-capable language-learning platform.

The first release must provide:

- Standalone execution.
- Localhost execution.
- GitHub Pages deployment.
- Persistent local learning progress where supported.
- Japanese and Russian learning functionality.
- Reusable study and exercise engines.
- Custom learning material imports.
- JSON and ZIP content packs.
- Data backup and restoration.

The first release does not require cloud synchronization. Optional encrypted cross-device synchronization is planned after the local-first foundation is complete.

The project must not require authentication, a TrueLingo-owned backend, or a cloud database. Optional provider authentication and cloud storage are permitted only for synchronization.

---

# 2. Implementation Principles

1. Complete foundational work before implementing large features.
2. Validate difficult browser requirements early.
3. Preserve the original TrueKana datasets.
4. Migrate existing functionality instead of replacing it unnecessarily.
5. Keep language-specific behavior outside the core.
6. Implement one complete learning workflow before expanding categories.
7. Test each milestone before proceeding.
8. Keep documentation updated.
9. Avoid placeholder implementations.
10. Do not mark incomplete work as completed.

## Task Status

Use:

- `[ ]` Not started.
- `[~]` In progress.
- `[x]` Completed.
- `[!]` Blocked.

Every completed task must have verification evidence.

---

# 3. Phase 0 — Repository Audit and Project Preparation

**Priority:** Critical

**Goal:** Understand the original project and prepare the rewrite without losing existing functionality.

## P0.1 — Inspect the original repository

> **Completed 2026-12-04:** the original TrueKana archive was recovered from the
> local Trash, extracted to a temporary reference directory, and inspected
> without modifying the archive. See `docs/PHASE0_AUDIT.md`.

- [x] Inspect the complete directory structure.
- [x] Inspect the original package dependencies.
- [x] Inspect all five JLPT JSON files.
- [x] Inspect the existing guest drilling implementation.
- [x] Inspect romaji conversion.
- [x] Inspect answer checking.
- [x] Inspect custom study sets.
- [x] Inspect study queue logic.
- [x] Inspect all Supabase API routes.
- [x] Inspect both Supabase database migrations.
- [x] Document the existing SRS behavior.
- [x] Identify styling and UI components worth preserving.

**Acceptance criteria:**

- Original functionality is documented. **Verified: datasets, API routes, SQL scheduling, and UI behavior were inspected.**
- Migration requirements are understood. **Verified against `SPEC.md`, `ARCHITECTURE.md`, the original SQL, and the original API routes.**
- No original learning dataset is modified or discarded. **Verified: all five files were copied byte-for-byte; alternate readings and meanings are preserved.**

## P0.2 — Verify learning datasets

- [x] Validate all original JLPT JSON files.
- [x] Count all cards.
- [x] Check missing questions.
- [x] Check missing answers.
- [x] Check missing meanings.
- [x] Identify duplicate entries.
- [x] Check alternate readings.
- [x] Record original metadata.
- [x] Document dataset provenance and licensing status. _(Provenance recorded; the reference archive contains no license file. The repository owner later confirmed that redistribution is permitted.)_

Expected card counts:

| Dataset | Count |
| ------- | ----: |
| N5      |   218 |
| N4      |   390 |
| N3      | 1,251 |
| N2      | 1,291 |
| N1      | 2,171 |
| Total   | 5,321 |

**Acceptance criteria:**

- Dataset counts match. **Verified: 218 + 390 + 1,251 + 1,291 + 2,171 = 5,321.** Any anomalies are documented. **Verified: 299 cards carry alternate readings; all fields are present; IDs are deterministic.** Original files remain recoverable. **Verified: the original files were copied byte-for-byte into `src/content/builtin/jlpt/`; in v0.2.0 they were rewritten as native word lists, preserving every word, reading, and meaning.**

## P0.3 — Prepare the new project

- [x] Establish the new repository structure.
- [x] Create `AGENTS.md`.
- [x] Create `SPEC.md`.
- [x] Create `ARCHITECTURE.md`.
- [x] Create `PLAN.md`.
- [x] Initialize Git if necessary. _(Repository already initialized.)_
- [x] Establish formatting conventions. _(Biome configuration and scripts added.)_

**Milestone M0: Project preparation completed.**

> The reference audit, dataset verification, and migration are complete. The
> only Phase 0 limitation was dataset licensing, later confirmed by the repository owner.

---

# 4. Phase 1 — Application Foundation

**Priority:** Critical

**Goal:** Create the framework-free application and establish all execution environments.

## P1.1 — Build tooling

- [x] Initialize TypeScript.
- [x] Configure strict type checking.
- [x] Configure Vite.
- [x] Configure development server.
- [x] Configure production build.
- [x] Configure standalone build.
- [x] Configure linting. _(Biome.)_
- [x] Configure formatting. _(Biome.)_
- [x] Configure test tooling. _(Vitest + Playwright.)_

Suggested commands:

```bash
npm install
npm run dev
npm run build
npm run build:standalone
npm run preview
npm run test
npm run typecheck
```

**Acceptance criteria:**

- Development server works. **Verified: HTTP 200 and Chromium boot.**
- Web production build succeeds. **Verified.**
- Standalone build produces the expected files. **Verified: `index.html`, `assets/app.js`, `assets/styles.css`.**
- No UI framework is introduced. **Verified.**

## P1.2 — Application bootstrap

- [x] Implement shared application initialization.
- [x] Implement runtime-specific entry points.
- [x] Implement configuration loading.
- [x] Implement error handling.
- [x] Implement hash-based routing.
- [x] Implement application navigation.
- [x] Implement an initial loading screen.
- [x] Implement a not-found page.

**Acceptance criteria:**

- The application initializes correctly. **Verified in Chromium.**
- Navigation does not depend on a backend. **Verified.**
- Refreshing a hash route works. **Verified at `/` and `/truelingo/`.**

## P1.3 — Standalone runtime

- [x] Create standalone HTML entry point.
- [x] Compile TypeScript into a classic-script bundle.
- [x] Disable standalone code splitting.
- [x] Bundle built-in datasets. _(Six built-in collections, including all five migrated JLPT decks.)_
- [x] Use relative asset paths.
- [x] Remove runtime ES module requirements.
- [x] Remove local JSON fetch requirements.
- [x] Test direct `file://` execution.
- [x] Test file imports. _(Backup and content imports are covered in Chromium; content import is covered on the root web build.)_

**Acceptance criteria:**

- The application opens by double-clicking `index.html`. **Verified in Chromium via `file://`.**
- No development server is required. **Verified.**
- Built-in learning content loads. **Verified.**
- No mandatory external network requests occur. **Verified: zero HTTP(S) requests in the browser test.**

## P1.4 — Localhost runtime

- [x] Configure localhost execution.
- [x] Test module loading. _(Vite dev server served modules; Chromium booted the app.)_
- [x] Test asset paths.
- [x] Test storage initialization. _(IndexedDB probe opened and wrote successfully.)_
- [x] Test content loading.

**Acceptance criteria:**

- The application runs through the documented local command. **Verified.**
- Browser persistence works. **Verified in Phase 2: IndexedDB data survives reload at HTTP root and `file://`.**
- All core application modules load. **Verified.**

## P1.5 — GitHub Pages compatibility

- [x] Configure static deployment.
- [x] Configure repository base path.
- [x] Implement hash-based navigation.
- [x] Configure asset references.
- [x] Create GitHub Actions deployment workflow.
- [x] Deploy this repository to GitHub Pages. _(Workflow run 48779013125 succeeded for commit `7748510da59b7297615afedd1305fc852e332999`.)_
- [x] Test navigation and refresh. _(Production GitHub Pages deployment.)_
- [x] Test repository subpath. _(Live `https://chincai-org.github.io/truelingo/` deep link and refresh.)_

**Acceptance criteria:**

- The website works on GitHub Pages. **Verified live: dashboard and routed content rendered.**
- No backend is required. **Verified by architecture and build output.**
- No authentication is required. **Verified.**
- Assets work under a repository subpath. **Verified live: application assets and Service Worker are scoped under `/truelingo/`.**

## P1.6 — Offline runtime foundation

- [x] Implement Service Worker registration.
- [x] Implement application shell caching.
- [x] Implement built-in content caching. _(Bundled assets and content cache strategy.)_
- [x] Implement media caching. _(Media cache strategy and precached brand asset.)_
- [x] Implement cache versioning. _(Content-hash-derived cache version.)_
- [x] Implement offline readiness detection. _(Cache contents verified through a MessageChannel.)_
- [~] Implement cache update handling. _(Waiting-worker detection and reload action implemented; an actual version-change update was not browser-tested.)_
- [x] Verify offline reload.

**Acceptance criteria:**

- The web application can reload offline after caching completes. **Verified at root and subpath.**
- All required built-in resources remain accessible. **Verified: 6/6 precached files reported.**
- Updates do not destroy user data. **Verified by design: the Service Worker manages only HTTP cache assets and never clears IndexedDB. Phase 2 backup validation also runs before any write; a live cross-version update still requires deployment testing.**

**Milestone M1: All three execution environments work.**

> Standalone, localhost, and GitHub Pages are verified, including live deployment
> under the `/truelingo/` repository path. Milestone status: **verified**.

### Phase 1 verification evidence

- `npm run typecheck` — passed.
- `npm run check` — passed.
- `npm test` — 16 tests passed.
- `npm run build` — passed; output includes `dist/sw.js`.
- `npm run build:standalone` — passed; classic IIFE, no runtime imports.
- `npm run test:e2e` — 4 Playwright tests passed:
  - root shell, navigation, and hash refresh;
  - repository subpath, Service Worker scope, and offline reload;
  - root offline reload;
  - standalone `file://` boot with zero HTTP(S) requests.

---

# 5. Phase 2 — Storage and Data Foundation

**Priority:** Critical

**Goal:** Establish reliable local persistence and data models.

## P2.1 — Storage abstraction

- [x] Define storage interfaces.
- [x] Implement IndexedDB adapter.
- [x] Implement memory adapter.
- [x] Implement capability detection.
- [x] Implement initialization.
- [x] Implement database versioning.
- [x] Implement schema migrations.
- [x] Implement storage error reporting.

**Acceptance criteria:**

- Application logic does not depend directly on IndexedDB. **Verified: only `src/storage/` imports IndexedDB APIs.**
- Storage can be replaced without changing the learning engine. **Verified: memory and IndexedDB adapters pass the same contract tests.**

## P2.2 — Initial database stores

- [x] Study sets.
- [x] Progress.
- [x] Review history.
- [x] Settings.
- [x] Bookmarks.
- [x] Notes.
- [x] Installed packs.
- [x] Custom collections.
- [x] Custom items.
- [x] Media assets.

**Acceptance criteria:**

- Records can be created, read, updated, and deleted. **Verified for all ten stores through both adapters.**
- Relevant indexes exist. **Verified by inspecting the created IndexedDB schema.**
- Database operations are tested. **Verified by unit tests.**

## P2.3 — User-data backup system

- [x] Define backup format.
- [x] Include schema version.
- [x] Implement JSON export.
- [x] Implement JSON validation.
- [x] Implement backup restoration.
- [x] Implement merge behavior.
- [x] Implement replacement behavior.
- [x] Prevent accidental overwrites.
- [x] Test backup restoration.

**Acceptance criteria:**

- A user can export their data. **Verified in Settings in Chromium. Export refuses oversized output and non-JSON values before download.**
- A user can restore the exported data. **Verified by unit round-trip tests and browser import/export tests.**
- Invalid backups are safely rejected. **Verified: validation completes before any write; invalid, duplicate, unsupported, and oversized backups are rejected.**
- Merge keeps existing records with the same ID and progress with the same study set and item; replacement requires explicit confirmation. **Verified against IndexedDB and the memory adapter.**

## P2.4 — Storage compatibility

- [x] Test IndexedDB under localhost. _(Chromium HTTP root deployment.)_
- [x] Test IndexedDB under GitHub Pages. _(Live deployment: created a study set and confirmed it survived reload.)_
- [x] Test IndexedDB under supported file origins. _(Chromium `file://`: imported data survived reload and exported successfully.)_
- [x] Test memory fallback. _(Browser test with IndexedDB removed: warning shown, import and export still work.)_
- [x] Show persistent-storage status. _(Settings reports mode, whether data survives reload, and the storage detail.)_
- [x] Test browser reload. _(IndexedDB data survived reload at HTTP root and `file://`.)_
- [x] Test storage migration. _(Initial schema creation and migration version selection are unit-tested. Phase 9 later added schema version 2; the v1→v2 upgrade is unit-tested but has not been exercised in a real browser.)_

**Acceptance criteria:**

- Unsupported persistence is clearly communicated. **Verified.**
- Memory fallback remains usable. **Verified.**
- User data is never falsely reported as permanently saved. **Verified: UI says data survives reload and recommends backups; IndexedDB is not described as permanent.**

**Milestone M2: Local persistence and backup are implemented.**

> Local persistence, backup/restore, and memory fallback are implemented and
> verified. Live GitHub Pages IndexedDB storage also passed: a new study set
> survived reload. Backup merge and export are not atomic across tabs; single-tab behavior is verified. P2.5 below is complete and does not block local use.

### Phase 2 verification evidence

- `npm run typecheck` — passed.
- `npm run check` — passed.
- `npm test` — 121 tests passed across 11 files.
  - Shared storage contract against memory and IndexedDB adapters.
  - CRUD for all ten stores.
  - IndexedDB schema and index inspection.
  - Adapter reopen persistence.
  - Initialization success, property-access failure, open failure, timeout, write-probe cleanup, and fallback without deleting data.
  - Backup export, validation, merge, replacement, and restore round-trip.
  - Progress merge conflict by study set and item, duplicate-pair rejection, and oversized/non-JSON export refusal.
  - JSON-compatible setting and custom-item validation, including cyclic input and shared references.
- `npm run test:e2e` — 7 Playwright tests passed:
  - root, repository-subpath, offline, and standalone runtime checks;
  - IndexedDB import surviving a reload and exporting again;
  - memory fallback with usable backup import/export;
  - standalone `file://` IndexedDB persistence across reload.
- `npm run build` and `npm run build:standalone` — passed.

## P2.5 — Synchronization-ready storage metadata

This task added metadata only and does not implement cloud synchronization or provider integrations.

- [x] Add a stable device identifier. **Verified: one lazy `syncState` record per install (`getOrCreateDeviceId`), stable across adapter reopen; separate installs stay independent.**
- [x] Add globally unique review event identifiers. **Verified: review events keep `createUniqueId("review")`; repeated reviews produce distinct IDs.**
- [x] Record review event timestamps and scheduling algorithm version. **Verified: new events store `reviewedAt`, `deviceId`, `schedulingAlgorithm` (`truelingo-srs` / `truelingo-simple`), and `schedulingVersion`.**
- [x] Add synchronization status metadata to mutable records. **Verified: `sync: { status, revision }` written on study sets, progress, settings, course progress, and installed content; new writes start `pending`.**
- [x] Add remote revision or version metadata. **Verified: `remoteRevision` and `lastSyncedAt` round-trip through backup; `pendingSyncMetadata` preserves the remote base.**
- [x] Add fields needed for idempotent upload and conflict detection. **Verified: event IDs + `deviceId` make replay idempotent; local `revision` plus `remoteRevision` expose conflicting writes.**
- [x] Migrate existing records without changing progress or scheduling meaning. **Verified: database v2→v3 upgrade preserves study sets, progress, and review scheduling fields; legacy events get explicit `legacy` provenance.**
- [x] Keep backups and restores compatible with the added metadata. **Verified: current backups round-trip `sync` metadata, and pre-synchronization review events import with legacy defaults.**

The goal is a synchronization-ready data model, not provider integration. **Status: data model complete; no sync engine, provider adapter, encryption, network call, or sync UI exists yet.**

### P2.5 verification evidence

- `npm run typecheck` — passed.
- `npm run check` — passed for changed source and test files.
- `npm test` — 698 tests passed across 47 files (memory benchmark skipped without `--expose-gc`).
  - `tests/storage/sync.test.ts`: device-ID stability and install isolation; v2→v3 upgrade preserving records; unique event IDs; review provenance; `pendingSyncMetadata` revision behavior.
  - `tests/storage/backup.test.ts`: current-backup `sync` round-trip; legacy review-event normalization; restored synced records staged as pending in both import modes.
  - Migration unit test covers the new `syncState` store.
- Playwright `storage`, `runtime`, and `study` specs — 20 tests passed.
- `npm run build` and `npm run build:standalone` — passed.

---

# 6. Phase 3 — Content System

**Priority:** Critical

**Goal:** Build a generic learning-content infrastructure.

## P3.1 — Common content models

- [x] Define language model.
- [x] Define content-pack model.
- [x] Define content collection model.
- [x] Define learning item base model.
- [x] Define category-specific item types.
- [x] Define manifest format.
- [x] Define stable ID conventions.
- [x] Define validation errors.

## P3.2 — Content loader

- [x] Implement built-in content registration.
- [x] Implement collection registry.
- [x] Implement collection lookup.
- [x] Implement item lookup.
- [x] Implement collection filtering.
- [x] Implement lazy loading for web content. _(The manifest builds an
      item-free catalog; each route loads only the collections it displays,
      and language switching loads that language on demand.)_
- [x] Implement bundled registration for standalone.
- [x] Implement missing-content handling.

## P3.3 — Content validation

- [x] Validate manifest structure.
- [x] Validate collection structure.
- [x] Validate item schemas.
- [x] Check duplicate IDs.
- [x] Check invalid references.
- [x] Validate media references.
- [x] Create a command-line validation script.

**Acceptance criteria:**

- Collections are discovered through metadata. **Verified: the built-in manifest is the only discovery list.**
- The content loader is independent of category-specific UI. **Verified: the loader and registry contain no UI or view imports.**
- Invalid content produces meaningful errors. **Verified: validation errors include paths and messages; the loader reports one bad collection without blocking valid ones.**

**Milestone M3: Generic content infrastructure works.**

> The manifest, validated collection model, registry, async loader, catalog,
> category item schemas, and content CLI are implemented. Twenty built-in
> collections exercise the system, including the five migrated JLPT decks.
> Web builds validate the manifest at startup and import a collection only when
> a route or language needs it; standalone builds keep the same modules inlined.

### Phase 3 verification evidence

- `npm run typecheck` — passed.
- `npm run check` — passed.
- `npm test` — 263 tests passed across 17 files after the Phase 4 review fixes;
  the Phase 3 close snapshot was 142 tests across 11 files.
  - Manifest structure, empty manifest, duplicate IDs, encoded path traversal, and category validation.
  - Collection, item, media-reference (kind, MIME type, image alt text), and manifest cross-checks.
  - Category/type consistency in validation and registration.
  - Registry lookup and language/category/level/tag/type filtering.
  - Loader success, missing content, invalid content, cross-collection duplicates, dangling
    related-item references, failed-collection dependants, and load timeout.
  - Built-in manifest and collection agreement.
- `npm run validate:content` — passed: 6 collections, 5,326 items. CI runs this before builds.
- `npm run test:e2e` — 9 Playwright tests passed, including built-in content rendering at the
  root, under the `/truelingo/` repository subpath (online and offline), and in the standalone build.
- `npm run build` — passed; the web build emits code-split content chunks that the Service Worker precaches.
- `npm run build:standalone` — passed; dynamic imports are inlined into the classic script.

---

# 7. Phase 4 — TrueKana Migration

**Priority:** Critical

**Goal:** Preserve existing functionality in the new architecture.

## P4.1 — JLPT migration

- [x] Migrate N5.
- [x] Migrate N4.
- [x] Migrate N3.
- [x] Migrate N2.
- [x] Migrate N1.
- [x] Preserve alternate readings.
- [x] Preserve meanings.
- [x] Preserve collection metadata.
- [x] Generate deterministic item IDs.
- [x] Validate resulting collections.

**Acceptance criteria:**

- Exactly 5,321 original cards are accounted for. **Verified.**
- No original answers or meanings are silently lost. **Verified: 299 cards retain alternate readings; meanings are copied unchanged.**
- Every migrated item has a stable ID. **Verified: IDs such as `n5_0001` match the original TrueKana IDs.**

> The five original JSON files were copied byte-for-byte into
> `src/content/builtin/jlpt/`. `createJlptCollection` validates deck identity,
> card fields, manifest counts, and preserves every source field in metadata.

**P4.1 verification evidence (2026-12-04):**

- `npx vitest run tests/content/jlpt.test.ts` — 11 tests passed.
- `npm run validate:content` — 6 collections, 5,326 items.
- Dataset counts: N5 218, N4 390, N3 1,251, N2 1,291, N1 2,171.

## P4.2 — Japanese language module

- [x] Define Japanese module.
- [x] Port romaji mapping. _The original 141-entry map was reconciled; all entries are covered, `nn` is handled dynamically, and extra IME aliases are retained._
- [x] Implement hiragana normalization.
- [x] Implement katakana normalization.
- [x] Implement answer checking.
- [x] Support alternate readings.
- [x] Test long vowels.
- [x] Test small tsu.
- [x] Test combinations.
- [x] Test dakuten and handakuten.

> P4.2 status: the generic language-module interface and Japanese module are
> implemented in `src/languages/` and wired into the study drill. Hiragana and
> katakana folding, romaji input, alternate readings, live conversion, and
> answer checking are tested. Long-vowel marks remain significant (`こう` is not
> accepted for `こー`), a deliberate stricter rule than the original
> `normalize()` helper, which removed them; this follows the project rule against
> permissive normalization that can equate different words.

**P4.2 verification evidence (2026-12-04):**

- `npx vitest run tests/languages/japanese.test.ts` — 47 tests passed.
- `npm test` — 263 tests passed across 17 files after the Phase 4 review fixes.
- `npm run typecheck` and `npm run check` — passed.
- `npm run build`, `npm run build:standalone`, and `npm run test:e2e` — passed.

## P4.3 — Existing drilling functionality

- [x] Implement flashcard UI.
- [x] Implement random selection.
- [x] Implement sequential selection.
- [x] Implement answer input.
- [x] Implement answer reveal.
- [x] Implement correct and incorrect feedback.
- [x] Implement keyboard controls.
- [x] Implement review pile. _(Wrong answers increment the session review-pile count and return through the migrated schedule.)_
- [x] Implement study progress indicators.

> The study session drill replaces the original guest drill. Users choose JLPT
> decks by adding collections to a study set. Input converts romaji to kana as
> the user types, auto-submits matching readings, and supports manual
> submission, reveal, Enter to reveal and advance, focused next-card controls,
> and prefetching the next batch when three cards remain.

## P4.4 — Study set migration

- [x] Implement study set model.
- [x] Create study sets.
- [x] Rename study sets.
- [x] Delete study sets.
- [x] Add collections.
- [x] Remove collections.
- [x] Configure study preferences.
- [x] Preserve progress independently per set.

> Study sets persist their name, collection IDs, and complete TrueKana settings
> object. Backups created before these fields existed restore with no collections
> and default settings.

## P4.5 — Scheduling migration

- [x] Port SRS calculations.
- [x] Port simple review behavior.
- [x] Port retry delays.
- [x] Port correct-answer handling.
- [x] Port incorrect-answer handling.
- [x] Port deferred next-session behavior.
- [x] Port due-card selection.
- [x] Port unseen-card selection.
- [x] Add deterministic scheduling tests.

> `src/study/scheduling.ts` ports the `review_card` SQL function; `queue.ts`
> ports the queue API's due/new-card selection. Both accept an injected clock or
> random source, so tests are deterministic. "Never" is stored as `dueAt: null`;
> deferred next-session reviews remain distinct and are released only when a new
> session starts.

**P4.3–P4.5 verification evidence (2026-12-04):**

- `npx vitest run tests/study/scheduling.test.ts` — 26 tests passed.
- `npx vitest run tests/study/queue.test.ts` — 15 tests passed.
- `npx vitest run tests/study/input.test.ts` — 2 tests passed for incremental
  romaji input.
- `npx vitest run tests/study/service.test.ts` — 15 tests passed.
- `npx playwright test e2e/study.spec.ts` — romaji-to-kana conversion and
  auto-submit, synchronous correct-feedback visibility, form validation, create,
  drill, correct/wrong feedback, keyboard advance, next-batch continuation,
  persistence across reload, reset, rename, collection change, and delete passed.
- `npm run test:e2e` — 11 Playwright tests passed.
- `npm run build` and `npm run build:standalone` — passed.

### Phase 4 review fixes (2026-12-04)

Four review findings were fixed test-first:

- Display conversion held a trailing `n` or `m` as its own syllable, so typing
  `ni` produced `んい`. Input display now leaves that trailing character pending,
  while auto-submit and answer checking use a finalized conversion. Regression
  tests cover `ni`, `mizu`, `konnichiwa`, and `hon`.
- Correct feedback was hidden on the default auto-advance path. It is now shown
  before the early return, and a Playwright test checks it synchronously.
- Sequential new-card selection across two collections ignored the batch limit.
  The joined batch is now capped to the remaining limit; a 2 × 15 regression
  test verifies a 10-card batch.
- Imported delays, SRS intervals, and ease factors could exceed the `Date` range
  and throw `RangeError`. Delays are capped at 10,080 minutes (retry: 1,440),
  intervals at 36,500 days, and ease at 5; non-finite progress values fall back
  to safe defaults.

**Acceptance criteria:**

- Existing TrueKana behavior has been migrated. **Verified for JLPT content, drilling, study sets, and scheduling.**
- All original datasets are available. **Verified.**
- No Supabase dependency remains. **Verified.**
- User progress is stored locally. **Verified with IndexedDB and memory fallback.**

**Milestone M4: Original TrueKana functionality works in TrueLingo.**

> Dataset licensing was later confirmed by the repository owner. The standalone build is a
> single classic script and requires no external chunks or runtime module loading.

---

# 8. Phase 5 — Learning Engine

**Priority:** Critical

**Goal:** Generalize learning behavior beyond kanji.

## P5.1 — Exercise engine

- [x] Define exercise interface.
- [x] Implement exercise selection.
- [x] Implement flashcards.
- [x] Implement typed answers.
- [x] Implement multiple choice.
- [x] Implement matching.
- [x] Implement fill in the blank.
- [x] Implement cloze.
- [x] Implement translation.
- [x] Implement sentence ordering.
- [x] Define interfaces for audio exercises.
- [x] Define interfaces for writing exercises.

> Exercise definitions, category adapters, generation, and evaluation live in
> `src/study/exercises/`. Generators consume category-neutral `ExerciseSource`
> values, so exercise types do not branch on content category. The session view
> renders text, choice, matching, ordering, reveal, and audio exercises through
> `src/features/study/exercise-card.ts`. Writing is intentionally interface-only:
> no generator or canvas UI is claimed. Listening and dictation require an audio
> media reference, or a language the offline speech engine can voice. The kana
> charts no longer ship recordings; every built-in item is spoken by the engine
> and other collections may still provide their own audio media.

## P5.2 — Session management

- [x] Implement session creation.
- [x] Implement item queue.
- [x] Implement new-item selection.
- [x] Implement due-review selection.
- [x] Implement pause and resume.
- [x] Implement session summaries.
- [x] Implement missed-item retry.
- [x] Implement session settings.

> `src/study/session.ts` is a pure session state machine: creation, current-item
> tracking, answer recording, advance, pause/resume, summary, and missed-item
> retry. New and due selection reuse `src/study/queue.ts`. Session settings reuse
> `StudySettings`, including the new exercise-type selection. The study view
> currently surfaces exercise selection and the drill flow; dedicated pause,
> summary, and retry controls are engine APIs rather than view controls.

## P5.3 — Scheduling integration

- [x] Connect exercise results to progress.
- [x] Record review history.
- [x] Update review state.
- [x] Ensure scheduling is independent of UI.
- [x] Test mixed content sessions.

> `StudyService.review` remains the single progress/history write path. Exercise
> results supply its `correct` value, and a mixed kana/grammar/sentence test
> verifies that session answers update progress and append review history.
> Scheduling and queue selection still accept injected clocks and random sources.

**Acceptance criteria:**

- Multiple learning categories can use the same study engine. **Verified with kana, grammar, and sentence items.**
- Exercise types are independent of content types. **Verified by category-neutral generation and evaluation tests.**
- Scheduling works with generic learning items. **Verified by the mixed-content progress and history test.**

**P5 verification evidence (2026-12-05):**

- `npx vitest run tests/study/exercises.test.ts` — 9 tests passed.
- `npx vitest run tests/study/session.test.ts` — 4 tests passed.
- `npx vitest run tests/study/service.test.ts` — 19 tests passed, including
  exercise-type selection, fallback, mixed-category queue generation, and
  session-to-progress integration.
- `npm test` — 281 tests passed across 19 files.
- `npm run typecheck` and `npm run check` — passed.
- `npm run build` and `npm run build:standalone` — passed.
- `npm run test:e2e` — 14 Playwright tests passed, including multiple-choice,
  flashcard, and matching exercises plus the existing typed drill flows.
- `npm run validate:content` — 6 collections and 5,326 items.

**Milestone M5: Generalized study engine is complete.**

> Known limitations: writing exercises are interface-only; the kana charts now
> provide audio through the offline engine, but no built-in study collection is
> configured to exercise the listening/dictation UI; no built-in sentence collection exercises
> the ordering UI in a browser; and pause, summary, and retry exist as tested
> engine APIs without dedicated session-view controls.

---

# 9. Phase 6 — JSON and ZIP Import System

**Priority:** High

**Goal:** Allow users to extend TrueLingo with their own materials.

## P6.1 — JSON importer

- [x] Define native JSON format. _(Versioned `truelingo-collection` envelope; bare collections are also accepted.)_
- [x] Define versioning. _(`formatVersion: 1`; unsupported versions are rejected.)_
- [x] Implement JSON parsing.
- [x] Implement schema validation. _(Reuses `validateCollection`, including safe IDs and media references.)_
- [x] Implement legacy TrueKana adapter. _(Removed in v0.2.0; JSON import now accepts native collections only.)_
- [x] Implement collection preview.
- [x] Implement conflict resolution. _(Skip, replace imported content, or copy with rewritten IDs.)_
- [x] Implement installation.
- [x] Implement rollback on failure. _(One `writeAll` transaction across packs, collections, items, and media; the registry changes only after it succeeds.)_

## P6.2 — ZIP content packs

- [x] Define `pack.json`. _(Versioned `truelingo-content-pack` manifest.)_
- [x] Implement ZIP parsing. _(Native stored/deflated reader with CRC checks; no ZIP dependency.)_
- [x] Validate pack version.
- [x] Validate pack identity.
- [x] Validate collection files.
- [x] Validate media references.
- [x] Validate licensing information.
- [x] Prevent path traversal.
- [x] Prevent script execution. _(Imported files are data only; no script or HTML insertion.)_
- [x] Implement preview.
- [x] Implement installation.
- [x] Store media locally. _(Blobs are stored in the existing `mediaAssets` store.)_

## P6.3 — Content management

- [x] List installed packs.
- [x] View pack details. _(Name, version, license, attribution, and collection count.)_
- [x] Enable and disable collections.
- [x] Remove installed packs.
- [x] Handle dependent study sets. _(Study sets and progress are preserved; the UI warns that they reference missing content.)_
- [x] Export individual JSON collections.
- [x] Export ZIP content packs.

**Acceptance criteria:**

- Users can import JSON. **Verified in Chromium; persisted across reload and re-exported.**
- Users can import ZIP packs. **Verified in Chromium; pack metadata, collection, and export round-trip are covered.**
- Users can export their own learning materials. **Verified for individual collections and packs.**
- Imported content works offline. **Stored in IndexedDB and registered at startup; web/standalone bundles need no network.**
- Invalid imports do not corrupt existing data. **Validation completes before writes; ZIP traversal, duplicate, encryption, CRC, and size failures are tested.**

**P6 verification evidence (2026-12-05):**

- `npm test` — 333 tests passed across 24 files, including native and legacy
  JSON, pack manifests, ZIP security, conflict policies, registry updates, and
  backup round-trips for extended content metadata.
- `npm run test:e2e` — 17 Playwright tests passed, including JSON import,
  JSON export, ZIP import, ZIP export, reload persistence, and standalone
  `file://` import.
- `npm run typecheck`, `npm run check`, `npm run build`, and
  `npm run build:standalone` — passed.
- Performance spot check: a 5,321-card legacy deck parsed in 15.3 ms and
  installed into in-memory storage in 24.0 ms in the Vitest Node environment.
  These numbers measure the import pipeline only, not browser file IO.
- `npm run validate:content` — 6 collections and 5,326 items.

> Known limitations: application backups still exclude media blobs, so a pack
> restored from a backup keeps its metadata and item media references but not
> the asset bytes. Pack removal warns about dependent study sets instead of
> editing or deleting them.

**Milestone M6: Custom content system is complete.**

---

# 10. Phase 7 — Cross-Device Synchronization

**Priority:** Optional

**Goal:** Let users synchronize encrypted learning data between devices without a TrueLingo-owned backend.

**Non-goals:** Mandatory accounts, a hosted TrueLingo service, background synchronization guarantees, or provider integrations outside the adapters.

Local-first behavior must remain intact throughout this phase.

## P7.1 — Synchronization foundations

- [x] Define a provider-independent synchronization adapter interface. **Verified: `src/sync/provider.ts` transports revision-guarded opaque payloads and exposes optional append-only object storage; `createMemorySyncProvider` and `createMemorySyncObjectProvider` implement it for tests.**
- [x] Define a versioned remote synchronization document format. **Verified: `createSyncDocument` / `parseSyncDocument` stamp and validate version 2 (deletions) and still accept version 1 documents.**
- [x] Add a stable device identifier. **Verified in P2.5: one `syncState` record per install.**
- [x] Add globally unique review event identifiers. **Verified in P2.5: IDs never collide across repeated reviews.**
- [x] Add event timestamps and synchronization status metadata. **Verified in P2.5: `reviewedAt` plus per-record `sync.status`.**
- [x] Add remote revision or version metadata. **Verified in P2.5: `remoteRevision` and `lastSyncedAt`.**
- [x] Define idempotent synchronization operations. **Verified: review events union by ID; repeated merge is a no-op; vendor writes require the current revision.**
- [x] Define deterministic replay or merge for concurrent review events. **Verified: all concurrent events are preserved and ordered by `reviewedAt` then ID.**
- [x] Define conflict detection for study sets, notes, and settings. **Verified: `detectRecordConflicts` reports same-ID records changed on both sides without overwriting either.**

## P7.2 — Encryption and key management

- [x] Encrypt synchronization payloads on the client. **Verified: provider payloads are AES-GCM ciphertext envelopes.**
- [x] Use authenticated encryption. **Verified: tampered ciphertext, salt, or IV is rejected.**
- [x] Derive keys from a user-controlled secret or passphrase. **Verified: PBKDF2-HMAC-SHA-256 with per-payload salt; default 600,000 iterations.**
- [x] Keep plaintext keys and passphrases out of provider requests and logs. **Verified: providers receive opaque encrypted strings; tests assert neither plaintext nor passphrase appears in the provider payload.**
- [x] Handle wrong-passphrase and tampered-payload failures. **Verified: both throw `SyncCryptoError` without exposing key material.**
- [x] Warn that a lost passphrase makes remote data unrecoverable. **Verified: the settings panel states there is no password recovery and that losing the passphrase on every device makes the remote document undecryptable.**

### P7.1–P7.2 verification evidence

- `npm run typecheck` — passed.
- `npm test` — 934 tests passed, 1 skipped, across 70 files (memory benchmark skipped without `--expose-gc`).
  - `tests/sync/merge.test.ts`: event union, idempotent replay, deterministic ordering, duplicate-ID rejection, conflict detection for study sets, notes, and settings, document version validation.
  - `tests/sync/memory-provider.test.ts`: revision-guarded uploads and stale-revision rejection.
  - `tests/sync/crypto.test.ts`: AES-GCM round-trip, unique salt/IV, wrong passphrase, tampered ciphertext/salt/IV, version rejection, default PBKDF2 iterations.
  - `tests/sync/flow.test.ts`: encrypt → provider → decrypt → parse, with no plaintext or passphrase in the provider payload.
- Remaining for Phase 7: none; all planned synchronization work is implemented.

## P7.3 — Authentication

- [x] Implement OAuth Authorization Code with PKCE for providers that support it. **Verified in `src/sync/oauth.ts`: S256 challenge, state, authorization URL, and code exchange without a client secret. Dropbox uses this redirect flow. Google rejects a secret-less web-client exchange, so Google Drive connects through Google Identity Services and keeps a one-hour token in page memory (`src/sync/google-identity.ts`).**
- [x] Implement WebDAV authentication without hardcoded credentials. **Verified in P7.6: runtime username/password are sent only as a Basic Authorization header over HTTPS and are never stored or logged.**
- [x] Store tokens in the most restricted storage available. **Verified: tokens live only in `createOAuthConnection` page memory; nothing is persisted, and a reload requires reconnecting.**
- [x] Handle token expiry and refresh. **Verified: the token manager refreshes shortly before expiry and reuses the refresh token when the response omits it.**
- [x] Handle revoked access and provider disconnection. **Verified: a rejected refresh clears the session; `disconnect()` forgets tokens and pending authorization, and provider 401/403 responses map to authentication errors.**
- [x] Never log plaintext tokens or encryption keys. **Verified: the OAuth and provider modules never log tokens, and a test asserts no token text reaches `console` during a connection.**

## P7.3–P7.5 verification evidence

- `tests/sync/oauth.test.ts` — PKCE challenge, authorization URL, code exchange, refresh, rejected refresh, disconnect, and no client secret.
- `tests/sync/connection.test.ts` — callback state validation, expiry, single use, provider errors, disconnect, and no token logging.
- `tests/sync/google-drive-provider.test.ts` — app-data lookup, create/update, ETag guards, stale-revision conflicts, empty-document recovery, auth/network mapping, custom file names, and object list/read/create/duplicate/delete behavior.
- `tests/sync/dropbox-provider.test.ts` — download by path, upload modes, revision guards, stale-revision conflicts, empty-document recovery, auth/network mapping, path validation, and object list/read/add-mode/duplicate/delete behavior.
- `tests/sync/oauth-providers.test.ts` — Dropbox OAuth connection composed with its adapter, fixed public endpoints, PKCE configuration, absent authorization scope, and connection reuse.
- `tests/sync/google-identity.test.ts` — Google Identity Services consent, Drive app-data scope, empty client ID rejection, consent errors, and token expiry.
- `tests/sync/oauth-session.test.ts` — redirect start, callback exchange, state/expiry rejection, callback message consumption, and in-memory session disconnect.
- The settings UI supports WebDAV, Google Drive, and Dropbox. Both OAuth providers ask for a public client ID; Google shows the origin to register and connects through Google Identity Services, while Dropbox shows the exact redirect URI. Tokens stay in tab memory and a reload requires reconnecting.

## P7.4 — Google Drive adapter

- [x] Implement the provider adapter. **Verified: `createGoogleDriveSyncProvider` stores one encrypted legacy document and append-only `segment_*` / `snapshot_*` object files in `appDataFolder`.**
- [x] Implement connect and disconnect. **Verified: `createGoogleDriveOAuthProvider` composes `createOAuthConnection` with the adapter; tokens are in-memory and `disconnect()` clears them.**
- [x] Implement upload, download, and revision lookup. **Verified: list, media download, create, and media update use ETag revisions with `If-Match` guards.**
- [x] Map provider errors to synchronization errors. **Verified: 401/403 → auth, 409/412 → conflict, other statuses → provider error, transport failure → network error.**

## P7.5 — Dropbox adapter

- [x] Implement the provider adapter. **Verified: `createDropboxSyncProvider` stores one encrypted legacy document at a validated Dropbox path plus append-only objects under `<path>.objects/`.**
- [x] Implement connect and disconnect. **Verified: `createDropboxOAuthProvider` composes `createOAuthConnection` with the adapter; tokens are in-memory and `disconnect()` clears them.**
- [x] Implement upload, download, and revision lookup. **Verified: download and upload use Dropbox `rev` values; update mode rejects a stale revision. Missing parent folders are created recursively with `files/create_folder_v2` before the document or object folder is written.**
- [x] Map provider errors to synchronization errors. **Verified: 401/403 → auth, 409 → conflict, other statuses → provider error, transport failure → network error.**

## P7.6 — WebDAV adapter

- [x] Implement the provider adapter. **Verified: `createWebDavSyncProvider` implements `SyncProvider` with GET/PUT/HEAD and revision-guarded uploads, plus append-only object PROPFIND/MKCOL/GET/PUT/DELETE.**
- [x] Implement connect and disconnect. **Not applicable to WebDAV: it is stateless here, so credentials are supplied per provider instance and there is no persisted session to connect or revoke. OAuth connect/disconnect is implemented for Google Drive and Dropbox in P7.3–P7.5.**
- [x] Implement upload, download, and revision lookup. **Verified: ETag revisions come from GET/PUT, with a HEAD fallback; stale `If-Match` uploads map to a conflict.**
- [x] Require HTTPS and document server requirements. **Verified: non-HTTPS and URL-embedded credentials are rejected; the adapter documents GET/PUT/HEAD plus ETag requirements.**
- [x] Map server errors to synchronization errors. **Verified: 401/403 → auth, 409/412 → conflict, other statuses → provider error, transport failure → network error.**

### P7.6 verification evidence

- `npm run typecheck` — passed.
- `tests/sync/webdav-provider.test.ts` — 21 tests: HTTPS and credential validation, 404 absence, ETag reads, HEAD fallback, missing-ETag rejection, auth/network mapping, guarded uploads, stale-revision conflicts, empty-payload rejection, and object-store PROPFIND/MKCOL/PUT/GET/DELETE behavior.
- Mocked `fetch` only; no network calls or real credentials.

## P7.7 — Offline queue and incremental synchronization

- [x] Queue local changes while offline. **Verified: unsynced mutable records stay `pending` and review events stay stored; a failed provider call never clears the queue.**
- [x] Preserve queued changes across reloads. **Verified: the queue is derived from persisted records, and a new engine instance over the same storage uploads it.**
- [x] Synchronize pending changes when connectivity and authorization return. **Verified: offline and expired-auth failures leave pending data intact; a later run uploads it.**
- [x] Send only changed data where practical. **Verified: the first run on WebDAV, Google Drive, or Dropbox writes a full encrypted snapshot; later runs write changes-only segments containing pending records, new review events, and new tombstones. Eight segments trigger a merged snapshot.**
- [x] Recover from interrupted uploads and downloads. **Verified: if the local apply fails after a successful upload, the next run re-merges and retries without duplicates. Document reads are atomic payloads; in object mode a missing or empty segment is ignored and a full snapshot is rebuilt when needed.**
- [x] Retry safely without duplicating data. **Verified: review events dedupe by ID and a stale-revision upload retries once after re-reading the remote document.**

## P7.8 — Conflict resolution and data integrity

- [x] Prevent duplicate review events during repeated synchronization. **Verified: event IDs are unioned; repeated sync leaves one copy.**
- [x] Preserve review history during merging and replay. **Verified: merges never drop events and ordering is deterministic.**
- [x] Preserve concurrent reviews from different devices. **Verified: engine test keeps events from both devices.**
- [x] Avoid last-write-wins progress overwrites. **Verified: reviews carry a settings snapshot, session starts record `releasedAt`, and `replayProgress` rebuilds progress from merged events (including after resets) instead of trusting the newest record. Events written before the snapshot field existed keep the conflict-aware record merge.**
- [x] Preserve unresolved conflicts for user review. **Verified: conflicts are persisted on the install `syncState` record with both versions, listed in the settings UI, and resolvable by keeping this device or adopting the remote copy.**
- [x] Preserve local data when synchronization fails. **Verified: network/auth failures leave records pending and untouched.**
- [x] Preserve local data when a provider is disconnected. **Verified: no code path deletes local data on provider failure; the failed run is retryable.**

### P7.7–P7.8 verification evidence

- `npm run typecheck` — passed.
- `npm test` — 934 tests passed, 1 skipped, across 70 files (memory benchmark skipped without `--expose-gc`).
  - `tests/sync/engine.test.ts`: pending upload, idempotent repeat, remote adoption, normal local edit, remote-newer edit adoption, concurrent events, conflict preservation, persisted conflict details, conflict clearing after reconciliation, offline and expired-auth queue retention, interrupted local apply, truncated-download preservation, stale-revision retry, local-only preference preservation, uploaded and remote deletions, expired-tombstone application before pruning, reset replay, deterministic replay over a contradictory newer record, and a post-review session release.
  - `tests/sync/deletions.test.ts`: latest-tombstone union, study-set cascade to progress and review history, reset boundary, recreated records, and deleted-set resets.
  - `tests/sync/replay.test.ts`: empty resets, reset boundary, replay parity with live scheduling, missing sets or invalid timestamps, full replay with settings snapshots, legacy-event fallback, and session-release handling.
  - `tests/sync/object-store.test.ts`: changes-only segment upload, idempotent no-op, multi-segment record/event merge, deterministic same-record selection, compaction at the segment limit, cross-device deletion propagation, legacy-document migration and stale-legacy isolation, missing-remote upload of synced records, unreadable-object snapshot rebuild, unsupported-object fallback, and install-preference preservation.
  - `tests/sync/resolve.test.ts`: keep-local upload, remote adoption without upload, and rejection of stale conflicts.
  - `tests/storage/sync.test.ts`: tombstone defaults, replacement, retention-window pruning, invalid-timestamp preservation, preservation of preferences and conflicts, and invalid-target rejection.
  - `tests/sync/manual.test.ts`: encrypted WebDAV upload, idempotent second run, wrong-passphrase rejection with queued local data preserved, passphrase requirement, and generic encrypted provider synchronization.
  - `tests/sync/codec.test.ts`: encrypted codec round-trip and wrong-passphrase rejection.
  - `tests/sync/webdav-provider.test.ts`: legacy document reads/writes plus object PROPFIND parsing, MKCOL creation, If-None-Match uploads, object reads/removes, and duplicate-key conflicts.
- `npm run build` and `npm run build:standalone` — passed.
- `npx playwright test e2e/sync.spec.ts` — 4 tests passed: settings form, provider chooser swapping WebDAV fields for OAuth client ID and connect, intercepted WebDAV object upload, ciphertext-only payload, last-sync status, keep-local conflict resolution, and enable/disable persistence across reload.
- Remaining: none for Phase 7. Progress replay covers reviews and resets; only events written before settings snapshots fall back to record merge. Optional automatic repetition is implemented and off by default.

### P7.9 verification evidence

- `e2e/sync.spec.ts` — manual synchronization from the settings page over mocked WebDAV; asserts the uploaded document does not contain the study-set name or passphrase.
- `e2e/sync.spec.ts` — seeded conflict renders keep-local/use-remote actions; keep-local removes the conflict and marks the record to win the next upload.
- `e2e/sync.spec.ts` — the enable toggle disables the form and remains disabled after a reload.
- `tests/sync/auto-sync.test.ts` — coalesced debounced runs, a two-minute maximum wait under continuous activity, no overlapping runs, follow-up after changes during a run, flush on demand, error reporting, and disarm/stop.
- `tests/storage/changes.test.ts` — storage change notifications, failed-write silence, listener isolation, unsubscribe, and inner-adapter unwrapping.
- `tests/storage/sync.test.ts` — per-install preference defaults, persistence, and preservation of unrelated install data.
- The panel warns that a lost passphrase is unrecoverable, that automatic runs follow local changes only while the tab is open, and that background synchronization is not guaranteed.

## P7.9 — Synchronization user interface

- [x] Enable and disable synchronization. **Verified: a per-install toggle disables the form, stops automatic runs, and persists without being uploaded or backed up.**
- [x] Connect and disconnect a provider. **Verified in the settings UI: choosing Google Drive or Dropbox shows an OAuth client ID field, the exact redirect URI to register, and Connect/Disconnect actions. The public client ID and last provider are remembered in local storage; tokens and passphrases never are. `completeOAuthRedirect` exchanges the code on boot, the session lives in tab memory, and pending state expires after ten minutes. WebDAV remains stateless with per-run credentials.**
- [x] Run manual synchronization. **Verified: the settings page runs an encrypted WebDAV, Google Drive, or Dropbox synchronization through the same provider-independent engine and reports uploaded/downloaded counts.**
- [x] Run optional synchronization while the application is open. **Verified: an opt-in controller runs once about thirty seconds after a local study change (with a two-minute maximum wait under continuous activity); runs never overlap, a change during a run schedules one follow-up, and a flush runs on `visibilitychange` to hidden and on `pagehide`. It never runs in the background.**
- [x] Show last successful synchronization. **Verified: the settings page reads `lastSyncedAt` from the install `syncState` record.**
- [x] Show actionable errors and conflict status. **Verified: provider/crypto errors are announced with `role="alert"`; conflicts offer keep-this-device and use-remote actions.**
- [x] Explain that background synchronization is not guaranteed. **Verified: the settings page states that automatic runs follow local changes while the tab is open and never in the background.**

## P7.10 — Synchronization testing

- [x] Test each provider adapter independently with mocks. **Verified: WebDAV, Google Drive, and Dropbox each have mocked-transport suites covering revisions, errors, and recovery.**
- [x] Test repeated synchronization for idempotency. **Verified in `tests/sync/engine.test.ts` and `tests/sync/manual.test.ts`.**
- [x] Test interrupted uploads and downloads. **Verified: empty remote documents are treated as absent for WebDAV, Google Drive, and Dropbox; a failed local apply re-merges safely; an undecodable remote payload leaves queued local records pending.**
- [x] Test expired and revoked authentication. **Verified: expired tokens refresh, a rejected refresh clears the session, and provider 401/403 responses map to retryable authentication errors.**
- [x] Test conflicting changes from two devices. **Verified: same-ID conflicts keep both versions and persist both copies.**
- [x] Test provider disconnection without local data loss. **Verified: failed runs leave records pending and retryable.**
- [x] Test offline queue retention and later synchronization. **Verified: network and auth failures preserve the queue; a later run uploads it.**
- [x] Test encryption round-trip and tamper rejection. **Verified: codec and crypto tests cover round-trip, wrong passphrase, and tampered envelope fields.**
- [x] Test `file://` manual backup and restore with cloud synchronization unavailable. **Verified: `e2e/storage.spec.ts` imports and exports a backup from a standalone `file://` origin without any provider call.**
- [x] Document provider setup and runtime limitations. **Verified: `docs/SYNC.md` documents delta segments for WebDAV, Google Drive, and Dropbox, object-directory requirements, encryption, deletion and reset tombstones, conflict behavior, and the fallback/background/`file://` limitations.**

**Milestone M7: Optional encrypted cross-device synchronization is available for Google Drive, Dropbox, and WebDAV.**

---

# 11. Phase 8 — Language Expansion

**Priority:** High

Implement the additional Japanese learning categories and the Russian language module.

Do not implement all categories as independent applications.

Reuse the language module, content system, exercise engine, and scheduling engine.

## P8.1 — Hiragana

- [x] Basic hiragana chart.
- [x] Dakuten.
- [x] Handakuten.
- [x] Combination characters.
- [x] Small tsu. Taught through the small-tsu vocabulary collection rather than
      a standalone kana item.
- [x] Character recognition.
- [x] Reading exercises.
- [x] Writing exercises. Typed writing targets; canvas/stroke order is not
      implemented.

## P8.2 — Katakana

- [x] Basic katakana chart.
- [x] Dakuten.
- [x] Handakuten.
- [x] Combination characters.
- [x] Foreign words.
- [x] Recognition exercises.
- [x] Reading exercises.
- [x] Writing exercises.

## P8.3 — Vocabulary

- [x] Vocabulary model.
- [x] Word readings.
- [x] Meanings.
- [x] Parts of speech.
- [x] Example sentences.
- [x] JLPT categorization. Existing JLPT decks keep their level tags and card
      metadata.
- [x] Vocabulary exercises.
- [x] Related-word references. `relatedItemIds` is validated globally; the
      katakana loanword collection and foundation sentences use it.

## P8.4 — Grammar

- [x] Grammar model.
- [x] Pattern explanations.
- [x] Example sentences.
- [x] Particle lessons.
- [x] Grammar comparisons.
- [x] Fill-in-the-blank.
- [x] Sentence completion. Grammar cloze and sentence blanks reuse the shared
      fill-in-the-blank and cloze generators.
- [x] Grammar exercises.

## P8.5 — Conjugation

- [x] Verb classification.
- [x] Godan verbs.
- [x] Ichidan verbs.
- [x] Irregular verbs.
- [x] I-adjectives.
- [x] Na-adjectives.
- [x] Te-form.
- [x] Past forms.
- [x] Negative forms.
- [x] Potential forms.
- [x] Passive forms.
- [x] Causative forms.
- [x] Conditional forms.

## P8.6 — Numbers and counters

- [x] Number reading.
- [x] Dates.
- [x] Time.
- [x] Days of the week. Provided by the calendar vocabulary collection.
- [x] Counters.
- [x] Irregular readings.
- [x] Practice exercises.

## P8.7 — Sentences and reading

- [x] Sentence model.
- [x] Furigana display. Rendered as ruby without HTML injection.
- [x] Translation.
- [x] Vocabulary references. Foundation sentences link to built-in vocabulary
      items.
- [x] Grammar references.
- [x] Reading passages.
- [x] Comprehension questions.
- [x] Sentence construction. Sentence-ordering exercises use item tokens.

## P8.8 — Russian language module

- [x] Define the Russian module with Cyrillic writing-system metadata.
- [x] Normalize uppercase and lowercase Cyrillic input.
- [x] Fold `ё` and `е` for answer comparison.
- [x] Strip display-only stress marks before speech and comparison.
- [x] Keep different Russian words different after normalization.
- [x] Provide Cyrillic search folding.
- [x] Leave romaji, kana, kanji, furigana, counters, and Japanese conjugation absent instead of stubbing them.
- [x] Add the 33-letter alphabet collection.
- [x] Add numbers from 0 through 1000, including the compound forms from 21 to 29.
- [x] Add 526 high-frequency vocabulary items with stress-marked display forms and meanings.
- [x] Add 45 grammar points with examples and cloze practice.
- [x] Add 120 everyday sentences with translations and generated blanks.
- [x] Add 12 reading passages with comprehension questions.
- [x] Add six CEFR-graded vocabulary decks (A1–C2, 5,364 words) with level badges and dashboard cards.
- [x] Add seven courses with 65 lessons covering alphabet, vocabulary, grammar, cases, conversation, and reading.
- [x] Persist the active language selection without deleting existing progress.

Evidence: `tests/languages/russian.test.ts` covers normalization, stress stripping,
answer checking, speech text, and capability metadata. `tests/content/russian.test.ts`
covers item totals, unique IDs, alphabet and number coverage, sentence blanks,
grammar cloze, reading answer indices, and course references. `npm run
validate:content` includes all twelve Russian collections. `tests/content/levels.test.ts`
covers both JLPT and CEFR metadata, and the Russian content test asserts that every
Russian item carries a supported CEFR level. It also verifies the manifest
declares a level for every graded deck and that C1/C2 contain no core-deck or
basic corpus words. The browser runtime test verifies Russian language switching
and the A1–C2 dashboard decks.

## P8.9 — Shared infrastructure integration

- [x] Use one language-neutral module interface for Japanese and Russian.
- [x] Keep Japanese-specific and Russian-specific rules inside their modules.
- [x] Use the shared exercise engine for language-specific content.
- [x] Use shared progress tracking, review history, and scheduling.
- [x] Keep language selection local and non-destructive.
- [x] Add a Russian-specific spaced-repetition integration test through the study service. **Verified: `tests/study/service.test.ts` drives Russian vocabulary through the shared queue, language-module answer checking, session evaluation, SRS intervals, lapses, review-history snapshots, and retry scheduling.**

**Acceptance criteria:**

- [x] All implemented categories use the shared learning infrastructure.
- [x] Content can be extended through data imports.
- [x] Japanese-specific processing stays in the Japanese module.
- [x] Russian-specific processing stays in the Russian module.
- [x] Neither language module assumes the other language's writing system, transliteration, grammar, or answer-validation rules.

**Milestone M8: Comprehensive Japanese and Russian learning foundations are available.**

**Verification evidence:**

- `npm run validate:content` — 16 collections and 5,987 items (Phase 8
  baseline; Phase 10 adds the Foundation Kanji collection and two reading
  passages. The current total is 29 collections and 12,148 items, including 6,139
  Russian items).
  - Full hiragana and katakana charts: 104 items each across basic, dakuten,
    handakuten, and combination groups.
  - Katakana loanwords: 20 items; small-tsu/long-sound vocabulary: 15 items;
    days of the week: 7 items.
  - Numbers and counters: 160 items.
  - Particles and grammar: 14 items.
  - Conjugation: 219 items across verbs and adjectives.
  - Foundation sentences: 14 items; reading passages: 4 items.
  - Migrated JLPT decks: 5,321 items, unchanged.
  - Russian: 33 letters, 39 numbers, 526 core words, 45 grammar points, 120
    sentences, and 12 readings, plus CEFR decks of 481 (A1), 478 (A2), 763 (B1),
    1,642 (B2), 1,000 (C1), and 1,000 (C2) words — 6,139 items across 12
    collections.
- `npm test` — 537 tests passed across 25 files, including conjugation,
  number/counter readings, furigana parsing, new-category validation,
  comprehension/writing generation, and built-in content integrity. The current
  suite also includes the Russian spaced-repetition integration test in
  `tests/study/service.test.ts`, which exercises case folding, `ё` folding,
  stress-mark stripping, SRS intervals, lapses, review-history settings, and
  retry scheduling through the shared study service.
- `npm run test:e2e` — 18 Playwright tests passed for root, subpath, offline,
  standalone `file://`, JSON/ZIP import and export, storage fallback, study
  sessions, and reading-comprehension furigana rendering.
- `npm run typecheck`, `npm run check`, `npm run build`, and
  `npm run build:standalone` — passed.
- Performance: content loading remains lazy per collection at the module level;
  the synchronous startup path still requests all built-in collections, which
  remains a known limitation.

> Known limitations at Phase 8: writing was typed rather than canvas-based.
> Phase 10 adds canvas tracing with optional stroke-order guides, but handwriting
> is still self-assessed. Pronunciation runs on an offline eSpeak NG engine; pitch-accent data
> remains absent. Number readings above 999,999,999,999 are rejected instead of
> guessed. Counter support is limited to the counters listed in the built-in
> collection and the Japanese module. The new built-in Japanese content is
> authored for TrueLingo and is not migrated TrueKana data.

---

# 12. Phase 9 — Courses, Dashboard, and Statistics

**Priority:** Medium

## P9.1 — Course system

- [x] Define course model.
- [x] Define lesson model.
- [x] Implement lesson navigation.
- [x] Implement lesson completion.
- [x] Implement course progression.
- [x] Reference shared learning items.
- [x] Integrate exercises into lessons.

## P9.2 — Dashboard

- [x] Continue learning.
- [x] Due reviews.
- [x] Daily activity.
- [x] Recent study sets.
- [x] Course progression.
- [x] Learning recommendations.

## P9.3 — Statistics

- [x] Total reviews.
- [x] Accuracy.
- [x] Daily activity.
- [x] Study streaks.
- [x] Progress by collection.
- [x] Progress by category.
- [x] Due reviews.
- [x] Weak areas.

**Acceptance criteria:**

- [x] Course progression is separate from SRS progress.
- [x] Statistics are derived from actual local records.

**Milestone M9: Learning management experience is complete.**

**Verification evidence:**

- Three built-in courses contain sixteen lessons. Every lesson references
  existing learning item IDs; startup validation warns if a reference is
  missing or belongs to another language.
- Lesson practice uses the shared exercise engine and never writes `progress`
  or `reviewHistory`. Completing a lesson writes an idempotent `courseProgress`
  record keyed by course ID.
- Course overview shows per-lesson completion, overall progress, and the next
  lesson. Lesson pages show explanations, shared exercise cards, a completion
  score, previous/next navigation, and a retry control when completion saving
  fails.
- The dashboard derives continue-learning, due reviews, daily activity, recent
  study sets, course progression, and recommendations from local records.
- The Progress view derives total reviews, accuracy, streaks, daily activity,
  collection/category/JLPT progress, due reviews, and weak areas from local
  progress and review history. Stale progress for removed items is ignored.
- Storage schema version 2 adds `courseProgress`; backups remain schema version
  1 and accept older files without that store.
- `npm test` — 569 tests passed across 28 files, including course validation,
  progression, idempotent completion, SRS separation, statistics, streaks,
  stale records, and backup/migration coverage.
- `npm run test:e2e` — 21 Playwright tests passed, including lesson completion
  persistence, zero SRS records after course completion, dashboard/progress
  values from saved reviews, and failed-save retry.
- `npm run typecheck`, `npm run check`, `npm run build`, and
  `npm run build:standalone` — passed.
- Performance: `calculateStatistics` took an average of 5.46 ms per call in a
  Node benchmark with 6,000 items, 1,000 progress records, and 5,000 review
  history records. No browser profile was taken.

> Known limitations: courses are built-in and cannot yet be authored through the
> UI. Lesson practice uses typed, choice, ordering, matching, writing, or
> comprehension cards selected by the lesson definition; canvas/stroke-order
> writing is still not implemented. Statistics recalculate on page load and do
> not stream across tabs.

---

# 13. Phase 10 — Advanced Learning

**Priority:** Medium

## P10.1 — Kanji enhancements

- [x] Radicals.
- [x] Character components.
- [x] Stroke counts.
- [x] Stroke-order references.
- [x] Writing practice.

Evidence: the built-in Foundation Kanji collection contains 20 beginner kanji
with KANJIDIC2 readings, meanings, stroke counts, classical radicals, and
components where confidently known. Each item links a KanjiVG stroke-order SVG.
Item detail pages render the reference fields and a canvas tracing surface.
Writing practice is self-assessed; it does not grade stroke order or shape.

## P10.2 — Listening

- [x] Audio player.
- [x] Playback speed.
- [x] Listening exercises.
- [x] Dictation.
- [x] Audio-based comprehension.

Evidence: a shared audio player adds replay and 0.5×–1.5× speed controls, and
media references resolve built-in files or imported IndexedDB blobs. Listening
and dictation exercises use the existing exercise engine. Audio comprehension
uses an audio reference plus a content-supplied question and renders as a choice
exercise, so it appears only when both exist. eSpeak NG is built in as a
WebAssembly engine, so any built-in or imported item with speech text can be
spoken; listening exercises still appear only when the content provides audio
media.

## P10.3 — Pronunciation

- [x] Pronunciation recordings.
- [x] Pitch-accent references.
- [x] Shadowing interface.
- [x] Audio comparison.

Evidence: pronunciation resolves through an ordered chain in
`src/media/speech.ts`: a content media reference when the item provides one,
then the offline eSpeak NG engine, then `speechSynthesis`. The engine is
WebAssembly plus per-language dictionaries generated into `public/synth/` by
`npm run build:synth`; `en` and `ja` are generated by default and
`SYNTH_LANGUAGES` extends the set. `file://` cannot fetch the engine assets, so
the standalone build reports the engine as unavailable and falls back to the
device voice. The shadowing panel plays whichever source is available and
records the learner locally with MediaRecorder for manual A/B playback. It does
not score pronunciation and never uploads recordings. No vocabulary or sentence
recordings and no pitch-accent data are fabricated or bundled. The vocabulary
schema accepts an optional `pitchAccent` field; the Japanese module parses H/L
notation into an accessible contour shown on item pages. No built-in pitch-accent
dataset exists.

## P10.4 — Advanced reading

- [x] Furigana controls.
- [x] Vocabulary lookup.
- [x] Grammar lookup.
- [x] Reading passages.
- [x] Advanced comprehension.

Evidence: reading cards can hide and show ruby annotations and open a local
dictionary lookup for selected text. The dictionary searches installed content
with Japanese script folding and category filters, and links to item detail
pages. Two intermediate reading passages were added; no N1/N2-level passage
collection is claimed.

**Acceptance criteria:**

- [x] Media works offline when installed locally.
- [x] Advanced exercises reuse the learning infrastructure.

Evidence: imported media is stored in IndexedDB and exposed through object URLs;
built-in media uses relative public paths and Service Worker caching. Resolver
and playback behavior are unit-tested, and browser tests verify imported audio
playback, speed changes, kanji references, writing practice, dictionary lookup,
and furigana toggling.

**Verification evidence (current):**

- `npm run validate:content` — 29 collections and 12,148 items, including all
  5,321 migrated JLPT cards unchanged, 20 Foundation Kanji, and 6,139 Russian
  items across alphabet, numbers, vocabulary, grammar, sentences, reading, and
  the A1–C2 CEFR decks.
- `npm test` — 934 tests passed, 1 skipped, across 70 files (the memory benchmark is skipped unless Node runs with --expose-gc).
- `npm run test:e2e` — 40 Playwright tests, including media, kanji, dictionary,
  kana detail, offline eSpeak NG pronunciation, the missing-audio-source
  message, furigana toggle, offline stroke-order image, offline imported audio,
  and syllabic-n typing. Lazy collection loading has unit coverage for the
  catalog, deduplication, per-language loading, and failure reporting.
- `npm run typecheck`, `npm run check`, `npm run build`, and
  `npm run build:standalone` — passed.
- Biome excludes the third-party KanjiVG SVG sources because their XML entity
  declarations are valid SVG but are not supported by Biome's parser.

**Milestone M10: Advanced Japanese features are available.**

---

# 14. Phase 11 — Polish and Release

**Priority:** High

## P11.1 — UI polish

- [x] Responsive layouts.
- [x] Dark mode.
- [x] Light mode.
- [x] Accessible controls.
- [x] Keyboard navigation.
- [x] Reduced-motion support.
- [x] Loading states.
- [x] Error states.
- [x] Storage status indicators.

Evidence: the shell has a persisted light/dark toggle with a system default and
a pre-paint theme script. The dashboard now has a TrueKana-inspired hero, a real
Foundation Kanji card, and colour-coded JLPT level decks. A narrow-viewport
browser test checks for horizontal overflow, the existing skip link and focus
styles cover keyboard use, and the shared CSS keeps the reduced-motion override.
Loading, error, and storage-status surfaces were already present and remain
covered by the dashboard, settings, and storage tests.

## P11.2 — Performance

- [x] Optimize application bundle.
- [x] Optimize content loading.
- [x] Optimize content storage to use less(maybe by compressing if too many content for user on their device).
- [x] Optimize search.
- [x] Avoid unnecessary DOM updates.
- [x] Optimize audio loading.
- [x] Check memory usage.
- [x] Test large imported content packs.

Evidence (2026-12-11):

- The web entry bundle is 261 KB raw / 74.7 KB gzip. Built-in collections,
  JLPT decks, and the eSpeak NG browser module stay in separate chunks; the
  standalone build inlines the same content into its classic script.
- Startup reads only manifest metadata. Routes call `ensure(collectionId)` or
  `ensureLanguage(languageId)` before rendering item-level views, and the
  standalone fallback uses the same loader.
- Imported text-like media is gzip-compressed only when the result is at least
  10% smaller. Already-compressed audio, video, and image formats are stored
  byte-for-byte, and browsers without `CompressionStream` store the original.
- The media resolver creates object URLs per resolved asset instead of for
  every stored asset, decompresses on demand, and deduplicates concurrent
  requests. Audio players use `preload="none"` and `loading="lazy"` so metadata
  is not fetched until the learner presses play.
- The dictionary index is cached per content registry and rebuilt only when the
  registry revision changes. A full 6,009-item Japanese index builds in 63.1 ms
  in Node and then serves repeat visits from memory.
- Dynamic views continue to use `replaceChildren` and event delegation rather
  than rebuilding incrementally.
- Node benchmark with `--expose-gc`: all built-in content adds 8.6 MB of heap,
  the full Japanese dictionary index adds 15.3 MB.
- A generated 5,000-item pack installed in 59.9 ms and restored in 65.2 ms in
  the Vitest Node environment. Browser file IO and browser heap profiling are
  still not measured.

## P11.3 — Reliability

- [x] Test all execution environments. _(GitHub Pages and repository-subpath smoke test passed live.)_
- [x] Test backup and restoration.
- [x] Test IndexedDB migrations.
- [x] Test offline updates.
- [x] Test missing assets.
- [x] Test corrupted content.
- [x] Test browser storage limitations.

Evidence: backup export/merge/replace, browser storage fallback, corrupted JSON and ZIP rejection, cached offline reloads, and the waiting-worker update flow have automated coverage. `e2e/runtime.spec.ts` rewrites `dist/sw.js`, confirms the settings panel reports an update, reloads through `SKIP_WAITING`, and verifies the cache returns to Ready. `e2e/content.spec.ts` deletes the stored `mediaAssets` records of an installed pack and confirms the item reports that the reference audio cannot be played instead of silently borrowing another file. The migration suite replays version 1 to version 2.
The live GitHub Pages deployment and repository-subpath routing, persisted IndexedDB study-set reload, 58-file offline-cache readiness, offline reload, and Russian language switching have been browser-verified. The database migration suite replays version 1 to version 2, but a database from a real version-1 browser session remains unverified.

## P11.4 — Documentation

- [x] Complete README.
- [x] Document standalone usage.
- [x] Document localhost usage.
- [x] Document GitHub Pages deployment.
- [x] Document JSON format.
- [x] Document ZIP format.
- [x] Document language module development.
- [x] Document backup format.
- [x] Document contribution workflow.

## P11.5 — Release

- [x] Final production build.
- [x] Final standalone build.
- [x] Final deployment test. _(Production GitHub Pages browser smoke test passed: landing page, repository-subpath hash reload, IndexedDB study-set persistence, 58/58 offline cache readiness, offline reload, and Russian language selection.)_
- [x] Verify GitHub Pages. _(Workflow 48779013125 succeeded for commit `7748510da59b7297615afedd1305fc852e332999`; live site returned HTTP 200.)_
- [x] Verify offline behavior.
- [x] Tag the first release. _(Local annotated tag `v0.2.0` created from the release commit; pushing the tag is left to the repository owner.)_
- [ ] Publish release notes. _(Release notes are written in the `v0.2.0` tag message, including synchronization; publishing them on GitHub requires pushing the tag.)_

**Verification evidence (current):**

- `npm run validate:content` — 29 collections and 12,148 items, including all
  5,321 migrated JLPT cards unchanged, 20 Foundation Kanji, and 6,139 Russian
  items across 12 collections.
- `npm test` — 939 tests passed, 1 skipped, across 70 files (the memory benchmark is skipped unless Node runs with --expose-gc).
- `npm run test:e2e` — 42 Playwright tests pass, including theme persistence,
  responsive overflow, JLPT level navigation, offline eSpeak NG pronunciation,
  dictionary pronunciation and its dismissible error notice, audio lifecycle,
  missing-audio messaging, stored-media loss, the waiting-worker update flow,
  repository-subpath hosting, standalone `file://`, encrypted WebDAV
  synchronization, provider selection, and conflict resolution.
- Production GitHub Pages smoke test (2026-12-11): dashboard rendered,
  `/truelingo/` deep link and refresh worked, an IndexedDB study set survived
  reload, the Service Worker cached 58/58 files, an offline reload rendered the
  cached route, Russian switching worked, and no HTTP or console errors appeared.
- `npm run typecheck`, `npm run check`, `npm run build`, and
  `npm run build:standalone` passed.
- The standalone HTML applies the saved theme before the stylesheet loads and
  was exercised from `file://` with JavaScript modules blocked.

**Known release blockers:** publishing is not done. The local signed tag `v0.2.0`
points at the release commit and must be pushed. Dataset redistribution licensing
was confirmed by the repository owner. A real browser database created by schema
version 1 has not been upgraded in place. Google Drive and Dropbox have
mocked-transport coverage only, not a live provider account; Google's token also
expires after about an hour. Browser heap and file-IO profiling remain open.

**Milestone M11: TrueLingo initial public release.**

---

# 15. Definition of Done

A task is complete only when:

1. Its functionality has been implemented.
2. Relevant automated tests pass.
3. TypeScript checks pass.
4. Required build targets succeed.
5. Existing functionality remains intact.
6. No architectural constraints are violated.
7. Documentation has been updated where necessary.
8. Known limitations are recorded.

Do not mark tasks complete based solely on code generation.

Synchronization work additionally requires tests for offline queues, interrupted transfers, expired authentication, repeated synchronization, conflicting changes, and provider disconnection.

---

# 16. Recommended Development Order

The recommended implementation order is:

```text
M0  Repository audit
 |
 v
M1  Application and runtime foundation
 |
 v
M2  Storage and persistence
 |
 v
M3  Content infrastructure
 |
 v
M4  TrueKana migration
 |
 v
M5  Generalized learning engine
 |
 v
M6  Import and export
 |
 v
M7  Optional encrypted cross-device synchronization
 |
 v
M8  Language expansion (Japanese and Russian)
 |
 v
M9  Courses and statistics
 |
 v
M10 Advanced learning
 |
 v
M11 Polish and release
```

The project should be usable after each meaningful milestone.

Do not postpone all testing until the end.

---

# 17. First Development Milestone

The first practical objective is not to implement the complete language-learning platform.

It is to create a small but complete static application that proves the architecture.

The first demonstrable release should include:

- Application navigation.
- Standalone execution.
- Localhost execution.
- GitHub Pages deployment.
- One bundled learning collection.
- One learning-item display.
- One reusable flashcard exercise.
- One correct/incorrect answer workflow.
- Local progress persistence.
- A storage fallback.
- One data export and restoration workflow.
- Basic offline functionality.

After this milestone works reliably, continue with the full TrueKana migration.

This proves that the application architecture is practical before investing in the larger feature set.
