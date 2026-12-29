// Turns the original single-screen art into layers and Tiled tilesets for large scrolling levels.
// Run with `npm run tilesets`; the results are committed, so players and level authors do not need it.
import { readFileSync, writeFileSync } from 'node:fs';
import { decodeGob, decodePcx, readDatArchive } from './lib/dat-archive.mjs';
import {
  TRANSPARENT,
  copyRect,
  createImage,
  getPixel,
  loadImage,
  paintImage,
  saveImage,
  setPixel,
} from './lib/image.mjs';
import { NEW_SPRITES, spriteColour } from './lib/new-sprites.mjs';

const TILE_SIZE = 16;
const LEVEL_COLUMNS = 22;
const LEVEL_ROWS = 16;
const TERRAIN_BY_CODE = ['void', 'solid', 'water', 'ice', 'spring'];
const ICE_ALPHA = 150;
const WATER_ALPHA = 170;
const SILHOUETTE_COLOUR = [0, 14, 30, 255];
// Any archive with the unmodified original menu and font works; the fan levels bundle both.
const ORIGINAL_MENU_ARCHIVE = 'original/levels/kingofthehill/kingofthehill.dat';

const TILESET_DIRECTORY = 'public/maps/tilesets';
const levelArt = loadImage('original/levels/default/level.png');
const levelRows = readFileSync('original/levels/default/levelmap.txt', 'utf8').trim().split('\n');

function terrainAt(column, row) {
  return TERRAIN_BY_CODE[Number(levelRows[row][column])];
}

// Everything behind the playfield in the original art is a shade of blue, while terrain never is.
function isBlue([red, green, blue]) {
  return blue > red && blue >= green;
}

// The roots that hold up the floating islands use only the dark blues without any red.
function isRoot([red, green, blue]) {
  return red === 0 && blue > green && blue <= 187;
}

// White also occurs in flowers, so only white touching blue counts as a glint on water.
function isWaterGlint(x, y) {
  const isWhite = getPixel(levelArt, x, y)
    .slice(0, 3)
    .every((channel) => channel === 255);
  const neighbours = [
    [x - 1, y],
    [x + 1, y],
    [x, y - 1],
    [x, y + 1],
  ];
  return isWhite && neighbours.some(([nx, ny]) => isBlue(getPixel(levelArt, nx, ny)));
}

function paintLevelLayer(pickColour) {
  return paintImage(LEVEL_COLUMNS * TILE_SIZE, LEVEL_ROWS * TILE_SIZE, (x, y) =>
    pickColour(getPixel(levelArt, x, y), x, y),
  );
}

function saveTileset(name, image, tiles) {
  const columns = image.width / TILE_SIZE;
  const tileset = {
    type: 'tileset',
    version: '1.10',
    tiledversion: '1.12.2',
    name,
    image: `${name}.png`,
    imagewidth: image.width,
    imageheight: image.height,
    tilewidth: TILE_SIZE,
    tileheight: TILE_SIZE,
    columns,
    tilecount: columns * (image.height / TILE_SIZE),
    margin: 0,
    spacing: 0,
    tiles,
  };
  saveImage(image, `${TILESET_DIRECTORY}/${name}.png`);
  writeFileSync(`${TILESET_DIRECTORY}/${name}.tsj`, JSON.stringify(tileset, null, 1) + '\n');
}

function terrainProperty(terrain) {
  return [{ name: 'terrain', type: 'string', propertytype: 'Terrain', value: terrain }];
}

function buildTerrain() {
  const image = paintLevelLayer((colour, x, y) => {
    if (!isBlue(colour) && !isWaterGlint(x, y)) {
      return colour;
    }
    const isIce = terrainAt(Math.floor(x / TILE_SIZE), Math.floor(y / TILE_SIZE)) === 'ice';
    return isIce ? [...colour.slice(0, 3), ICE_ALPHA] : TRANSPARENT;
  });
  const tiles = [];
  for (let row = 0; row < LEVEL_ROWS; row++) {
    for (let column = 0; column < LEVEL_COLUMNS; column++) {
      const terrain = terrainAt(column, row);
      // The painted lake is replaced by the translucent water tiles in forest-extras.
      if (terrain !== 'void' && terrain !== 'water') {
        tiles.push({ id: row * LEVEL_COLUMNS + column, properties: terrainProperty(terrain) });
      }
    }
  }
  saveTileset('forest-terrain', image, tiles);
  return image;
}

