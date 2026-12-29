import {
  BUNNY_ANIMATIONS,
  BUNNY_INDEX,
  FRAMES_PER_BUNNY,
  FRAMES_PER_DIRECTION,
  imageAt,
} from '../data/animations';
import type { Enemy } from '../game/enemy';
import { BODY_SIZE } from '../game/physics';
import type { Player } from '../game/player';
import type { World } from '../game/world';
import type { Point } from '../level/level';
import {
  TILE_SIZE,
  decodeGid,
  findTile,
  type ImageLayer,
  type Layer,
  type TileLayer,
  type TiledMap,
} from '../level/tiled';
import { VIEW_HEIGHT, VIEW_WIDTH, type Camera } from './camera';
import type { Effects } from './effects';
import type { SpriteSheet } from './sprites';

/** Layers with this class hide secrets and turn see-through while a player is behind them. */
const COVER_LAYER_CLASS = 'cover';
const COVER_FADED_ALPHA = 0.25;
const COVER_FADE_PER_FRAME = 0.06;

const HIDDEN_FRAMES_WHEN_BLINKING = 4;

export interface LevelImages {
  /** Tileset and background images by URL. */
  byUrl: Map<string, CanvasImageSource & { width: number; height: number }>;
  rabbits: SpriteSheet;
  objects: SpriteSheet;
}

export class Renderer {
  private readonly coverAlpha = new Map<Layer, number>();
  private readonly objectTiles: { classes: Map<string, number>; url: string; columns: number };

  constructor(
    private readonly context: CanvasRenderingContext2D,
    private readonly map: TiledMap,
    private readonly images: LevelImages,
  ) {
    const tileset = map.tilesets.find(({ classById }) => classById.size > 0);
    if (!tileset) {
      throw new Error('The map needs a tileset whose tiles have object classes');
    }
    const classes = new Map([...tileset.classById].map(([id, className]) => [className, id]));
    this.objectTiles = { classes, url: tileset.imageUrl, columns: tileset.columns };
  }

  draw(world: World, effects: Effects, camera: Camera): void {
    let hasDrawnWorld = false;
    for (const layer of this.map.layers) {
      this.context.save();
      this.context.globalAlpha = layer.opacity * this.updateCoverAlpha(layer, world);
      const origin = this.layerOrigin(layer, camera);
      this.context.translate(origin.x, origin.y);
      if (layer.kind === 'tiles') {
        this.drawTiles(layer, origin);
      } else if (layer.kind === 'image') {
        this.drawImage(layer, origin);
      } else if (!hasDrawnWorld) {
        // Bunnies and effects appear at the first object layer, so its place sets their depth.
        this.drawWorld(world, effects);
        hasDrawnWorld = true;
      }
      this.context.restore();
    }
  }

  /** Screen position of the layer's corner. Uses Tiled's parallax formula, so editor and game match. */
  private layerOrigin(layer: Layer, camera: Camera): Point {
    const cameraX = Math.round(camera.x);
    const cameraY = Math.round(camera.y);
    const parallaxShiftX = (cameraX + VIEW_WIDTH / 2) * (1 - layer.parallaxX);
    const parallaxShiftY = (cameraY + VIEW_HEIGHT / 2) * (1 - layer.parallaxY);
    return {
      x: Math.round(layer.offsetX + parallaxShiftX - cameraX),
      y: Math.round(layer.offsetY + parallaxShiftY - cameraY),
    };
  }

  private updateCoverAlpha(layer: Layer, world: World): number {
    if (layer.kind !== 'tiles' || layer.className !== COVER_LAYER_CLASS) {
      return 1;
    }
    const isAnyoneBehind = world.players.some((player) => {
      const column = Math.floor((player.x + BODY_SIZE / 2) / TILE_SIZE);
      const row = Math.floor((player.y + BODY_SIZE / 2) / TILE_SIZE);
      const isInside = column >= 0 && column < this.map.columns && row >= 0;
      return isInside && Boolean(layer.gids[row * this.map.columns + column]);
    });
    const alpha = this.coverAlpha.get(layer) ?? 1;
    const next = isAnyoneBehind
      ? Math.max(COVER_FADED_ALPHA, alpha - COVER_FADE_PER_FRAME)
      : Math.min(1, alpha + COVER_FADE_PER_FRAME);
    this.coverAlpha.set(layer, next);
    return next;
  }

