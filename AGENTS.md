# AGENTS.md

# TrueLingo — AI Agent and Developer Instructions

## 1. Project Overview

TrueLingo is a free, open-source, offline-capable language-learning platform.

Its first language module is Japanese, but the application architecture must support additional languages in the future.

TrueLingo combines three learning experiences:

1. Learn — structured courses, lessons, and explanations.
2. Study — flashcards, exercises, and spaced repetition.
3. Explore — dictionaries, reference materials, and learning resources.

The application must work in three environments:

- Standalone: directly opening `index.html` through `file://`.
- Localhost: serving the application through a local HTTP server.
- GitHub Pages: static website hosting.

There is no backend, authentication, registration, or mandatory external service.

## 2. Documentation Authority

Before making changes, read these documents:

1. `AGENTS.md`
2. `SPEC.md`
3. `ARCHITECTURE.md`
4. `PLAN.md`

Responsibilities:

| Document          | Authority                                       |
| ----------------- | ----------------------------------------------- |
| `SPEC.md`         | Product requirements and expected functionality |
| `ARCHITECTURE.md` | Technical design and architectural boundaries   |
| `PLAN.md`         | Implementation order and completion criteria    |
| `AGENTS.md`       | Development rules and agent behavior            |

If documents appear to conflict, do not silently choose an interpretation that changes product requirements. Identify the conflict and explain it before proceeding with affected work.

Update the documentation when an approved architectural decision changes.

## 3. Mandatory Technology Constraints

### Required

- TypeScript.
- HTML5.
- CSS.
- Native browser APIs.
- IndexedDB for persistent application data where available.
- Service Workers for HTTP-hosted offline functionality.
- A lightweight build tool such as Vite.
- Static production output.

### Not permitted without explicit approval

- React.
- Vue.
- Svelte.
- Angular.
- Next.js.
- Nuxt.
- Supabase.
- Firebase.
- PostgreSQL.
- TrueLingo-owned backend APIs.
- Mandatory authentication providers.
- Server-side rendering.
- Mandatory cloud services.
- AI APIs required for core functionality.

Optional provider authentication and cloud storage are permitted only for synchronization.

Do not introduce a UI framework simply because it is familiar.

Vite is a build and development tool, not an application framework. Its use is permitted.

Prefer native browser APIs before introducing additional dependencies.

Every dependency must have a clear purpose.

## 4. Core Architectural Principles

### 4.1 Framework-free application

Use TypeScript and native DOM APIs.

Organize the application into independently testable modules.

Avoid creating one enormous application entry point.

Avoid building a custom UI framework. Extract reusable UI components only when they provide actual value.

### 4.2 Language-neutral core

The application core must not contain assumptions specific to Japanese or Russian.

Japanese-specific behavior belongs inside the Japanese language module.

Russian-specific behavior belongs inside the Russian language module.

Examples:

- Romaji conversion belongs to Japanese.
- Kana normalization belongs to Japanese.
- Kanji stroke-order handling belongs to Japanese.
- Cyrillic case folding and stress-mark handling belong to Russian.
- Language-specific grammar rules belong to their respective language modules.

Do not assume every language has kanji, kana, romaji, Cyrillic, transliteration, readings, declension, or conjugation.

Do not assume all languages share the same writing system, pronunciation system, grammar model, or answer-normalization rules.

New languages must be implementable by adding a language module without redesigning the shared learning engine.

### 4.3 Separate learning concepts

Keep these concepts separate:

- Language.
- Content pack.
- Content collection.
- Learning item.
- Course.
- Lesson.
- Study set.
- Exercise.
- Study session.
- Review progress.

A content collection is a reusable group of learning items.

A study set is a user-created selection of collections or eligible items.

A study session is one active learning activity.

Do not use these terms interchangeably.

### 4.4 Storage independence

Learning logic must not depend directly on IndexedDB.

Use repository interfaces or a storage abstraction.

This permits the application to use:

- IndexedDB in localhost and GitHub Pages.
- IndexedDB where available in standalone mode.
- In-memory storage as a standalone fallback.

Do not scatter database calls throughout UI components.

### 4.5 Optional synchronization

Synchronization is optional and must never be required for normal application functionality.

The application remains local-first.

Rules:

