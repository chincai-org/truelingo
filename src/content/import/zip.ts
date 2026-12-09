import { isSafeContentPath } from "../validation";

export const MAX_ZIP_BYTES = 50 * 1024 * 1024;
export const MAX_ZIP_ENTRIES = 4_096;
export const MAX_ZIP_ENTRY_BYTES = 25 * 1024 * 1024;
export const MAX_ZIP_TOTAL_BYTES = 100 * 1024 * 1024;

export interface ZipEntry {
  readonly path: string;
  readonly bytes: Uint8Array;
}

export class ZipError extends Error {
  public constructor(message: string) {
    super(message);
    this.name = "ZipError";
  }
}

const EOCD_SIGNATURE = 0x06054b50;
const CENTRAL_SIGNATURE = 0x02014b50;
const LOCAL_SIGNATURE = 0x04034b50;
const EOCD_SIZE = 22;
const CENTRAL_HEADER_SIZE = 46;
const LOCAL_HEADER_SIZE = 30;
const STORE_METHOD = 0;
const DEFLATE_METHOD = 8;
const UTF8_FLAG = 0x0800;
const ENCRYPTED_FLAG = 0x0001;
const STRONG_ENCRYPTION_FLAG = 0x0040;
const MAX_COMMENT_BYTES = 0xffff;

function fail(message: string): never {
  throw new ZipError(message);
}

function dataViewOf(bytes: Uint8Array): DataView {
  return new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
}

function readU16(view: DataView, offset: number, label: string): number {
  if (offset < 0 || offset + 2 > view.byteLength) {
    return fail(`${label} is truncated.`);
  }
  return view.getUint16(offset, true);
}

function readU32(view: DataView, offset: number, label: string): number {
  if (offset < 0 || offset + 4 > view.byteLength) {
    return fail(`${label} is truncated.`);
  }
  return view.getUint32(offset, true);
}

function decodeUtf8(bytes: Uint8Array, label: string): string {
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    return fail(`${label} is not valid UTF-8.`);
  }
}

function isSafeZipEntryPath(path: string): boolean {
  const directory = path.endsWith("/");
  const candidate = directory ? path.slice(0, -1) : path;
  return candidate.length > 0 && isSafeContentPath(candidate);
}

function validateEntryPath(path: string): void {
  if (!isSafeZipEntryPath(path)) {
    fail(`ZIP entry path "${path}" is unsafe.`);
  }
}

function findEndOfCentralDirectory(view: DataView): number {
  const minimum = Math.max(0, view.byteLength - EOCD_SIZE - MAX_COMMENT_BYTES);
  for (
    let offset = view.byteLength - EOCD_SIZE;
    offset >= minimum;
    offset -= 1
  ) {
    if (readU32(view, offset, "ZIP end record") !== EOCD_SIGNATURE) {
      continue;
    }
    // A signature inside the archive comment must not be mistaken for the
    // real record. The comment length must reach exactly to the end.
    const commentLength = readU16(view, offset + 20, "ZIP comment length");
    if (offset + EOCD_SIZE + commentLength === view.byteLength) {
      return offset;
    }
  }
  return fail("ZIP end-of-central-directory record was not found.");
}

async function inflateRaw(
  bytes: Uint8Array,
  limit: number,
  label: string,
): Promise<Uint8Array> {
  if (typeof DecompressionStream === "undefined") {
    return fail("This browser cannot decompress deflated ZIP entries.");
  }

  let reader: ReadableStreamDefaultReader<Uint8Array> | undefined;
  try {
    const compressed = new Blob([bytes as BlobPart]).stream();
    const stream = compressed.pipeThrough(
      new DecompressionStream("deflate-raw"),
    );
    reader = stream.getReader();
    const chunks: Uint8Array[] = [];
    let total = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) {
        break;
      }
      total += value.byteLength;
      if (total > limit) {
        await reader.cancel();
        return fail(`ZIP entry "${label}" exceeds the ${limit}-byte limit.`);
      }
      chunks.push(value);
    }
    return concatChunks(chunks);
  } catch (error) {
    if (error instanceof ZipError) {
      throw error;
    }
    return fail("A deflated ZIP entry could not be decompressed.");
  } finally {
    reader?.releaseLock();
  }
}

interface CentralEntry {
  readonly path: string;
  readonly method: number;
  readonly crc: number;
  readonly compressedSize: number;
  readonly uncompressedSize: number;
  readonly localOffset: number;
}

