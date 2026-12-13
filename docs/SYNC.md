# Optional Encrypted Synchronization

TrueLingo is local-first. Synchronization is optional, manual, and never
required for learning, importing, exporting, or backups.

## What is synchronized

The synchronization payload contains only these stores:

- study sets
- progress records
- review history
- settings
- bookmarks
- notes
- course progress
- deletion and progress-reset tombstones

Custom content, installed content packs, media assets, device identifiers, and
persisted conflict details are **not** uploaded. The uploaded payload is always
an encrypted envelope, so a provider stores ciphertext only.

## Security model

- Payloads use AES-GCM-256 with a passphrase-derived key.
- Keys are derived with PBKDF2-HMAC-SHA-256 and a fresh 16-byte salt per
  payload. The default is 600,000 iterations.
- Every payload has a fresh 12-byte IV and authenticated additional data.
- The passphrase, key material, plaintext records, and OAuth tokens never
  appear in provider requests, logs, or error messages.
- There is no password recovery. If every device loses the passphrase, the
  remote document cannot be decrypted.
- OAuth tokens live in page memory only. A reload requires reconnecting.
- Provider adapters receive opaque encrypted strings, never documents.

## Delta uploads

The WebDAV, Google Drive, and Dropbox providers expose append-only object
storage. The first run writes one full encrypted snapshot; later runs write a
small encrypted segment that contains only pending records, new review events,
and new tombstones. After eight objects, the next run writes one merged snapshot
and removes the segments it incorporated. A segment appended by another device
during compaction is not included in the delete list and survives.

Object layout per provider:

- WebDAV: `<document>.objects/`
- Google Drive: files named `segment_*` or `snapshot_*` in `appDataFolder`
- Dropbox: `<document path>.objects/`

Older single-document data is migrated once: the engine reads the existing
document, writes a full object snapshot, and ignores the old document from then
on.

## Using the settings panel

Select **WebDAV**, **Google Drive**, or **Dropbox**, then enter the passphrase.
The same passphrase must be used on every device.

- WebDAV takes the document URL and optional basic-auth credentials.
- Google Drive takes a public OAuth client ID. Add the origin shown in the panel
  to the client's authorized JavaScript origins, press **Connect**, and approve
  the popup. The token lives in this tab's memory only, so a reload requires
  reconnecting and the token expires after about an hour.
- Dropbox takes a public OAuth client ID. Paste the redirect URI shown in the
  panel into the Dropbox app exactly as displayed, press **Connect**, and approve
  access; you return to the settings page. The token lives in this tab's memory
  only, so a reload requires reconnecting.
- No OAuth client secret is stored or requested. The public client ID and the
  last chosen provider are remembered in this browser's local storage so
  reconnecting does not require retyping them; tokens and the passphrase are
  never remembered.

Synchronization starts only when you press the synchronize button. Automatic
runs are opt-in: after a successful manual run, TrueLingo synchronizes about
thirty seconds after a local study change, with a two-minute maximum wait while
you keep studying, and flushes when you hide or close the page. Runs stop when
the page is reloaded. Provider credentials and the passphrase are never written
to storage.

## WebDAV

Use an HTTPS URL that names a file, for example:

```text
https://dav.example.com/truelingo/sync.enc
```

Requirements:

- `GET`, `PUT`, and `HEAD` on the document URL.
- `PROPFIND` (Depth `1`), `MKCOL`, `GET`, `PUT`, and `DELETE` on
  `<document>.objects/` for delta uploads. A server that rejects these methods
  falls back to replacing the one document, so older WebDAV setups keep
  working.
- An `ETag` header on responses so uploads can be guarded with `If-Match`.
- New segment uploads use `If-None-Match: *`; keys are never reused.
- For browser use, CORS must allow `GET`, `PUT`, `HEAD`, `PROPFIND`, `MKCOL`,
  and `DELETE`, the `Authorization`, `Content-Type`, `If-Match`,
  `If-None-Match`, and `Depth` request headers, and expose `ETag`.
- Basic authentication is optional. Credentials are supplied at runtime and
  are never stored by the application. Do not put credentials in the URL.

## Google Drive

The Google Drive adapter uses Google Identity Services for a browser access
token and stores one legacy document plus append-only object files in the
hidden `appDataFolder` space. Google's token endpoint rejects a secret-less
authorization-code exchange for web clients, so the static app requests a
one-hour token from the Google Identity Services script instead and keeps it in
page memory. No refresh token or client secret exists.

