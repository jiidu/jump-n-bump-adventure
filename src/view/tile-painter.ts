import { TICKS_PER_SECOND } from '../game/physics';
import type { Point } from '../level/level';
import {
  TILE_SIZE,
  decodeGid,
  findTile,
  type TileLayer,
  type TiledMap,
  type Tileset,
} from '../level/tiled';
import { VIEW_HEIGHT, VIEW_WIDTH } from './camera';

/** Large enough that a few chunks fill the screen, small enough to skip empty parts of a layer. */
const CHUNK_TILES = 16;
const CHUNK_SIZE = CHUNK_TILES * TILE_SIZE;

export type TileImages = Map<string, CanvasImageSource & { width: number; height: number }>;

interface PlacedTile extends Point {
  tileset: Tileset;
  id: number;
  flipX: boolean;
  flipY: boolean;
}

interface Chunk {
  /** Tiles that never change, drawn once in advance; missing if there are none. */
  still: HTMLCanvasElement | undefined;
  animated: PlacedTile[];
}

export function drawTile(
  context: CanvasRenderingContext2D,
  image: CanvasImageSource,
  columns: number,
  id: number,
  x: number,
  y: number,
): void {
  const sourceX = (id % columns) * TILE_SIZE;
  const sourceY = Math.floor(id / columns) * TILE_SIZE;
  context.drawImage(image, sourceX, sourceY, TILE_SIZE, TILE_SIZE, x, y, TILE_SIZE, TILE_SIZE);
}

/** Follows the animations made in Tiled, whose durations are in milliseconds. */
function animatedTileId({ tileset, id }: PlacedTile, ticks: number): number {
  const frames = tileset.animationById.get(id) ?? [];
  const total = frames.reduce((sum, { duration }) => sum + duration, 0);
  let remaining = ((ticks * 1000) / TICKS_PER_SECOND) % total;
  for (const frame of frames) {
    if (remaining < frame.duration) {
      return frame.id;
    }
    remaining -= frame.duration;
  }
  return id;
}

/** Draws one tile layer quickly: hundreds of separate tiles per frame are too slow in Firefox. */
export class TilePainter {
  private readonly chunks = new Map<string, Chunk>();

  constructor(
    private readonly map: TiledMap,
    private readonly layer: TileLayer,
    private readonly images: TileImages,
  ) {}

  /** Draws the visible part; `origin` is the screen position of the layer's corner. */
  draw(context: CanvasRenderingContext2D, origin: Point, ticks: number): void {
    const lastColumn = Math.floor((VIEW_WIDTH - 1 - origin.x) / CHUNK_SIZE);
    const lastRow = Math.floor((VIEW_HEIGHT - 1 - origin.y) / CHUNK_SIZE);
    for (let row = Math.floor(-origin.y / CHUNK_SIZE); row <= lastRow; row++) {
      for (let column = Math.floor(-origin.x / CHUNK_SIZE); column <= lastColumn; column++) {
        const { still, animated } = this.getChunk(column, row);
        if (still) {
          context.drawImage(still, column * CHUNK_SIZE, row * CHUNK_SIZE);
        }
        for (const tile of animated) {
          if (isOnScreen(tile, origin)) {
            this.drawPlacedTile(context, tile, animatedTileId(tile, ticks), tile.x, tile.y);
          }
        }
      }
    }
  }

  private getChunk(column: number, row: number): Chunk {
    const key = `${column},${row}`;
    let chunk = this.chunks.get(key);
    if (!chunk) {
      chunk = this.createChunk(column, row);
      this.chunks.set(key, chunk);
    }
    return chunk;
  }

  private createChunk(chunkColumn: number, chunkRow: number): Chunk {
    const tiles = this.findTiles(chunkColumn, chunkRow);
    const isAnimated = ({ tileset, id }: PlacedTile) => tileset.animationById.has(id);
    const stillTiles = tiles.filter((tile) => !isAnimated(tile));
    const animated = tiles.filter(isAnimated);
    if (stillTiles.length === 0) {
      return { still: undefined, animated };
    }
    const still = document.createElement('canvas');
    still.width = CHUNK_SIZE;
    still.height = CHUNK_SIZE;
    const context = still.getContext('2d')!;
    for (const tile of stillTiles) {
      const x = tile.x - chunkColumn * CHUNK_SIZE;
      const y = tile.y - chunkRow * CHUNK_SIZE;
      this.drawPlacedTile(context, tile, tile.id, x, y);
    }
    return { still, animated };
  }

  private findTiles(chunkColumn: number, chunkRow: number): PlacedTile[] {
    const { columns, rows, tilesets } = this.map;
    const tiles: PlacedTile[] = [];
    const firstColumn = Math.max(0, chunkColumn * CHUNK_TILES);
    const firstRow = Math.max(0, chunkRow * CHUNK_TILES);
    const endColumn = Math.min(columns, (chunkColumn + 1) * CHUNK_TILES);
    const endRow = Math.min(rows, (chunkRow + 1) * CHUNK_TILES);
    for (let row = firstRow; row < endRow; row++) {
      for (let column = firstColumn; column < endColumn; column++) {
        const rawGid = this.layer.gids[row * columns + column]!;
        if (rawGid !== 0) {
          const { gid, flipX, flipY } = decodeGid(rawGid);
          const position = { x: column * TILE_SIZE, y: row * TILE_SIZE };
          tiles.push({ ...findTile(tilesets, gid), ...position, flipX, flipY });
        }
      }
    }
    return tiles;
  }

  private drawPlacedTile(
    context: CanvasRenderingContext2D,
    { tileset, flipX, flipY }: PlacedTile,
    id: number,
    x: number,
    y: number,
  ): void {
    const image = this.images.get(tileset.imageUrl)!;
    if (!flipX && !flipY) {
      drawTile(context, image, tileset.columns, id, x, y);
      return;
    }
    context.save();
    context.translate(flipX ? x + TILE_SIZE : x, flipY ? y + TILE_SIZE : y);
    context.scale(flipX ? -1 : 1, flipY ? -1 : 1);
    drawTile(context, image, tileset.columns, id, 0, 0);
    context.restore();
  }
}

function isOnScreen({ x, y }: Point, origin: Point): boolean {
  const screenX = x + origin.x;
  const screenY = y + origin.y;
  return (
    screenX > -TILE_SIZE && screenX < VIEW_WIDTH && screenY > -TILE_SIZE && screenY < VIEW_HEIGHT
  );
}
