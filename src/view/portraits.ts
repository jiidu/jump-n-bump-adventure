import { BUNNIES, bunnyIndex, type Bunny } from '../data/bunnies';
import { VIEW_WIDTH } from './camera';

export const PORTRAIT_WIDTH = 45;
const PORTRAIT_HEIGHT = 32;
const CHOICE_SPACING = 58;
const CHOICE_Y = 202;
const CHOSEN_LIFT_PX = 4;
const UNCHOSEN_ALPHA = 0.45;

/** Draws the stone with a bunny's picture and name from the original score panel. */
export function drawPortrait(
  context: CanvasRenderingContext2D,
  portraits: CanvasImageSource,
  bunny: Bunny,
  x: number,
  y: number,
): void {
  context.drawImage(
    portraits,
    bunnyIndex(bunny) * PORTRAIT_WIDTH,
    0,
    PORTRAIT_WIDTH,
    PORTRAIT_HEIGHT,
    x,
    y,
    PORTRAIT_WIDTH,
    PORTRAIT_HEIGHT,
  );
}

/** Draws all bunnies in a row with the chosen one raised and bright. */
export function drawPortraitChoice(
  context: CanvasRenderingContext2D,
  portraits: CanvasImageSource,
  chosen: Bunny,
): void {
  const totalWidth = (BUNNIES.length - 1) * CHOICE_SPACING + PORTRAIT_WIDTH;
  const left = Math.round((VIEW_WIDTH - totalWidth) / 2);
  BUNNIES.forEach((bunny, index) => {
    const isChosen = bunny === chosen;
    context.globalAlpha = isChosen ? 1 : UNCHOSEN_ALPHA;
    const y = isChosen ? CHOICE_Y - CHOSEN_LIFT_PX : CHOICE_Y;
    drawPortrait(context, portraits, bunny, left + index * CHOICE_SPACING, y);
  });
  context.globalAlpha = 1;
}
