import type { AppContext } from "../../app-context";
import {
  contentPrimaryText,
  contentSecondaryText,
} from "../../content/describe";
import type {
  ImportConflictMode,
  ImportedCollectionSummary,
  InstallResult,
  PreparedImport,
} from "../../content/import";
import {
  ContentImportError,
  MAX_COLLECTION_IMPORT_BYTES,
  MAX_PACK_BYTES,
  parseCollectionText,
  parsePackZip,
} from "../../content/import";
import { collectionLevel, levelMeta } from "../../content/levels";
import {
  CONTENT_CATEGORY_LABELS,
  type ContentCollection,
} from "../../content/types";
import { describeError } from "../../core/errors";
import type { RouteContext } from "../../core/router";
import { findLanguage } from "../../languages";
import type { InstalledPackRecord } from "../../storage/types";
import { loadSection } from "../../ui/async-section";
import { createConfirmDialog } from "../../ui/confirm-dialog";
import { el, link } from "../../ui/dom";
import { downloadBlob, downloadText } from "../../ui/download";
import { createPage } from "../../ui/page";
import { createPronouncer } from "../../ui/pronounce";

function categoryLabel(value: string): string {
  return (
    (CONTENT_CATEGORY_LABELS as Readonly<Record<string, string>>)[value] ??
    value
  );
}

interface CollectionCardData {
  readonly id: string;
  readonly category: ContentCollection["category"];
  readonly name: string;
  readonly description?: string;
  readonly source: ContentCollection["source"];
  readonly itemCount: number;
  readonly level?: string;
}

function collectionCard(collection: CollectionCardData): HTMLElement {
  const level = levelMeta(collection.level);
  return el("article", { className: "collection-card" }, [
    el("div", { className: "collection-card__meta-row" }, [
      el("p", {
        className: "collection-card__meta",
        text: `${categoryLabel(collection.category)} · ${collection.source}`,
      }),
      ...(level === undefined
        ? []
        : [
            el("span", {
              className: "level-badge",
              text: level.level,
              attributes: {
                "data-level": level.level,
                title: `${level.framework} ${level.level}: ${level.detail}`,
              },
            }),
          ]),
    ]),
    el("h2", { className: "collection-card__title", text: collection.name }),
    el("p", {
      className: "collection-card__description",
      text: collection.description ?? "No description provided.",
    }),
    el("p", {
      className: "collection-card__count",
      text: `${collection.itemCount} learning item${collection.itemCount === 1 ? "" : "s"}`,
    }),
    link(
      `#/library/${encodeURIComponent(collection.id)}`,
      "Open collection",
      "button button--secondary",
    ),
  ]);
}

function renderCollectionGrid(
  container: HTMLElement,
  context: AppContext,
): void {
  const summaries: CollectionCardData[] = context.catalog
    .list({ languageId: context.language.id })
    .map((summary) => {
      // Prefer the level every loaded item agrees on, so uniform collections
      // such as the alphabet and numbers show a badge too. Mixed collections
      // fall back to the deck level declared in the manifest, if any.
      const loaded = context.content.get(summary.id);
      const level =
        (loaded === undefined ? undefined : collectionLevel(loaded)) ??
        summary.level;
      return {
        id: summary.id,
        category: summary.category,
        name: summary.name,
        ...(summary.description === undefined
          ? {}
          : { description: summary.description }),
        source: summary.source,
        itemCount: summary.itemCount,
        ...(level === undefined ? {} : { level }),
      };
    });
  for (const collection of context.content.list({
    languageId: context.language.id,
  })) {
    if (collection.source !== "imported") {
      continue;
    }
    const level = collectionLevel(collection);
    summaries.push({
      id: collection.id,
      category: collection.category,
      name: collection.name,
      ...(collection.description === undefined
        ? {}
        : { description: collection.description }),
      source: collection.source,
      itemCount: collection.items.length,
      ...(level === undefined ? {} : { level }),
    });
  }
  if (summaries.length === 0) {
    container.replaceChildren(
      el("p", {
        className: "muted",
        text: "No content collections are registered.",
      }),
    );
    return;
  }
  container.replaceChildren(...summaries.map(collectionCard));
}