function parseCentralDirectory(
  view: DataView,
  offset: number,
  entryCount: number,
  maxEntryBytes: number,
): CentralEntry[] {
  const entries: CentralEntry[] = [];
  const seen = new Set<string>();
  let cursor = offset;

  for (let index = 0; index < entryCount; index += 1) {
    if (readU32(view, cursor, "ZIP central directory") !== CENTRAL_SIGNATURE) {
      fail("ZIP central directory is malformed.");
    }

    const flags = readU16(view, cursor + 8, "ZIP entry flags");
    if (
      (flags & ENCRYPTED_FLAG) !== 0 ||
      (flags & STRONG_ENCRYPTION_FLAG) !== 0
    ) {
      fail("Encrypted ZIP entries are not supported.");
    }
    const method = readU16(view, cursor + 10, "ZIP compression method");
    if (method !== STORE_METHOD && method !== DEFLATE_METHOD) {
      fail(`ZIP compression method ${method} is not supported.`);
    }

    const crc = readU32(view, cursor + 16, "ZIP CRC");
    const compressedSize = readU32(view, cursor + 20, "ZIP compressed size");
    const uncompressedSize = readU32(
      view,
      cursor + 24,
      "ZIP uncompressed size",
    );
    const nameLength = readU16(view, cursor + 28, "ZIP name length");
    const extraLength = readU16(view, cursor + 30, "ZIP extra length");
    const commentLength = readU16(view, cursor + 32, "ZIP comment length");
    const localOffset = readU32(view, cursor + 42, "ZIP local header offset");

    if (uncompressedSize > maxEntryBytes) {
      fail(`ZIP entry exceeds the ${maxEntryBytes}-byte limit.`);
    }
    if (compressedSize > maxEntryBytes) {
      fail(`ZIP entry exceeds the ${maxEntryBytes}-byte limit.`);
    }

    const nameStart = cursor + CENTRAL_HEADER_SIZE;
    const nameEnd = nameStart + nameLength;
    if (nameEnd > view.byteLength) {
      fail("ZIP central directory entry is truncated.");
    }
    const path = decodeUtf8(
      new Uint8Array(view.buffer, view.byteOffset + nameStart, nameLength),
      "ZIP entry name",
    );
    validateEntryPath(path);
    if (seen.has(path)) {
      fail(`ZIP contains duplicate entry "${path}".`);
    }
    seen.add(path);

    entries.push({
      path,
      method,
      crc,
      compressedSize,
      uncompressedSize,
      localOffset,
    });

    cursor = nameEnd + extraLength + commentLength;
    if (cursor > view.byteLength) {
      fail("ZIP central directory is truncated.");
    }
  }

  return entries;
}

async function extractEntry(
  view: DataView,
  entry: CentralEntry,
  limits: {
    readonly maxEntryBytes: number;
    readonly maxTotalBytes: number;
  },
): Promise<Uint8Array> {
  const offset = entry.localOffset;
  if (readU32(view, offset, "ZIP local header") !== LOCAL_SIGNATURE) {
    fail(`ZIP local header for "${entry.path}" is malformed.`);
  }

  const flags = readU16(view, offset + 6, "ZIP local flags");
  if (
    (flags & ENCRYPTED_FLAG) !== 0 ||
    (flags & STRONG_ENCRYPTION_FLAG) !== 0
  ) {
    fail("Encrypted ZIP entries are not supported.");
  }
  const method = readU16(view, offset + 8, "ZIP local method");
  if (method !== entry.method) {
    fail(`ZIP compression method for "${entry.path}" does not match.`);
  }

  const nameLength = readU16(view, offset + 26, "ZIP local name length");
  const extraLength = readU16(view, offset + 28, "ZIP local extra length");
  const nameStart = offset + LOCAL_HEADER_SIZE;
  const nameEnd = nameStart + nameLength;
  if (nameEnd > view.byteLength) {
    fail(`ZIP local header for "${entry.path}" is truncated.`);
  }
  const localName = decodeUtf8(
    new Uint8Array(view.buffer, view.byteOffset + nameStart, nameLength),
    "ZIP local entry name",
  );
  if (localName !== entry.path) {
    fail(`ZIP local name for "${entry.path}" does not match its directory.`);
  }

  const dataStart = nameEnd + extraLength;
  const dataEnd = dataStart + entry.compressedSize;
  if (dataEnd > view.byteLength) {
    fail(`ZIP data for "${entry.path}" is truncated.`);
  }
  const compressed = new Uint8Array(
    view.buffer,
    view.byteOffset + dataStart,
    entry.compressedSize,
  );
  const bytes =
    entry.method === STORE_METHOD
      ? compressed.slice()
      : await inflateRaw(compressed, limits.maxEntryBytes, entry.path);

  if (bytes.byteLength !== entry.uncompressedSize) {
    fail(`ZIP entry "${entry.path}" has an unexpected size.`);
  }
  if (crc32(bytes) !== entry.crc) {
    fail(`ZIP entry "${entry.path}" failed its CRC check.`);
  }

  return bytes;
}

