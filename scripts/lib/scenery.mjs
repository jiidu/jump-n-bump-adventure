// Plants, crystals and light drawn in the original level's palette to give levels depth and life.
// Drawing functions receive `set(x, y, colour)` in the item's own coordinates.

const GREENS = [
  [31, 51, 0, 255],
  [55, 87, 0, 255],
  [79, 123, 0, 255],
  [95, 139, 7, 255],
  [127, 171, 39, 255],
  [147, 187, 59, 255],
];
const RED = [255, 0, 0, 255];
const DARK_RED = [151, 0, 0, 255];
const YELLOW = [255, 255, 0, 255];
const WHITE = [255, 255, 255, 255];
const BLACK = [0, 0, 0, 255];
const STEM = [187, 187, 187, 255];
const BROWN = [127, 47, 0, 255];
const GLOW = [79, 171, 243];
const SWAY_PX = 1.6;

/** A small repeatable random generator, so that rebuilding gives identical images. */
export function createRandom(seed) {
  let state = seed;
  return () => {
    state = (state * 16807) % 2147483647;
    return state / 2147483647;
  };
}

function swayAt(frame, frameCount) {
  return Math.sin((frame / frameCount) * 2 * Math.PI) * SWAY_PX;
}

/** A blade that bends more towards its tip and gets lighter on the way. */
export function drawBlade(set, { x, bottom, length, lean, colours = GREENS, isThick = true }) {
  for (let step = 0; step <= length; step++) {
    const progress = step / length;
    const bladeX = Math.round(x + lean * progress * progress);
    const colour = colours[Math.min(colours.length - 1, Math.floor(progress * colours.length))];
    set(bladeX, bottom - step, colour);
    if (isThick && progress < 0.6) {
      set(bladeX + 1, bottom - step, colours[0]);
    }
  }
}

function drawTuft(set, { seed, width, bottom, count, minLength, maxLength, sway }) {
  const random = createRandom(seed);
  for (let index = 0; index < count; index++) {
    const x = 2 + (index / Math.max(1, count - 1)) * (width - 5);
    const length = minLength + random() * (maxLength - minLength);
    const lean = (x / width - 0.5) * 6 + (random() - 0.5) * 3 + (sway * length) / maxLength;
    drawBlade(set, { x, bottom, length: Math.round(length), lean });
  }
}

export function drawFern(set, { width, bottom, length, sway, colours = GREENS }) {
  for (const direction of [-1, -0.55, 0.1, 0.6, 1]) {
    const reach = direction * (width / 2 - 3);
    for (let step = 0; step <= length; step++) {
      const progress = step / length;
      const x = width / 2 + reach * progress + sway * progress;
      const arch = progress - Math.abs(direction) * 0.55 * progress * progress;
      const y = bottom - arch * length;
      const colour = colours[Math.min(colours.length - 1, 1 + Math.floor(progress * 4))];
      set(Math.round(x), Math.round(y), colour);
      const leafLength = Math.round((1 - progress) * 3 + 0.6);
      if (step % 2 === 0) {
        for (let leaf = 1; leaf <= leafLength; leaf++) {
          set(Math.round(x), Math.round(y) + leaf, colours[1]);
          set(Math.round(x + leaf * 0.7), Math.round(y) - leaf, colour);
        }
      }
    }
  }
}

function drawFlower(set, frame, frameCount) {
  const sway = swayAt(frame, frameCount);
  for (const { x, length, lean } of [
    { x: 5, length: 9, lean: -1 },
    { x: 10, length: 6, lean: 1.5 },
  ]) {
    drawBlade(set, { x, bottom: 15, length, lean: lean + sway, isThick: false });
    const headX = Math.round(x + lean + sway);
    const headY = 15 - length;
    for (const [dx, dy, colour] of [
      [-1, 0, RED],
      [1, 0, RED],
      [0, -1, RED],
      [0, 1, DARK_RED],
      [-1, 1, DARK_RED],
      [1, 1, DARK_RED],
      [0, 0, YELLOW],
    ]) {
      set(headX + dx, headY + dy, colour);
    }
  }
}