function errorText(error: unknown): string {
  if (error instanceof ContentImportError && error.issues.length > 0) {
    return error.issues
      .map((issue) => `${issue.path}: ${issue.message}`)
      .join(" · ");
  }
  return describeError(error);
}

function toMode(value: string | undefined): ImportConflictMode {
  return value === "replace" || value === "copy" ? value : "skip";
}

function installSummary(result: InstallResult): string {
  const parts: string[] = [];
  if (result.installedCollectionIds.length > 0) {
    parts.push(
      `installed ${result.installedCollectionIds.length} collection${result.installedCollectionIds.length === 1 ? "" : "s"}`,
    );
  }
  if (result.replacedCollectionIds.length > 0) {
    parts.push(`replaced ${result.replacedCollectionIds.length}`);
  }
  if (result.copiedCollections.length > 0) {
    parts.push(`copied ${result.copiedCollections.length}`);
  }
  if (result.skippedCollectionIds.length > 0) {
    parts.push(`skipped ${result.skippedCollectionIds.length}`);
  }
  return parts.length === 0 ? "Nothing was installed." : `${parts.join(", ")}.`;
}

function runConfirmed(options: {
  readonly id: string;
  readonly title: string;
  readonly text: string;
  readonly confirmLabel: string;
  readonly onConfirm: () => Promise<void>;
}): void {
  const confirmation = createConfirmDialog(options);
  document.body.append(confirmation.dialog);
  confirmation.dialog.addEventListener("close", () => {
    confirmation.dialog.remove();
  });
  confirmation.open();
}

/**
 * Validation and preview happen before any storage write. The dialog keeps the
 * install action explicit so an existing collection cannot be replaced by an
 * accidental file selection.
 */
