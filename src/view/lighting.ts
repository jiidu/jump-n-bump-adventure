// Darkness and light in caves. The light is painted on a canvas of its own, which then darkens the
// finished picture, so nothing else needs to know about it.
import { BODY_SIZE, TICKS_PER_SECOND } from '../game/physics';
import type { World } from '../game/world';
import { computeDaylight } from '../level/daylight';
import type { Level, Point } from '../level/level';
import type { LightKind } from '../level/light-kinds';
import { TILE_SIZE, decodeGid, findTile, type Colour, type TiledMap } from '../level/tiled';
import { VIEW_HEIGHT, VIEW_WIDTH, type Camera } from './camera';

interface LightStyle {
  colour: Colour;
  radius: number;
}

const DARKNESS: Colour = [64, 74, 112];
const TILE_LIGHTS: Record<LightKind, LightStyle> = {
  mushroom: { colour: [96, 210, 255], radius: 62 },
  crystal: { colour: [150, 165, 255], radius: 58 },
  waterfall: { colour: [100, 170, 240], radius: 34 },
  ice: { colour: [90, 125, 200], radius: 26 },
};
const PLAYER_LIGHT: LightStyle = { colour: [235, 205, 160], radius: 82 };
/** Faint lights that keep what the player must notice visible in the darkest corners. */
const CARROT_LIGHT: LightStyle = { colour: [170, 135, 80], radius: 18 };
const ENEMY_LIGHT: LightStyle = { colour: [130, 120, 110], radius: 24 };

/** Share of the light that also shows as haze, because dark walls hardly reflect any. */
const HAZE_ALPHA = 0.13;

/** Tile lights breathe slowly, each at its own time. */
const PULSE_DEPTH = 0.18;
const PULSE_TICKS_PER_RADIAN = 0.6 * TICKS_PER_SECOND;
const PULSE_PIXELS_PER_RADIAN = 23;

/** Rings with a dithered edge suit the pixel art better than a smooth gradient. */
const RINGS = 7;
const DITHER = [
  [0, 8, 2, 10],
  [12, 4, 14, 6],
  [3, 11, 1, 9],
  [15, 7, 13, 5],
];
const DITHER_LEVELS = 16;

interface TileLight extends Point {
  kind: LightKind;
}

function createCanvas(width: number, height: number): CanvasRenderingContext2D {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  return canvas.getContext('2d')!;
}

/** Brightness of a round light at a distance, from 1 in the middle to 0 at the radius. */
function ringBrightness(distance: number, radius: number, x: number, y: number): number {
  const linear = Math.max(0, 1 - distance / radius);
  const smooth = linear * linear * (3 - 2 * linear);
  const threshold = (DITHER[y % DITHER.length]![x % DITHER.length]! + 0.5) / DITHER_LEVELS;
  return Math.min(1, Math.floor(smooth * RINGS + threshold) / RINGS);
}

function paintLight({ colour, radius }: LightStyle): HTMLCanvasElement {
  const size = radius * 2;
  const context = createCanvas(size, size);
  const image = context.createImageData(size, size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const distance = Math.hypot(x + 0.5 - radius, y + 0.5 - radius);
      const brightness = ringBrightness(distance, radius, x, y);
      const shaded = colour.map((channel) => channel * brightness);
      image.data.set([...shaded, 255], (y * size + x) * 4);
    }
  }
  context.putImageData(image, 0, 0);
  return context.canvas;
}

/** One pixel per tile: enlarging it smoothly makes the daylight fade softly. */
function paintDaylight(daylight: number[], map: TiledMap): HTMLCanvasElement {
  const { columns, rows, daylightColour } = map;
  const context = createCanvas(columns, rows);
  const image = context.createImageData(columns, rows);
  daylight.forEach((light, index) => {
    const colour = DARKNESS.map(
      (dark, channel) => dark + (daylightColour[channel]! - dark) * light,
    );
    image.data.set([...colour, 255], index * 4);
  });
  context.putImageData(image, 0, 0);
  return context.canvas;
}

function findTileLights(map: TiledMap): TileLight[] {
  const lights: TileLight[] = [];
  for (const layer of map.layers) {
    if (layer.kind !== 'tiles') {
      continue;
    }
    layer.gids.forEach((rawGid, index) => {
      if (rawGid === 0) {
        return;
      }
      const { tileset, id } = findTile(map.tilesets, decodeGid(rawGid).gid);
      const kind = tileset.lightById.get(id);
      if (kind) {
        const x = (index % map.columns) * TILE_SIZE + TILE_SIZE / 2;
        const y = Math.floor(index / map.columns) * TILE_SIZE + TILE_SIZE / 2;
        lights.push({ kind, x, y });
      }
    });
  }
  return lights;
}

