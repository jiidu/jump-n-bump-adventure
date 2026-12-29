import { bunnySprite, type Bunny } from '../data/bunnies';
import type { GameEvent } from '../game/events';
import { TICKS_PER_SECOND } from '../game/physics';
import { MAX_HEALTH } from '../game/player';
import type { World } from '../game/world';
import { VIEW_WIDTH } from './camera';
import type { BitmapFont } from './font';
import type { SpriteSheet } from './sprites';

const MARGIN = 4;

/** Layout of the status bar that scripts/build-tilesets.mjs draws. */
const BUNNY_X = 1;
const BUNNY_Y = 1;
const HEARTS_X = 20;
const HEARTS_Y = 6;
const HEART_SIZE = 8;
const HEART_SPACING = 9;
const SCORE_RIGHT = 87;
const SCORE_Y = 4;
const SCORE_DIGITS = 5;

const MESSAGE_TICKS = 100;

export function formatTime(ticks: number): string {
  const seconds = Math.floor(ticks / TICKS_PER_SECOND);
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
}

export interface HudImages {
  rabbits: SpriteSheet;
  statusBar: CanvasImageSource;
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
    const { statusBar, rabbits } = this.images;
    this.context.drawImage(statusBar, MARGIN, MARGIN);
    const bunny = bunnySprite(this.bunny, 0, false);
    rabbits.draw(this.context, bunny, MARGIN + BUNNY_X, MARGIN + BUNNY_Y);
    this.drawScore(world.score);
    this.drawHealth(world.players[0]!.health);
    const right = VIEW_WIDTH - MARGIN;
    const carrots = `Carrots ${world.collectedCarrots}/${world.level.carrots.length}`;
    this.font.draw(this.context, carrots, right, MARGIN, 'right');
    this.font.draw(this.context, formatTime(world.ticks), right, MARGIN + 12, 'right');
    if (this.messageTicks > 0) {
      this.font.draw(this.context, this.message, VIEW_WIDTH / 2, 40, 'centre');
    }
  }

  private drawScore(score: number): void {
    const highestScore = 10 ** SCORE_DIGITS - 1;
    const digits = String(Math.min(score, highestScore)).padStart(SCORE_DIGITS, '0');
    this.font.draw(this.context, digits, MARGIN + SCORE_RIGHT, MARGIN + SCORE_Y, 'right');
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
        MARGIN + HEARTS_X + slot * HEART_SPACING,
        MARGIN + HEARTS_Y,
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
