export class StorageError extends Error {
  public readonly operation: string;
  public readonly store?: string;

  public constructor(
    message: string,
    options: {
      readonly operation: string;
      readonly store?: string;
      readonly cause?: unknown;
    },
  ) {
    super(message, { cause: options.cause });
    this.name = "StorageError";
    this.operation = options.operation;
    this.store = options.store;
  }
}

export function describeStorageError(error: unknown): string {
  if (error instanceof StorageError) {
    return error.message;
  }

  if (error instanceof Error) {
    return error.message;
  }

  return "An unknown storage error occurred.";
}

export function toStorageError(
  operation: string,
  store: string | undefined,
  error: unknown,
): StorageError {
  const detail =
    error instanceof Error && error.message.length > 0
      ? error.message
      : "Unknown storage failure.";

  return new StorageError(
    `Storage ${operation} failed${store === undefined ? "" : ` for "${store}"`}: ${detail}`,
    { operation, store, cause: error },
  );
}
