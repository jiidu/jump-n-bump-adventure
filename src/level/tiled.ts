// Reads and validates the subset of the Tiled JSON format that levels may use.
// https://doc.mapeditor.org/en/stable/reference/json-map-format/
import { isLightKind, type LightKind } from './light-kinds';
import { isTerrain, type Terrain } from './terrain';

type Json = Record<string, unknown>;

export interface TileAnimationFrame {
  id: number;
  duration: number;
}

export interface Tileset {
  name: string;
  firstGid: number;
  tileCount: number;
  columns: number;
  imageUrl: string;
  terrainById: Map<number, Terrain>;
  lightById: Map<number, LightKind>;
  classById: Map<number, string>;
  animationById: Map<number, TileAnimationFrame[]>;
}

interface LayerBase {
  name: string;
  className: string;
  opacity: number;
  parallaxX: number;
  parallaxY: number;
  offsetX: number;
  offsetY: number;
}

export interface TileLayer extends LayerBase {
  kind: 'tiles';
  /** Tile ids with Tiled's flip flags still in the highest bits; 0 is empty. */
  gids: number[];
}

export interface ImageLayer extends LayerBase {
  kind: 'image';
  imageUrl: string;
  repeatX: boolean;
}

export interface MapObject {
  className: string;
  name: string;
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface ObjectLayer extends LayerBase {
  kind: 'objects';
  objects: MapObject[];
}

export type Layer = TileLayer | ImageLayer | ObjectLayer;

/** Red, green and blue from 0 to 255. */
export type Colour = readonly [red: number, green: number, blue: number];

export interface TiledMap {
  columns: number;
  rows: number;
  tileSize: number;
  tilesets: Tileset[];
  layers: Layer[];
  /** Colour the sky casts on everything outside; white leaves the pictures as they are. */
  daylightColour: Colour;
}

/** Loads a JSON document; injected so that the parser works both in the browser and in tests. */
export type JsonLoader = (url: string) => Promise<unknown>;

export const TILE_SIZE = 16;

const FLIP_HORIZONTAL = 0x80000000;
const FLIP_VERTICAL = 0x40000000;
const FLIP_DIAGONAL = 0x20000000;
const GID_MASK = 0x0fffffff;

export function decodeGid(rawGid: number): { gid: number; flipX: boolean; flipY: boolean } {
  return {
    gid: rawGid & GID_MASK,
    flipX: (rawGid & FLIP_HORIZONTAL) !== 0,
    flipY: (rawGid & FLIP_VERTICAL) !== 0,
  };
}

/** Finds the tileset a tile belongs to and its index inside that tileset. */
export function findTile(tilesets: Tileset[], gid: number): { tileset: Tileset; id: number } {
  const tileset = tilesets.find(
    ({ firstGid, tileCount }) => gid >= firstGid && gid < firstGid + tileCount,
  );
  if (!tileset) {
    throw new Error(`Tile ${gid} does not belong to any tileset`);
  }
  return { tileset, id: gid - tileset.firstGid };
}

function asObject(value: unknown, what: string): Json {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    throw new Error(`${what} must be an object`);
  }
  return value as Json;
}

function asArray(value: unknown, what: string): unknown[] {
  if (!Array.isArray(value)) {
    throw new Error(`${what} must be a list`);
  }
  return value;
}

function asString(value: unknown, what: string): string {
  if (typeof value !== 'string') {
    throw new Error(`${what} must be text`);
  }
  return value;
}

function asNumber(value: unknown, what: string): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    throw new Error(`${what} must be a number`);
  }
  return value;
}

function numberOr(value: unknown, fallback: number, what: string): number {
  return value === undefined ? fallback : asNumber(value, what);
}

/** Resolves a file reference the way Tiled does: relative to the file that contains it. */
function resolveUrl(reference: string, containingUrl: string): string {
  const segments = containingUrl.split('/').slice(0, -1);
  for (const segment of reference.split('/')) {
    if (segment === '..' && segments.length > 0) {
      segments.pop();
    } else if (segment !== '.') {
      segments.push(segment);
    }
  }
  return segments.join('/');
}

