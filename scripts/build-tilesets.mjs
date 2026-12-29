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
import { SCENERY, createRandom, drawBlade, drawFern } from './lib/scenery.mjs';
import { NEW_SPRITES, spriteColour } from './lib/new-sprites.mjs';

const TILE_SIZE = 16;
const LEVEL_COLUMNS = 22;
const LEVEL_ROWS = 16;
const TERRAIN_BY_CODE = ['void', 'solid', 'water', 'ice', 'spring'];
const ICE_ALPHA = 150;
const WATER_ALPHA = 170;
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

function buildRoots() {
  const roots = paintLevelLayer((colour) => (isRoot(colour) ? colour : TRANSPARENT));
  saveTileset('forest-roots', roots, []);
  return roots;
}

function shade(brightness, tint = [1, 1, 1]) {
  return ([red, green, blue, alpha]) => [
    Math.round(red * brightness * tint[0]),
    Math.round(green * brightness * tint[1]),
    Math.round(blue * brightness * tint[2]),
    alpha,
  ];
}

const WATER_FRAME_COUNT = 4;
const WATER_FRAME_MS = 130;

/** The glints on the surface drift sideways, a quarter of a tile per frame. */
function waterColour(x, y, isSurface, frame) {
  if (isSurface && y === 0) {
    const shifted = (x + (frame * TILE_SIZE) / WATER_FRAME_COUNT) % TILE_SIZE;
    return shifted % 8 < 5 ? [211, 231, 247, 255] : [95, 167, 231, 255];
  }
  return [0, 135, 239, WATER_ALPHA];
}

/** Falling streaks of different lengths in the colours of the original's thin waterfalls. */
function waterfallColour(x, y, frame) {
  const fallen = (y - (frame * TILE_SIZE) / WATER_FRAME_COUNT + TILE_SIZE) % TILE_SIZE;
  const phase = (fallen + x * 7) % TILE_SIZE;
  if (x % 4 === 0 && phase < 9) {
    return [163, 211, 247, 255];
  }
  return x % 4 === 2 && phase < 11 ? [79, 171, 243, 230] : [0, 135, 239, 200];
}

