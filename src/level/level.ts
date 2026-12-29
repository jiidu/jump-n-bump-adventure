import type { Terrain } from './terrain';
import { TILE_SIZE, decodeGid, findTile, type MapObject, type TiledMap } from './tiled';

/** Layers with this class form the collision map; every other tile layer is only scenery. */
const COLLISION_LAYER_CLASS = 'collision';

/** Layers with this class hide secrets and turn see-through while a player is behind them. */
export const COVER_LAYER_CLASS = 'cover';

const ENEMY_CLASSES = ['walker', 'hopper'] as const;
export type EnemyKind = (typeof ENEMY_CLASSES)[number];

const BUTTERFLY_CLASSES = ['yellow-butterfly', 'pink-butterfly'] as const;
export type ButterflyKind = (typeof BUTTERFLY_CLASSES)[number];

export interface Point {
  x: number;
  y: number;
}

export interface Rect extends Point {
  width: number;
  height: number;
}

/** What drifts down in an area; only for atmosphere. */
const FALLING_CLASSES = ['leaves', 'autumn-leaves', 'petals', 'snow'] as const;
export type FallingKind = (typeof FALLING_CLASSES)[number];

export interface FallingArea extends Rect {
  kind: FallingKind;
}

export interface EnemySpawn extends Point {
  kind: EnemyKind;
}

export interface ButterflySpawn extends Point {
  kind: ButterflyKind;
}

/** The part of a map that affects the game rules, independent of how it is drawn. */
export class Level {
  readonly widthPx: number;
  readonly heightPx: number;
  readonly springs: Point[] = [];

  constructor(
    readonly columns: number,
    readonly rows: number,
    private readonly terrain: Terrain[],
    readonly spawn: Point,
    readonly goal: Point,
    readonly enemies: EnemySpawn[] = [],
    readonly carrots: Point[] = [],
    readonly checkpoints: Point[] = [],
    readonly secrets: Rect[] = [],
    readonly butterflies: ButterflySpawn[] = [],
    readonly fallingAreas: FallingArea[] = [],
  ) {
    this.widthPx = columns * TILE_SIZE;
    this.heightPx = rows * TILE_SIZE;
    terrain.forEach((kind, index) => {
      if (kind === 'spring') {
        this.springs.push({
          x: (index % columns) * TILE_SIZE,
          y: Math.floor(index / columns) * TILE_SIZE,
        });
      }
    });
  }

  /** Terrain at a pixel. The top row continues upwards, so nobody can walk over a wall unseen. */
  terrainAt(x: number, y: number): Terrain {
    const column = Math.floor(x / TILE_SIZE);
    const row = Math.max(0, Math.floor(y / TILE_SIZE));
    if (column < 0 || column >= this.columns) {
      return 'solid';
    }
    return this.terrain[row * this.columns + column] ?? 'void';
  }
}

function buildTerrain(map: TiledMap): Terrain[] {
  const terrain = new Array<Terrain>(map.columns * map.rows).fill('void');
  let hasCollisionLayer = false;
  for (const layer of map.layers) {
    if (layer.kind !== 'tiles' || layer.className !== COLLISION_LAYER_CLASS) {
      continue;
    }
    hasCollisionLayer = true;
    layer.gids.forEach((rawGid, index) => {
      if (rawGid !== 0) {
        const { tileset, id } = findTile(map.tilesets, decodeGid(rawGid).gid);
        terrain[index] = tileset.terrainById.get(id) ?? terrain[index]!;
      }
    });
  }
  if (!hasCollisionLayer) {
    throw new Error(`The map needs a tile layer with the class "${COLLISION_LAYER_CLASS}"`);
  }
  return terrain;
}

function findOnly(objects: MapObject[], className: string): MapObject {
  const matches = objects.filter((object) => object.className === className);
  if (matches.length !== 1) {
    throw new Error(`The map needs exactly one "${className}" but has ${matches.length}`);
  }
  return matches[0]!;
}

export function createLevel(map: TiledMap): Level {
  const objects = map.layers.flatMap((layer) => (layer.kind === 'objects' ? layer.objects : []));
  const ofClass = (className: string) => objects.filter((object) => object.className === className);
  const known = new Set<string>([
    'player-spawn',
    'goal',
    'carrot',
    'checkpoint',
    'secret',
    ...FALLING_CLASSES,
    ...ENEMY_CLASSES,
    ...BUTTERFLY_CLASSES,
  ]);
  const unknown = objects.find((object) => !known.has(object.className));
  if (unknown) {
    throw new Error(`Unknown object class "${unknown.className}" at ${unknown.x}, ${unknown.y}`);
  }
  return new Level(
    map.columns,
    map.rows,
    buildTerrain(map),
    findOnly(objects, 'player-spawn'),
    findOnly(objects, 'goal'),
    ENEMY_CLASSES.flatMap((kind) => ofClass(kind).map(({ x, y }) => ({ kind, x, y }))),
    ofClass('carrot'),
    ofClass('checkpoint'),
    ofClass('secret'),
    BUTTERFLY_CLASSES.flatMap((kind) => ofClass(kind).map(({ x, y }) => ({ kind, x, y }))),
    FALLING_CLASSES.flatMap((kind) =>
      ofClass(kind).map(({ x, y, width, height }) => ({ kind, x, y, width, height })),
    ),
  );
}