/** Reads a custom property of a tile that allows only certain values. */
function readChoice<Choice>(
  tile: Json,
  key: string,
  isChoice: (value: unknown) => value is Choice,
  tilesetName: string,
): Choice | undefined {
  const properties = asArray(tile.properties ?? [], `Tile properties in ${tilesetName}`);
  const property = properties
    .map((entry) => asObject(entry, `Tile property in ${tilesetName}`))
    .find(({ name }) => name === key);
  if (!property) {
    return undefined;
  }
  if (!isChoice(property.value)) {
    throw new Error(`Unknown ${key} "${String(property.value)}" in tileset ${tilesetName}`);
  }
  return property.value;
}

function readAnimation(json: unknown, tilesetName: string): TileAnimationFrame[] {
  const what = `Animation in tileset ${tilesetName}`;
  return asArray(json, what).map((entry) => {
    const frame = asObject(entry, what);
    return {
      id: asNumber(frame.tileid, `${what}: tile`),
      duration: asNumber(frame.duration, `${what}: duration`),
    };
  });
}

const WHITE: Colour = [255, 255, 255];

/** Tiled writes colours as #AARRGGBB, or #RRGGBB when they are opaque. */
function readDaylightColour(source: Json, url: string): Colour {
  const property = asArray(source.properties ?? [], `Properties of ${url}`)
    .map((entry) => asObject(entry, `Property of ${url}`))
    .find(({ name }) => name === 'daylight');
  if (!property) {
    return WHITE;
  }
  const digits = /^#(?:[0-9a-f]{2})?([0-9a-f]{6})$/i.exec(String(property.value))?.[1];
  if (!digits) {
    throw new Error(`The daylight of ${url} must be a colour`);
  }
  const channel = (index: number) => parseInt(digits.slice(index * 2, index * 2 + 2), 16);
  return [channel(0), channel(1), channel(2)];
}

function parseTileset(json: unknown, firstGid: number, url: string): Tileset {
  const source = asObject(json, `Tileset ${url}`);
  const name = asString(source.name, `Name of tileset ${url}`);
  if (source.tilewidth !== TILE_SIZE || source.tileheight !== TILE_SIZE) {
    throw new Error(`Tileset ${name} must use ${TILE_SIZE}x${TILE_SIZE} tiles`);
  }
  if ((source.margin ?? 0) !== 0 || (source.spacing ?? 0) !== 0) {
    throw new Error(`Tileset ${name} must not use margins or spacing`);
  }
  const terrainById = new Map<number, Terrain>();
  const lightById = new Map<number, LightKind>();
  const classById = new Map<number, string>();
  const animationById = new Map<number, TileAnimationFrame[]>();
  for (const entry of asArray(source.tiles ?? [], `Tiles of ${name}`)) {
    const tile = asObject(entry, `Tile of ${name}`);
    const id = asNumber(tile.id, `Tile id in ${name}`);
    const terrain = readChoice(tile, 'terrain', isTerrain, name);
    if (terrain) {
      terrainById.set(id, terrain);
    }
    const light = readChoice(tile, 'light', isLightKind, name);
    if (light) {
      lightById.set(id, light);
    }
    if (typeof tile.type === 'string' && tile.type !== '') {
      classById.set(id, tile.type);
    }
    if (tile.animation !== undefined) {
      animationById.set(id, readAnimation(tile.animation, name));
    }
  }
  return {
    name,
    firstGid,
    tileCount: asNumber(source.tilecount, `Tile count of ${name}`),
    columns: asNumber(source.columns, `Columns of ${name}`),
    imageUrl: resolveUrl(asString(source.image, `Image of ${name}`), url),
    terrainById,
    lightById,
    classById,
    animationById,
  };
}

function parseTileLayer(source: Json, base: LayerBase, cellCount: number): TileLayer {
  if (!Array.isArray(source.data)) {
    throw new Error(`Layer "${base.name}" is compressed: set Tile Layer Format to CSV in Tiled`);
  }
  if (source.data.length !== cellCount) {
    throw new Error(`Layer "${base.name}" does not cover the whole map`);
  }
  const gids = source.data.map((gid) => asNumber(gid, `Tile in layer "${base.name}"`));
  if (gids.some((gid) => (gid & FLIP_DIAGONAL) !== 0)) {
    throw new Error(`Layer "${base.name}" has rotated tiles: only flipping is supported`);
  }
  return { ...base, kind: 'tiles', gids };
}