function drawReed(set, frame, frameCount) {
  const sway = swayAt(frame, frameCount);
  for (const { x, length } of [
    { x: 3, length: 20 },
    { x: 7, length: 28 },
    { x: 11, length: 23 },
  ]) {
    drawBlade(set, { x, bottom: 31, length, lean: sway * 1.5, isThick: false });
    for (let row = 0; row < 6; row++) {
      const progress = (length - 2 - row) / length;
      const tipX = Math.round(x + sway * 1.5 * progress * progress);
      set(tipX, 31 - length + 2 + row, BROWN);
      set(tipX + 1, 31 - length + 2 + row, BLACK);
    }
  }
}

function drawVine(set, frame, frameCount) {
  const sway = swayAt(frame, frameCount);
  for (const { x, length } of [
    { x: 4, length: 45 },
    { x: 11, length: 31 },
  ]) {
    for (let y = 0; y < length; y++) {
      const progress = y / length;
      const vineX = Math.round(x + Math.sin(y / 6) * 1.2 + sway * progress * progress);
      set(vineX, y, GREENS[1]);
      if (y % 5 === 2) {
        const side = y % 2 === 0 ? 1 : -1;
        set(vineX + side, y, GREENS[4]);
        set(vineX + side * 2, y + 1, GREENS[3]);
        set(vineX + side, y + 1, GREENS[2]);
      }
    }
  }
}

function drawMushroomShape(set, { x, bottom, size, cap, shadedCap, stem }) {
  for (let row = 0; row < size; row++) {
    set(x, bottom - row, stem);
    set(x + 1, bottom - row, stem);
  }
  const top = bottom - size;
  for (let row = 0; row < size; row++) {
    const halfWidth = Math.round(Math.sqrt(1 - ((size - row) / (size + 1)) ** 2) * (size + 1));
    for (let dx = -halfWidth; dx <= halfWidth + 1; dx++) {
      const isEdge = dx >= halfWidth || row === size - 1;
      set(x + dx, top - size + 1 + row, isEdge ? shadedCap : cap);
    }
  }
}

function drawMushroom(set) {
  const colours = { cap: RED, shadedCap: DARK_RED, stem: STEM };
  drawMushroomShape(set, { x: 5, bottom: 15, size: 5, ...colours });
  drawMushroomShape(set, { x: 12, bottom: 15, size: 2, ...colours });
  for (const [x, y] of [
    [4, 8],
    [8, 8],
    [6, 6],
  ]) {
    set(x, y, WHITE);
  }
}

function drawGlowingMushroom(set, frame, frameCount) {
  const pulse = 0.5 + 0.5 * Math.sin((frame / frameCount) * 2 * Math.PI);
  const RADIUS = 8;
  for (let y = 0; y < 16; y++) {
    for (let x = 0; x < 16; x++) {
      const distance = Math.hypot(x - 7, y - 8);
      if (distance < RADIUS) {
        const strength = (1 - distance / RADIUS) * (60 + pulse * 70);
        set(x, y, [...GLOW, Math.round(strength)]);
      }
    }
  }
  const cap = GLOW.map((channel) => Math.min(255, Math.round(channel + pulse * 60)));
  const colours = { cap: [...cap, 255], shadedCap: [0, 95, 187, 255], stem: [163, 211, 247, 255] };
  drawMushroomShape(set, { x: 6, bottom: 15, size: 4, ...colours });
  drawMushroomShape(set, { x: 12, bottom: 15, size: 2, ...colours });
}