  private drawTiles(layer: TileLayer, origin: Point): void {
    const { columns, rows, tilesets } = this.map;
    const firstColumn = Math.max(0, Math.floor(-origin.x / TILE_SIZE));
    const firstRow = Math.max(0, Math.floor(-origin.y / TILE_SIZE));
    const lastColumn = Math.min(columns - 1, Math.floor((VIEW_WIDTH - origin.x) / TILE_SIZE));
    const lastRow = Math.min(rows - 1, Math.floor((VIEW_HEIGHT - origin.y) / TILE_SIZE));
    for (let row = firstRow; row <= lastRow; row++) {
      for (let column = firstColumn; column <= lastColumn; column++) {
        const rawGid = layer.gids[row * columns + column]!;
        if (rawGid === 0) {
          continue;
        }
        const { gid, flipX, flipY } = decodeGid(rawGid);
        const { tileset, id } = findTile(tilesets, gid);
        this.context.save();
        this.context.translate(
          (column + (flipX ? 1 : 0)) * TILE_SIZE,
          (row + (flipY ? 1 : 0)) * TILE_SIZE,
        );
        this.context.scale(flipX ? -1 : 1, flipY ? -1 : 1);
        this.drawTile(tileset.imageUrl, tileset.columns, id, 0, 0);
        this.context.restore();
      }
    }
  }

  private drawTile(url: string, columns: number, id: number, x: number, y: number): void {
    const sourceX = (id % columns) * TILE_SIZE;
    const sourceY = Math.floor(id / columns) * TILE_SIZE;
    this.context.drawImage(
      this.images.byUrl.get(url)!,
      sourceX,
      sourceY,
      TILE_SIZE,
      TILE_SIZE,
      x,
      y,
      TILE_SIZE,
      TILE_SIZE,
    );
  }

  private drawImage(layer: ImageLayer, origin: Point): void {
    const image = this.images.byUrl.get(layer.imageUrl)!;
    if (!layer.repeatX) {
      this.context.drawImage(image, 0, 0);
      return;
    }
    const firstCopy = Math.floor(-origin.x / image.width);
    const lastCopy = Math.floor((VIEW_WIDTH - origin.x) / image.width);
    for (let copy = firstCopy; copy <= lastCopy; copy++) {
      this.context.drawImage(image, copy * image.width, 0);
    }
  }

  private drawWorld(world: World, effects: Effects): void {
    const { level } = world;
    this.drawObject('goal', level.goal);
    for (const checkpoint of level.checkpoints) {
      const isActive = checkpoint === world.activeCheckpoint;
      this.drawObject(isActive ? 'checkpoint-active' : 'checkpoint', checkpoint);
    }
    for (const carrot of world.remainingCarrots) {
      this.drawObject('carrot', { x: carrot.x, y: carrot.y + carrotBob(world.ticks, carrot.x) });
    }
    world.enemies.forEach((enemy) => this.drawEnemy(enemy));
    world.players.forEach((player) => this.drawPlayer(player));
    effects.draw(this.context, this.images.objects);
  }

  private drawObject(className: string, { x, y }: Point): void {
    const { classes, url, columns } = this.objectTiles;
    const id = classes.get(className);
    if (id === undefined) {
      throw new Error(`No tile has the class "${className}"`);
    }
    this.drawTile(url, columns, id, Math.round(x), Math.round(y));
  }

  private drawEnemy(enemy: Enemy): void {
    const bunny = enemy.kind === 'walker' ? BUNNY_INDEX.mijji : BUNNY_INDEX.fizz;
    let pose: keyof typeof BUNNY_ANIMATIONS = 'jump';
    if (enemy.isOnGround) {
      pose = enemy.velocityX === 0 ? 'stand' : 'walk';
    } else if (enemy.velocityY > 0) {
      pose = 'fall';
    }
    const image = imageAt(BUNNY_ANIMATIONS[pose], enemy.ticks);
    this.drawBunny(bunny, image, enemy.facingLeft, enemy);
  }

  private drawPlayer(player: Player): void {
    const isBlinking = player.invulnerableTicks > 0 && player.pose !== 'dead';
    const blinkPhase = Math.floor(player.invulnerableTicks / HIDDEN_FRAMES_WHEN_BLINKING) % 2;
    if (isBlinking && blinkPhase === 1) {
      return;
    }
    const image = imageAt(BUNNY_ANIMATIONS[player.pose], player.poseTicks);
    this.drawBunny(BUNNY_INDEX.dott, image, player.facingLeft, player);
  }

  private drawBunny(bunny: number, image: number, facingLeft: boolean, { x, y }: Point): void {
    const direction = facingLeft ? FRAMES_PER_DIRECTION : 0;
    this.images.rabbits.draw(this.context, bunny * FRAMES_PER_BUNNY + direction + image, x, y);
  }
}

/** Neighbouring carrots bob in a wave, because their phase depends on their position. */
function carrotBob(ticks: number, x: number): number {
  const TICKS_PER_RADIAN = 14;
  const PIXELS_PER_RADIAN = 30;
  return Math.sin(ticks / TICKS_PER_RADIAN + x / PIXELS_PER_RADIAN) * 1.5;
}
