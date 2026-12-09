import type { AppStatus } from "../core/status";

function formatOffline(status: AppStatus): string {
  if (!status.offline.supported) {
    return "Not used";
  }

  if (status.offline.state === "error") {
    return "Error";
  }

  if (status.offline.ready) {
    return "Ready";
  }

  if (status.offline.state === "ready") {
    return "Incomplete";
  }

  return "Checking";
}

export function applyStatus(root: ParentNode, status: AppStatus): void {
  const fields: Readonly<Record<string, string>> = {
    "storage-mode":
      status.storage.mode === "indexeddb" ? "IndexedDB" : "In-memory",
    "storage-persistent": status.storage.persistent ? "Yes" : "No",
    "storage-detail": status.storage.detail,
    "offline-state": formatOffline(status),
    "offline-detail": status.offline.detail,
    "offline-version": status.offline.version ?? "—",
    "offline-files":
      status.offline.cached === undefined || status.offline.total === undefined
        ? "—"
        : `${status.offline.cached} / ${status.offline.total}`,
    "offline-update": status.offline.updateAvailable ? "Available" : "None",
  };

  for (const [field, value] of Object.entries(fields)) {
    for (const element of root.querySelectorAll(
      `[data-status-field="${field}"]`,
    )) {
      element.textContent = value;
    }
  }

  for (const element of root.querySelectorAll("[data-status-ready]")) {
    element.setAttribute(
      "data-status-ready",
      status.offline.ready ? "true" : "false",
    );
  }
}