function animationProperty(firstId, frameIds, duration = WATER_FRAME_MS) {
  const animation = frameIds.map((tileid) => ({ duration, tileid }));
  return { id: firstId, animation };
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
  const image = createImage(derivedTiles.length * TILE_SIZE, 3 * TILE_SIZE);
  const tiles = [];
  derivedTiles.forEach(({ source, colour, terrain: kind }, index) => {
    for (let y = 0; y < TILE_SIZE; y++) {
      copyRect(terrain, image, source, index * TILE_SIZE, y, colour);
    }
    if (kind) {
      tiles.push({ id: index, properties: terrainProperty(kind) });
    }
  });
  const paintTile = (id, pickColour) => {
    const left = (id % derivedTiles.length) * TILE_SIZE;
    const top = Math.floor(id / derivedTiles.length) * TILE_SIZE;
    for (let y = 0; y < TILE_SIZE; y++) {
      for (let x = 0; x < TILE_SIZE; x++) {
        setPixel(image, left + x, top + y, pickColour(x, y));
      }
    }
  };
  const SURFACE_IDS = [8, 10, 11, 12];
  const WATER_BODY_ID = 9;
  const WATERFALL_IDS = [16, 17, 18, 19];
  SURFACE_IDS.forEach((id, frame) => paintTile(id, (x, y) => waterColour(x, y, true, frame)));
  paintTile(WATER_BODY_ID, (x, y) => waterColour(x, y, false, 0));
  WATERFALL_IDS.forEach((id, frame) => paintTile(id, (x, y) => waterfallColour(x, y, frame)));
  tiles.push(
    {
      ...animationProperty(SURFACE_IDS[0], SURFACE_IDS),
      properties: terrainProperty('water'),
    },
    { id: WATER_BODY_ID, properties: terrainProperty('water') },
    animationProperty(WATERFALL_IDS[0], WATERFALL_IDS),
  );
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

const STUMP = { x: 190, y: 10, width: 18, height: 24 };
const STUMP_BODY_ROW = 40;
/** Columns further right are covered by a neighbouring stump in the original picture. */
const STUMP_CLEAN_WIDTH = 13;

function drawStump(terrain, image, left, top, mapColour) {
  copyRect(terrain, image, STUMP, left, top, mapColour);
  for (let y = top + STUMP.height; y < image.height; y++) {
    for (let x = 0; x < STUMP.width; x++) {
      const sourceX = STUMP.x + Math.min(x, STUMP_CLEAN_WIDTH - 1);
      setPixel(image, left + x, y, mapColour(getPixel(terrain, sourceX, STUMP_BODY_ROW)));
    }
  }
}

// Islands and stumps far behind the playfield, faded towards the sky colour like distant hills.
function buildDistantForest(terrain, roots) {
  const HAZE_COLOUR = [27, 127, 219];
  const HAZE = 0.7;
  const addHaze = (colour) => [
    ...HAZE_COLOUR.map((haze, channel) => Math.round(haze * HAZE + colour[channel] * (1 - HAZE))),
    255,
  ];
  const image = createImage(800, 480);
  const stumps = [
    [20, 300],
    [38, 270],
    [56, 315],
    [250, 330],
    [268, 290],
    [430, 260],
    [448, 285],
    [466, 320],
    [640, 310],
    [658, 275],
    [676, 295],
  ];
  stumps.forEach(([x, y]) => drawStump(terrain, image, x, y, addHaze));
  const grassIsland = { x: 220, y: 86, width: 72, height: 58 };
  const rock = { x: 256, y: 10, width: 56, height: 50 };
  const islands = [
    [grassIsland, 120, 190],
    [rock, 330, 130],
    [grassIsland, 520, 160],
    [rock, 720, 210],
  ];
  for (const [island, x, y] of islands) {
    copyRect(roots, image, island, x, y, addHaze);
    copyRect(terrain, image, island, x, y, addHaze);
  }
  saveImage(image, 'public/maps/backgrounds/distant-forest.png');
}

/** Lets drawing functions use local coordinates without checking the edges. */
function clippedPainter(image, left, top, width, height) {
  return (x, y, colour) => {
    if (x >= 0 && x < width && y >= 0 && y < height) {
      setPixel(image, left + x, top + y, colour);
    }
  };
}

function buildScenery() {
  const COLUMNS = 16;
  const FRAME_MS = 260;
  const rows = Math.max(...SCENERY.map(({ row, height }) => row + height));
  const image = createImage(COLUMNS * TILE_SIZE, rows * TILE_SIZE);
  const tiles = [];
  for (const { column, row, width, height, frames, draw } of SCENERY) {
    for (let frame = 0; frame < frames; frame++) {
      const left = (column + frame * width) * TILE_SIZE;
      const size = [width * TILE_SIZE, height * TILE_SIZE];
      draw(clippedPainter(image, left, row * TILE_SIZE, ...size), frame);
    }
    if (frames === 1) {
      continue;
    }
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const id = (row + y) * COLUMNS + column + x;
        const frameIds = Array.from({ length: frames }, (_, frame) => id + frame * width);
        tiles.push(animationProperty(id, frameIds, FRAME_MS));
      }
    }
  }
  tiles.sort((first, second) => first.id - second.id);
  saveTileset('scenery', image, tiles);
}

// Dark plants right in front of the viewer. The layer is pinned to the bottom of the screen and
// passes by faster than the playfield, which makes it the nearest plane.
function buildNearFoliage() {
  const width = 1200;
  const height = 64;
  const COLOURS = [
    [0, 14, 30, 255],
    [0, 20, 34, 255],
    [4, 30, 38, 255],
  ];
  const image = createImage(width, height);
  const random = createRandom(23);
  const clusters = [
    { x: 40, size: 90 },
    { x: 330, size: 60 },
    { x: 560, size: 130 },
    { x: 860, size: 50 },
    { x: 1010, size: 100 },
  ];
  for (const { x, size } of clusters) {
    const paint = clippedPainter(image, 0, 0, width, height);
    for (let offset = 0; offset < size; offset += 4) {
      const middle = 1 - Math.abs(offset / size - 0.5) * 2;
      const length = Math.round(8 + middle * 26 + random() * 14);
      const lean = (random() - 0.5) * 24;
      drawBlade(paint, { x: x + offset, bottom: height - 1, length, lean, colours: COLOURS });
      drawBlade(paint, { x: x + offset + 1, bottom: height - 1, length, lean, colours: COLOURS });
    }
    const fernPaint = clippedPainter(image, x + size / 2 - 40, 0, 80, height);
    const fern = { width: 80, bottom: height - 1, length: 46, sway: 0 };
    drawFern(fernPaint, { ...fern, colours: [...COLOURS, COLOURS[2], COLOURS[2], COLOURS[2]] });
  }
  saveImage(image, 'public/maps/backgrounds/near-foliage.png');
}

