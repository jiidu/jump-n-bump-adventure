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
      Math.round(x) - frame.hotspotX,
      Math.round(y) - frame.hotspotY,
      frame.width,
      frame.height,
    );
  }
}