/**
 * Reads a complete ZIP archive in memory. Paths are validated before any
 * entry is decompressed, and archive-wide limits are enforced.
 */
export async function readZip(
  input: Uint8Array,
  options: {
    readonly maxBytes?: number;
    readonly maxEntryBytes?: number;
    readonly maxTotalBytes?: number;
  } = {},
): Promise<Map<string, Uint8Array>> {
  const maxBytes = options.maxBytes ?? MAX_ZIP_BYTES;
  const maxEntryBytes = options.maxEntryBytes ?? MAX_ZIP_ENTRY_BYTES;
  const maxTotalBytes = options.maxTotalBytes ?? MAX_ZIP_TOTAL_BYTES;
  if (input.byteLength === 0) {
    return fail("ZIP archive is empty.");
  }
  if (input.byteLength > maxBytes) {
    return fail(`ZIP archive exceeds the ${maxBytes}-byte limit.`);
  }

  const view = dataViewOf(input);
  const eocdOffset = findEndOfCentralDirectory(view);
  const diskNumber = readU16(view, eocdOffset + 4, "ZIP disk number");
  const directoryDisk = readU16(view, eocdOffset + 6, "ZIP directory disk");
  const entryCount = readU16(view, eocdOffset + 10, "ZIP entry count");
  const directorySize = readU32(view, eocdOffset + 12, "ZIP directory size");
  const directoryOffset = readU32(
    view,
    eocdOffset + 16,
    "ZIP directory offset",
  );

  if (diskNumber !== 0 || directoryDisk !== 0) {
    return fail("Multi-disk ZIP archives are not supported.");
  }
  if (entryCount > MAX_ZIP_ENTRIES) {
    return fail(`ZIP archive exceeds the ${MAX_ZIP_ENTRIES}-entry limit.`);
  }
  if (directoryOffset + directorySize > view.byteLength) {
    return fail("ZIP central directory is outside the archive.");
  }

  const centralEntries = parseCentralDirectory(
    view,
    directoryOffset,
    entryCount,
    maxEntryBytes,
  );
  const entries = new Map<string, Uint8Array>();
  let totalBytes = 0;

  for (const entry of centralEntries) {
    if (entry.path.endsWith("/")) {
      continue;
    }
    totalBytes += entry.uncompressedSize;
    if (totalBytes > maxTotalBytes) {
      fail(`ZIP archive exceeds the ${maxTotalBytes}-byte limit.`);
    }
    entries.set(
      entry.path,
      await extractEntry(view, entry, { maxEntryBytes, maxTotalBytes }),
    );
  }

  return entries;
}

function dosDateTime(now: Date): {
  readonly date: number;
  readonly time: number;
} {
  const year = Math.min(2107, Math.max(1980, now.getUTCFullYear()));
  const month = now.getUTCMonth() + 1;
  const day = now.getUTCDate();
  const date = ((year - 1980) << 9) | (month << 5) | day;
  const time =
    (now.getUTCHours() << 11) |
    (now.getUTCMinutes() << 5) |
    (now.getUTCSeconds() >> 1);
  return { date, time };
}

function concatChunks(chunks: readonly Uint8Array[]): Uint8Array {
  const size = chunks.reduce((total, chunk) => total + chunk.byteLength, 0);
  const result = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) {
    result.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return result;
}

/**
 * Writes an uncompressed ZIP archive. Stored entries avoid a compression
 * dependency while remaining valid for every ZIP reader.
 */
