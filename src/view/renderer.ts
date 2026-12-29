import { BUNNY_ANIMATIONS, imageAt } from '../data/animations';
import { bunnySprite, type Bunny, type Cast } from '../data/bunnies';
import type { Enemy } from '../game/enemy';
import { BODY_SIZE } from '../game/physics';
import type { Player } from '../game/player';
import type { World } from '../game/world';
import { COVER_LAYER_CLASS, type Level, type Point } from '../level/level';
import { isBlocking } from '../level/terrain';
import { TILE_SIZE, type ImageLayer, type Layer, type TiledMap } from '../level/tiled';
import { VIEW_HEIGHT, VIEW_WIDTH, type Camera } from './camera';
import type { Effects } from './effects';
import type { SpriteSheet } from './sprites';
import { TilePainter, drawTile, type TileImages } from './tile-painter';

const COVER_FADED_ALPHA = 0.25;
const COVER_FADE_PER_FRAME = 0.06;

/**
 * Plants with this class grow from the lower edge of the screen. They sink out of sight when there
 * is no ground there, because otherwise they would float in the air.
 */
const FOREGROUND_LAYER_CLASS = 'foreground';
/** Depth of the ground that carries the plants, measured from the lower edge of the screen. */
const FOREGROUND_GROUND_PX = 48;
const FOREGROUND_SINK_PER_FRAME = 1.5;

const HIDDEN_FRAMES_WHEN_BLINKING = 4;

export interface LevelImages {
  /** Tileset and background images by URL. */
  byUrl: TileImages;
  rabbits: SpriteSheet;
  objects: SpriteSheet;
}

export class Renderer {
  private readonly painters = new Map<Layer, TilePainter>();
  private readonly coverAlpha = new Map<Layer, number>();
  /** How far each foreground layer has sunk; missing until it is first drawn. */
  private readonly sunkPx = new Map<Layer, number>();
  private readonly objectTiles: { classes: Map<string, number>; url: string; columns: number };

  constructor(
    private readonly context: CanvasRenderingContext2D,
    private readonly map: TiledMap,
    private readonly images: LevelImages,
    private readonly cast: Cast,
  ) {
    for (const layer of map.layers) {
      if (layer.kind === 'tiles') {
        this.painters.set(layer, new TilePainter(map, layer, images.byUrl));
      }
    }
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
      if (layer.kind === 'image' && layer.className === FOREGROUND_LAYER_CLASS) {
        origin.y += this.updateSunkPx(layer, world.level, camera);
      }
      this.context.translate(origin.x, origin.y);
      if (layer.kind === 'tiles') {
        this.painters.get(layer)!.draw(this.context, origin, world.ticks);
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
    const cameraX = camera.pixelX;
    const cameraY = camera.pixelY;
    const parallaxShiftX = (cameraX + VIEW_WIDTH / 2) * (1 - layer.parallaxX);
    const parallaxShiftY = (cameraY + VIEW_HEIGHT / 2) * (1 - layer.parallaxY);
    return {
      x: Math.round(layer.offsetX + parallaxShiftX - cameraX),
      y: Math.round(layer.offsetY + parallaxShiftY - cameraY),
    };
  }

  private updateSunkPx(layer: ImageLayer, level: Level, camera: Camera): number {
    const hiddenPx = this.images.byUrl.get(layer.imageUrl)!.height;
    const target = hasDeepGround(level, camera) ? 0 : hiddenPx;
    const sunkPx = this.sunkPx.get(layer) ?? target;
    const step = Math.sign(target - sunkPx) * FOREGROUND_SINK_PER_FRAME;
    const next = Math.max(0, Math.min(hiddenPx, sunkPx + step));
    this.sunkPx.set(layer, next);
    return Math.round(next);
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
    const image = this.images.byUrl.get(url)!;
    drawTile(this.context, image, columns, id, Math.round(x), Math.round(y));
  }

  private drawEnemy(enemy: Enemy): void {
    let pose: keyof typeof BUNNY_ANIMATIONS = 'jump';
    if (enemy.isOnGround) {
      pose = enemy.velocityX === 0 ? 'stand' : 'walk';
    } else if (enemy.velocityY > 0) {
      pose = 'fall';
    }
    const image = imageAt(BUNNY_ANIMATIONS[pose], enemy.ticks);
    this.drawBunny(this.cast[enemy.kind], image, enemy.facingLeft, enemy);
  }

  private drawPlayer(player: Player): void {
    const blinkPhase = Math.floor(player.invulnerableTicks / HIDDEN_FRAMES_WHEN_BLINKING) % 2;
    // A bumped bunny bursts into pieces, so nothing else of it is left to draw.
    if (player.pose === 'dead' || blinkPhase === 1) {
      return;
    }
    const image = imageAt(BUNNY_ANIMATIONS[player.pose], player.poseTicks);
    this.drawBunny(this.cast.player, image, player.facingLeft, player);
  }

  private drawBunny(bunny: Bunny, image: number, facingLeft: boolean, { x, y }: Point): void {
    this.images.rabbits.draw(this.context, bunnySprite(bunny, image, facingLeft), x, y);
  }
}

/** Whether solid ground fills the whole lower edge of the screen, without gaps or water. */
export function hasDeepGround(level: Level, camera: Pick<Camera, 'pixelX' | 'pixelY'>): boolean {
  const bottom = camera.pixelY + VIEW_HEIGHT - 1;
  const top = bottom - FOREGROUND_GROUND_PX;
  for (let x = TILE_SIZE / 2; x < VIEW_WIDTH; x += TILE_SIZE) {
    const levelX = camera.pixelX + x;
    if (![top, bottom].every((y) => isBlocking(level.terrainAt(levelX, y)))) {
      return false;
    }
  }
  return true;
}

/** Neighbouring carrots bob in a wave, because their phase depends on their position. */
function carrotBob(ticks: number, x: number): number {
  const TICKS_PER_RADIAN = 14;
  const PIXELS_PER_RADIAN = 30;
  return Math.sin(ticks / TICKS_PER_RADIAN + x / PIXELS_PER_RADIAN) * 1.5;
}