function buildRootsAndSilhouettes(terrain) {
  const roots = paintLevelLayer((colour) => (isRoot(colour) ? colour : TRANSPARENT));
  saveTileset('forest-roots', roots, []);

  const silhouettes = paintImage(terrain.width, terrain.height, (x, y) =>
    getPixel(terrain, x, y)[3] === 255 ? SILHOUETTE_COLOUR : TRANSPARENT,
  );
  saveTileset('forest-silhouettes', silhouettes, []);
}

function shade(brightness, tint = [1, 1, 1]) {
  return ([red, green, blue, alpha]) => [
    Math.round(red * brightness * tint[0]),
    Math.round(green * brightness * tint[1]),
    Math.round(blue * brightness * tint[2]),
    alpha,
  ];
}

function waterColour(x, y, isSurface) {
  if (isSurface && y === 0) {
    return x % 7 < 4 ? [211, 231, 247, 255] : [95, 167, 231, 255];
  }
  return [0, 135, 239, WATER_ALPHA];
}

// Fills for deep ground: the original only shows one screen, so its tiles are darkened with depth.
function buildExtras(terrain) {
  // Trunks and pillars are shaded only sideways, so one clean row of pixels makes a seamless fill.
  const trunk = { x: 128, y: 246, width: TILE_SIZE, height: 1 };
  const pillar = { x: 336, y: 88, width: TILE_SIZE, height: 1 };
  const caveTint = [0.35, 0.6, 1];
  const derivedTiles = [
    { source: trunk, colour: shade(1), terrain: 'solid' },
    { source: trunk, colour: shade(0.6), terrain: 'solid' },
    { source: trunk, colour: shade(0.3), terrain: 'solid' },
    { source: pillar, colour: shade(1), terrain: 'solid' },
    { source: pillar, colour: shade(0.6), terrain: 'solid' },
    { source: pillar, colour: shade(0.3), terrain: 'solid' },
    { source: pillar, colour: shade(0.5, caveTint) },
    { source: pillar, colour: shade(0.35, caveTint) },
  ];
  const image = createImage(derivedTiles.length * TILE_SIZE, 2 * TILE_SIZE);
  const tiles = [];
  derivedTiles.forEach(({ source, colour, terrain: kind }, index) => {
    for (let y = 0; y < TILE_SIZE; y++) {
      copyRect(terrain, image, source, index * TILE_SIZE, y, colour);
    }
    if (kind) {
      tiles.push({ id: index, properties: terrainProperty(kind) });
    }
  });
  for (const [index, isSurface] of [true, false].entries()) {
    for (let y = 0; y < TILE_SIZE; y++) {
      for (let x = 0; x < TILE_SIZE; x++) {
        setPixel(image, index * TILE_SIZE + x, TILE_SIZE + y, waterColour(x, y, isSurface));
      }
    }
    tiles.push({ id: derivedTiles.length + index, properties: terrainProperty('water') });
  }
  saveTileset('forest-extras', image, tiles);
}

