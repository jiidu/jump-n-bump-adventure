import type { SpriteFrame } from './sprites';

const SPACE_WIDTH = 5;
const LETTER_SPACING = 1;
const LINE_HEIGHT = 11;
const DIMMED_ALPHA = 0.5;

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

  /** Draws centred lines. If one of them is selected, the others are dimmed. */
  drawLines(
    context: CanvasRenderingContext2D,
    lines: string[],
    x: number,
    y: number,
    selectedLine?: number,
  ): void {
    lines.forEach((line, index) => {
      const isDimmed = selectedLine !== undefined && index !== selectedLine;
      context.globalAlpha = isDimmed ? DIMMED_ALPHA : 1;
      this.draw(context, line, x, y + index * LINE_HEIGHT, 'centre');
    });
    context.globalAlpha = 1;
  }
}
