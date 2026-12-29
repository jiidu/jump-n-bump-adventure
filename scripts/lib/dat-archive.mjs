// Reader for the original game's formats: .dat archives, 256-colour .pcx images and .gob sprites.
import { readFileSync } from 'node:fs';

const DAT_NAME_LENGTH = 12;
const DAT_ENTRY_LENGTH = DAT_NAME_LENGTH + 8;
const PCX_HEADER_LENGTH = 128;
const PCX_PALETTE_LENGTH = 256 * 3;
const GOB_GLYPH_HEADER_LENGTH = 8;

/** Returns a map from lower-case file name to the file's bytes. */
export function readDatArchive(path) {
  const archive = readFileSync(path);
  const files = new Map();
  const fileCount = archive.readUInt32LE(0);
  for (let index = 0; index < fileCount; index++) {
    const entry = 4 + index * DAT_ENTRY_LENGTH;
    const rawName = archive.toString('latin1', entry, entry + DAT_NAME_LENGTH);
    const name = rawName.split('\0')[0].toLowerCase();
    const offset = archive.readUInt32LE(entry + DAT_NAME_LENGTH);
    const size = archive.readUInt32LE(entry + DAT_NAME_LENGTH + 4);
    files.set(name, archive.subarray(offset, offset + size));
  }
  return files;
}

/** Decodes a run-length encoded PCX into RGB bytes. */
export function decodePcx(bytes) {
  const width = bytes.readUInt16LE(8) + 1;
  const height = bytes.readUInt16LE(10) + 1;
  const palette = bytes.subarray(bytes.length - PCX_PALETTE_LENGTH);
  const rgb = Buffer.alloc(width * height * 3);
  let source = PCX_HEADER_LENGTH;
  let pixel = 0;
  while (pixel < width * height) {
    let value = bytes[source++];
    let runLength = 1;
    // The two highest bits mark a run; the remaining six hold its length.
    if ((value & 0xc0) === 0xc0) {
      runLength = value & 0x3f;
      value = bytes[source++];
    }
    for (; runLength > 0 && pixel < width * height; runLength--) {
      palette.copy(rgb, pixel * 3, value * 3, value * 3 + 3);
      pixel++;
    }
  }
  return { width, height, rgb };
}

/** Decodes a .gob file into sprites with raw palette indices; index 0 is transparent. */
export function decodeGob(bytes) {
  const spriteCount = bytes.readUInt16LE(0);
  return Array.from({ length: spriteCount }, (_, index) => {
    const start = bytes.readUInt32LE(2 + index * 4);
    const width = bytes.readInt16LE(start);
    const height = bytes.readInt16LE(start + 2);
    const pixels = start + GOB_GLYPH_HEADER_LENGTH;
    return {
      width,
      height,
      hotspotX: bytes.readInt16LE(start + 4),
      hotspotY: bytes.readInt16LE(start + 6),
      indices: bytes.subarray(pixels, pixels + width * height),
    };
  });
}