- Never introduce a TrueLingo-owned backend as a synchronization dependency.
- Never require a mandatory account.
- Support Google Drive, Dropbox, and WebDAV.
- Keep provider-specific API and authentication code inside provider adapters.
- Use a provider-independent synchronization engine.
- Encrypt user data on the client before uploading it.
- Never upload plaintext learning data through synchronization.
- Never hardcode provider client secrets.
- Never log plaintext authentication tokens, encryption keys, or sensitive learning data.
- Use secure provider authentication and OAuth Authorization Code with PKCE where appropriate.
- Ensure synchronization operations are idempotent.
- Prevent duplicate review events.
- Preserve review history.
- Handle concurrent changes without silently overwriting valid user data.
- Preserve queued changes while offline.
- Never delete local data because synchronization failed or a provider was disconnected.
- Do not assume background synchronization is guaranteed.
- Keep manual synchronization available.
- Keep `file://` local learning and manual backup/import functionality working.

## 5. Execution Environment Requirements

### 5.1 Standalone mode

The standalone distribution must work by double-clicking `index.html`.

Mandatory constraints:

- Do not require a web server.
- Do not require internet access.
- Do not depend on runtime ES module loading.
- Do not use `fetch()` to load local JSON.
- Do not rely on Service Workers.
- Do not load mandatory external resources.
- Do not use absolute asset paths.
- Do not require environment variables.
- Do not require cloud synchronization.

Cloud synchronization may be unavailable under `file://`. Local learning, import, export, and manual backup/restore must still work.

Bundle application JavaScript into a classic browser script.

Use embedded or bundled data registration for built-in learning content.

The standalone build may contain separate local CSS and media files referenced through relative paths.

User-provided files can be read using the File API.

Detect whether IndexedDB is available and usable.

When persistent storage is unavailable:

- Use an in-memory fallback.
- Display a clear persistence warning.
- Keep import and export functionality available.
- Never claim that progress is permanently saved.

Do not silently discard user data when switching storage adapters.

### 5.2 Localhost mode

Must support:

- JavaScript modules where appropriate.
- IndexedDB.
- Service Workers.
- Offline caching.
- JSON imports.
- ZIP imports.
- Persistent learning progress.

Provide a documented development command.

### 5.3 GitHub Pages mode

Must support:

- Static hosting.
- Repository subpaths.
- Hash-based routing.
- Correct asset paths.
- IndexedDB.
- Service Workers.
- Offline caching.
- No server-side functionality.

Do not assume the application is deployed to the domain root.

Always test a non-root GitHub Pages path.

### 5.4 Shared application logic

All execution environments must use the same:

- Learning engine.
- Exercise engine.
- Language modules.
- Scheduling logic.
- Content models.
- UI behavior.
- Import/export logic.
- Synchronization engine.

Only the build entry point, resource loading, storage adapter, and provider adapter may differ.

## 6. Offline Requirements

Offline functionality is a core requirement.

The HTTP-hosted application must become fully usable offline after its initial successful download and cache completion.

Cache:

- Application HTML.
- JavaScript.
- CSS.
- Built-in content.
- Built-in audio.
- Built-in images.
- Required static resources.

Use versioned caches.

Do not delete IndexedDB data during application updates.

Do not assume that a Service Worker works under `file://`.

Standalone mode must work independently of Service Workers.

Imported content and media must be stored locally.

Never make an essential learning feature depend on a live external API.

## 7. Existing TrueKana Migration

The original TrueKana repository is the reference implementation.

Preserve useful functionality and original learning materials.

### 7.1 Existing datasets

The following files must be migrated without losing cards:

| Dataset | Expected cards |
| ------- | -------------: |
| N5      |            218 |
| N4      |            390 |
| N3      |          1,251 |
| N2      |          1,291 |
| N1      |          2,171 |
| Total   |          5,321 |

Original location:

`public/resource/jlpt/`

Original fields include:

- `question`
- `answer`
- `meaning`

The files also contain deck-level metadata. Inspect and preserve useful metadata.

Do not silently discard alternate readings.

Do not silently rewrite meanings.

Do not generate new learning content and present it as migrated original content.

### 7.2 Existing implementation to inspect

Inspect these original components:

- `components/guest-drill.tsx`
- `components/kanji-card.tsx`
- `components/romajiMap.tsx`
- `components/study-set-form.tsx`
- `components/study-set-study.tsx`
- `components/study-set-editor.tsx`
- `components/study-set-dashboard.tsx`

Also inspect:

- `app/api/decks/route.ts`
- `app/api/study-sets/route.ts`
- `app/api/study-sets/[id]/route.ts`
- `app/api/study-sets/[id]/queue/route.ts`
- `app/api/study-sets/[id]/review/route.ts`
- `app/api/study-sets/[id]/reset/route.ts`
- `supabase/migrations/0001_study_sets.sql`
- `supabase/migrations/0002_simple_review_mode.sql`

The original project uses Next.js, React, and Supabase.

These are migration references, not dependencies to retain.

### 7.3 Review behavior