export class Lighting {
  private readonly light = createCanvas(VIEW_WIDTH, VIEW_HEIGHT);
  private readonly haze = createCanvas(VIEW_WIDTH, VIEW_HEIGHT);
  private readonly daylight: HTMLCanvasElement;
  private readonly tileLights: TileLight[];
  private readonly images = new Map<LightStyle, HTMLCanvasElement>();

  private constructor(map: TiledMap, daylight: number[]) {
    this.daylight = paintDaylight(daylight, map);
    const isDaylightWhite = map.daylightColour.every((channel) => channel === 255);
    // Lights in full daylight would not show, but at night they do.
    this.tileLights = findTileLights(map).filter(({ x, y }) => {
      const cell = Math.floor(y / TILE_SIZE) * map.columns + Math.floor(x / TILE_SIZE);
      return !isDaylightWhite || daylight[cell]! < 1;
    });
  }

  /** Returns undefined for a level that is bright everywhere. */
  static create(map: TiledMap, level: Level): Lighting | undefined {
    const daylight = computeDaylight(map, level);
    const isBright = [...map.daylightColour, ...daylight.map((light) => light * 255)].every(
      (value) => value === 255,
    );
    return isBright ? undefined : new Lighting(map, daylight);
  }

  draw(context: CanvasRenderingContext2D, world: World, camera: Camera): void {
    const { light, haze } = this;
    haze.globalCompositeOperation = 'source-over';
    haze.fillRect(0, 0, VIEW_WIDTH, VIEW_HEIGHT);
    haze.save();
    haze.translate(-camera.pixelX, -camera.pixelY);
    this.drawTileLights(world.ticks, camera);
    haze.restore();

    light.save();
    light.translate(-camera.pixelX, -camera.pixelY);
    light.globalCompositeOperation = 'copy';
    const { width, height } = this.daylight;
    light.drawImage(this.daylight, 0, 0, width * TILE_SIZE, height * TILE_SIZE);
    light.globalCompositeOperation = 'lighter';
    light.drawImage(haze.canvas, camera.pixelX, camera.pixelY);
    this.drawMovingLights(world, camera);
    light.restore();

    context.save();
    context.globalCompositeOperation = 'multiply';
    context.drawImage(light.canvas, 0, 0);
    context.globalCompositeOperation = 'lighter';
    context.globalAlpha = HAZE_ALPHA;
    context.drawImage(haze.canvas, 0, 0);
    context.restore();
  }

  private drawTileLights(ticks: number, camera: Camera): void {
    // Lighten keeps the brighter of two lights, so a cluster of mushrooms does not burn out.
    this.haze.globalCompositeOperation = 'lighten';
    for (const { kind, x, y } of this.tileLights) {
      const phase = ticks / PULSE_TICKS_PER_RADIAN + x / PULSE_PIXELS_PER_RADIAN;
      this.haze.globalAlpha = 1 - (PULSE_DEPTH * (1 + Math.sin(phase))) / 2;
      this.drawLight(this.haze, TILE_LIGHTS[kind], { x, y }, camera);
    }
    this.haze.globalAlpha = 1;
  }

  private drawMovingLights(world: World, camera: Camera): void {
    const drawAround = (style: LightStyle, { x, y }: Point) => {
      const centre = { x: x + BODY_SIZE / 2, y: y + BODY_SIZE / 2 };
      this.drawLight(this.light, style, centre, camera);
    };
    world.remainingCarrots.forEach((carrot) => drawAround(CARROT_LIGHT, carrot));
    world.enemies.forEach((enemy) => drawAround(ENEMY_LIGHT, enemy));
    for (const player of world.players) {
      if (player.pose !== 'dead') {
        drawAround(PLAYER_LIGHT, player);
      }
    }
  }

  private drawLight(
    target: CanvasRenderingContext2D,
    style: LightStyle,
    centre: Point,
    camera: Camera,
  ): void {
    const left = Math.floor(centre.x) - style.radius;
    const top = Math.floor(centre.y) - style.radius;
    const size = style.radius * 2;
    const isVisible =
      left < camera.pixelX + VIEW_WIDTH &&
      left + size > camera.pixelX &&
      top < camera.pixelY + VIEW_HEIGHT &&
      top + size > camera.pixelY;
    if (!isVisible) {
      return;
    }
    let image = this.images.get(style);
    if (!image) {
      image = paintLight(style);
      this.images.set(style, image);
    }
    target.drawImage(image, left, top);
  }
}
