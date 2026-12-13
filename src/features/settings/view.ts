import type { AppContext } from "../../app-context";
import type { ContentLoadFailure } from "../../content/loader";
import { describeError } from "../../core/errors";
import {
  type BackupImportMode,
  countBackupRecords,
  createBackup,
  getSyncConflicts,
  getSyncPreferences,
  importBackup,
  MAX_BACKUP_BYTES,
  parseBackupText,
  type StorageCapability,
  SYNC_STATE_ID,
  serializeBackup,
  setSyncPreferences,
} from "../../storage";
import { unobserveStorage } from "../../storage/changes";
import { configureAutoSync, isAutoSyncArmed } from "../../sync/auto-sync";
import { clearSyncKeyCache } from "../../sync/crypto";
import type { SyncRunResult } from "../../sync/engine";
import { createGoogleDriveSyncProvider } from "../../sync/google-drive-provider";
import {
  createGoogleTokenSession,
  preloadGoogleIdentity,
} from "../../sync/google-identity";
import {
  type ManualWebDavSyncSettings,
  synchronizeWithProvider,
  synchronizeWithWebDav,
} from "../../sync/manual";
import {
  type OAuthSyncProviderId,
  oauthProviderLabel,
} from "../../sync/oauth-providers";
import {
  consumeOAuthCallbackMessage,
  disconnectOAuthProvider,
  getOAuthSession,
  setOAuthSession,
  startOAuthAuthorization,
} from "../../sync/oauth-session";
import { resolveSyncConflict } from "../../sync/resolve";
import { el } from "../../ui/dom";
import { downloadBlob } from "../../ui/download";
import { createDefinitionList, createNotice, createPage } from "../../ui/page";

function createStoragePanel(storage: StorageCapability): HTMLElement {
  return el("section", { className: "panel" }, [
    el("h2", { className: "panel__title", text: "Storage" }),
    createDefinitionList([
      {
        label: "Mode",
        value: storage.mode === "indexeddb" ? "IndexedDB" : "In-memory",
        field: "storage-mode",
      },
      {
        label: "Survives reload",
        value: storage.persistent ? "Yes" : "No",
        field: "storage-persistent",
      },
      {
        label: "Detail",
        value: storage.detail,
        field: "storage-detail",
      },
    ]),
  ]);
}

function createContentFailureItem(failure: ContentLoadFailure): HTMLElement {
  const item = el("li", {}, [
    el("strong", { text: failure.collectionId }),
    el("span", { text: `: ${failure.message}` }),
  ]);

  if (failure.issues !== undefined && failure.issues.length > 0) {
    const issues = el("ul", { className: "muted" });
    for (const issue of failure.issues) {
      issues.append(el("li", { text: `${issue.path}: ${issue.message}` }));
    }
    item.append(issues);
  }

  return item;
}

function createContentPanel(context: AppContext): HTMLElement {
  const imported = context.content
    .list({ languageId: context.language.id })
    .filter((collection) => collection.source === "imported");
  const importedItems = imported.reduce(
    (total, collection) => total + collection.items.length,
    0,
  );
  const panel = el("section", { className: "panel" }, [
    el("h2", { className: "panel__title", text: "Content" }),
    createDefinitionList([
      {
        label: "Collections",
        value: String(
          context.catalog.list({ languageId: context.language.id }).length +
            imported.length,
        ),
        field: "content-collections",
      },
      {
        label: "Learning items",
        value: String(
          context.catalog.itemCount(context.language.id) + importedItems,
        ),
        field: "content-items",
      },
      {
        label: "Load problems",
        value: String(context.contentFailures.length),
        field: "content-failures",
      },
    ]),
  ]);

  if (context.contentFailures.length > 0) {
    const list = el("ul", { className: "muted" });
    for (const failure of context.contentFailures) {
      list.append(createContentFailureItem(failure));
    }
    panel.append(list);
  }

  return panel;
}

function createOfflinePanel(context: AppContext): HTMLElement {
  const panel = el("section", { className: "panel" }, [
    el("h2", { className: "panel__title", text: "Offline cache" }),
    createDefinitionList([
      { label: "State", value: "Checking", field: "offline-state" },
      { label: "Cache version", value: "—", field: "offline-version" },
      { label: "Cached files", value: "—", field: "offline-files" },
      { label: "Update", value: "None", field: "offline-update" },
      {
        label: "Detail",
        value: context.status.get().offline.detail,
        field: "offline-detail",
      },
    ]),
    el("div", { className: "button-row" }, [
      el("button", {
        className: "button button--secondary",
        text: "Check for updates",
        attributes: { type: "button" },
      }),
      el("button", {
        className: "button",
        text: "Reload with update",
        attributes: { type: "button" },
      }),
    ]),
  ]);

  const [checkButton, reloadButton] = panel.querySelectorAll("button");
  checkButton?.addEventListener("click", () => {
    void context.offline.checkForUpdate();
  });
  reloadButton?.addEventListener("click", () => {
    context.offline.applyUpdate();
  });

  return panel;
}