Preserve the implemented behavior of:

- Sparse progress.
- Independent progress per study set.
- New-item selection.
- Due-card selection.
- Deferred next-session reviews.
- Retry delays.
- SRS intervals.
- Correct and incorrect answers.
- Repetition counts.
- Lapse counts.
- Ease adjustments.
- Simple review settings.

The original SQL migrations and API logic are important references for the scheduling behavior.

Port their semantics into tested TypeScript functions.

Do not assume that an approximate implementation is equivalent.

Use deterministic time injection when testing scheduling.

### 7.4 Existing backend removal

The final application must not depend on:

- Supabase authentication.
- Supabase database queries.
- Supabase RPC.
- Next.js API routes.
- Server-side sessions.
- OAuth.
- Database credentials.

Remove obsolete implementation code once its required behavior has been migrated and verified.

## 8. Content System Rules

Learning materials must be data-driven.

Do not hardcode individual learning datasets into UI components.

Use stable item IDs.

Use a versioned manifest to register collections.

Content types should use appropriate category-specific schemas.

Do not force every content type into a kanji-oriented model.

Adding a new collection must not require rewriting the learning engine.

### Japanese-specific rules

Japanese-specific normalization must be implemented in the Japanese module.

Be particularly careful with:

- Long vowels.
- Small tsu.
- Dakuten.
- Handakuten.
- Small kana.
- Hiragana.
- Katakana.
- Alternate readings.
- Romaji ambiguity.

Do not introduce overly permissive answer normalization.

Two different Japanese words must not accidentally become equivalent.

### Russian-specific rules

Russian-specific normalization must be implemented in the Russian module.

Be particularly careful with:

- Cyrillic uppercase and lowercase letters.
- `ё` and `е` folding for answer comparison.
- Stress marks, which are display-only and must be stripped before speech and comparison.
- Noun gender, grammatical cases, and declension.
- Verb conjugation and grammatical aspect.
- Adjective agreement and sentence construction.

Do not apply romaji conversion, kana normalization, kanji handling, furigana, or Japanese conjugation rules to Russian.

Do not introduce overly permissive answer normalization. Two different Russian words must not accidentally become equivalent.

## 9. Import and Export Requirements

Support both:

1. Individual JSON datasets.
2. Complete ZIP content packs.

### JSON

Support the native TrueLingo format and compatible legacy TrueKana datasets.

Validate before committing imports.

Do not partially overwrite existing content when validation fails.

### ZIP

A ZIP pack may contain:

- `pack.json`
- JSON content.
- Audio.
- Images.
- Attribution.
- Licensing information.

ZIP content is untrusted data.

Never execute JavaScript or HTML supplied through imported packs.

Prevent:

- Path traversal.
- Unexpected file extraction.
- Invalid references.
- Malformed archives.
- Oversized assets.
- Silent overwrites.

Provide a preview before installation.

### Backup

Support exporting and importing user data.

A backup must include its schema version.

Never silently replace progress during an import.

Require a clear merge or replace decision.

## 10. Code Quality

### Skills

Use every skill that applies to the task before writing or changing code.

- Use `modern-web-guidance` for HTML, CSS, and client-side JavaScript work. Load it before implementation, not after.
- Use `ponytail` for coding, refactoring, review, and dependency decisions to keep the change small and proportionate.
- Use additional skills when they apply, such as `tdd` for test-first work, `tiger-style` for safety-critical code, and `ponytail-review` for reviews.

Do not skip an applicable skill. If a skill is not suitable for the task, state why.

### Performance

Performance is a product requirement.

- Protect startup time, bundle size, rendering, storage operations, and memory use.
- Prefer native browser APIs and existing code over new dependencies or abstractions.
- Avoid unnecessary data copies, full-store reads, layout thrashing, and blocking work on the main thread.
- Measure before and after for performance-sensitive changes and report the evidence.
- Do not sacrifice correctness, accessibility, or offline behavior for speed.

### TypeScript

- Enable strict type checking.
- Avoid `any`.
- Use `unknown` for untrusted input.
- Validate data at runtime.
- Prefer explicit return types for public module APIs.
- Keep interfaces focused.
- Avoid unnecessary generic abstractions.

### Error handling

- Handle invalid imported files.
- Handle storage failures.
- Handle missing resources.
- Handle incompatible schema versions.
- Provide meaningful error messages.
- Avoid silently swallowing exceptions.

### DOM

- Use semantic HTML.
- Support keyboard navigation.
- Add accessible labels.
- Avoid direct HTML injection from imported data.
- Use `textContent` for untrusted text.
- Use event delegation where it simplifies dynamic interfaces.
- Clean up event listeners and object URLs when no longer needed.

