# Phase 0 — Repository Audit

**Date:** 2026-12-02, updated 2026-12-04
**Scope:** Repository preparation and reference-project inspection
**Status:** Reference source recovered and inspected; all five JLPT datasets are
verified and migrated. Dataset licensing remains unverified.

---

## 1. Workspace state at audit time

The repository initially contained only documentation and empty directories:

```text
truelingo/
├── AGENTS.md
├── ARCHITECTURE.md
├── IMPLEMENTATION_PROMPT.md
├── PLAN.md
├── SPEC.md
├── .git/            (no commits)
├── public/          (empty)
├── scripts/         (empty)
├── src/             (empty)
└── tests/           (empty)
```

There was no `package.json`, build configuration, application source, test
suite, or reference implementation.

## 2. Reference project availability

At the initial audit the original TrueKana repository, an extracted archive, and
the five JLPT JSON files were **not available** in the workspace or nearby
project directories.

Searches performed:

- Directory search for `TrueKana`, `truelingo`, and `jlpt`.
- File search for `n5.json`, `*jlpt*.json`, and original React study-set files.
- Inspection of the local Git configuration (no remote configured).

On 2026-12-04 a `truekana-master.zip` archive was recovered from the local
Trash (`~/.local/share/Trash/files/truekana-master.zip`). It was extracted to a
temporary directory and inspected without modifying or restoring the archive.
It contains the original Next.js/React source, all five JLPT JSON files, the
Supabase migrations, and the API routes.

No JLPT replacement dataset or reconstructed scheduling logic was fabricated.
The original JSON files were copied byte-for-byte into
`src/content/builtin/jlpt/` and are transformed by
`src/content/builtin/jlpt/collection.ts`.

## 3. Documentation reviewed

The following documents were read and used as the implementation authority:

- `AGENTS.md` — development rules and architectural constraints.
- `SPEC.md` — product requirements and migration expectations.
- `ARCHITECTURE.md` — layer boundaries, runtime design, and ADRs.
- `PLAN.md` — phase order and acceptance criteria.
- `IMPLEMENTATION_PROMPT.md` — Phase 0/Phase 1 task scope.

### Documentation inconsistency

Resolved: `AGENTS.md`, `ARCHITECTURE.md`, and `IMPLEMENTATION_PROMPT.md` now
refer to `SPEC.md`, matching the actual filename on case-sensitive filesystems.

## 4. Original functionality status

| Area                 | Inspection status | Notes                                                                                                                     |
| -------------------- | ----------------- | ------------------------------------------------------------------------------------------------------------------------- |
| Directory structure  | Verified          | Next.js `app/`, `components/`, `lib/`, `public/`, and Supabase migrations inspected.                                      |
| Package dependencies | Verified          | Next.js, React, Supabase, and supporting packages recorded as migration-only references.                                  |
| JLPT datasets        | Verified          | All five decks copied byte-for-byte; counts and fields validated by `tests/content/jlpt.test.ts`.                         |
| Guest drilling       | Verified          | `components/guest-drill.tsx` and `kanji-card.tsx` reviewed; replaced by the framework-free study session.                 |
| Romaji conversion    | Verified          | 141-entry `romajiMap.tsx` reconciled with the Japanese module; `nn` is handled dynamically.                               |
| Answer checking      | Verified          | Kana/romaji matching ported; long-vowel marks intentionally remain significant, unlike the original `normalize()` helper. |
| Custom study sets    | Verified          | Study-set form, editor, dashboard, and study views reviewed and migrated to native DOM.                                   |
| Study queue logic    | Verified          | `app/api/study-sets/[id]/queue/route.ts` ported into `src/study/queue.ts`.                                                |
| Supabase API routes  | Verified          | All study-set routes reviewed; no Supabase or API dependency remains in the application.                                  |
| Database migrations  | Verified          | `0001_study_sets.sql` and `0002_simple_review_mode.sql` reviewed; `review_card` ported into `src/study/scheduling.ts`.    |
| SRS behavior         | Verified          | Intervals, ease changes, retry delays, and deferred next-session reviews are covered by deterministic tests.              |
| UI and styling       | Verified          | Layout and behavior referenced; styling is newly written with the existing TrueLingo design tokens.                       |

