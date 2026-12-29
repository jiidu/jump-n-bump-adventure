// Movement rules shared by every bunny. The constants come from the original source, which ran
// at 60 ticks per second and stored pixels as 16.16 fixed point numbers.
import type { Level } from '../level/level';
import { isBlocking } from '../level/terrain';
import { TILE_SIZE } from '../level/tiled';

export const TICKS_PER_SECOND = 60;

const FIXED_POINT_ONE = 65536;

export function fromFixed(value: number): number {
  return value / FIXED_POINT_ONE;
}

export const GRAVITY = fromFixed(12288);
export const MAX_FALL_SPEED = fromFixed(327680);

/** Every bunny collides as one tile; the last pixel inside it is at this offset. */
export const BODY_SIZE = TILE_SIZE;
const BODY_EDGE = BODY_SIZE - 1;

export interface Body {
  x: number;
  y: number;
  velocityX: number;
  velocityY: number;
}

function snapDown(position: number): number {
  return Math.floor(position / TILE_SIZE) * TILE_SIZE;
}

function blocks(level: Level, x: number, y: number): boolean {
  return isBlocking(level.terrainAt(x, y));
}

/** Moves sideways and stops at walls. Returns whether a wall was hit. */
export function moveHorizontally(body: Body, level: Level): boolean {
  body.x += body.velocityX;
  const top = Math.max(0, Math.floor(body.y));
  const isColumnBlocked = (x: number) => blocks(level, x, top) || blocks(level, x, top + BODY_EDGE);
  let hitWall = false;

  const left = Math.floor(body.x);
  if (isColumnBlocked(left)) {
    body.x = snapDown(left + TILE_SIZE);
    hitWall = true;
  }
  const right = Math.floor(body.x) + BODY_EDGE;
  if (isColumnBlocked(right)) {
    body.x = snapDown(right) - TILE_SIZE;
    hitWall = true;
  }
  if (hitWall) {
    body.velocityX = 0;
  }
  return hitWall;
}

/** Pushes the body down out of a ceiling. Returns whether a ceiling was hit. */
export function resolveCeiling(body: Body, level: Level): boolean {
  const left = Math.floor(body.x);
  const top = Math.max(0, Math.floor(body.y));
  if (!blocks(level, left, top) && !blocks(level, left + BODY_EDGE, top)) {
    return false;
  }
  body.y = snapDown(top + TILE_SIZE);
  body.velocityY = 0;
  return true;
}

/** Lifts the body onto the ground it sank into. Returns whether it stands on something. */
export function resolveFloor(body: Body, level: Level): boolean {
  const left = Math.floor(body.x);
  const bottom = Math.floor(body.y) + BODY_EDGE;
  if (!blocks(level, left, bottom) && !blocks(level, left + BODY_EDGE, bottom)) {
    return false;
  }
  body.y = snapDown(bottom) - TILE_SIZE;
  body.velocityY = 0;
  return true;
}

/** Whether the body rests on something, including the moments when it is not sinking into it. */
export function isStanding(body: Body, level: Level): boolean {
  const left = Math.floor(body.x);
  const below = Math.floor(body.y) + BODY_SIZE;
  const hasSupport = blocks(level, left, below) || blocks(level, left + BODY_EDGE, below);
  return body.velocityY >= 0 && hasSupport;
}

export function applyGravity(body: Body): void {
  body.velocityY = Math.min(body.velocityY + GRAVITY, MAX_FALL_SPEED);
}