// Object tiles carry a class, so an object placed with them in Tiled gets its type automatically.
function buildObjects() {
  const rabbitFrames = JSON.parse(readFileSync('src/data/rabbit-frames.json', 'utf8'));
  const objectFrames = JSON.parse(readFileSync('src/data/object-frames.json', 'utf8'));
  const rabbits = loadImage('public/sprites/rabbit.png');
  const particles = loadImage('public/sprites/objects.png');
  const FRAMES_PER_RABBIT = 18;
  const objectTiles = [
    { type: 'player-spawn', image: rabbits, frame: rabbitFrames[0] },
    { type: 'walker', image: rabbits, frame: rabbitFrames[3 * FRAMES_PER_RABBIT] },
    { type: 'hopper', image: rabbits, frame: rabbitFrames[2 * FRAMES_PER_RABBIT] },
    { type: 'carrot', sprite: NEW_SPRITES.carrot },
    { type: 'checkpoint', sprite: NEW_SPRITES.checkpoint },
    { type: 'checkpoint-active', sprite: NEW_SPRITES.checkpointActive },
    { type: 'goal', sprite: NEW_SPRITES.goal },
    { type: 'yellow-butterfly', image: particles, frame: objectFrames[20] },
    { type: 'pink-butterfly', image: particles, frame: objectFrames[32] },
  ];
  const image = createImage(objectTiles.length * TILE_SIZE, TILE_SIZE);
  objectTiles.forEach((tile, index) => {
    const left = index * TILE_SIZE;
    if (tile.sprite) {
      for (let y = 0; y < TILE_SIZE; y++) {
        for (let x = 0; x < TILE_SIZE; x++) {
          setPixel(image, left + x, y, spriteColour(tile.sprite, x, y));
        }
      }
    } else {
      const { frame } = tile;
      const rect = {
        ...frame,
        width: Math.min(frame.width, TILE_SIZE),
        height: Math.min(frame.height, TILE_SIZE),
      };
      const centredX = left + Math.floor((TILE_SIZE - rect.width) / 2);
      copyRect(tile.image, image, rect, centredX, TILE_SIZE - rect.height);
    }
  });
  saveTileset(
    'objects',
    image,
    objectTiles.map(({ type }, id) => ({ id, type })),
  );
}

// The original mountains are flat triangles in three blues; this widens them into a repeating panorama.
function buildMountains() {
  const width = 512;
  const height = 320;
  const sky = [0, 111, 215, 255];
  const farMountain = [27, 127, 219, 255];
  const litSide = [63, 147, 223, 255];
  const HEIGHT_PER_PIXEL = 1.7;
  const mountains = [
    { peakX: 40, peakY: 110 },
    { peakX: 130, peakY: 60 },
    { peakX: 215, peakY: 150 },
    { peakX: 300, peakY: 135 },
    { peakX: 390, peakY: 135 },
    { peakX: 470, peakY: 75 },
  ];
  const image = paintImage(width, height, (x, y) => {
    let colour = sky;
    for (const { peakX, peakY } of mountains) {
      // Wrap the distance so that the right edge continues on the left one.
      const distance = ((x - peakX + width * 1.5) % width) - width / 2;
      const slopeY = peakY + Math.abs(distance) * HEIGHT_PER_PIXEL;
      if (y >= slopeY) {
        const lightEdge = -(y - peakY) * 0.12;
        colour = distance < lightEdge ? litSide : farMountain;
      }
    }
    return colour;
  });
  saveImage(image, 'public/maps/backgrounds/mountains.png');
}

function buildTitleAndFont() {
  const archive = readDatArchive(ORIGINAL_MENU_ARCHIVE);
  const menu = decodePcx(archive.get('menu.pcx'));
  const title = paintImage(menu.width, menu.height, (x, y) => {
    const offset = (y * menu.width + x) * 3;
    return [...menu.rgb.subarray(offset, offset + 3), 255];
  });
  saveImage(title, 'public/sprites/title.png');

  // The glyphs index a grey ramp that the original game writes to palette entries 240 and up.
  const GREY_RAMP_START = 240;
  const GREY_STEP = 25;
  const glyphs = decodeGob(archive.get('font.gob'));
  const totalWidth = glyphs.reduce((sum, glyph) => sum + glyph.width + 1, 0);
  const image = createImage(totalWidth, Math.max(...glyphs.map((glyph) => glyph.height)));
  const frames = [];
  let left = 0;
  for (const { width, height, hotspotX, hotspotY, indices } of glyphs) {
    indices.forEach((index, pixel) => {
      if (index > 0) {
        const grey = Math.min(255, (index - GREY_RAMP_START) * GREY_STEP);
        const colour = [grey, grey, grey, 255];
        setPixel(image, left + (pixel % width), Math.floor(pixel / width), colour);
      }
    });
    frames.push({ x: left, y: 0, width, height, hotspotX, hotspotY });
    left += width + 1;
  }
  saveImage(image, 'public/sprites/font.png');
  const rows = frames.map((frame) => `  ${JSON.stringify(frame)}`).join(',\n');
  writeFileSync('src/data/font-frames.json', `[\n${rows}\n]\n`);
}

const terrain = buildTerrain();
buildRootsAndSilhouettes(terrain);
buildExtras(terrain);
buildObjects();
buildMountains();
buildTitleAndFont();