function showImportPreview(
  context: AppContext,
  prepared: PreparedImport,
  onInstalled: (message: string) => void,
): void {
  const status = el("p", {
    className: "backup-status",
    text: "Choose how existing content should be handled.",
    attributes: { role: "status", "aria-live": "polite" },
  });

  const headingId = "content-import-preview-title";
  const dialog = el("dialog", {
    className: "dialog dialog--wide",
    attributes: { "aria-labelledby": headingId },
  });
  dialog.addEventListener("close", () => {
    dialog.remove();
  });

  const cancel = el("button", {
    className: "button button--secondary",
    text: "Cancel",
    attributes: { type: "button" },
  });
  cancel.addEventListener("click", () => {
    dialog.close("cancel");
  });

  const install = el("button", {
    className: "button",
    text: "Install content",
    attributes: { type: "button" },
  });

  const refreshPreview = (): void => {
    void context.contentManager
      .preview(prepared)
      .then((preview) => {
        const hasConflict =
          preview.packConflict ||
          preview.collections.some((entry) => entry.conflict !== "none");
        modeFieldset.hidden = !hasConflict;
        conflictSummary.textContent = hasConflict
          ? "Some content already exists. Choose a conflict policy."
          : "No conflicts were found.";
        previewList.replaceChildren(
          ...preview.collections.map((entry) =>
            el("li", {}, [
              el("strong", { text: entry.name }),
              el("span", {
                text: ` — ${entry.itemCount} item${entry.itemCount === 1 ? "" : "s"} · ${entry.conflict === "none" ? "new" : entry.conflict}`,
              }),
            ]),
          ),
        );
        previewMeta.textContent = [
          preview.name,
          `version ${preview.version}`,
          preview.license === undefined ? "" : `license ${preview.license}`,
          preview.assetCount === 0
            ? ""
            : `${preview.assetCount} asset${preview.assetCount === 1 ? "" : "s"}`,
          preview.packConflict ? "pack already installed" : "",
        ]
          .filter((part) => part.length > 0)
          .join(" · ");
      })
      .catch((error: unknown) => {
        status.textContent = describeError(error);
        status.dataset.tone = "error";
        status.setAttribute("role", "alert");
        install.disabled = true;
      });
  };

  const modeFieldset = el("fieldset", { className: "backup-options" });
  modeFieldset.append(
    el("legend", { text: "Existing content" }),
    el("label", { className: "backup-option" }, [
      el("input", {
        attributes: {
          type: "radio",
          name: "content-import-mode",
          value: "skip",
          checked: "",
        },
      }),
      " Skip — keep installed content and import only new collections.",
    ]),
    el("label", { className: "backup-option" }, [
      el("input", {
        attributes: {
          type: "radio",
          name: "content-import-mode",
          value: "replace",
        },
      }),
      " Replace — overwrite imported collections with the same ID.",
    ]),
    el("label", { className: "backup-option" }, [
      el("input", {
        attributes: {
          type: "radio",
          name: "content-import-mode",
          value: "copy",
        },
      }),
      " Copy — install alongside the existing content with new IDs.",
    ]),
  );

  const previewMeta = el("p", { className: "muted" });
  const conflictSummary = el("p", { className: "muted" });
  const previewList = el("ul", { className: "muted" });

  install.addEventListener("click", () => {
    const selected = modeFieldset.querySelector<HTMLInputElement>(
      'input[name="content-import-mode"]:checked',
    );
    const mode = toMode(selected?.value);
    install.disabled = true;
    status.textContent = "Installing content…";
    status.dataset.tone = "info";
    void context.contentManager
      .install(prepared, mode)
      .then((result) => {
        context.media.invalidate();
        dialog.close("installed");
        onInstalled(installSummary(result));
      })
      .catch((error: unknown) => {
        status.textContent = errorText(error);
        status.dataset.tone = "error";
        status.setAttribute("role", "alert");
        install.disabled = false;
      });
  });

  dialog.append(
    el("div", { className: "dialog__body" }, [
      el("h2", { text: "Review import", attributes: { id: headingId } }),
      previewMeta,
      conflictSummary,
      modeFieldset,
      previewList,
      status,
      el("div", { className: "dialog__actions" }, [cancel, install]),
    ]),
  );

  document.body.append(dialog);
  refreshPreview();
  dialog.showModal();
}

function createImportPanel(
  context: AppContext,
  onInstalled: (message: string) => void,
): HTMLElement {
  const input = el("input", {
    attributes: {
      type: "file",
      accept: ".json,.zip,application/json,application/zip",
    },
  });
  input.hidden = true;

  const button = el("button", {
    className: "button",
    text: "Import content…",
    attributes: { type: "button" },
  });
  button.addEventListener("click", () => {
    input.click();
  });

  const status = el("p", {
    className: "backup-status",
    text: "Import a TrueLingo JSON collection or a ZIP content pack.",
    attributes: { role: "status", "aria-live": "polite" },
  });

  const setStatus = (message: string, tone: "info" | "success" | "error") => {
    status.textContent = message;
    status.dataset.tone = tone;
    status.setAttribute("role", tone === "error" ? "alert" : "status");
  };

  input.addEventListener("change", () => {
    const file = input.files?.[0];
    input.value = "";
    if (file === undefined) {
      return;
    }

    void (async () => {
      const isZip =
        file.name.toLowerCase().endsWith(".zip") ||
        (file.size >= 4 &&
          new Uint8Array(await file.slice(0, 4).arrayBuffer()).every(
            (byte, index) => byte === [0x50, 0x4b, 0x03, 0x04][index],
          ));
      const limit = isZip ? MAX_PACK_BYTES : MAX_COLLECTION_IMPORT_BYTES;
      if (file.size > limit) {
        setStatus(
          `File is too large. Maximum size is ${limit} bytes.`,
          "error",
        );
        return;
      }

      setStatus("Validating content…", "info");
      try {
        const bytes = new Uint8Array(await file.arrayBuffer());
        const prepared = isZip
          ? await parsePackZip(bytes)
          : {
              kind: "collection" as const,
              collection: parseCollectionText(
                new TextDecoder("utf-8", { fatal: true }).decode(bytes),
              ),
              assets: [],
            };
        setStatus(
          "Validation passed. Review the import before installing.",
          "success",
        );
        showImportPreview(context, prepared, (message) => {
          setStatus(message, "success");
          onInstalled(message);
        });
      } catch (error) {
        setStatus(errorText(error), "error");
      }
    })();
  });

  return el("section", { className: "panel" }, [
    el("h2", { className: "panel__title", text: "Import learning materials" }),
    el("p", {
      className: "panel__text",
      text: "JSON files install a single collection. ZIP packs may bundle several collections, media assets, licensing, and attribution. Validation runs before anything is written.",
    }),
    input,
    el("div", { className: "button-row" }, [button]),
    status,
  ]);
}

