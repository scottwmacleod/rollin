interface Reader {
  at: number;
}

interface TableSpan {
  readonly offset: number;
  readonly length: number;
}

const GLYF = 10;
const LOCA = 11;
const CMAP = 0;
const ARBITRARY_TAG = 63;
const TAG_BITS = 64;
const DIRECTORY_START = 48;
const CONTINUES = 128;
const MAX_BASE128_BYTES = 5;
const LAST_BMP_CODE = 65_535;
const FORMAT_SEGMENTED = 4;
const FORMAT_GROUPED = 12;

function base128(bytes: Uint8Array, reader: Reader): number {
  let value = 0;
  for (let index = 0; index < MAX_BASE128_BYTES; index += 1) {
    const byte = bytes[reader.at] ?? 0;
    reader.at += 1;
    value = value * CONTINUES + (byte % CONTINUES);
    if (byte < CONTINUES) {
      return value;
    }
  }
  throw new Error("bad UIntBase128");
}

const BUN_FORMATS: ReadonlySet<string> = new Set(["brotli", "deflate", "deflate-raw", "gzip"]);

function isCompressionFormat(name: string): name is CompressionFormat {
  return BUN_FORMATS.has(name);
}

async function unbrotli(bytes: Uint8Array<ArrayBuffer>): Promise<Uint8Array> {
  const format = "brotli";
  if (!isCompressionFormat(format)) {
    throw new Error("Bun has no brotli DecompressionStream");
  }
  const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream(format));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

async function cmapTable(woff2: Uint8Array<ArrayBuffer>): Promise<DataView> {
  const header = new DataView(woff2.buffer, woff2.byteOffset, woff2.byteLength);
  const tableCount = header.getUint16(12);
  const reader: Reader = { at: DIRECTORY_START };
  let offset = 0;
  let cmap: TableSpan | undefined;
  for (let index = 0; index < tableCount; index += 1) {
    const flags = woff2[reader.at] ?? 0;
    reader.at += 1;
    const known = flags % TAG_BITS;
    if (known === ARBITRARY_TAG) {
      reader.at += 4;
    }
    const version = Math.floor(flags / TAG_BITS);
    const originalLength = base128(woff2, reader);
    const glyphTable = known === GLYF || known === LOCA;
    const transformed = glyphTable ? version === 0 : version !== 0;
    const length = transformed ? base128(woff2, reader) : originalLength;
    if (known === CMAP) {
      cmap = { offset, length };
    }
    offset += length;
  }
  if (cmap === undefined) {
    throw new Error("no cmap table");
  }
  const compressedLength = header.getUint32(20);
  const stream = await unbrotli(woff2.subarray(reader.at, reader.at + compressedLength));
  return new DataView(stream.buffer, stream.byteOffset + cmap.offset, cmap.length);
}

function grouped(table: DataView, start: number): Set<number> {
  const points = new Set<number>();
  const groups = table.getUint32(start + 12);
  for (let group = 0; group < groups; group += 1) {
    const at = start + 16 + group * 12;
    for (let code = table.getUint32(at); code <= table.getUint32(at + 4); code += 1) {
      points.add(code);
    }
  }
  return points;
}

function segmented(table: DataView, start: number): Set<number> {
  const points = new Set<number>();
  const segments = table.getUint16(start + 6) / 2;
  const ends = start + 14;
  const starts = ends + segments * 2 + 2;
  for (let segment = 0; segment < segments; segment += 1) {
    const last = Math.min(table.getUint16(ends + segment * 2), LAST_BMP_CODE - 1);
    for (let code = table.getUint16(starts + segment * 2); code <= last; code += 1) {
      points.add(code);
    }
  }
  return points;
}

function codePoints(table: DataView): Set<number> {
  const subtables = table.getUint16(2);
  const formats = new Map<number, number>();
  for (let index = 0; index < subtables; index += 1) {
    const start = table.getUint32(4 + index * 8 + 4);
    formats.set(table.getUint16(start), start);
  }
  const twelve = formats.get(FORMAT_GROUPED);
  if (twelve !== undefined) {
    return grouped(table, twelve);
  }
  const four = formats.get(FORMAT_SEGMENTED);
  if (four !== undefined) {
    return segmented(table, four);
  }
  throw new Error("no format 4 or 12 cmap");
}

export async function fontCharacters(file: URL): Promise<Set<number>> {
  return codePoints(await cmapTable(await Bun.file(file).bytes()));
}