function createBackupPanel(context: AppContext): HTMLElement {
  const mergeRadio = el("input", {
    attributes: {
      type: "radio",
      name: "backup-import-mode",
      value: "merge",
    },
  });
  mergeRadio.checked = true;

  const replaceRadio = el("input", {
    attributes: {
      type: "radio",
      name: "backup-import-mode",
      value: "replace",
    },
  });

  const confirmReplace = el("input", {
    attributes: { type: "checkbox" },
  });

  const replaceConfirmRow = el("label", { className: "backup-option" }, [
    confirmReplace,
    " I understand that replacing deletes current personal data.",
  ]);
  replaceConfirmRow.hidden = true;

  const fileInput = el("input", {
    attributes: {
      type: "file",
      accept: ".json,application/json",
    },
  });
  fileInput.hidden = true;

  const exportButton = el("button", {
    className: "button",
    text: "Export backup",
    attributes: { type: "button" },
  });

  const importButton = el("button", {
    className: "button button--secondary",
    text: "Import backup",
    attributes: { type: "button" },
  });

  const status = el("p", {
    className: "backup-status",
    text: "No backup has been imported in this session.",
    attributes: { role: "status", "aria-live": "polite" },
  });

  const setStatus = (
    message: string,
    tone: "info" | "success" | "error",
  ): void => {
    status.textContent = message;
    status.dataset.tone = tone;
    status.setAttribute("role", tone === "error" ? "alert" : "status");
  };

  const selectedMode = (): BackupImportMode =>
    replaceRadio.checked ? "replace" : "merge";

  const syncMode = (): void => {
    const replacing = selectedMode() === "replace";
    replaceConfirmRow.hidden = !replacing;
    if (!replacing) {
      confirmReplace.checked = false;
    }
  };
  mergeRadio.addEventListener("change", syncMode);
  replaceRadio.addEventListener("change", syncMode);

  importButton.addEventListener("click", () => {
    fileInput.click();
  });

  fileInput.addEventListener("change", () => {
    const file = fileInput.files?.[0];
    fileInput.value = "";
    if (file === undefined) {
      return;
    }

    void (async () => {
      const mode = selectedMode();
      if (file.size > MAX_BACKUP_BYTES) {
        setStatus(
          `Backup is too large. Maximum size is ${MAX_BACKUP_BYTES} bytes.`,
          "error",
        );
        return;
      }

      if (mode === "replace" && !confirmReplace.checked) {
        setStatus(
          "Select the replacement confirmation before importing a backup.",
          "error",
        );
        return;
      }

      setStatus("Validating backup…", "info");
      try {
        const text = await file.text();
        const backup = parseBackupText(text);
        const summary = await importBackup(context.storage, backup, {
          mode,
          confirmReplace: confirmReplace.checked,
        });
        setStatus(
          mode === "replace"
            ? `Backup restored: ${summary.imported} record(s) written; previous personal data was replaced.`
            : `Backup merged: ${summary.imported} record(s) added, ${summary.skipped} existing record(s) kept.`,
          "success",
        );
      } catch (error) {
        setStatus(describeError(error), "error");
      }
    })();
  });

  exportButton.addEventListener("click", () => {
    void (async () => {
      setStatus("Preparing backup…", "info");
      try {
        const backup = await createBackup(context.storage, {
          appVersion: context.config.version,
        });
        downloadBlob(
          `truelingo-backup-${backup.exportedAt.slice(0, 10)}.json`,
          new Blob([serializeBackup(backup)], { type: "application/json" }),
        );
        setStatus(
          `Backup exported: ${countBackupRecords(backup)} record(s).`,
          "success",
        );
      } catch (error) {
        setStatus(describeError(error), "error");
      }
    })();
  });

  const panel = el("section", { className: "panel" }, [
    el("h2", { className: "panel__title", text: "Data backup" }),
    el("p", {
      className: "panel__text",
      text: "Export personal data as a versioned JSON backup. Backups include study sets, progress, review history, settings, bookmarks, notes, and custom-content metadata. Media assets are not included.",
    }),
    el("p", {
      className: "muted",
      text: "Merge keeps existing records with the same ID or the same study set and item progress. Replace clears the personal-data stores first and requires confirmation. Validation runs before any write.",
    }),
    context.storage.persistent
      ? ""
      : el("p", {
          className: "backup-warning",
          text: "In-memory storage is active. Export a backup before closing this page; data is otherwise lost.",
        }),
    el("fieldset", { className: "backup-options" }, [
      el("legend", { text: "Import mode" }),
      el("label", { className: "backup-option" }, [
        mergeRadio,
        " Merge — keep existing records with the same ID or progress key.",
      ]),
      el("label", { className: "backup-option" }, [
        replaceRadio,
        " Replace — remove current personal data before restoring.",
      ]),
      replaceConfirmRow,
    ]),
    fileInput,
    el("div", { className: "button-row" }, [exportButton, importButton]),
    status,
  ]);

  return panel;
}

