import { readFileSync, writeFileSync } from 'node:fs';
import { PNG } from 'pngjs';

export const TRANSPARENT = [0, 0, 0, 0];

export function createImage(width, height) {
  return new PNG({ width, height });
}

export function loadImage(path) {
  return PNG.sync.read(readFileSync(path));
}

export function saveImage(image, path) {
  writeFileSync(path, PNG.sync.write(image));
}

export function getPixel(image, x, y) {
  const offset = (y * image.width + x) * 4;
  return [...image.data.subarray(offset, offset + 4)];
}

export function setPixel(image, x, y, colour) {
  image.data.set(colour, (y * image.width + x) * 4);
}

/** Builds a new image by calling `pickColour(x, y)` for every pixel. */
export function paintImage(width, height, pickColour) {
  const image = createImage(width, height);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      setPixel(image, x, y, pickColour(x, y));
    }
  }
  return image;
}

export function copyRect(source, target, rect, targetX, targetY, mapColour = (colour) => colour) {
  for (let y = 0; y < rect.height; y++) {
    for (let x = 0; x < rect.width; x++) {
      const colour = getPixel(source, rect.x + x, rect.y + y);
      if (colour[3] > 0) {
        setPixel(target, targetX + x, targetY + y, mapColour(colour));
      }
    }
  }
}
