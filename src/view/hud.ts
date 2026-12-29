import type { Bunny } from '../data/bunnies';
import type { GameEvent } from '../game/events';
import { TICKS_PER_SECOND } from '../game/physics';
import { MAX_HEALTH } from '../game/player';
import type { World } from '../game/world';
import { VIEW_WIDTH } from './camera';
import type { BitmapFont } from './font';
import { PORTRAIT_WIDTH, drawPortrait } from './portraits';

const MARGIN = 6;
const STATUS_BAR_X = MARGIN + PORTRAIT_WIDTH;
/** Layout of the status bar that scripts/build-tilesets.mjs makes from the original score panel. */
const SLOT_WIDTH = 16;
const SCORE_X = 8;
const SCORE_DIGITS = 5;
const DIGIT_Y = 5;
const DIGIT_HEIGHT = 22;
/** Distance between the digits in the original sprite sheet. */
const DIGIT_SPACING = 18;
const HEALTH_X = 101;
const HEALTH_Y = 8;
const HEART_SIZE = 16;
const MESSAGE_TICKS = 100;

export function formatTime(ticks: number): string {
  const seconds = Math.floor(ticks / TICKS_PER_SECOND);
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
}

export interface HudImages {
  portraits: CanvasImageSource;
  statusBar: CanvasImageSource;
  numbers: CanvasImageSource;
  hearts: CanvasImageSource;
}

export class Hud {
  private message = '';
  private messageTicks = 0;

  constructor(
    private readonly context: CanvasRenderingContext2D,
    private readonly font: BitmapFont,
    private readonly images: HudImages,
    private readonly bunny: Bunny,
  ) {}

  react(event: GameEvent, world: World): void {
    if (event.type === 'secret') {
      this.show(`Secret found! ${world.foundSecrets.size}/${world.level.secrets.length}`);
    } else if (event.type === 'checkpoint') {
      this.show('Checkpoint!');
    } else if (event.type === 'stomp' && event.chain > 1) {
      this.show(`${event.chain} bumps in a row!`);
    }
  }

  update(): void {
    this.messageTicks = Math.max(0, this.messageTicks - 1);
  }

  draw(world: World): void {
    drawPortrait(this.context, this.images.portraits, this.bunny, MARGIN, MARGIN);
    this.context.drawImage(this.images.statusBar, STATUS_BAR_X, MARGIN);
    this.drawScore(world.score);
    this.drawHealth(world.players[0]!.health);
    const right = VIEW_WIDTH - MARGIN;
    const carrots = `Carrots ${world.collectedCarrots}/${world.level.carrots.length}`;
    this.font.draw(this.context, carrots, right, MARGIN, 'right');
    this.font.draw(this.context, formatTime(world.ticks), right, MARGIN + 12, 'right');
    if (this.messageTicks > 0) {
      this.font.draw(this.context, this.message, VIEW_WIDTH / 2, 54, 'centre');
    }
  }

  private drawScore(score: number): void {
    const highestScore = 10 ** SCORE_DIGITS - 1;
    const digits = String(Math.min(score, highestScore)).padStart(SCORE_DIGITS, '0');
    [...digits].forEach((digit, index) => {
      this.context.drawImage(
        this.images.numbers,
        Number(digit) * DIGIT_SPACING,
        0,
        SLOT_WIDTH,
        DIGIT_HEIGHT,
        STATUS_BAR_X + SCORE_X + index * SLOT_WIDTH,
        MARGIN + DIGIT_Y,
        SLOT_WIDTH,
        DIGIT_HEIGHT,
      );
    });
  }

  private drawHealth(health: number): void {
    for (let slot = 0; slot < MAX_HEALTH; slot++) {
      const sourceX = slot < health ? 0 : HEART_SIZE;
      this.context.drawImage(
        this.images.hearts,
        sourceX,
        0,
        HEART_SIZE,
        HEART_SIZE,
        STATUS_BAR_X + HEALTH_X + slot * SLOT_WIDTH,
        MARGIN + HEALTH_Y,
        HEART_SIZE,
        HEART_SIZE,
      );
    }
  }

  private show(message: string): void {
    this.message = message;
    this.messageTicks = MESSAGE_TICKS;
  }
}