function parseObject(json: unknown, layerName: string, tilesets: Tileset[]): MapObject {
  const source = asObject(json, `Object in layer "${layerName}"`);
  const where = `object ${String(source.id)} in layer "${layerName}"`;
  const height = numberOr(source.height, 0, `Height of ${where}`);
  let className = typeof source.type === 'string' ? source.type : '';
  let y = asNumber(source.y, `Y of ${where}`);
  if (source.gid !== undefined) {
    const { gid } = decodeGid(asNumber(source.gid, `Tile of ${where}`));
    const { tileset, id } = findTile(tilesets, gid);
    className ||= tileset.classById.get(id) ?? '';
    // Tiled anchors tile objects at their bottom left corner, unlike all other objects.
    y -= height;
  }
  return {
    className,
    name: typeof source.name === 'string' ? source.name : '',
    x: asNumber(source.x, `X of ${where}`),
    y,
    width: numberOr(source.width, 0, `Width of ${where}`),
    height,
  };
}

function parseLayer(
  json: unknown,
  url: string,
  cellCount: number,
  tilesets: Tileset[],
): Layer | undefined {
  const source = asObject(json, `Layer in ${url}`);
  const name = asString(source.name, `Layer name in ${url}`);
  if (source.visible === false) {
    return undefined;
  }
  const base: LayerBase = {
    name,
    className: typeof source.class === 'string' ? source.class : '',
    opacity: numberOr(source.opacity, 1, `Opacity of "${name}"`),
    parallaxX: numberOr(source.parallaxx, 1, `Parallax of "${name}"`),
    parallaxY: numberOr(source.parallaxy, 1, `Parallax of "${name}"`),
    offsetX: numberOr(source.offsetx, 0, `Offset of "${name}"`),
    offsetY: numberOr(source.offsety, 0, `Offset of "${name}"`),
  };
  switch (source.type) {
    case 'tilelayer':
      return parseTileLayer(source, base, cellCount);
    case 'imagelayer':
      return {
        ...base,
        kind: 'image',
        imageUrl: resolveUrl(asString(source.image, `Image of "${name}"`), url),
        repeatX: source.repeatx === true,
      };
    case 'objectgroup':
      return {
        ...base,
        kind: 'objects',
        objects: asArray(source.objects, `Objects of "${name}"`).map((object) =>
          parseObject(object, name, tilesets),
        ),
      };
    default:
      throw new Error(`Layer "${name}" has unsupported type ${String(source.type)}`);
  }
}

export async function loadTiledMap(url: string, loadJson: JsonLoader): Promise<TiledMap> {
  const source = asObject(await loadJson(url), `Map ${url}`);
  if (source.orientation !== 'orthogonal' || source.infinite === true) {
    throw new Error(`Map ${url} must be orthogonal and have a fixed size`);
  }
  if (source.tilewidth !== TILE_SIZE || source.tileheight !== TILE_SIZE) {
    throw new Error(`Map ${url} must use ${TILE_SIZE}x${TILE_SIZE} tiles`);
  }
  const columns = asNumber(source.width, `Width of ${url}`);
  const rows = asNumber(source.height, `Height of ${url}`);
  const tilesets = await Promise.all(
    asArray(source.tilesets, `Tilesets of ${url}`).map(async (entry) => {
      const reference = asObject(entry, `Tileset reference in ${url}`);
      const firstGid = asNumber(reference.firstgid, `First tile id in ${url}`);
      if (typeof reference.source !== 'string') {
        return parseTileset(reference, firstGid, url);
      }
      const tilesetUrl = resolveUrl(reference.source, url);
      return parseTileset(await loadJson(tilesetUrl), firstGid, tilesetUrl);
    }),
  );
  const layers = asArray(source.layers, `Layers of ${url}`)
    .map((layer) => parseLayer(layer, url, columns * rows, tilesets))
    .filter((layer) => layer !== undefined);
  const daylightColour = readDaylightColour(source, url);
  return { columns, rows, tileSize: TILE_SIZE, tilesets, layers, daylightColour };
}
