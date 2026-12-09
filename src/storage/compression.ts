/** Compression formats that may be used for stored media blobs. */
export type BlobCompression = "gzip";

export interface PreparedBlob {
  readonly blob: Blob;
  readonly compression?: BlobCompression;
}

const MIN_COMPRESS_BYTES = 1024;
const MIN_SAVING_RATIO = 0.9;

/**
 * Media that is already compressed gains nothing from gzip and would only
 * spend CPU and memory on every import.
 */
function alreadyCompressed(mimeType: string): boolean {
  return (
    mimeType.startsWith("audio/") ||
    mimeType.startsWith("video/") ||
    /^image\/(jpeg|png|webp|avif|gif)/u.test(mimeType)
  );
}

function supportsCompression(): boolean {
  return typeof CompressionStream !== "undefined";
}

/**
 * Compresses a blob only when the result is meaningfully smaller. A browser
 * without CompressionStream stores the original bytes, so this never blocks an
 * import.
 */
export async function compressBlobForStorage(
  blob: Blob,
): Promise<PreparedBlob> {
  if (
    blob.size < MIN_COMPRESS_BYTES ||
    alreadyCompressed(blob.type) ||
    !supportsCompression()
  ) {
    return { blob };
  }

  try {
    const compressed = await new Response(
      blob.stream().pipeThrough(new CompressionStream("gzip")),
    ).blob();
    if (compressed.size === 0) {
      return { blob };
    }
    if (compressed.size > Math.floor(blob.size * MIN_SAVING_RATIO)) {
      return { blob };
    }
    return {
      blob: new Blob([compressed], { type: "application/gzip" }),
      compression: "gzip",
    };
  } catch {
    return { blob };
  }
}

/** Restores a stored blob to its original MIME type before use. */
export async function decompressStoredBlob(
  blob: Blob,
  compression: BlobCompression | undefined,
  mimeType: string,
): Promise<Blob> {
  if (compression === undefined) {
    return blob;
  }
  if (typeof DecompressionStream === "undefined") {
    throw new Error("This browser cannot decompress stored media.");
  }
  const stream = blob.stream().pipeThrough(new DecompressionStream("gzip"));
  const bytes = await new Response(stream).blob();
  return new Blob([bytes], { type: mimeType });
}