### CSS

- Keep styles organized.
- Support dark and light themes.
- Support responsive layouts.
- Respect `prefers-reduced-motion`.
- Avoid excessive specificity.
- Use consistent CSS variables.

### Dependencies

Before installing a dependency:

1. Check whether native browser APIs already provide the required functionality.
2. Evaluate bundle size.
3. Evaluate maintenance status.
4. Check license compatibility.
5. Explain why the dependency is needed.

Do not introduce dependencies without a reason.

## 11. Testing Requirements

Test the underlying logic independently from the UI.

Every behavior change requires tests for the new or changed behavior.

Required testing areas:

### Content

- Valid datasets.
- Invalid datasets.
- Unique IDs.
- Collection references.
- Content schema validation.

### Answer checking

- Exact answers.
- Alternate answers.
- Romaji conversion.
- Kana normalization.
- Whitespace.
- Invalid answers.
- Language-specific rules.
- Cyrillic uppercase and lowercase normalization.
- Russian stress-mark stripping before comparison and speech.
- Japanese long vowels, small tsu, dakuten, handakuten, and alternate readings.

### Scheduling

- First review.
- Repeated correct answers.
- Incorrect answers.
- Retry delays.
- Fixed review behavior.
- Deferred next-session reviews.
- Due-card selection.
- Unseen-card selection.

### Storage

- Create and update.
- Delete.
- Reload.
- Migration.
- Backup.
- Restore.
- Merge.
- Invalid data.

### Import

- Valid JSON.
- Legacy JSON.
- Invalid JSON.
- Valid ZIP.
- Invalid ZIP.
- Duplicate collections.
- Missing media.
- Unsupported versions.
- Path traversal.

### Synchronization

- Interrupted uploads.
- Expired or revoked authentication.
- Repeated synchronization without duplicate review events.
- Conflicting changes from two devices.
- Provider disconnection without local data loss.
- Offline queue retention and later synchronization.
- Encryption round-trip, wrong-key rejection, and tampered payload rejection.
- Manual synchronization remaining available without background execution.
- `file://` local learning and manual backup/restore.

### Runtime

- Standalone.
- Localhost.
- GitHub Pages.
- Repository subpath.
- Offline reload.
- Storage fallback.

### Regression tests

Every bug fix requires a regression test.

- Reproduce the original failure in the test before fixing it.
- Confirm the test fails against the old behavior, then passes with the fix.
- Keep the test in the suite so the bug cannot return.
- Test at the lowest useful layer, and add a browser or runtime test when the bug depends on browser behavior.
- If a regression cannot be automated, document why and the manual check performed.

Do not claim a feature is complete if it has not been tested.

## 12. Development Workflow

For every task:

1. Read the relevant documentation.
2. Load every applicable skill, including `modern-web-guidance` and `ponytail`.
3. Inspect the existing code.
4. Identify dependencies, risks, and performance constraints.
5. Write or update tests for the intended behavior. For a bug fix, add a regression test.
6. Implement the smallest coherent change.
7. Run relevant tests, including the regression test.
8. Run TypeScript checks.
9. Run formatting, linting, and performance checks where relevant.
10. Update documentation if needed.
11. Report the changes and verification results.

Do not rewrite unrelated modules unnecessarily.

Do not implement future-phase features while current foundational work remains incomplete.

Do not replace working functionality with placeholders.

Do not create fake datasets just to demonstrate UI.

## 13. Git and Change Management

- Do not discard user modifications.
- Do not reset branches without permission.
- Do not force-push.
- Do not delete useful original data before verifying migration.
- Keep changes focused.
- Use clear commit messages when committing.
- Do not commit secrets or generated personal data.
- Do not commit temporary user backups.

## 14. Completion Criteria

A task is complete only when:

- The requested functionality exists.
- Its core behavior is tested.
- Every bug fix includes a regression test that fails before the fix and passes after it.
- Relevant performance impact has been considered and measured where practical.
- TypeScript checks pass.
- Relevant builds succeed.
- No new architectural violations are introduced.
- Documentation is updated when necessary.
- Known limitations are reported honestly.

When a task cannot be completed, explain:

- What was completed.
- What failed.
- Why it failed.
- What remains.
- What should happen next.

## 15. Highest-Priority Rule

TrueLingo is a static, framework-free, offline-capable language-learning application.

Do not compromise these requirements for implementation convenience.

The language-neutral core, language-specific modules, declarative content, reusable exercise engine, local-first persistence, and optional encrypted synchronization are the foundations of this project.

All implementation decisions must preserve these foundations.