const SYNC_STORE_LABELS: Readonly<Record<string, string>> = {
  studySets: "Study sets",
  progress: "Progress",
  settings: "Settings",
  bookmarks: "Bookmarks",
  notes: "Notes",
  courseProgress: "Course progress",
};

function syncField(options: {
  readonly id: string;
  readonly label: string;
  readonly hint?: string;
  readonly input: HTMLInputElement;
}): HTMLElement {
  const hintId = `${options.id}-hint`;
  if (options.hint !== undefined) {
    options.input.setAttribute("aria-describedby", hintId);
  }
  return el("div", { className: "form-field" }, [
    el("label", {
      className: "form-field__label",
      text: options.label,
      attributes: { for: options.id },
    }),
    options.input,
    options.hint === undefined
      ? undefined
      : el("p", {
          className: "form-field__hint",
          text: options.hint,
          attributes: { id: hintId },
        }),
  ]);
}

function syncToggle(options: {
  readonly id: string;
  readonly label: string;
  readonly hint?: string;
  readonly input: HTMLInputElement;
}): HTMLElement {
  const hintId = `${options.id}-hint`;
  if (options.hint !== undefined) {
    options.input.setAttribute("aria-describedby", hintId);
  }
  return el("div", { className: "form-field" }, [
    el(
      "label",
      {
        className: "form-field__label",
        attributes: { for: options.id },
      },
      [options.input, el("span", { text: ` ${options.label}` })],
    ),
    options.hint === undefined
      ? undefined
      : el("p", {
          className: "form-field__hint",
          text: options.hint,
          attributes: { id: hintId },
        }),
  ]);
}

type SyncProviderChoice = "webdav" | OAuthSyncProviderId;

function syncProviderRadio(options: {
  readonly value: SyncProviderChoice;
  readonly label: string;
  readonly hint: string;
  readonly checked: boolean;
}): HTMLLabelElement {
  const input = el("input", {
    attributes: {
      type: "radio",
      name: "sync-provider",
      value: options.value,
    },
  });
  input.checked = options.checked;
  return el("label", { className: "mode-choice" }, [
    input,
    el("span", { className: "mode-choice__copy" }, [
      el("strong", { text: options.label }),
      el("small", { text: options.hint }),
    ]),
  ]);
}

/** Redirect URI is the current document without a hash or query. */
function oauthRedirectUri(): string {
  return `${window.location.origin}${window.location.pathname}`;
}

const OAUTH_PROVIDER_STORAGE_KEY = "truelingo-oauth-provider";

function oauthClientIdStorageKey(provider: OAuthSyncProviderId): string {
  return `truelingo-oauth-client-id:${provider}`;
}

function readLocalValue(key: string): string {
  try {
    return window.localStorage.getItem(key) ?? "";
  } catch {
    return "";
  }
}

function writeLocalValue(key: string, value: string): void {
  try {
    if (value.length === 0) {
      window.localStorage.removeItem(key);
    } else {
      window.localStorage.setItem(key, value);
    }
  } catch {
    // Storage can be unavailable or full. The connection still works for this
    // page; only the convenience of remembering the public client ID is lost.
  }
}

function isOAuthProvider(value: string): value is OAuthSyncProviderId {
  return value === "google-drive" || value === "dropbox";
}

