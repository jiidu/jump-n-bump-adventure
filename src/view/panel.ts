import { VIEW_HEIGHT, VIEW_WIDTH } from './camera';
import type { BitmapFont } from './font';

const DIM_COLOUR = 'rgba(0, 0, 0, 0.6)';
const HEADING_Y = 80;
const LINES_Y = 118;

/** Dims the screen and shows a heading with lines of text below it. */
export function drawPanel(
  context: CanvasRenderingContext2D,
  font: BitmapFont,
  heading: string,
  lines: string[],
  selectedLine?: number,
): void {
  context.fillStyle = DIM_COLOUR;
  context.fillRect(0, 0, VIEW_WIDTH, VIEW_HEIGHT);
  font.draw(context, heading, VIEW_WIDTH / 2, HEADING_Y, 'centre', 2);
  font.drawLines(context, lines, VIEW_WIDTH / 2, LINES_Y, selectedLine);
}