function createPacksPanel(
  context: AppContext,
  onChange: () => void,
  notify: (message: string, tone: "info" | "success" | "error") => void,
): { readonly element: HTMLElement; readonly refresh: () => void } {
  const body = el("div");

  const refresh = (): void => {
    loadSection({
      container: body,
      loadingText: "Loading installed packs…",
      load: () => context.contentManager.listPacks(),
      render: (packs) => {
        if (packs.length === 0) {
          return el("p", {
            className: "muted",
            text: "No content packs are installed.",
          });
        }
        return el(
          "ul",
          { className: "item-list" },
          packs.map((pack) =>
            packRow(context, pack, refresh, onChange, notify),
          ),
        );
      },
    });
  };

  refresh();
  return {
    element: el("section", { className: "panel" }, [
      el("h2", { className: "panel__title", text: "Installed content packs" }),
      body,
    ]),
    refresh,
  };
}

function packRow(
  context: AppContext,
  pack: InstalledPackRecord,
  refresh: () => void,
  onChange: () => void,
  notify: (message: string, tone: "info" | "success" | "error") => void,
): HTMLElement {
  const exportButton = el("button", {
    className: "button button--secondary",
    text: "Export ZIP",
    attributes: { type: "button" },
  });
  exportButton.addEventListener("click", () => {
    void context.contentManager
      .exportPackZip(pack.id)
      .then((exported) => {
        downloadBlob(
          exported.fileName,
          new Blob([exported.bytes as BlobPart], { type: "application/zip" }),
        );
        notify(`Exported "${pack.name}".`, "success");
      })
      .catch((error: unknown) => {
        notify(describeError(error), "error");
      });
  });

  const removeButton = el("button", {
    className: "button button--danger",
    text: "Remove pack",
    attributes: { type: "button" },
  });
  removeButton.addEventListener("click", () => {
    runConfirmed({
      id: `remove-pack-${pack.id}`,
      title: `Remove "${pack.name}"?`,
      text: "The pack, its collections, and its media are removed. Study sets and progress that reference these collections are kept and will report missing content.",
      confirmLabel: "Remove pack",
      onConfirm: async () => {
        try {
          const result = await context.contentManager.removePack(pack.id);
          context.media.invalidate();
          const warning =
            result.affectedStudySetIds.length === 0
              ? ""
              : ` ${result.affectedStudySetIds.length} study set(s) now reference missing content.`;
          notify(`Removed "${pack.name}".${warning}`, "success");
          refresh();
          onChange();
        } catch (error) {
          notify(describeError(error), "error");
          refresh();
        }
      },
    });
  });

  const details = [
    `version ${pack.version}`,
    pack.license === undefined ? "" : `license ${pack.license}`,
    pack.collectionIds === undefined
      ? ""
      : `${pack.collectionIds.length} collection${pack.collectionIds.length === 1 ? "" : "s"}`,
    pack.attribution === undefined ? "" : `attribution: ${pack.attribution}`,
  ]
    .filter((part) => part.length > 0)
    .join(" · ");

  return el("li", { className: "item-list__item" }, [
    el("span", { className: "item-list__primary", text: pack.name }),
    el("span", { className: "item-list__secondary", text: details }),
    el("div", { className: "button-row" }, [exportButton, removeButton]),
  ]);
}