function createSyncPanel(context: AppContext): HTMLElement {
  const urlInput = el("input", {
    className: "form-input",
    attributes: {
      id: "sync-url",
      name: "sync-url",
      type: "url",
      required: "",
      inputmode: "url",
      autocomplete: "url",
      autocapitalize: "none",
      spellcheck: "false",
      placeholder: "https://dav.example.com/truelingo/sync.json",
    },
  });
  const usernameInput = el("input", {
    className: "form-input",
    attributes: {
      id: "sync-username",
      name: "sync-username",
      type: "text",
      autocomplete: "username",
      autocapitalize: "none",
      spellcheck: "false",
    },
  });
  const passwordInput = el("input", {
    className: "form-input",
    attributes: {
      id: "sync-password",
      name: "sync-password",
      type: "password",
      autocomplete: "current-password",
    },
  });
  const passphraseInput = el("input", {
    className: "form-input",
    attributes: {
      id: "sync-passphrase",
      name: "sync-passphrase",
      type: "password",
      required: "",
      autocomplete: "new-password",
    },
  });
  const clientIdInput = el("input", {
    className: "form-input",
    attributes: {
      id: "sync-client-id",
      name: "sync-client-id",
      type: "text",
      autocomplete: "off",
      autocapitalize: "none",
      spellcheck: "false",
    },
  });
  const connectButton = el("button", {
    className: "button button--secondary",
    text: "Connect",
    attributes: { type: "button" },
  });
  const disconnectButton = el("button", {
    className: "button button--secondary",
    text: "Disconnect",
    attributes: { type: "button" },
  });
  const connectionStatus = el("p", {
    className: "form-field__hint",
    attributes: { role: "status", "aria-live": "polite" },
  });
  const redirectHint = el("p", { className: "form-field__hint" });

  const connectedProvider = getOAuthSession("google-drive")
    ? "google-drive"
    : getOAuthSession("dropbox")
      ? "dropbox"
      : undefined;
  const oauthSupported = context.config.runtime === "web";
  const storedProvider = readLocalValue(OAUTH_PROVIDER_STORAGE_KEY);
  const initialOAuth =
    connectedProvider ??
    (oauthSupported && isOAuthProvider(storedProvider)
      ? storedProvider
      : undefined);
  const providerFieldset = el("fieldset", { className: "form-fieldset" }, [
    el("legend", { text: "Synchronization provider" }),
    el("div", { className: "mode-choices" }, [
      syncProviderRadio({
        value: "webdav",
        label: "WebDAV",
        hint: "Any WebDAV server with GET, PUT, and HEAD support.",
        checked: initialOAuth === undefined,
      }),
      syncProviderRadio({
        value: "google-drive",
        label: "Google Drive",
        hint: "Stores one encrypted file in the app-data folder.",
        checked: initialOAuth === "google-drive",
      }),
      syncProviderRadio({
        value: "dropbox",
        label: "Dropbox",
        hint: "Stores one encrypted file in your Dropbox.",
        checked: initialOAuth === "dropbox",
      }),
    ]),
    oauthSupported
      ? undefined
      : el("p", {
          className: "form-field__hint",
          text: "OAuth providers need an HTTP or HTTPS origin. In standalone mode, use WebDAV or manual backup and restore.",
        }),
  ]);
  const providerInputs = [
    ...providerFieldset.querySelectorAll<HTMLInputElement>(
      'input[name="sync-provider"]',
    ),
  ];
  const providerInputEnabled = (input: HTMLInputElement): boolean =>
    enabledToggle.checked && (oauthSupported || input.value === "webdav");
  const selectedProvider = (): SyncProviderChoice => {
    const value = providerInputs.find((input) => input.checked)?.value;
    return value === "google-drive" || value === "dropbox" ? value : "webdav";
  };
  if (initialOAuth !== undefined) {
    clientIdInput.value = readLocalValue(oauthClientIdStorageKey(initialOAuth));
  }
  if (initialOAuth === "google-drive") {
    preloadGoogleIdentity();
  }
  clientIdInput.addEventListener("input", () => {
    const provider = selectedProvider();
    if (provider !== "webdav") {
      writeLocalValue(oauthClientIdStorageKey(provider), clientIdInput.value);
    }
  });

  const submitButton = el("button", {
    className: "button",
    text: "Synchronize now",
    attributes: { type: "submit" },
  });

  const enabledToggle = el("input", {
    attributes: {
      id: "sync-enabled",
      name: "sync-enabled",
      type: "checkbox",
    },
  });
  enabledToggle.checked = true;
  const autoToggle = el("input", {
    attributes: { id: "sync-auto", name: "sync-auto", type: "checkbox" },
  });

  const status = el("p", {
    className: "backup-status",
    text: "Synchronization has not run in this session.",
    attributes: { role: "status", "aria-live": "polite" },
  });
  const setStatus = (
    message: string,
    tone: "info" | "success" | "error",
  ): void => {
    status.textContent = message;
    status.dataset.tone = tone;
    status.setAttribute("role", tone === "error" ? "alert" : "status");
  };

  const lastSync = el("p", {
    className: "muted",
    text: "Loading the last successful synchronization…",
  });
  const conflictSummary = el("p", { className: "muted" });
  conflictSummary.hidden = true;
  const conflictList = el("ul", { className: "muted" });
  conflictList.hidden = true;

  const refreshState = async (): Promise<void> => {
    const state = await context.storage.get("syncState", SYNC_STATE_ID);
    lastSync.textContent =
      state?.lastSyncedAt === undefined
        ? "No successful synchronization has been recorded on this device."
        : `Last successful synchronization: ${new Date(
            state.lastSyncedAt,
          ).toLocaleString(undefined, {
            dateStyle: "medium",
            timeStyle: "short",
          })}.`;

    const conflicts = await getSyncConflicts(context.storage);
    conflictSummary.hidden = conflicts.length === 0;
    conflictSummary.textContent =
      conflicts.length === 0
        ? ""
        : `${conflicts.length} unresolved conflict${
            conflicts.length === 1 ? "" : "s"
          }. Nothing was overwritten. Choose which version each device should keep.`;
    conflictList.hidden = conflicts.length === 0;
    conflictList.replaceChildren(
      ...conflicts.map((conflict) => {
        const keepLocal = el("button", {
          className: "button button--secondary",
          text: "Keep this device",
          attributes: { type: "button" },
        });
        const keepRemote = el("button", {
          className: "button button--secondary",
          text: "Use remote version",
          attributes: { type: "button" },
        });
        const resolve = (choice: "local" | "remote"): void => {
          keepLocal.disabled = true;
          keepRemote.disabled = true;
          setStatus("Applying the conflict choice…", "info");
          void (async () => {
            try {
              await resolveSyncConflict(context.storage, conflict, choice);
              await refreshState();
              setStatus(
                choice === "local"
                  ? "Kept this device's version. It will upload on the next synchronization."
                  : "Adopted the remote version for this device.",
                "success",
              );
            } catch (error) {
              setStatus(describeError(error), "error");
              await refreshState();
            }
          })();
        };
        keepLocal.addEventListener("click", () => {
          resolve("local");
        });
        keepRemote.addEventListener("click", () => {
          resolve("remote");
        });

        return el("li", {}, [
          el("span", {
            text: `${SYNC_STORE_LABELS[conflict.store] ?? conflict.store}: ${
              conflict.id
            }`,
          }),
          el("div", { className: "button-row" }, [keepLocal, keepRemote]),
        ]);
      }),
    );
  };

  const clearCredentialPairError = (): void => {
    passwordInput.setCustomValidity("");
  };
  usernameInput.addEventListener("input", clearCredentialPairError);
  passwordInput.addEventListener("input", clearCredentialPairError);

  const webdavFields = el("div", { className: "form-fieldset-stack" }, [
    syncField({
      id: "sync-url",
      label: "WebDAV document URL",
      hint: "Use an HTTPS URL that ends with a file name, for example sync.json. The server must support GET, PUT, and HEAD with ETags.",
      input: urlInput,
    }),
    syncField({
      id: "sync-username",
      label: "WebDAV username (optional)",
      input: usernameInput,
    }),
    syncField({
      id: "sync-password",
      label: "WebDAV password (optional)",
      input: passwordInput,
    }),
  ]);
  const oauthFields = el("div", { className: "form-fieldset-stack" }, [
    syncField({
      id: "sync-client-id",
      label: "OAuth client ID",
      hint: "Create a public OAuth app with the provider and paste its client ID. TrueLingo stores no client secret. The connection lives in this tab only and is lost on reload.",
      input: clientIdInput,
    }),
    redirectHint,
    el("div", { className: "button-row" }, [connectButton, disconnectButton]),
    connectionStatus,
  ]);

  const callbackMessage = consumeOAuthCallbackMessage();

  const refreshProviderUi = (): void => {
    const provider = selectedProvider();
    const oauthProvider = provider === "webdav" ? undefined : provider;
    const session =
      oauthProvider === undefined ? undefined : getOAuthSession(oauthProvider);
    const enabled = enabledToggle.checked;
    redirectHint.textContent =
      provider === "google-drive"
        ? `Add this origin to the OAuth client's authorized JavaScript origins: ${window.location.origin}`
        : provider === "dropbox"
          ? `Register this exact redirect URI with the Dropbox app: ${oauthRedirectUri()}`
          : "";
    for (const input of providerInputs) {
      input.disabled = !providerInputEnabled(input);
    }
    webdavFields.hidden = provider !== "webdav";
    oauthFields.hidden = provider === "webdav";
    urlInput.disabled = !enabled || provider !== "webdav";
    usernameInput.disabled = !enabled || provider !== "webdav";
    passwordInput.disabled = !enabled || provider !== "webdav";
    clientIdInput.disabled = !enabled || provider === "webdav";
    connectButton.disabled = !enabled || provider === "webdav";
    connectButton.hidden = session !== undefined;
    disconnectButton.disabled = !enabled || provider === "webdav";
    disconnectButton.hidden = session === undefined;
    submitButton.textContent =
      oauthProvider === undefined
        ? "Synchronize now"
        : `Synchronize with ${oauthProviderLabel(oauthProvider)}`;
    const label =
      oauthProvider === undefined
        ? "the provider"
        : oauthProviderLabel(oauthProvider);
    connectionStatus.textContent =
      session === undefined
        ? "Not connected. Enter a client ID and connect before synchronizing."
        : `Connected to ${label} for this tab. Reloading disconnects it.`;
  };

  const form = el(
    "form",
    {
      className: "study-form",
      attributes: { "aria-labelledby": "sync-heading" },
    },
    [
      providerFieldset,
      webdavFields,
      oauthFields,
      syncField({
        id: "sync-passphrase",
        label: "Encryption passphrase",
        hint: "The same passphrase must be used on every device and the same one is needed for Google Drive or Dropbox. It is never sent to the provider.",
        input: passphraseInput,
      }),
      syncToggle({
        id: "sync-auto",
        label: "Synchronize automatically after changes",
        hint: "Off by default. Runs about 30 seconds after a study change, with a two-minute maximum wait, and flushes when you hide or close the page. The passphrase stays in memory only until you reload.",
        input: autoToggle,
      }),
      el("div", { className: "button-row" }, [submitButton]),
      status,
      lastSync,
      conflictSummary,
      conflictList,
    ],
  );

  let mounted = true;
  window.addEventListener(
    "hashchange",
    () => {
      mounted = false;
    },
    { once: true },
  );

  const currentSettings = (): ManualWebDavSyncSettings => {
    const hasUsername = usernameInput.value.length > 0;
    const hasPassword = passwordInput.value.length > 0;
    return {
      url: urlInput.value,
      ...(hasUsername ? { username: usernameInput.value } : {}),
      ...(hasPassword ? { password: passwordInput.value } : {}),
      passphrase: passphraseInput.value,
    };
  };

  const runSync = async (
    settings: ManualWebDavSyncSettings,
  ): Promise<SyncRunResult> => {
    // Synchronization writes through the inner adapter, so marking records as
    // synced does not schedule another automatic run.
    const storage = unobserveStorage(context.storage);
    const provider = selectedProvider();
    if (provider === "webdav") {
      return synchronizeWithWebDav(storage, settings);
    }
    const session = getOAuthSession(provider);
    if (session === undefined) {
      throw new Error(
        `Connect ${oauthProviderLabel(provider)} before synchronizing.`,
      );
    }
    return synchronizeWithProvider(storage, session.sync, {
      passphrase: settings.passphrase,
    });
  };

  const describeResult = (result: SyncRunResult, automatic: boolean): string =>
    result.conflicts.length === 0
      ? `${automatic ? "Synchronized automatically" : "Synchronized"}: ${
          result.uploaded
        } uploaded, ${result.downloaded} downloaded.`
      : `Synchronization finished with ${result.conflicts.length} unresolved conflict(s). Local copies were kept; nothing was overwritten.`;

  const syncOnce = async (
    settings: ManualWebDavSyncSettings,
  ): Promise<void> => {
    const result = await runSync(settings);
    await refreshState();
    setStatus(
      describeResult(result, false),
      result.conflicts.length === 0 ? "success" : "info",
    );
  };

  const autoReady = (): boolean => {
    if (passphraseInput.value.length === 0) {
      return false;
    }
    const provider = selectedProvider();
    if (provider !== "webdav") {
      return getOAuthSession(provider) !== undefined;
    }
    const hasUsername = usernameInput.value.length > 0;
    const hasPassword = passwordInput.value.length > 0;
    return urlInput.value.trim().length > 0 && hasUsername === hasPassword;
  };

  const autoRunner = async (): Promise<void> => {
    // Re-read the controls on every run so a toggle or edit is respected.
    if (!enabledToggle.checked || !autoToggle.checked || !autoReady()) {
      return;
    }
    if (mounted) {
      setStatus("Synchronizing automatically…", "info");
    }
    try {
      const result = await runSync(currentSettings());
      if (mounted) {
        await refreshState();
        setStatus(
          describeResult(result, true),
          result.conflicts.length === 0 ? "success" : "info",
        );
      }
    } catch (error) {
      if (mounted) {
        setStatus(describeError(error), "error");
      }
    }
  };

  const armAuto = (preserveArmed = false): void => {
    if (enabledToggle.checked && autoToggle.checked && autoReady()) {
      configureAutoSync(autoRunner);
    } else if (!preserveArmed || !isAutoSyncArmed()) {
      configureAutoSync(undefined);
    }
  };

  const updateEnabledUi = (): void => {
    const enabled = enabledToggle.checked;
    passphraseInput.disabled = !enabled;
    autoToggle.disabled = !enabled;
    submitButton.disabled = !enabled;
    if (!enabled) {
      autoToggle.checked = false;
      clearSyncKeyCache();
      armAuto();
    }
    refreshProviderUi();
  };

  enabledToggle.addEventListener("change", () => {
    const enabled = enabledToggle.checked;
    enabledToggle.disabled = true;
    void (async () => {
      try {
        await setSyncPreferences(
          context.storage,
          enabled ? { enabled: true } : { enabled: false, auto: false },
        );
        updateEnabledUi();
        setStatus(
          enabled
            ? "Synchronization is enabled on this device."
            : "Synchronization is disabled on this device. Local learning and backups still work.",
          "info",
        );
      } catch (error) {
        enabledToggle.checked = !enabled;
        setStatus(describeError(error), "error");
      } finally {
        enabledToggle.disabled = false;
      }
    })();
  });

  for (const input of providerInputs) {
    input.addEventListener("change", () => {
      const provider = selectedProvider();
      writeLocalValue(OAUTH_PROVIDER_STORAGE_KEY, provider);
      if (provider === "webdav") {
        clientIdInput.value = "";
      } else {
        clientIdInput.value = readLocalValue(oauthClientIdStorageKey(provider));
      }
      if (provider === "google-drive") {
        preloadGoogleIdentity();
      }
      refreshProviderUi();
      armAuto();
    });
  }

  connectButton.addEventListener("click", () => {
    const provider = selectedProvider();
    if (provider === "webdav") {
      return;
    }
    const clientId = clientIdInput.value.trim();
    clientIdInput.setCustomValidity(
      clientId.length === 0
        ? "Enter the public OAuth client ID from your provider app."
        : "",
    );
    if (!clientIdInput.reportValidity()) {
      return;
    }
    connectButton.disabled = true;
    writeLocalValue(OAUTH_PROVIDER_STORAGE_KEY, provider);
    writeLocalValue(oauthClientIdStorageKey(provider), clientId);
    setStatus(`Connecting to ${oauthProviderLabel(provider)}…`, "info");
    void (async () => {
      try {
        if (provider === "google-drive") {
          // Google rejects a secret-less code exchange for web clients, so the
          // static app uses Google Identity Services and keeps the token in
          // page memory only.
          const session = createGoogleTokenSession({ clientId });
          await session.connect();
          setOAuthSession({
            provider,
            sync: createGoogleDriveSyncProvider({
              accessToken: () => session.accessToken(),
            }),
            disconnect: () => session.disconnect(),
          });
          refreshProviderUi();
          setStatus("Connected to Google Drive for this tab.", "success");
          armAuto();
          return;
        }
        const url = await startOAuthAuthorization(
          provider,
          clientId,
          oauthRedirectUri(),
        );
        window.location.assign(url);
      } catch (error) {
        connectButton.disabled = false;
        setStatus(describeError(error), "error");
      }
    })();
  });

  disconnectButton.addEventListener("click", () => {
    const provider = selectedProvider();
    if (provider === "webdav") {
      return;
    }
    disconnectOAuthProvider(provider);
    clearSyncKeyCache();
    armAuto();
    refreshProviderUi();
    setStatus(`${oauthProviderLabel(provider)} disconnected.`, "info");
  });

  autoToggle.addEventListener("change", () => {
    const auto = autoToggle.checked;
    autoToggle.disabled = true;
    void (async () => {
      try {
        await setSyncPreferences(context.storage, { auto });
        armAuto();
        if (!auto) {
          setStatus("Automatic synchronization is off.", "info");
        } else if (!autoReady()) {
          setStatus(
            "Choose a provider and enter its details plus the passphrase, then synchronize once to start automatic runs.",
            "info",
          );
        } else {
          setStatus(
            "Automatic synchronization runs about 30 seconds after a change and flushes when you leave the page.",
            "info",
          );
        }
      } catch (error) {
        autoToggle.checked = !auto;
        setStatus(describeError(error), "error");
      } finally {
        autoToggle.disabled = !enabledToggle.checked;
      }
    })();
  });

  form.addEventListener("submit", (event) => {
    event.preventDefault();
    if (!enabledToggle.checked) {
      return;
    }
    const hasUsername = usernameInput.value.length > 0;
    const hasPassword = passwordInput.value.length > 0;
    passwordInput.setCustomValidity(
      selectedProvider() !== "webdav" || hasUsername === hasPassword
        ? ""
        : "Enter both the WebDAV username and password, or leave both empty.",
    );
    if (!form.reportValidity()) {
      return;
    }

    submitButton.disabled = true;
    setStatus("Encrypting and synchronizing…", "info");
    void (async () => {
      try {
        await syncOnce(currentSettings());
        armAuto();
      } catch (error) {
        setStatus(describeError(error), "error");
        await refreshState();
      } finally {
        submitButton.disabled = !enabledToggle.checked;
      }
    })();
  });

  void (async () => {
    try {
      const preferences = await getSyncPreferences(context.storage);
      enabledToggle.checked = preferences.enabled;
      autoToggle.checked = preferences.auto;
      updateEnabledUi();
      await refreshState();
      refreshProviderUi();
      if (callbackMessage !== undefined) {
        setStatus(callbackMessage, "error");
      } else if (preferences.auto && enabledToggle.checked && !autoReady()) {
        setStatus(
          isAutoSyncArmed()
            ? "Automatic synchronization is active in this tab. Enter the passphrase only to run a manual synchronization."
            : "Automatic synchronization is on but needs a manual run after each reload.",
          "info",
        );
      }
      // A previous settings view may already have armed synchronization with a
      // passphrase this fresh view does not have. Keep it running.
      armAuto(true);
    } catch (error) {
      setStatus(describeError(error), "error");
    }
  })();

  refreshProviderUi();

  return el("section", { className: "panel" }, [
    el("h2", {
      className: "panel__title",
      text: "Optional encrypted synchronization",
      attributes: { id: "sync-heading" },
    }),
    el("p", {
      className: "panel__text",
      text: "Synchronize study sets, progress, review history, settings, bookmarks, notes, and course progress between devices over WebDAV, Google Drive, or Dropbox. The document is encrypted in this browser before it is uploaded; the provider stores ciphertext only.",
    }),
    el("p", {
      className: "backup-warning",
      text: "There is no password recovery. If every device loses the passphrase, the remote document cannot be decrypted.",
    }),
    el("p", {
      className: "muted",
      text: "Synchronization is off until you run it. Automatic runs are optional: they follow your local changes while TrueLingo stays open in this tab and are never guaranteed in the background. Credentials, OAuth tokens, and the passphrase stay in this tab's memory and are not saved.",
    }),
    syncToggle({
      id: "sync-enabled",
      label: "Enable synchronization on this device",
      hint: "This preference is stored only on this device and is never uploaded or included in backups.",
      input: enabledToggle,
    }),
    context.storage.persistent
      ? ""
      : el("p", {
          className: "backup-warning",
          text: "This session uses temporary in-memory storage. Synchronizing uploads this session's data only; it will be lost when the page closes.",
        }),
    form,
  ]);
}

