/**
 * Starts a browser download for locally generated content. The object URL is
 * revoked after the click has been dispatched.
 */
export function downloadBlob(fileName: string, blob: Blob): void {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = fileName;
  document.body.append(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 0);
}

export function downloadText(
  fileName: string,
  text: string,
  mimeType = "application/json",
): void {
  downloadBlob(fileName, new Blob([text], { type: mimeType }));
}