/** Makes the sky of the original picture transparent, except where it belongs to the panel. */
function removeSkyAroundStone(image, isPartOfPanel) {
  for (let y = 0; y < image.height; y++) {
    for (let x = 0; x < image.width; x++) {
      if (!isPartOfPanel(x, y) && isBlue(getPixel(image, x, y))) {
        setPixel(image, x, y, TRANSPARENT);
      }
    }
  }
}

// The stones with the picture and the name of each bunny, side by side.
function buildPortraits() {
  const stone = { x: 352, width: 45, height: 32 };
  const PANEL_SPACING = 64;
  const BUNNY_COUNT = 4;
  const sky = { left: 10, right: 43, top: 5, bottom: 24 };
  const image = createImage(BUNNY_COUNT * stone.width, stone.height);
  for (let bunny = 0; bunny < BUNNY_COUNT; bunny++) {
    const rect = { ...stone, y: bunny * PANEL_SPACING };
    copyRect(levelArt, image, rect, bunny * stone.width, 0);
  }
  removeSkyAroundStone(image, (x, y) => {
    const stoneX = x % stone.width;
    return stoneX >= sky.left && stoneX < sky.right && y >= sky.top && y < sky.bottom;
  });
  saveImage(image, 'public/sprites/portraits.png');
}

// The status bar reuses the stone score panel on the right edge of the original screen.
function buildStatusBar() {
  const PANEL_LEFT = 352;
  const HEIGHT = 32;
  const leftEdge = { x: PANEL_LEFT, width: 8 };
  const well = { x: 360, width: 16 };
  const rightEdge = { x: 392, width: 5 };
  // Rows of the panel that form a shorter one: top edge, number well and bottom edge.
  const rowBands = [
    { y: 0, height: 3 },
    { y: 32, height: 25 },
    { y: 59, height: 4 },
  ];
  const WELL_COLOUR = [99, 99, 99, 255];
  const WELL_TOP = 5;
  const WELL_HEIGHT = 22;
  const SCORE_DIGITS = 5;
  const HEALTH_SLOTS = 3;
  const sectionWidth = (slots) => leftEdge.width + slots * well.width + rightEdge.width;
  const totalWidth = sectionWidth(SCORE_DIGITS) + sectionWidth(HEALTH_SLOTS);
  const image = createImage(totalWidth, HEIGHT);

  let left = 0;
  for (const slots of [SCORE_DIGITS, HEALTH_SLOTS]) {
    const columns = [leftEdge, ...new Array(slots).fill(well), rightEdge];
    for (const { x, width } of columns) {
      let top = 0;
      for (const band of rowBands) {
        copyRect(levelArt, image, { x, width, ...band }, left, top);
        top += band.height;
      }
      if (width === well.width) {
        for (let y = 0; y < WELL_HEIGHT; y++) {
          for (let column = 0; column < width; column++) {
            setPixel(image, left + column, WELL_TOP + y, WELL_COLOUR);
          }
        }
      }
      left += width;
    }
  }
  removeSkyAroundStone(image, () => false);
  saveImage(image, 'public/sprites/status-bar.png');

  const heart = createImage(2 * TILE_SIZE, TILE_SIZE);
  for (const [index, sprite] of [NEW_SPRITES.heart, NEW_SPRITES.emptyHeart].entries()) {
    for (let y = 0; y < TILE_SIZE; y++) {
      for (let x = 0; x < TILE_SIZE; x++) {
        setPixel(heart, index * TILE_SIZE + x, y, spriteColour(sprite, x, y));
      }
    }
  }
  saveImage(heart, 'public/sprites/hearts.png');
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
const roots = buildRoots();
buildExtras(terrain);
buildObjects();
buildMountains();
buildDistantForest(terrain, roots);
buildNearFoliage();
buildScenery();
buildPortraits();
buildStatusBar();
buildTitleAndFont();
