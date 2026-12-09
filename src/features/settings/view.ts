import type { AppContext } from "../../app-context";
import type { ContentLoadFailure } from "../../content/loader";
import { describeError } from "../../core/errors";
import {
  type BackupImportMode,
  countBackupRecords,
  createBackup,
  importBackup,
  MAX_BACKUP_BYTES,
  parseBackupText,
  type StorageCapability,
  serializeBackup,
} from "../../storage";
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
      "Storage, offline cache, and personal-data backup status are reported from capability checks and real storage operations.",
    children: [
      createStoragePanel(status.storage),
      createContentPanel(context),
      createBackupPanel(context),
      createOfflinePanel(context),
      createAboutPanel(context),
      createNotice({
        title: "Data stays local",
        text: "TrueLingo does not upload backups or progress. Export a backup before clearing browser data, changing devices, or relying on standalone mode.",
      }),
    ],
  });
}