function drawBush(set) {
  const random = createRandom(11);
  const clumps = [
    [10, 23, 9],
    [37, 23, 9],
    [24, 18, 13],
    [15, 26, 7],
    [32, 26, 7],
  ];
  for (const [centreX, centreY, radius] of clumps) {
    for (let y = -radius; y <= radius; y++) {
      for (let x = -radius; x <= radius; x++) {
        const distance = Math.hypot(x, y) / radius;
        if (distance > 1 || centreY + y > 31) {
          continue;
        }
        const light = 0.55 - y / radius / 2 - x / radius / 6 + (random() - 0.5) * 0.35;
        const level = distance > 0.9 ? 0 : Math.floor(light * GREENS.length);
        const colour = GREENS[Math.max(0, Math.min(GREENS.length - 1, level))];
        set(centreX + x, centreY + y, colour);
      }
    }
  }
  for (const [x, y] of [
    [12, 20],
    [23, 11],
    [30, 19],
    [38, 22],
  ]) {
    set(x, y, RED);
    set(x + 1, y, YELLOW);
    set(x, y + 1, DARK_RED);
    set(x + 1, y + 1, RED);
  }
}

function drawCrystal(set) {
  const shards = [
    { x: 7, height: 26, halfWidth: 3 },
    { x: 3, height: 13, halfWidth: 2 },
    { x: 12, height: 17, halfWidth: 2 },
  ];
  for (const { x, height, halfWidth } of shards) {
    for (let row = 0; row < height; row++) {
      const width = Math.min(halfWidth, Math.floor(row / 2));
      for (let dx = -width; dx <= width; dx++) {
        let colour = [27, 127, 219, 210];
        if (dx === -width) {
          colour = [211, 231, 247, 255];
        } else if (dx < 0) {
          colour = [95, 167, 231, 230];
        } else if (dx === width) {
          colour = [0, 67, 131, 255];
        }
        set(x + dx, 32 - height + row, colour);
      }
    }
  }
}

function drawLightShaft(set, { width, height }) {
  const SLANT = 0.22;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const across = (x - y * SLANT) / (width - height * SLANT);
      if (across >= 0 && across < 1) {
        const stripes = across < 0.45 || across > 0.6 ? 1 : 0.45;
        const strength = 80 * (1 - y / height) * stripes;
        set(x, y, [211, 231, 247, Math.round(strength)]);
      }
    }
  }
}

/** Position and size are in tiles; frames follow each other to the right. */
export const SCENERY = [
  {
    column: 0,
    row: 0,
    width: 1,
    height: 1,
    frames: 4,
    draw: (set, frame) =>
      drawTuft(set, {
        seed: 5,
        width: 16,
        bottom: 15,
        count: 6,
        minLength: 4,
        maxLength: 9,
        sway: swayAt(frame, 4),
      }),
  },
  { column: 4, row: 0, width: 1, height: 1, frames: 4, draw: (set, f) => drawFlower(set, f, 4) },
  {
    column: 8,
    row: 0,
    width: 1,
    height: 1,
    frames: 4,
    light: 'mushroom',
    draw: (set, frame) => drawGlowingMushroom(set, frame, 4),
  },
  { column: 12, row: 0, width: 1, height: 1, frames: 1, draw: drawMushroom },
  {
    column: 0,
    row: 1,
    width: 1,
    height: 2,
    frames: 4,
    draw: (set, frame) =>
      drawTuft(set, {
        seed: 9,
        width: 16,
        bottom: 31,
        count: 6,
        minLength: 12,
        maxLength: 26,
        sway: swayAt(frame, 4) * 1.6,
      }),
  },
  { column: 4, row: 1, width: 1, height: 2, frames: 4, draw: (set, f) => drawReed(set, f, 4) },
  {
    column: 8,
    row: 1,
    width: 2,
    height: 2,
    frames: 4,
    draw: (set, frame) =>
      drawFern(set, { width: 32, bottom: 31, length: 24, sway: swayAt(frame, 4) }),
  },
  { column: 0, row: 3, width: 1, height: 3, frames: 4, draw: (set, f) => drawVine(set, f, 4) },
  { column: 4, row: 3, width: 3, height: 2, frames: 1, draw: drawBush },
  { column: 7, row: 3, width: 1, height: 2, frames: 1, light: 'crystal', draw: drawCrystal },
  {
    column: 8,
    row: 3,
    width: 4,
    height: 8,
    frames: 1,
    draw: (set) => drawLightShaft(set, { width: 64, height: 128 }),
  },
];