function createAboutPanel(context: AppContext): HTMLElement {
  return el("section", { className: "panel" }, [
    el("h2", { className: "panel__title", text: "About this build" }),
    createDefinitionList([
      { label: "Application version", value: context.config.version },
      { label: "Build timestamp", value: context.config.buildTimestamp },
      {
        label: "Runtime",
        value: context.config.runtime === "standalone" ? "Standalone" : "Web",
      },
      {
        label: "Service Worker enabled",
        value: context.config.serviceWorkerEnabled ? "Yes" : "No",
      },
    ]),
  ]);
}

export function createSettingsView(context: AppContext): HTMLElement {
  const status = context.status.get();

  return createPage({
    eyebrow: "Settings",
    title: "Runtime information",
    intro:
      "Storage, offline cache, optional synchronization, and personal-data backup status are reported from capability checks and real storage operations.",
    children: [
      createStoragePanel(status.storage),
      createContentPanel(context),
      createBackupPanel(context),
      createSyncPanel(context),
      createOfflinePanel(context),
      createAboutPanel(context),
      createNotice({
        title: "Data stays local unless you synchronize",
        text: "TrueLingo does not upload backups or progress by itself. Optional synchronization encrypts the document in this browser before sending it to your own storage provider. Export a backup before clearing browser data, changing devices, or relying on standalone mode.",
      }),
    ],
  });
}