function createCollectionsPanel(
  context: AppContext,
  onChange: () => void,
  notify: (message: string, tone: "info" | "success" | "error") => void,
): { readonly element: HTMLElement; readonly refresh: () => void } {
  const body = el("div");

  const refresh = (): void => {
    loadSection({
      container: body,
      loadingText: "Loading imported collections…",
      load: () => context.contentManager.listCollections(),
      render: (collections) => {
        if (collections.length === 0) {
          return el("p", {
            className: "muted",
            text: "No imported collections are installed.",
          });
        }
        return el(
          "ul",
          { className: "item-list" },
          collections.map((collection) =>
            collectionRow(context, collection, refresh, onChange, notify),
          ),
        );
      },
    });
  };

  refresh();
  return {
    element: el("section", { className: "panel" }, [
      el("h2", {
        className: "panel__title",
        text: "Imported collections",
      }),
      body,
    ]),
    refresh,
  };
}

function collectionRow(
  context: AppContext,
  collection: ImportedCollectionSummary,
  refresh: () => void,
  onChange: () => void,
  notify: (message: string, tone: "info" | "success" | "error") => void,
): HTMLElement {
  const enabled = el("input", { attributes: { type: "checkbox" } });
  enabled.checked = collection.enabled;
  enabled.setAttribute("aria-label", `Enable ${collection.name}`);
  enabled.addEventListener("change", () => {
    void context.contentManager
      .setCollectionEnabled(collection.id, enabled.checked)
      .then((result) => {
        notify(
          `${collection.name} ${result.enabled ? "enabled" : "disabled"}.${
            result.affectedStudySetIds.length === 0
              ? ""
              : ` ${result.affectedStudySetIds.length} study set(s) reference this collection.`
          }`,
          "success",
        );
        refresh();
        onChange();
      })
      .catch((error: unknown) => {
        enabled.checked = !enabled.checked;
        notify(describeError(error), "error");
      });
  });

  const exportButton = el("button", {
    className: "button button--secondary",
    text: "Export JSON",
    attributes: { type: "button" },
  });
  exportButton.addEventListener("click", () => {
    void context.contentManager
      .exportCollectionJson(collection.id)
      .then((exported) => {
        downloadText(exported.fileName, exported.text);
        notify(`Exported "${collection.name}".`, "success");
      })
      .catch((error: unknown) => {
        notify(describeError(error), "error");
      });
  });

  const buttons: HTMLElement[] = [exportButton];
  if (collection.packId === undefined) {
    const removeButton = el("button", {
      className: "button button--danger",
      text: "Remove",
      attributes: { type: "button" },
    });
    removeButton.addEventListener("click", () => {
      runConfirmed({
        id: `remove-collection-${collection.id}`,
        title: `Remove "${collection.name}"?`,
        text: "The collection is deleted. Study sets and progress that reference it are kept and will report missing content.",
        confirmLabel: "Remove collection",
        onConfirm: async () => {
          try {
            const result = await context.contentManager.removeCollection(
              collection.id,
            );
            context.media.invalidate();
            notify(
              `Removed "${collection.name}".${
                result.affectedStudySetIds.length === 0
                  ? ""
                  : ` ${result.affectedStudySetIds.length} study set(s) now reference missing content.`
              }`,
              "success",
            );
            refresh();
            onChange();
          } catch (error) {
            notify(describeError(error), "error");
            refresh();
          }
        },
      });
    });
    buttons.push(removeButton);
  }

  const details = [
    `${collection.itemCount} item${collection.itemCount === 1 ? "" : "s"}`,
    categoryLabel(collection.category),
    collection.packId === undefined
      ? "personal import"
      : `pack ${collection.packId}`,
    collection.license === undefined ? "" : `license ${collection.license}`,
  ]
    .filter((part) => part.length > 0)
    .join(" · ");

  return el("li", { className: "item-list__item" }, [
    el("label", { className: "backup-option" }, [
      enabled,
      ` ${collection.name}`,
    ]),
    el("span", { className: "item-list__secondary", text: details }),
    el("div", { className: "button-row" }, buttons),
  ]);
}