## 5. Dataset verification status

All five datasets are verified and migrated:

| Dataset | Expected cards | Actual cards | Alternate-reading cards |
| ------- | -------------: | -----------: | ----------------------: |
| N5      |            218 |          218 |                      23 |
| N4      |            390 |          390 |                      23 |
| N3      |          1,251 |        1,251 |                      84 |
| N2      |          1,291 |        1,291 |                      34 |
| N1      |          2,171 |        2,171 |                     135 |
| Total   |          5,321 |        5,321 |                     299 |

The original files remain in `src/content/builtin/jlpt/` unchanged. Runtime
transformation preserves deck metadata, meanings, all readings, and the
original `${level}_${0001}` item IDs. `npm run validate:content` reports six
collections and 5,326 items (the 5,321 JLPT cards plus five hiragana vowels).

## 6. Migration risks and remaining limitations

1. **Dataset licensing and provenance.** The archive contains no license file.
   The source, attribution, and redistribution terms of the JLPT decks remain
   unverified and must be resolved before public distribution.
2. **Real GitHub Pages deployment.** Repository-subpath behavior is verified
   locally, but no remote repository or credentials were available for a real
   deployment.
3. **Cross-tab backup races.** Backup merge and export read stores before
   writing. Two tabs importing or exporting at the same moment can race; the
   single-tab workflow is verified.
4. **Live IndexedDB upgrade path.** Database schema version 2 exists and its
   migration is unit-tested, but a database created by a real version 1 browser
   session has not been upgraded in place.
5. **Standalone build warnings.** The standalone build emits
   `[EMPTY_IMPORT_META]` warnings. The output has no runtime `fetch()` or
   external chunk, and the `file://` test passes.
6. **`file://` storage variability.** IndexedDB availability differs between
   browsers. The application probes real read/write capability and falls back to
   memory with a visible warning.
7. **GitHub Pages subpath and Service Worker scope.** The build uses a relative
   base and derives the worker scope from the document URL.
8. **Documentation case mismatch.** Resolved: all references now use
   `SPEC.md`.
9. **Lazy collection loading.** Content is code-split but loaded during startup
   because the current router views are synchronous.

## 7. Decisions taken for Phase 1

- Use Vite only as build tooling and development server.
- Use a relative production base (`./`) so the same output works at the domain
  root and under a GitHub Pages repository subpath.
- Use a native hash router with path parameters and query parsing.
- Bundle a small, factual hiragana-vowel collection to prove bundled content
  loading. It is labelled as built-in foundation content, not migrated JLPT
  content.
- Probe IndexedDB read/write capability. Full storage abstraction and data
  stores remain Phase 2.
- Disable Service Worker registration during Vite development, where no
  generated worker exists. Production HTTP/HTTPS builds register it.
- Generate the Service Worker precache list from the actual build output so
  hashed asset names cannot drift.
- Use Biome for formatting and linting.

## 8. Phase 1 verification summary

| Check                                              | Result                                              |
| -------------------------------------------------- | --------------------------------------------------- |
| TypeScript strict check                            | Passed                                              |
| Biome check                                        | Passed                                              |
| Unit tests                                         | 16 passed                                           |
| Production web build                               | Passed                                              |
| Standalone IIFE build                              | Passed                                              |
| Localhost development server                       | HTTP 200 and app boot verified in Chromium          |
| Standalone `file://` boot                          | Verified in Chromium, zero HTTP(S) requests         |
| Hash route refresh                                 | Verified                                            |
| GitHub Pages-style subpath                         | Verified locally under `/truelingo/`                |
| Service Worker registration and cache verification | Verified                                            |
| Offline reload                                     | Verified at root and repository subpath             |
| Real GitHub Pages deployment                       | Not performed — no remote repository or credentials |

## 9. Outstanding Phase 0 work

Phase 0 inspection and dataset verification are complete. The only outstanding
Phase 0 item is dataset licensing:

- Confirm the source, license, attribution, and modification history of the five
  JLPT decks before redistribution.