1. Create an OAuth client of type **Web application** in Google Cloud.
2. Enable the Google Drive API.
3. Add the application origin (for example
   `https://example.github.io`) as an authorized JavaScript origin. Google uses
   the origin, not the full redirect URI, for this flow.
4. Request the `https://www.googleapis.com/auth/drive.appdata` scope. It is
   non-sensitive and limited to the app's hidden data folder.
5. In the app, choose Google Drive, paste the client ID, and connect. Approve
   the popup; closing it leaves the provider disconnected.

No client secret is used or embedded. The client ID is public configuration.

## Dropbox

The Dropbox adapter uses OAuth Authorization Code with PKCE and stores one
legacy document at a configurable path (default `/truelingo/sync.enc`) plus
append-only objects under `<path>.objects/`.

1. Create a scoped Dropbox app.
2. Request `files.content.read`, `files.content.write`, and
   `files.metadata.read` (needed to list the object folder).
3. Register the application redirect URI shown in the settings panel.
4. In the app, choose Dropbox, paste the client ID, and connect. Dropbox scopes
   are configured on the app, not in the authorization URL.

Dropbox upload does not create missing parent folders, so the adapter creates
each folder level with `files/create_folder_v2` and treats an existing folder as
success before writing the document or the object folder.

Revisions are Dropbox `rev` values. Updates use update mode, so a stale revision
is rejected instead of overwriting newer remote data.

## Conflict behavior

- Review events are immutable and merged by ID, so repeated synchronization is
  idempotent and concurrent reviews from different devices are preserved.
- A pending local edit that is strictly newer than the remote copy uploads
  normally.
- A remote copy that is newer or timestamp-ambiguous is preserved as a
  conflict. Both versions stay on the device and neither is overwritten.
- The settings page lists conflicts and offers **Keep this device** (upload the
  local copy on the next run) and **Use remote version** (adopt the remote copy
  locally).
- Conflict details are never uploaded and are excluded from backups.
- Deleting a study set records a tombstone that travels with the document. A
  study-set deletion also removes its progress and review history on peers. The
  merge engine supports tombstones for every synchronized store; study-set
  deletion and progress reset are the operations that currently create them.
- Resetting study progress records a reset tombstone. Progress written before
  the reset is discarded, while progress from reviews after the reset is
  rebuilt deterministically from the merged review history on every device.
- Progress is also rebuilt from merged review events when those events carry a
  scheduling-settings snapshot, so two devices cannot disagree because one
  uploaded a newer record. Session starts are stored as a `releasedAt`
  timestamp and reapplied during replay.
- Review events created before settings snapshots existed keep the
  conflict-aware record merge, because replaying them with newer settings could
  change history that was never recorded.
- Restoring a backup stages records that were already marked synchronized as
  pending on this device, so the restore uploads as a change and a peer copy
  cannot silently win on the next run.
- Local writes made by a run are revision-guarded. A record edited while an
  upload is in flight keeps its newer local copy and stays pending, so the next
  run uploads it instead of losing the change to the stale synchronized copy.
- Two tabs are not coordinated. They share IndexedDB but do not broadcast
  changes, so each tab schedules its own runs. The merge engine reconciles their
  uploads without data loss, but a run may be redundant.

## Runtime limitations

- Synchronization is manual by default. An opt-in preference synchronizes about
  thirty seconds after a local change while the tab stays open, flushes when the
  tab is hidden or closed, and never runs in the background; TrueLingo does not
  guarantee background execution.
- WebDAV, Google Drive, and Dropbox upload only new encrypted segments. All
  three expose the same append-only object protocol.
- Every segment is an independent encrypted envelope, so a run reads and
  decrypts each object separately. Eight objects trigger a merged snapshot,
  which bounds that cost.
- Events without a settings snapshot still merge record-by-record. New reviews
  carry the snapshot, so this only affects data written before the snapshot
  field existed.
- Tombstones are kept for six months so old data cannot return. After that they
  leave the install record and later uploads; a device offline longer than six
  months can resurrect a deleted record. Tombstones are not uploaded to backups,
  and restoring an old backup after a deletion can therefore surface a record
  that a peer will delete again on the next synchronization.
- Under `file://`, browser CORS and OAuth rules commonly block provider
  requests. Local learning and manual backup/import/export remain available.
- Provider outages, expired authorization, or a disconnected provider never
  delete local data. Pending records stay queued for a later manual run.