export function createZip(
  entries: readonly ZipEntry[],
  options: { readonly now?: Date } = {},
): Uint8Array {
  if (entries.length > MAX_ZIP_ENTRIES) {
    return fail(`ZIP archive exceeds the ${MAX_ZIP_ENTRIES}-entry limit.`);
  }

  const encoder = new TextEncoder();
  const { date, time } = dosDateTime(options.now ?? new Date());
  const seen = new Set<string>();
  const localChunks: Uint8Array[] = [];
  const centralChunks: Uint8Array[] = [];
  let localOffset = 0;
  let totalBytes = 0;

  for (const entry of entries) {
    validateEntryPath(entry.path);
    if (seen.has(entry.path)) {
      fail(`ZIP contains duplicate entry "${entry.path}".`);
    }
    seen.add(entry.path);

    const name = encoder.encode(entry.path);
    if (name.byteLength > 0xffff) {
      fail(`ZIP entry path "${entry.path}" is too long.`);
    }
    if (entry.bytes.byteLength > MAX_ZIP_ENTRY_BYTES) {
      fail(`ZIP entry exceeds the ${MAX_ZIP_ENTRY_BYTES}-byte limit.`);
    }
    totalBytes += entry.bytes.byteLength;
    if (totalBytes > MAX_ZIP_TOTAL_BYTES) {
      fail(`ZIP archive exceeds the ${MAX_ZIP_TOTAL_BYTES}-byte limit.`);
    }

    const crc = crc32(entry.bytes);
    const local = new Uint8Array(LOCAL_HEADER_SIZE + name.byteLength);
    const localView = dataViewOf(local);
    localView.setUint32(0, LOCAL_SIGNATURE, true);
    localView.setUint16(4, 20, true);
    localView.setUint16(6, UTF8_FLAG, true);
    localView.setUint16(8, STORE_METHOD, true);
    localView.setUint16(10, time, true);
    localView.setUint16(12, date, true);
    localView.setUint32(14, crc, true);
    localView.setUint32(18, entry.bytes.byteLength, true);
    localView.setUint32(22, entry.bytes.byteLength, true);
    localView.setUint16(26, name.byteLength, true);
    localView.setUint16(28, 0, true);
    local.set(name, LOCAL_HEADER_SIZE);

    const central = new Uint8Array(CENTRAL_HEADER_SIZE + name.byteLength);
    const centralView = dataViewOf(central);
    centralView.setUint32(0, CENTRAL_SIGNATURE, true);
    centralView.setUint16(4, 20, true);
    centralView.setUint16(6, 20, true);
    centralView.setUint16(8, UTF8_FLAG, true);
    centralView.setUint16(10, STORE_METHOD, true);
    centralView.setUint16(12, time, true);
    centralView.setUint16(14, date, true);
    centralView.setUint32(16, crc, true);
    centralView.setUint32(20, entry.bytes.byteLength, true);
    centralView.setUint32(24, entry.bytes.byteLength, true);
    centralView.setUint16(28, name.byteLength, true);
    centralView.setUint16(30, 0, true);
    centralView.setUint16(32, 0, true);
    centralView.setUint16(34, 0, true);
    centralView.setUint16(36, 0, true);
    centralView.setUint32(38, 0, true);
    centralView.setUint32(42, localOffset, true);
    central.set(name, CENTRAL_HEADER_SIZE);

    localChunks.push(local, entry.bytes);
    centralChunks.push(central);
    localOffset += local.byteLength + entry.bytes.byteLength;
  }

  const centralDirectory = concatChunks(centralChunks);
  const eocd = new Uint8Array(EOCD_SIZE);
  const eocdView = dataViewOf(eocd);
  eocdView.setUint32(0, EOCD_SIGNATURE, true);
  eocdView.setUint16(4, 0, true);
  eocdView.setUint16(6, 0, true);
  eocdView.setUint16(8, entries.length, true);
  eocdView.setUint16(10, entries.length, true);
  eocdView.setUint32(12, centralDirectory.byteLength, true);
  eocdView.setUint32(16, localOffset, true);
  eocdView.setUint16(20, 0, true);

  const archive = concatChunks([...localChunks, centralDirectory, eocd]);
  if (archive.byteLength > MAX_ZIP_BYTES) {
    fail(`ZIP archive exceeds the ${MAX_ZIP_BYTES}-byte limit.`);
  }
  return archive;
}

let crcTable: Uint32Array | undefined;

function table(): Uint32Array {
  if (crcTable !== undefined) {
    return crcTable;
  }
  const result = new Uint32Array(256);
  for (let index = 0; index < 256; index += 1) {
    let value = index;
    for (let bit = 0; bit < 8; bit += 1) {
      value = (value & 1) === 1 ? 0xedb88320 ^ (value >>> 1) : value >>> 1;
    }
    result[index] = value >>> 0;
  }
  crcTable = result;
  return result;
}

export function crc32(bytes: Uint8Array): number {
  const values = table();
  let crc = 0xffffffff;
  for (const byte of bytes) {
    crc = (crc >>> 8) ^ (values[(crc ^ byte) & 0xff] ?? 0);
  }
  return (crc ^ 0xffffffff) >>> 0;
}
