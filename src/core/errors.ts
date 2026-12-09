export function describeError(error: unknown): string {
  if (error instanceof Error) {
    return error.message;
  }

  if (typeof error === "string") {
    return error;
  }

  try {
    return JSON.stringify(error);
  } catch {
    return "Unknown error";
  }
}

export function renderFatalError(container: HTMLElement, error: unknown): void {
  const wrapper = document.createElement("main");
  wrapper.className = "fatal-error";
  wrapper.setAttribute("role", "alert");

  const heading = document.createElement("h1");
  heading.textContent = "TrueLingo could not start";

  const message = document.createElement("p");
  message.textContent = describeError(error);

  const hint = document.createElement("p");
  hint.className = "muted";
  hint.textContent =
    "Reload the page. If the problem persists, check the browser console for details.";

  wrapper.append(heading, message, hint);
  container.replaceChildren(wrapper);
}

export function installGlobalErrorHandling(
  onError: (error: unknown) => void,
): () => void {
  const handleError = (event: ErrorEvent): void => {
    onError(event.error ?? event.message);
  };

  const handleRejection = (event: PromiseRejectionEvent): void => {
    onError(event.reason);
  };

  window.addEventListener("error", handleError);
  window.addEventListener("unhandledrejection", handleRejection);

  return () => {
    window.removeEventListener("error", handleError);
    window.removeEventListener("unhandledrejection", handleRejection);
  };
}
