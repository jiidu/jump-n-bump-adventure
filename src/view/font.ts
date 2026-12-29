import type { SpriteFrame } from './sprites';

const SPACE_WIDTH = 5;
const LETTER_SPACING = 1;
const LINE_HEIGHT = 11;

/** Characters in the order the original font stores them. */
const CHARACTERS =
  '!"' +
  "'()" +
  ',-./0123456789:;' +
  '@ABCDEFGHIJKLMNOPQRSTUVWXYZ' +
  'abcdefghijklmnopqrstuvwxyz' +
  '~äåÄÅöÖ';

export type TextAlign = 'left' | 'centre' | 'right';

export class BitmapFont {
  constructor(
    private readonly image: CanvasImageSource,
    private readonly frames: SpriteFrame[],
  ) {}

  measure(text: string): number {
    return [...text].reduce((width, character) => {
      const frame = this.frames[CHARACTERS.indexOf(character)];
      return width + (frame?.width ?? SPACE_WIDTH) + LETTER_SPACING;
    }, 0);
  }

  draw(
    context: CanvasRenderingContext2D,
    text: string,
    x: number,
    y: number,
    align: TextAlign = 'left',
    scale = 1,
  ): void {
    const width = this.measure(text) * scale;
    const offset = { left: 0, centre: width / 2, right: width }[align];
    context.save();
    context.translate(Math.round(x - offset), Math.round(y));
    context.scale(scale, scale);
    let left = 0;
    for (const character of text) {
      const frame = this.frames[CHARACTERS.indexOf(character)];
      if (frame) {
        const { x: sourceX, y: sourceY, width: glyphWidth, height, hotspotY } = frame;
        context.drawImage(
          this.image,
          sourceX,
          sourceY,
          glyphWidth,
          height,
          left,
          -hotspotY,
          glyphWidth,
          height,
        );
      }
      left += (frame?.width ?? SPACE_WIDTH) + LETTER_SPACING;
    }
    context.restore();
  }

  drawLines(context: CanvasRenderingContext2D, lines: string[], x: number, y: number): void {
    lines.forEach((line, index) => this.draw(context, line, x, y + index * LINE_HEIGHT, 'centre'));
  }
}
