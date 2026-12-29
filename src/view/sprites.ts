export interface SpriteFrame {
  x: number;
  y: number;
  width: number;
  height: number;
  hotspotX: number;
  hotspotY: number;
}

/** A sprite sheet of the original game, whose frames are drawn relative to their hotspot. */
export class SpriteSheet {
  constructor(
    private readonly image: CanvasImageSource,
    private readonly frames: SpriteFrame[],
  ) {}

  /**
   * Rounds down like the original: a standing bunny sinks a fraction of a pixel before the floor
   * lifts it back, and rounding to the nearest pixel would make it shake.
   */
  draw(context: CanvasRenderingContext2D, index: number, x: number, y: number): void {
    const frame = this.frames[index];
    if (!frame) {
      throw new Error(`Sprite ${index} does not exist`);
    }
    context.drawImage(
      this.image,
      frame.x,
      frame.y,
      frame.width,
      frame.height,
      Math.floor(x) - frame.hotspotX,
      Math.floor(y) - frame.hotspotY,
      frame.width,
      frame.height,
    );
  }
}
