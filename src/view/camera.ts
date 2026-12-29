import type { Point } from '../level/level';

/** One screen shows as much as the whole playfield of the original game. */
export const VIEW_WIDTH = 400;
export const VIEW_HEIGHT = 256;

const LOOK_AHEAD_PX = 56;
const LOOK_AHEAD_SMOOTHING = 0.03;
const HORIZONTAL_SMOOTHING = 0.14;
const VERTICAL_SMOOTHING = 0.1;
/** Small hops inside this band do not move the view vertically. */
const VERTICAL_DEAD_ZONE_PX = 28;

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

export class Camera {
  x = 0;
  y = 0;
  private lookAhead = 0;

  constructor(
    private readonly levelWidth: number,
    private readonly levelHeight: number,
  ) {}

  /** Moves smoothly after the target, showing more of what lies ahead of it. */
  follow(target: Point, facingLeft: boolean): void {
    const wantedLookAhead = facingLeft ? -LOOK_AHEAD_PX : LOOK_AHEAD_PX;
    this.lookAhead += (wantedLookAhead - this.lookAhead) * LOOK_AHEAD_SMOOTHING;
    const wantedX = target.x + this.lookAhead - VIEW_WIDTH / 2;
    const distanceY = target.y - VIEW_HEIGHT / 2 - this.y;
    const excessY = Math.sign(distanceY) * Math.max(0, Math.abs(distanceY) - VERTICAL_DEAD_ZONE_PX);
    this.moveTo(
      this.x + (wantedX - this.x) * HORIZONTAL_SMOOTHING,
      this.y + excessY * VERTICAL_SMOOTHING,
    );
  }

  centreOn(target: Point): void {
    this.lookAhead = 0;
    this.moveTo(target.x - VIEW_WIDTH / 2, target.y - VIEW_HEIGHT / 2);
  }

  private moveTo(x: number, y: number): void {
    this.x = clamp(x, 0, Math.max(0, this.levelWidth - VIEW_WIDTH));
    this.y = clamp(y, 0, Math.max(0, this.levelHeight - VIEW_HEIGHT));
  }
}