export function createLibraryView(context: AppContext): HTMLElement {
  const grid = el("section", {
    className: "collection-grid",
    attributes: { "aria-label": "Content collections" },
  });

  const notice = el("p", {
    className: "backup-status",
    attributes: { role: "status", "aria-live": "polite" },
  });
  notice.hidden = true;

  const notify = (
    message: string,
    tone: "info" | "success" | "error",
  ): void => {
    notice.textContent = message;
    notice.dataset.tone = tone;
    notice.hidden = false;
    notice.setAttribute("role", tone === "error" ? "alert" : "status");
  };

  let refreshPacks: () => void = () => {};
  let refreshCollections: () => void = () => {};
  const refresh = (): void => {
    renderCollectionGrid(grid, context);
    refreshPacks();
    refreshCollections();
  };

  const importPanel = createImportPanel(context, () => {
    refresh();
  });
  const packsPanel = createPacksPanel(context, refresh, notify);
  const collectionsPanel = createCollectionsPanel(context, refresh, notify);
  refreshPacks = packsPanel.refresh;
  refreshCollections = collectionsPanel.refresh;

  renderCollectionGrid(grid, context);

  const page = createPage({
    eyebrow: "Library",
    title: "Content library",
    intro:
      "Import validated JSON collections and ZIP content packs, manage installed content, and export learning materials for offline use.",
    children: [
      notice,
      importPanel,
      packsPanel.element,
      collectionsPanel.element,
      el("h2", { className: "panel__title", text: "Registered collections" }),
      grid,
    ],
  });

  return page;
}

export function createCollectionDetailView(
  context: AppContext,
  route: RouteContext,
): HTMLElement {
  const collectionId = route.params.collectionId ?? "";
  const collection = context.content.get(collectionId);

  if (collection === undefined) {
    return createPage({
      eyebrow: "Library",
      title: "Collection not found",
      intro: `No collection is registered with the ID "${collectionId}".`,
      children: [link("#/library", "Back to library", "button")],
    });
  }

  const list = el("ul", { className: "item-list" });
  const pronouncer = createPronouncer();
  for (const item of collection.items) {
    const primary = contentPrimaryText(item);
    list.append(
      el("li", { className: "item-list__item" }, [
        el("span", { className: "item-list__primary" }, [
          link(
            `#/library/${encodeURIComponent(collection.id)}/item/${encodeURIComponent(item.id)}`,
            primary,
          ),
          pronouncer.button(item, primary),
        ]),
        el("span", {
          className: "item-list__secondary",
          text: contentSecondaryText(item, findLanguage(item.languageId)),
        }),
        el("code", { className: "item-list__id", text: item.id }),
      ]),
    );
  }

  return createPage({
    eyebrow: `${categoryLabel(collection.category)} · ${collection.languageId}`,
    title: collection.name,
    intro: collection.description,
    children: [
      pronouncer.notice,
      el("p", {
        className: "muted",
        text: `${collection.items.length} items · version ${collection.version} · ${collection.source}`,
      }),
      list,
      link("#/library", "Back to library", "button button--secondary"),
    ],
  });
}
